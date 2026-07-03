"""Pydantic schemas for the knowledge / RAG feature."""
from pydantic import BaseModel


class DocumentOut(BaseModel):
    """Public shape of an uploaded reference document."""

    id: int
    agent_id: int
    filename: str
    mime_type: str | None = None
    char_count: int
    chunk_count: int
    status: str
    error: str | None = None


class DocumentList(BaseModel):
    agent_name: str
    documents: list[DocumentOut]


class SearchResultChunk(BaseModel):
    """One retrieved chunk returned to the LLM via the search tool."""

    text: str
    document: str
    score: float


class SearchResponse(BaseModel):
    query: str
    results: list[SearchResultChunk]
