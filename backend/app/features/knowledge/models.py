"""SQLAlchemy models for the knowledge / RAG feature.

  - KnowledgeDocument : one uploaded file attached to an Agent. Tracks the
            original filename, extraction status, and aggregate counts.
  - KnowledgeChunk    : one embedded text slice belonging to a document.
            `embedding` is a JSONB list of floats (text-embedding-3-small,
            1536 dims). `agent_id` is denormalized so retrieval can filter
            chunks for a single agent in one indexed query without joining
            through documents.

Embeddings live in JSONB rather than a vector type so the demo needs no
Postgres extension; cosine similarity is computed in Python (numpy) in
`service.search`.
"""
from datetime import datetime, timezone

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class KnowledgeDocument(Base):
    __tablename__ = "knowledge_documents"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Which agent this document belongs to. Cascade-delete if the agent is
    # removed (though in practice seeded agents are never deleted).
    agent_id: Mapped[int] = mapped_column(
        ForeignKey("agents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    char_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    chunk_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # pending | ready | error
    status: Mapped[str] = mapped_column(
        String(20), default="pending", nullable=False, index=True
    )
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    chunks: Mapped[list["KnowledgeChunk"]] = relationship(
        back_populates="document", cascade="all, delete-orphan"
    )


class KnowledgeChunk(Base):
    __tablename__ = "knowledge_chunks"

    id: Mapped[int] = mapped_column(primary_key=True)
    document_id: Mapped[int] = mapped_column(
        ForeignKey("knowledge_documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # Denormalized from the parent document for fast per-agent retrieval.
    agent_id: Mapped[int] = mapped_column(
        ForeignKey("agents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ordinal: Mapped[int] = mapped_column(Integer, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    # JSONB list of floats (OpenAI text-embedding-3-small → 1536 dims).
    embedding: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    token_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    document: Mapped["KnowledgeDocument"] = relationship(back_populates="chunks")
