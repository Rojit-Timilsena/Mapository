# CLAUDE.md

<!-- This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. -->
<!-- Actually, this can be used as actual documentation as well now -->

## Project Overview

Mapository is a full-stack app that visualizes GitHub repository structure as an interactive dependency graph. Users paste a GitHub URL, and the app renders a node-edge graph showing files and their import relationships using `@xyflow/react` v12.

**Stack:** Next.js 16 (App Router) + Tailwind CSS v4 → FastAPI + Pydantic v2  
**No auth/DB for MVP** — in-memory Python dict cache only (process-local, 1hr TTL).

```
frontend/   (Next.js → http://localhost:3000)
backend/    (FastAPI → http://localhost:8000)
```

## Development Commands

### Backend (Python 3.14+)

```bash
cd backend
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev        # Next.js + Turbopack on :3000
```

### GitHub Token

Place a `GITHUB_TOKEN` in `Mapository/.env` (project root, NOT `backend/`):

```
GITHUB_TOKEN=ghp_...
```

The backend (`github_client.py`) reads it automatically — no environment variable needed. With a token: 5,000 req/hr + GraphQL batch content fetching. Without: 60 req/hr + REST-only.

## Architecture

### Backend (`backend/`)

Two endpoints, hybrid GitHub API strategy:

| Endpoint | Purpose |
|---|---|
| `POST /analyze` | File tree + dependency graph |
| `POST /history` | Recent commits + file-change heat map |

**GitHub API strategy** (see `github_client.py` for the full rationale):

| Task | API | Requests | Why |
|---|---|---|---|
| Repo metadata | REST | 1 | GET `/repos/{o}/{r}` — simplest |
| File tree (paths) | REST | 1 | GET `/trees/{sha}?recursive=1` — **the only** way to get all paths in one call. GraphQL trees are flat (one level); recursion needs per-subdirectory queries. |
| File contents (with token) | **GraphQL** | `ceil(N/30)` | Batch 30 blob fetches per query via aliases. For a 150-file repo: **5 calls vs 150 REST calls**. |
| File contents (no token) | REST | N | One `/contents/{p}` per file, 10 concurrent. GraphQL requires auth. |
| Commit list | REST | 1 | GET `/commits?per_page=100` |
| Commit file details | REST | 20 | Per-commit GET (top 20 only, 10 concurrent) — list endpoint omits `files` arrays |

**Token loading order:** environment variable → `.env` file in project root (read by `github_client.py` at import time).

**Data flow for `/analyze`:**
1. `github_client.fetch_repo_tree(url)` → `{files: {path: content}, metadata: {...}}`
2. `import_parser.detect_entry_point(files)` identifies the entry file
3. For each `.js/.ts/.tsx/.jsx/.py` file, `import_parser.parse_imports()` extracts relative imports and resolves them to concrete paths against the file set
4. Edges point from importer to imported (source → target represents "imports from")
5. `layout.apply_layout()` assigns layered (x, y) positions using topological sort — root nodes (no incoming edges) start at layer 0

**Caching:** `cache.py` is a simple dict keyed by `(github_url, endpoint)`. Expires after 1 hour. Not shared across Uvicorn workers.

**Response shape** (`models.py`):
- `AnalyzeResponse.nodes` — each has `id` (path), `label` (filename), `type` (entry/js/ts/py/other), `imports`, `importedBy`, `size`
- `AnalyzeResponse.edges` — `{source, target}` where source imports target
- `HistoryResponse.commits` — last 100 commits with sha, message, date, filesChanged
- `HistoryResponse.file_heat` — `{filepath: changeCount}` for heat map overlay

### Frontend (`frontend/`)

Two pages:

1. **`app/page.tsx`** — Landing page with URL input, example repos, dot-grid hero background
2. **`app/analyze/page.tsx`** — SPA with Structure/History tabs

**State flow within analyze page:**
- `useEffect` fetches `/analyze` → populates `analyzeData`
- History fetches in parallel (non-blocking — empty state if it fails)
- Loading steps sequentially animate: fetching → parsing → building → done

**Key components:**
- `GraphCanvas.tsx` — wraps `@xyflow/react` `<ReactFlow>`. Uses a custom `FileCardNode` component rendered inside the flow. Entry-point nodes get dark background; heat data (from history) darkens nodes proportionally
- `Sidebar.tsx` — slides in from the right when a node is clicked. Shows full path, imports, imported-by, file size
- `HistoryView.tsx` — commit timeline with simple intensity bar for file-change frequency
- `lib/layout.ts` — client-side layered layout mirroring the backend algorithm (used before/during React Flow's own layout)

**Design system** — "Archive Room" aesthetic (in `globals.css` via Tailwind v4 `@theme`):
- Background: `#FAF9F6` (warm paper), Surface: `#FFFFFF`, Border: `#E8E5DF`
- Accent: `#1E2D4A` (ink navy — replaces pure black for emphasis)
- Amber highlight: `#C4962C` (stars, active states)
- Display font: "Playfair Display" (serif, editorial), Body: "DM Sans", Mono: "Geist Mono"
- Canvas: dot-grid background at 24px spacing, `#D9D5CC` dots
- Paper texture: subtle SVG noise overlay on `body::before`
- Animations: staggered fade-up on page load, slide-in-right for sidebar, scale transitions on hover

### Import Parser (`backend/import_parser.py`)

Handles three import patterns:
- **JS/TS relative:** `import ... from './foo'` or `require('./foo')`
- **Python relative:** `from .module import X`
- **Python absolute:** `import module` (currently not resolved to files)

Resolution logic: resolves relative paths → tries `.ts`, `.tsx`, `.js`, `.jsx`, `.py` extensions → falls back to `index.{ext}` within the resolved directory.

**Entry point detection priority:** `index.*` → `main.*` → `app.*` / `App.*` → `main.py` / `app.py` → first root-level file.

## Error Handling

All errors surface as typed HTTP exceptions (`RateLimitError`, `RepoNotFoundError`, `GitHubAPIError`) caught in `main.py` and mapped to status codes with user-facing messages. The frontend `ErrorBanner` displays them inline.

For repos >500 files, analysis is capped to files ≤3 levels deep from the entry point.
