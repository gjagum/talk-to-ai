"""Public endpoints for uploading / listing / deleting reference documents.

Mounted under `/api` so the demo Booking page can manage the receptionist's
knowledge base without auth, mirroring the public persona endpoints
(`public_router.py`). `{name}` is restricted to an allowlist (receptionist
to start) so this surface can't touch arbitrary agents.
"""
from typing import List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.features.agent_management import service as am_service
from app.features.knowledge import service as knowledge_service
from app.features.knowledge.schemas import DocumentList, DocumentOut

router = APIRouter()

# Only agents on the public demo surface may have documents managed here.
_PUBLIC_DOCUMENT_AGENTS = frozenset({"receptionist"})

# Conservative upload guard for a demo.
_MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MiB per file


def _check_name(name: str) -> None:
    if name not in _PUBLIC_DOCUMENT_AGENTS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown agent")


async def _resolve_agent_id(session: AsyncSession, name: str) -> int:
    agent = await am_service.get_agent_by_name(session, name)
    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent not seeded yet; cannot upload documents.",
        )
    return agent.id


@router.get("/agents/{name}/documents", response_model=DocumentList)
async def list_documents(name: str, session: AsyncSession = Depends(get_db)):
    """List the reference documents attached to `name`."""
    _check_name(name)
    agent_id = await _resolve_agent_id(session, name)
    docs = await knowledge_service.list_documents(session, agent_id=agent_id)
    return DocumentList(
        agent_name=name,
        documents=[DocumentOut.model_validate(d, from_attributes=True) for d in docs],
    )


@router.post("/agents/{name}/documents", response_model=DocumentList)
async def upload_documents(
    name: str,
    files: List[UploadFile] = ...,  # noqa: B008 — FastAPI collects multipart files.
    session: AsyncSession = Depends(get_db),
):
    """Upload one or more reference documents (.txt/.md/.pdf).

    Each file is extracted, chunked, embedded, and persisted synchronously.
    Returns the full document list for the agent (including any that failed;
    those carry `status="error"` and an `error` message).
    """
    _check_name(name)
    agent_id = await _resolve_agent_id(session, name)

    if not files:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No files uploaded.")

    for upload in files:
        content = await upload.read()
        if len(content) > _MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"{upload.filename} exceeds the {_MAX_UPLOAD_BYTES // (1024 * 1024)} MiB limit.",
            )
        # `session` is shared, but ingest_document commits internally; that's
        # fine — each call leaves the session clean for the next.
        await knowledge_service.ingest_document(
            session,
            agent_id=agent_id,
            filename=upload.filename or "uploaded.txt",
            content=content,
            mime_type=upload.content_type,
        )

    docs = await knowledge_service.list_documents(session, agent_id=agent_id)
    return DocumentList(
        agent_name=name,
        documents=[DocumentOut.model_validate(d, from_attributes=True) for d in docs],
    )


@router.delete("/agents/{name}/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    name: str, doc_id: int, session: AsyncSession = Depends(get_db)
):
    """Delete a reference document and its chunks."""
    _check_name(name)
    agent_id = await _resolve_agent_id(session, name)
    deleted = await knowledge_service.delete_document(session, agent_id=agent_id, doc_id=doc_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return None
