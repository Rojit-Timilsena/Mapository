"""Pydantic v2 models for request/response validation."""

from pydantic import BaseModel, Field
from typing import Optional


class AnalyzeRequest(BaseModel):
    github_url: str


class FileNode(BaseModel):
    id: str
    label: str
    type: str  # "entry", "js", "ts", "py", "other"
    imports: list[str] = []
    importedBy: list[str] = []
    size: int = 0


class FileEdge(BaseModel):
    source: str
    target: str


class RepoMetadata(BaseModel):
    name: str
    stars: int = 0
    language: str = ""
    fileCount: int = 0


class AnalyzeResponse(BaseModel):
    nodes: list[FileNode]
    edges: list[FileEdge]
    metadata: RepoMetadata


class HistoryRequest(BaseModel):
    github_url: str


class CommitInfo(BaseModel):
    sha: str
    message: str
    date: str
    filesChanged: list[str] = []


class HistoryResponse(BaseModel):
    commits: list[CommitInfo]
    file_heat: dict[str, int]


class ErrorResponse(BaseModel):
    error: str
    detail: str = ""
