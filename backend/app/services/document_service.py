from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, time

from sqlalchemy import exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException, ValidationException
from app.models.document import Document, DocumentChunk
from app.services.storage_service import (
    build_storage_path,
    compute_sha256,
    write_file_to_disk,
)


async def check_duplicate(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    content_hash: str,
) -> Document | None:
    result = await session.execute(
        select(Document).where(
            Document.tenant_id == tenant_id,
            Document.content_hash == content_hash,
        )
    )
    return result.scalar_one_or_none()


async def create_document(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    filename: str,
    file_bytes: bytes,
    mime_type: str,
    file_extension: str,
    content_hash: str | None = None,
    allow_duplicate: bool = False,
) -> Document:
    if content_hash is None:
        content_hash = compute_sha256(file_bytes)

    if not allow_duplicate:
        duplicate = await check_duplicate(session, tenant_id, content_hash)
        if duplicate is not None:
            raise ValidationException(
                "Duplicate document detected",
                details={
                    "duplicate_id": str(duplicate.id),
                    "duplicate_filename": duplicate.filename,
                },
            )

    document = Document(
        tenant_id=tenant_id,
        teacher_id=teacher_id,
        filename=filename,
        content_hash=content_hash,
        file_size_bytes=len(file_bytes),
        mime_type=mime_type,
        storage_path="",  # filled after upload
    )
    session.add(document)
    await session.flush()

    storage_path = build_storage_path(tenant_id, document.id, file_extension)
    await write_file_to_disk(file_bytes, storage_path)

    document.storage_path = storage_path
    await session.commit()
    await session.refresh(document)
    return document


async def get_document(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    document_id: uuid.UUID,
) -> Document:
    result = await session.execute(
        select(Document).where(
            Document.id == document_id,
            Document.tenant_id == tenant_id,
        )
    )
    doc = result.scalar_one_or_none()
    if doc is None:
        raise NotFoundException("Document not found")
    return doc


async def list_documents(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID | None = None,
    search: str | None = None,
    board: str | None = None,
    subject: str | None = None,
    grade: str | None = None,
    chapter: str | None = None,
    status: str | None = None,
    uploaded_after: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Document], int]:
    query = select(Document).where(Document.tenant_id == tenant_id)
    if teacher_id:
        query = query.where(Document.teacher_id == teacher_id)
    if status:
        query = query.where(Document.extraction_status == status)
    if board:
        query = query.where(Document.board == board)
    if subject:
        query = query.where(Document.subject == subject)
    if grade:
        query = query.where(Document.grade == grade)
    if chapter:
        query = query.where(Document.chapter == chapter)
    if uploaded_after:
        try:
            since = datetime.combine(
                date.fromisoformat(uploaded_after),
                time.min,
                tzinfo=UTC,
            )
        except ValueError as exc:
            raise ValidationException(
                "Invalid uploaded_after date",
                details={"uploaded_after": uploaded_after},
            ) from exc
        query = query.where(Document.created_at >= since)
    if search:
        chunk_match = exists(
            select(1).where(
                DocumentChunk.document_id == Document.id,
                DocumentChunk.tenant_id == tenant_id,
                DocumentChunk.text.ilike(f"%{search}%"),
            )
        )
        query = query.where(
            or_(
                Document.filename.ilike(f"%{search}%"),
                chunk_match,
            )
        )

    count_result = await session.execute(
        select(func.count()).select_from(query.subquery())
    )
    total = count_result.scalar() or 0

    result = await session.execute(
        query.order_by(Document.created_at.desc()).limit(limit).offset(offset)
    )
    return list(result.scalars().all()), total


async def update_document_metadata(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    document_id: uuid.UUID,
    board: str | None,
    subject: str | None,
    grade: str | None,
    chapter: str | None,
) -> Document:
    doc = await get_document(session, tenant_id, document_id)
    if board is not None:
        doc.board = board or None
    if subject is not None:
        doc.subject = subject or None
    if grade is not None:
        doc.grade = grade or None
    if chapter is not None:
        doc.chapter = chapter or None
    await session.commit()
    await session.refresh(doc)
    return doc


async def get_document_stats(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
) -> dict:
    total_result = await session.execute(
        select(func.count()).where(
            Document.tenant_id == tenant_id,
            Document.teacher_id == teacher_id,
        )
    )
    total = total_result.scalar() or 0

    recent_result = await session.execute(
        select(Document)
        .where(Document.tenant_id == tenant_id, Document.teacher_id == teacher_id)
        .order_by(Document.created_at.desc())
        .limit(3)
    )
    recent = list(recent_result.scalars().all())

    return {
        "total": total,
        "recent": recent,
    }
