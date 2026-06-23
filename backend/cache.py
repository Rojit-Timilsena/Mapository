"""In-memory process-local cache for GitHub API responses.

Keys are (github_url, endpoint) tuples. Expires after 1 hour.
Not shared across Uvicorn workers — acceptable for MVP.
"""

import time

_cache: dict = {}
CACHE_TTL_SECONDS = 3600  # 1 hour


def _make_key(github_url: str, endpoint: str) -> str:
    return f"{github_url}::{endpoint}"


def get(github_url: str, endpoint: str):
    """Return cached value if fresh, else None."""
    key = _make_key(github_url, endpoint)
    entry = _cache.get(key)
    if entry is None:
        return None
    value, timestamp = entry
    if time.time() - timestamp > CACHE_TTL_SECONDS:
        del _cache[key]
        return None
    return value


def set(github_url: str, endpoint: str, value):
    """Store a value in the cache."""
    key = _make_key(github_url, endpoint)
    _cache[key] = (value, time.time())


def clear():
    """Clear all cached entries (useful for testing)."""
    _cache.clear()
