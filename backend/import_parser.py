"""Parse import/export statements in JS/TS/Python files.

Detects file-level dependencies:
- JS/TS: import ... from './foo', import ... from '../bar'
- Python: from .module import X, import module
"""

import re
from pathlib import PurePosixPath

# Only process these file extensions
SUPPORTED_EXTENSIONS = {".js", ".ts", ".jsx", ".tsx", ".py"}

# JS/TS import patterns
JS_IMPORT_RE = re.compile(
    r"""(?:import|require)\s*\(?\s*["'](\.{1,2}/[^"']+)["']""",
    re.MULTILINE,
)
JS_EXPORT_RE = re.compile(
    r"""export\s+(?:\{[^}]*\}|default\s+)?(?:const|let|var|function|class|async\s+function|type|interface|enum)\s+\w+""",
    re.MULTILINE,
)

# Python import patterns
PY_FROM_IMPORT_RE = re.compile(r"""from\s+(\.\w[\w.]*)\s+import""", re.MULTILINE)
PY_IMPORT_RE = re.compile(r"""^import\s+(\w[\w.]*)""", re.MULTILINE)


def _resolve_js_import(base_path: str, import_path: str) -> str | None:
    """Resolve a relative JS import to a concrete file path.

    e.g. base='src/components/App.ts', import='./utils/helpers'
    → 'src/components/utils/helpers' (extension added later during matching)
    """
    base_dir = PurePosixPath(base_path).parent
    # Join and normalize: collapse '..' and '.' segments manually
    # PurePosixPath doesn't have .resolve(), so we do it ourselves
    parts = list(base_dir.parts)
    for segment in import_path.split("/"):
        if segment == "..":
            if parts:
                parts.pop()
        elif segment and segment != ".":
            parts.append(segment)
    return "/".join(parts) if parts else ""


def _resolve_py_import(base_path: str, import_path: str) -> str | None:
    """Resolve a relative Python import to a file path.

    e.g. base='pkg/sub/module.py', import='.helpers' → 'pkg/sub/helpers'
    """
    base_dir = PurePosixPath(base_path).parent
    if import_path.startswith("."):
        # Relative import like .module or ..parent.module
        depth = len(import_path) - len(import_path.lstrip("."))
        module_name = import_path[depth:]
        parts = list(base_dir.parts)
        if depth <= len(parts):
            resolved_parts = parts[: len(parts) - depth + 1]
            if module_name:
                resolved_parts.append(module_name.replace(".", "/"))
            return "/".join(resolved_parts)
    return None


def _find_matching_file(
    resolved_path: str, all_files: set[str]
) -> str | None:
    """Given a resolved import path (no extension), find the matching file.

    Tries common extensions in order. Handles index files.
    """
    # Direct file matches
    for ext in (".ts", ".tsx", ".js", ".jsx", ".py"):
        candidate = resolved_path + ext
        if candidate in all_files:
            return candidate

    # Index file matches
    for ext in (".ts", ".tsx", ".js", ".jsx", ".py"):
        candidate = f"{resolved_path}/index{ext}"
        if candidate in all_files:
            return candidate

    return None


def parse_imports(
    file_path: str, file_content: str, all_files: set[str]
) -> list[str]:
    """Parse a single file's content and return resolved import paths."""
    ext = PurePosixPath(file_path).suffix.lower()
    imports: list[str] = []

    if ext in {".js", ".ts", ".jsx", ".tsx"}:
        for match in JS_IMPORT_RE.finditer(file_content):
            import_path = match.group(1)
            resolved = _resolve_js_import(file_path, import_path)
            if resolved:
                found = _find_matching_file(resolved, all_files)
                if found:
                    imports.append(found)
    elif ext == ".py":
        for match in PY_FROM_IMPORT_RE.finditer(file_content):
            import_path = match.group(1)
            resolved = _resolve_py_import(file_path, import_path)
            if resolved:
                found = _find_matching_file(resolved, all_files)
                if found:
                    imports.append(found)

    return imports


def detect_entry_point(files: list[str]) -> str | None:
    """Detect the repository entry point from a list of file paths.

    Priority order:
        1. index.ts / index.tsx / index.js (at any level)
        2. main.ts / main.tsx / main.js (at root or src/)
        3. app.ts / app.tsx / App.tsx / app.js (at root or src/)
        4. main.py / app.py (Python)
        5. First file found at root or src/ level

    Returns the file path, or None if no files found.
    """
    if not files:
        return None

    # Normalize paths to use forward slashes
    files_set = {f.replace("\\", "/") for f in files}

    # Priority 1: index files at root or in common directories
    index_candidates = [
        "index.ts",
        "index.tsx",
        "index.js",
        "index.jsx",
        "src/index.ts",
        "src/index.tsx",
        "src/index.js",
        "src/index.jsx",
    ]
    for c in index_candidates:
        if c in files_set:
            return c

    # Priority 2: main files
    main_candidates = [
        "main.ts",
        "main.tsx",
        "main.js",
        "main.jsx",
        "src/main.ts",
        "src/main.tsx",
        "src/main.js",
        "src/main.jsx",
    ]
    for c in main_candidates:
        if c in files_set:
            return c

    # Priority 3: app files
    app_candidates = [
        "app.ts",
        "app.tsx",
        "App.tsx",
        "app.js",
        "app.jsx",
        "src/app.ts",
        "src/app.tsx",
        "src/App.tsx",
        "src/app.js",
        "src/app.jsx",
        "pages/_app.tsx",
        "pages/_app.js",
        "pages/index.tsx",
        "pages/index.js",
    ]
    for c in app_candidates:
        if c in files_set:
            return c

    # Priority 4: Python entry points
    py_candidates = [
        "main.py",
        "app.py",
        "src/main.py",
        "src/app.py",
        "run.py",
        "server.py",
        "manage.py",
    ]
    for c in py_candidates:
        if c in files_set:
            return c

    # Priority 5: first file at root or src/ level
    root_files = [f for f in sorted(files_set) if "/" not in f]
    if root_files:
        return root_files[0]

    return sorted(files_set)[0]


def is_supported_file(file_path: str) -> bool:
    """Check if a file should be parsed for imports."""
    ext = PurePosixPath(file_path).suffix.lower()
    return ext in SUPPORTED_EXTENSIONS
