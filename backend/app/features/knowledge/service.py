"""Business logic for the knowledge / RAG feature.

Pipeline:
  extract_text  →  chunk_text  →  embed_texts  →  persist

`search` embeds the caller's question and returns the top-k chunks by cosine
similarity (numpy). Embeddings are stored as JSONB, so retrieval loads each
chunk's vector into memory and ranks in Python — fine for demo-scale
(hundreds to low-thousands of chunks per agent).
"""
from __future__ import annotations

import math
from dataclasses import dataclass

from openai import OpenAI
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Config
from app.features.knowledge.models import KnowledgeChunk, KnowledgeDocument
from app.features.knowledge.schemas import SearchResultChunk

# ── Embedding config ────────────────────────────────────────────────────────
# text-embedding-3-small: cheap, fast, 1536 dims. Good enough for demo RAG.
_EMBEDDING_MODEL = "text-embedding-3-small"
_EMBEDDING_DIM = 1536
# OpenAI accepts up to 2048 input strings per request; we batch conservatively.
_EMBED_BATCH = 64

# Chunking params. Target ~800 chars with 120-char overlap keeps most passages
# coherent without overflowing the function-call response sent back to the LLM.
_CHUNK_TARGET = 800
_CHUNK_OVERLAP = 120

# Top-k chunks to return per query. More context helps accuracy but grows the
# FunctionCallResponse; 4 is a reasonable default for a voice agent.
_DEFAULT_K = 4


# ── Lazy OpenAI client (created once, reused) ───────────────────────────────
_client: OpenAI | None = None


def _embed_client() -> OpenAI:
    global _client
    if _client is None:
        _client = OpenAI(api_key=Config.OPENAI_API_KEY)
    return _client


# ── Text extraction ─────────────────────────────────────────────────────────


def extract_text(filename: str, content: bytes) -> str:
    """Extract plain text from an uploaded file based on its extension.

    Supports `.txt`/`.md` (decoded utf-8, errors replaced) and `.pdf`
    (via pypdf). Any other extension raises ValueError.
    """
    name = filename.lower()
    if name.endswith(".pdf"):
        # Imported lazily so the demo still runs if pypdf isn't installed
        # for the txt/md-only path.
        from pypdf import PdfReader

        reader = PdfReader(content)
        parts: list[str] = []
        for page in reader.pages:
            try:
                parts.append(page.extract_text() or "")
            except Exception:
                # Skip pages that fail to parse rather than aborting the doc.
                continue
        return "\n".join(parts).strip()
    if name.endswith(".txt") or name.endswith(".md"):
        return content.decode("utf-8", errors="replace").strip()
    raise ValueError(
        f"Unsupported file type: {filename}. Only .txt, .md, and .pdf are allowed."
    )


# ── Chunking ────────────────────────────────────────────────────────────────


def chunk_text(text: str, *, target: int = _CHUNK_TARGET, overlap: int = _CHUNK_OVERLAP) -> list[str]:
    """Split `text` into ~`target`-char chunks with `overlap` between adjacent
    chunks.

    Splits on paragraph/line boundaries when possible so chunks don't cut
    sentences mid-word. Falls back to hard char slicing for long blocks with
    no newlines.
    """
    if not text:
        return []

    # First break on paragraphs, then greedily pack lines up to `target`.
    chunks: list[str] = []
    buf = ""

    def _flush() -> None:
        nonlocal buf
        if buf.strip():
            chunks.append(buf.strip())
        buf = ""

    for line in text.splitlines():
        # A line longer than `target` (e.g. minified text) gets hard-split.
        if len(line) > target:
            _flush()
            start = 0
            while start < len(line):
                end = min(start + target, len(line))
                chunks.append(line[start:end].strip())
                start += target - overlap
        elif len(buf) + len(line) + 1 > target:
            _flush()
            buf = line
        else:
            buf = f"{buf}\n{line}" if buf else line
    _flush()

    return [c for c in chunks if c]


# ── Embedding ───────────────────────────────────────────────────────────────


def embed_texts(texts: list[str]) -> list[list[float]]:
    """Embed a batch of strings with OpenAI's embedding model.

    Returns one vector per input, in order. Empty input → empty output.
    """
    if not texts:
        return []
    client = _embed_client()
    out: list[list[float]] = []
    for i in range(0, len(texts), _EMBED_BATCH):
        batch = texts[i : i + _EMBED_BATCH]
        resp = client.embeddings.create(model=_EMBEDDING_MODEL, input=batch)
        # OpenAI returns data in input order; sort by index defensively.
        data = sorted(resp.data, key=lambda d: d.index)
        out.extend(d.embedding for d in data)
    return out


