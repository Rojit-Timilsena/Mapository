"""
GitHub API client — hybrid REST + GraphQL for maximum efficiency.

API strategy per task (designed to minimize requests):

┌─────────────────────┬──────────┬──────────────────────────────────────────┐
│ Task                │ API      │ Why                                      │
├─────────────────────┼──────────┼──────────────────────────────────────────┤
│ Repo metadata       │ REST     │ 1 request: GET /repos/{o}/{r}            │
│ File tree (paths)   │ REST     │ 1 request: GET /trees/{sha}?recursive=1 │
│                     │          │ GraphQL can't recurse trees — needs      │
│                     │          │ one query per subdirectory. REST wins.   │
│ File contents       │ GraphQL  │ Batch-fetch up to 30 blob texts in ONE  │
│ (with token)        │          │ request via aliases. vs REST which needs │
│                     │          │ one request PER file. 30x fewer calls.   │
│ File contents       │ REST     │ Batch 10 concurrent /contents/{p} calls. │
│ (no token)          │          │ GraphQL requires auth.                   │
│ Commit history      │ REST     │ 1 request: GET /commits?per_page=100     │
└─────────────────────┴──────────┴──────────────────────────────────────────┘

Rate limits:
  Unauthenticated: 60 req/hr  (REST only, no GraphQL)
  With token:      5,000 req/hr (REST + GraphQL)
"""

import os
import base64
import asyncio
from pathlib import Path
import httpx
from typing import Any

GITHUB_GRAPHQL_URL = "https://api.github.com/graphql"
GITHUB_REST_URL = "https://api.github.com"

# Source file extensions we fetch content for (import parsing)
SOURCE_EXTENSIONS = {".js", ".ts", ".jsx", ".tsx", ".py"}


# ── Token loading ──────────────────────────────────────────────

def _load_token() -> str:
    """Load GITHUB_TOKEN: env var first, then .env file in project root."""
    token = os.environ.get("GITHUB_TOKEN", "")
    if token:
        return token
    env_file = Path(__file__).resolve().parent.parent / ".env"
    if env_file.exists():
        try:
            with open(env_file) as f:
                for line in f:
                    line = line.strip()
                    if line.startswith("GITHUB_TOKEN="):
                        return line.split("=", 1)[1].strip().strip('"').strip("'")
        except OSError:
            pass
    return ""


GITHUB_TOKEN = _load_token()


def _headers() -> dict[str, str]:
    h = {"Accept": "application/vnd.github+json"}
    if GITHUB_TOKEN:
        h["Authorization"] = f"Bearer {GITHUB_TOKEN}"
    return h


def _parse_github_url(github_url: str) -> tuple[str, str]:
    """Extract (owner, repo_name) from a GitHub URL.

    Handles:
        https://github.com/owner/repo
        https://github.com/owner/repo.git
        https://github.com/owner/repo/tree/branch/path
    """
    url = github_url.rstrip("/").removesuffix(".git")
    if "github.com/" in url:
        path = url.split("github.com/")[-1]
        parts = path.split("/")
        if len(parts) >= 2:
            return parts[0], parts[1]
    raise ValueError(f"Invalid GitHub URL: {github_url}")


def _ext(path: str) -> str:
    return os.path.splitext(path)[1].lower()


def _is_source_file(path: str) -> bool:
    return _ext(path) in SOURCE_EXTENSIONS


# ═══════════════════════════════════════════════════════════════
#  Public API
# ═══════════════════════════════════════════════════════════════

async def fetch_repo_tree(github_url: str) -> dict[str, Any]:
    """Fetch repo metadata + all source file contents.

    Strategy:
      1. REST GET /repos/{o}/{r}           → metadata (1 call)
      2. REST GET /trees/{sha}?recursive=1 → all file paths (1 call)
      3a. [Token] GraphQL batch aliases    → all blob texts (ceil(N/30) calls)
      3b. [No token] REST /contents/{p}    → one per file (batched 10 at a time)

    Returns: {"files": {path: content}, "metadata": {...}}
    """
    owner, name = _parse_github_url(github_url)

    async with httpx.AsyncClient(timeout=45.0) as client:
        # ── Step 1: Repo metadata ──
        repo_info = await _rest_repo_info(client, owner, name)

        # ── Step 2: Recursive file tree (REST — only way to get all paths in 1 call) ──
        all_blob_paths = await _rest_recursive_tree(client, owner, name, repo_info)
        source_paths = [p for p in all_blob_paths if _is_source_file(p)]

        # Cap at 200 files, prioritizing source files
        if len(source_paths) > 200:
            source_paths.sort(key=lambda p: (0 if _ext(p) in SOURCE_EXTENSIONS else 1, p))
            source_paths = source_paths[:200]

        # ── Step 3: File contents ──
        if GITHUB_TOKEN:
            files = await _graphql_batch_contents(client, owner, name, source_paths)
        else:
            files = await _rest_batch_contents(client, owner, name, source_paths)

    return {
        "files": files,
        "metadata": {
            "name": repo_info.get("full_name", f"{owner}/{name}"),
            "stars": repo_info.get("stargazers_count", 0),
            "language": repo_info.get("language", ""),
            "fileCount": len(source_paths),
        },
    }


