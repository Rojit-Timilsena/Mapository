"""Mapository Backend — FastAPI application.

Endpoints:
  POST /analyze  — Analyze a GitHub repo's structure and dependencies
  POST /history  — Fetch commit history and file change heat map
  GET  /health   — Health check

Stack:
  FastAPI (latest) + Pydantic v2 + httpx
  In-memory cache (process-local, not shared across workers)
  GitHub GraphQL API for efficient data fetching
"""

import os
import time
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from models import (
    AnalyzeRequest,
    AnalyzeResponse,
    HistoryRequest,
    HistoryResponse,
    FileNode,
    FileEdge,
    RepoMetadata,
    CommitInfo,
    ErrorResponse,
)
from github_client import (
    fetch_repo_tree,
    fetch_commit_history,
    RateLimitError,
    RepoNotFoundError,
    GitHubAPIError,
)
from import_parser import (
    parse_imports,
    detect_entry_point,
    is_supported_file,
)
from layout import apply_layout
import cache

app = FastAPI(
    title="Mapository API",
    description="Understand any codebase, instantly.",
    version="0.1.0",
)

# Allow frontend dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/analyze", response_model=AnalyzeResponse)
async def analyze(request: AnalyzeRequest):
    """Analyze a GitHub repository: file tree + dependency graph."""
    github_url = request.github_url.strip()

    # Check cache
    cached = cache.get(github_url, "analyze")
    if cached is not None:
        return cached

    try:
        # Fetch repo tree
        result = await fetch_repo_tree(github_url)
    except RateLimitError:
        raise HTTPException(
            status_code=429,
            detail="GitHub API rate limit reached. Set a GITHUB_TOKEN to continue.",
        )
    except RepoNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="Repository not found. Check the URL and try again.",
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except GitHubAPIError as e:
        raise HTTPException(status_code=502, detail=str(e))

    files = result["files"]
    metadata = result["metadata"]

    # Detect entry point
    all_paths = list(files.keys())
    entry_point = detect_entry_point(all_paths)

    # Limit to 500 files, 3 levels deep from entry for large repos
    if len(all_paths) > 500:
        entry_dir_depth = entry_point.count("/") if entry_point else 0
        max_depth = entry_dir_depth + 3
        all_paths = [p for p in all_paths if p.count("/") <= max_depth]

    all_files_set = set(all_paths)

    # Parse imports — only for supported file types
    imports_map: dict[str, list[str]] = {}
    for file_path in all_paths:
        if is_supported_file(file_path):
            content = files.get(file_path, "")
            imports_map[file_path] = parse_imports(
                file_path, content, all_files_set
            )
        else:
            imports_map[file_path] = []

    # Build edges
    edges: list[FileEdge] = []
    for source, targets in imports_map.items():
        for target in targets:
            edges.append(FileEdge(source=source, target=target))

    # Build importedBy maps
    imported_by: dict[str, list[str]] = {}
    for edge in edges:
        imported_by.setdefault(edge.target, []).append(edge.source)

    # Build nodes
    node_ids = set(all_paths)
    # Add any referenced targets not in the file set
    for edge in edges:
        if edge.target not in node_ids:
            node_ids.add(edge.target)

    nodes: list[FileNode] = []
    for path in sorted(node_ids):
        ext = os.path.splitext(path)[1].lower()
        ext_map = {
            ".js": "js",
            ".ts": "ts",
            ".tsx": "ts",
            ".jsx": "js",
            ".py": "py",
        }
        node_type = ext_map.get(ext, "other")
        if path == entry_point:
            node_type = "entry"

        # File size
        raw_size = len(files.get(path, ""))

        nodes.append(
            FileNode(
                id=path,
                label=os.path.basename(path),
                type=node_type,
                imports=imports_map.get(path, []),
                importedBy=imported_by.get(path, []),
                size=raw_size,
            )
        )

    response_data = AnalyzeResponse(
        nodes=nodes,
        edges=edges,
        metadata=RepoMetadata(
            name=metadata["name"],
            stars=metadata.get("stars", 0),
            language=metadata.get("language", ""),
            fileCount=metadata.get("fileCount", len(all_paths)),
        ),
    )

    # Normalize to dict for cache
    cache.set(github_url, "analyze", response_data.model_dump())

    return response_data


@app.post("/history", response_model=HistoryResponse)
async def history(request: HistoryRequest):
    """Fetch commit history and file-change heat map."""
    github_url = request.github_url.strip()

    # Check cache
    cached = cache.get(github_url, "history")
    if cached is not None:
        return cached

    try:
        commits, file_heat = await fetch_commit_history(github_url)
    except RateLimitError:
        raise HTTPException(
            status_code=429,
            detail="GitHub API rate limit reached. Set a GITHUB_TOKEN to continue.",
        )
    except RepoNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="Repository not found. Check the URL and try again.",
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except GitHubAPIError as e:
        raise HTTPException(status_code=502, detail=str(e))

    response_data = HistoryResponse(
        commits=[
            CommitInfo(
                sha=c["sha"],
                message=c["message"],
                date=c["date"],
                filesChanged=c.get("filesChanged", []),
            )
            for c in commits
        ],
        file_heat=file_heat,
    )

    cache.set(github_url, "history", response_data.model_dump())
    return response_data