# ── Persistence ─────────────────────────────────────────────────────────────


async def ingest_document(
    session: AsyncSession,
    *,
    agent_id: int,
    filename: str,
    content: bytes,
    mime_type: str | None,
) -> KnowledgeDocument:
    """Extract, chunk, embed, and persist one uploaded document.

    Sets `status="ready"` on success or `status="error"` (with a message) on
    failure, but always commits a row so the caller can report what happened.
    Commits are left to the caller for the list/delete endpoints but this
    path commits internally so a partial ingest doesn't leak rows on the
    next request — mirroring how the booking handlers commit their writes.
    """
    doc = KnowledgeDocument(
        agent_id=agent_id,
        filename=filename,
        mime_type=mime_type,
        status="pending",
    )
    session.add(doc)
    await session.flush()  # populate doc.id

    try:
        text = extract_text(filename, content)
        chunks = chunk_text(text)
        if not chunks:
            raise ValueError("No extractable text found in the document.")

        embeddings = embed_texts(chunks)

        for ordinal, (chunk_text_, vector) in enumerate(zip(chunks, embeddings)):
            session.add(
                KnowledgeChunk(
                    document_id=doc.id,
                    agent_id=agent_id,
                    ordinal=ordinal,
                    text=chunk_text_,
                    embedding=vector,
                    token_count=_approx_tokens(chunk_text_),
                )
            )

        doc.char_count = len(text)
        doc.chunk_count = len(chunks)
        doc.status = "ready"
        doc.error = None
    except Exception as e:  # noqa: BLE001 — surface any failure to the UI.
        doc.status = "error"
        doc.error = str(e)
        doc.chunk_count = 0
        doc.char_count = 0
        print(f"knowledge.ingest_document failed for {filename!r}: {e}")

    await session.commit()
    await session.refresh(doc)
    return doc


async def delete_document(session: AsyncSession, *, agent_id: int, doc_id: int) -> bool:
    """Delete a document and (via cascade) its chunks. Returns True if deleted."""
    doc = await session.get(KnowledgeDocument, doc_id)
    if doc is None or doc.agent_id != agent_id:
        return False
    await session.delete(doc)
    await session.commit()
    return True


async def list_documents(session: AsyncSession, *, agent_id: int) -> list[KnowledgeDocument]:
    stmt = (
        select(KnowledgeDocument)
        .where(KnowledgeDocument.agent_id == agent_id)
        .order_by(KnowledgeDocument.created_at.desc())
    )
    return list((await session.execute(stmt)).scalars().all())


# ── Retrieval ───────────────────────────────────────────────────────────────


@dataclass
class _Hit:
    text: str
    filename: str
    score: float


async def search(
    session: AsyncSession, *, agent_id: int, query: str, k: int = _DEFAULT_K
) -> list[SearchResultChunk]:
    """Embed `query` and return the top-`k` chunks for `agent_id` by cosine
    similarity.

    Loads all of the agent's chunk embeddings into memory and ranks with numpy.
    Returns an empty list if the agent has no ready chunks or the query is empty.
    """
    query = (query or "").strip()
    if not query:
        return []

    stmt = (
        select(KnowledgeChunk.text, KnowledgeChunk.embedding, KnowledgeDocument.filename)
        .join(KnowledgeDocument, KnowledgeDocument.id == KnowledgeChunk.document_id)
        .where(KnowledgeChunk.agent_id == agent_id)
    )
    rows = (await session.execute(stmt)).all()
    if not rows:
        return []

    query_vec = embed_texts([query])[0]

    # numpy cosine over the full per-agent chunk set.
    import numpy as np

    texts = [r[0] for r in rows]
    mat = np.array([r[1] for r in rows], dtype=np.float32)
    names = [r[2] for r in rows]
    q = np.array(query_vec, dtype=np.float32)

    q_norm = np.linalg.norm(q)
    if q_norm == 0:
        return []
    mat_norms = np.linalg.norm(mat, axis=1)
    denom = mat_norms * q_norm
    # Avoid divide-by-zero for any zero-vector chunk.
    denom[denom == 0] = 1e-12
    sims = (mat @ q) / denom

    k = min(k, len(texts))
    # Indices of the top-k scores (descending).
    top_idx = np.argsort(sims)[::-1][:k]

    return [
        SearchResultChunk(
            text=texts[i],
            document=names[i],
            score=float(sims[i]) if math.isfinite(float(sims[i])) else 0.0,
        )
        for i in top_idx
    ]


# ── Helpers ─────────────────────────────────────────────────────────────────


def _approx_tokens(text: str) -> int:
    """Rough token estimate (~4 chars/token for English)."""
    return max(1, len(text) // 4)