async def fetch_commit_history(
    github_url: str, count: int = 100
) -> tuple[list[dict], dict[str, int]]:
    """Fetch recent commits + per-file change heat map.

    Strategy:
      REST GET /repos/{o}/{r}/commits?per_page=100 — list of commits
      (1 request, but no file details in list endpoint)

      Then: fetch 20 most recent individual commits for file-level data
      REST GET /repos/{o}/{r}/commits/{sha} × 20 — 20 requests, 10 concurrent

    Total: 1 + ~2 (batched) = ~3 effective round-trips
    """
    owner, name = _parse_github_url(github_url)

    async with httpx.AsyncClient(timeout=45.0) as client:
        # ── Step 1: Commit list ──
        resp = await client.get(
            f"{GITHUB_REST_URL}/repos/{owner}/{name}/commits",
            params={"per_page": min(count, 100)},
            headers=_headers(),
        )
        if resp.status_code == 404:
            raise RepoNotFoundError("Repository not found.")
        if resp.status_code == 403:
            if "rate limit" in (resp.text or "").lower():
                raise RateLimitError("GitHub API rate limit reached.")
            raise RepoNotFoundError("This repository is private.")
        resp.raise_for_status()
        data = resp.json()

    commits: list[dict] = []
    file_heat: dict[str, int] = {}

    for c in data:
        commit_info = c.get("commit", {})
        commits.append({
            "sha": c.get("sha", "")[:7],
            "message": (commit_info.get("message", "") or "").split("\n")[0],
            "date": commit_info.get("committer", {}).get("date", ""),
            "filesChanged": [],  # populated below for top 20
        })

    # ── Step 2: Fetch file details for top 20 commits (populates heat map) ──
    top_20_shas = [c["sha"] for c in commits[:20]]
    semaphore = asyncio.Semaphore(10)

    async with httpx.AsyncClient(timeout=30.0) as client:
        async def fetch_commit_detail(sha: str):
            async with semaphore:
                try:
                    r = await client.get(
                        f"{GITHUB_REST_URL}/repos/{owner}/{name}/commits/{sha}",
                        headers=_headers(),
                    )
                    if r.status_code == 200:
                        return sha, r.json().get("files", []) or []
                except Exception:
                    pass
                return sha, []

        results = await asyncio.gather(*(fetch_commit_detail(s) for s in top_20_shas))

    # Merge file details back into commits
    sha_to_files = dict(results)
    for c in commits:
        files_list = sha_to_files.get(c["sha"], [])
        filenames = [f.get("filename", "") for f in files_list]
        c["filesChanged"] = filenames
        for fn in filenames:
            file_heat[fn] = file_heat.get(fn, 0) + 1

    return commits, file_heat


# ═══════════════════════════════════════════════════════════════
#  Step 1: Repo metadata (REST)
# ═══════════════════════════════════════════════════════════════

async def _rest_repo_info(client: httpx.AsyncClient, owner: str, name: str) -> dict:
    """GET /repos/{owner}/{name} — 1 request for stars, language, default branch."""
    resp = await client.get(
        f"{GITHUB_REST_URL}/repos/{owner}/{name}",
        headers=_headers(),
    )
    if resp.status_code == 404:
        raise RepoNotFoundError("Repository not found. Check the URL and try again.")
    if resp.status_code == 403:
        if "rate limit" in (resp.text or "").lower():
            raise RateLimitError("GitHub API rate limit reached. Set a GITHUB_TOKEN to continue.")
        raise RepoNotFoundError("This repository is private.")
    resp.raise_for_status()
    return resp.json()


# ═══════════════════════════════════════════════════════════════
#  Step 2: Recursive file tree (REST)
# ═══════════════════════════════════════════════════════════════

async def _rest_recursive_tree(
    client: httpx.AsyncClient, owner: str, name: str, repo_info: dict
) -> list[str]:
    """GET /git/trees/{sha}?recursive=1 — all file paths in 1 request.

    REST's recursive tree is THE reason we use REST here. GraphQL trees
    are flat — you'd need a sub-query per directory to recurse.
    """
    default_branch = repo_info.get("default_branch", "main")

    # Resolve branch → latest commit SHA → tree SHA
    branch_resp = await client.get(
        f"{GITHUB_REST_URL}/repos/{owner}/{name}/branches/{default_branch}",
        headers=_headers(),
    )
    if branch_resp.status_code != 200:
        for b in ["main", "master"]:
            branch_resp = await client.get(
                f"{GITHUB_REST_URL}/repos/{owner}/{name}/branches/{b}",
                headers=_headers(),
            )
            if branch_resp.status_code == 200:
                break

    if branch_resp.status_code != 200:
        raise GitHubAPIError("Could not resolve default branch tree SHA.")

    tree_sha = branch_resp.json()["commit"]["commit"]["tree"]["sha"]

    # Recursive tree — single request gets ALL nested paths
    tree_resp = await client.get(
        f"{GITHUB_REST_URL}/repos/{owner}/{name}/git/trees/{tree_sha}?recursive=1",
        headers=_headers(),
    )
    if tree_resp.status_code != 200:
        raise GitHubAPIError("Failed to fetch repository tree.")

    tree = tree_resp.json().get("tree", [])
    return [e["path"] for e in tree if e["type"] == "blob"]


# ═══════════════════════════════════════════════════════════════
#  Step 3a: Batch file contents (GraphQL — optimal, requires token)
# ═══════════════════════════════════════════════════════════════

# Number of blob:text fetches per GraphQL query. GitHub's node limit
# per query is 500,000; 30 blobs × ~10KB avg = well within limits.
GRAPHQ_BATCH_SIZE = 30


async def _graphql_batch_contents(
    client: httpx.AsyncClient, owner: str, name: str, paths: list[str]
) -> dict[str, str]:
    """Fetch file contents via GraphQL batched aliases.

    Builds a query like:
        query {
          repository(owner:"x", name:"y") {
            f0: object(expression:"HEAD:src/index.js") { ... on Blob { text } }
            f1: object(expression:"HEAD:src/app.ts")  { ... on Blob { text } }
            ... up to 30 per query
          }
        }

    This replaces 30 REST /contents/{p} calls with 1 GraphQL call.
    For a typical 150-file repo: 5 GraphQL calls vs 150 REST calls.
    """
    files: dict[str, str] = {}

    for batch_start in range(0, len(paths), GRAPHQ_BATCH_SIZE):
        batch = paths[batch_start : batch_start + GRAPHQ_BATCH_SIZE]

        # Build aliased fields
        alias_lines = []
        for i, path in enumerate(batch):
            safe_alias = f"f{i}"
            escaped_path = path.replace('"', '\\"')
            alias_lines.append(
                f'{safe_alias}: object(expression: "HEAD:{escaped_path}") {{ ... on Blob {{ text }} }}'
            )

        query = f"""
        query($owner: String!, $name: String!) {{
          repository(owner: $owner, name: $name) {{
            {"\n".join(alias_lines)}
          }}
        }}
        """

        resp = await client.post(
            GITHUB_GRAPHQL_URL,
            json={"query": query, "variables": {"owner": owner, "name": name}},
            headers=_headers(),
        )
        data = resp.json()

        if "errors" in data:
            msg = data["errors"][0].get("message", "")
            if "rate limit" in msg.lower():
                raise RateLimitError(msg)
            # Some blobs may be too large or binary — continue through errors
            # fall through to parse whatever we got

        repo_data = data.get("data", {}).get("repository", {})
        if not repo_data:
            continue

        for i, path in enumerate(batch):
            blob = repo_data.get(f"f{i}", {}) or {}
            text = blob.get("text", "")
            if text is not None:
                files[path] = text
            else:
                files[path] = ""

    return files


# ═══════════════════════════════════════════════════════════════
#  Step 3b: Batch file contents (REST fallback — no token needed)
# ═══════════════════════════════════════════════════════════════

async def _rest_batch_contents(
    client: httpx.AsyncClient, owner: str, name: str, paths: list[str]
) -> dict[str, str]:
    """Fetch file contents via REST /contents/{p} — 10 concurrent.

    Used when no GITHUB_TOKEN is set (GraphQL requires auth).
    Less efficient: one request per file.
    """
    files: dict[str, str] = {}
    semaphore = asyncio.Semaphore(10)

    async def fetch_one(path: str):
        async with semaphore:
            try:
                resp = await client.get(
                    f"{GITHUB_REST_URL}/repos/{owner}/{name}/contents/{path}",
                    headers=_headers(),
                )
                if resp.status_code == 200:
                    info = resp.json()
                    content = info.get("content", "")
                    try:
                        files[path] = base64.b64decode(content).decode("utf-8", errors="replace")
                    except Exception:
                        files[path] = ""
                else:
                    files[path] = ""
            except Exception:
                files[path] = ""

    await asyncio.gather(*(fetch_one(p) for p in paths))
    return files


# ═══════════════════════════════════════════════════════════════
#  Exceptions
# ═══════════════════════════════════════════════════════════════

class GitHubAPIError(Exception):
    """General GitHub API error."""

class RateLimitError(GitHubAPIError):
    """GitHub API rate limit reached."""

class RepoNotFoundError(GitHubAPIError):
    """Repository not found or private."""
