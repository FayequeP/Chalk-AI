from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, File, Request, UploadFile
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.middleware import _get_request_id
from app.core.neon_auth import get_current_user
from app.core.response import error_response, success_response
from app.services.document_service import (
    get_document,
    get_document_stats,
    list_documents,
    update_document_metadata,
)

router = APIRouter(prefix="/api/documents")


class UploadResponse(BaseModel):
    id: str
    filename: str
    mime_type: str
    size_bytes: int
    extraction_status: str
    duplicate_warning: bool = False
    duplicate_id: str | None = None
    duplicate_filename: str | None = None


class DocumentMetadataUpdate(BaseModel):
    board: str | None = None
    subject: str | None = None
    grade: str | None = None
    chapter: str | None = None


class DocumentListResponse(BaseModel):
    id: str
    filename: str
    mime_type: str
    size_bytes: int
    extraction_status: str
    board: str | None
    subject: str | None
    grade: str | None
    chapter: str | None
    chunk_count: int
    page_count: int
    created_at: str


class DocumentDetailResponse(DocumentListResponse):
    content_hash: str
    storage_path: str


def _teacher_only_response(request: Request, current_user: dict):
    if current_user.get("role") != "teacher":
        return error_response(
            code="FORBIDDEN",
            message="Only teachers can access documents",
            status_code=403,
            request_id=_get_request_id(request),
        )


def _as_uuid(value) -> uuid.UUID:
    if isinstance(value, uuid.UUID):
        return value
    return uuid.UUID(str(value))


@router.post("/upload")
async def upload_document(
    request: Request,
    background_tasks: BackgroundTasks,
    file: Annotated[UploadFile, File(...)],
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
    force: bool = False,
):
    from app.services.document_service import check_duplicate
    from app.services.storage_service import compute_sha256, validate_file

    if current_user.get("role") != "teacher":
        return error_response(
            code="FORBIDDEN",
            message="Only teachers can upload documents",
            status_code=403,
            request_id=_get_request_id(request),
        )

    if not file.filename:
        return error_response(
            code="VALIDATION_ERROR",
            message="Filename is required",
            status_code=400,
            request_id=_get_request_id(request),
        )

    try:
        file_bytes = await file.read()
        content_hash = compute_sha256(file_bytes)
        mime_type, file_extension = validate_file(file, file_bytes)
    except Exception as e:
        return error_response(
            code="VALIDATION_ERROR",
            message=str(e),
            status_code=400,
            request_id=_get_request_id(request),
        )

    tenant_id = _as_uuid(current_user["tenant_id"])
    teacher_id = _as_uuid(current_user["user_id"])

    # Duplicate check before upload (skip if force=true)
    if not force:
        duplicate = await check_duplicate(session, tenant_id, content_hash)
        if duplicate:
            return success_response(
                {
                    "id": str(duplicate.id),
                    "filename": duplicate.filename,
                    "mime_type": duplicate.mime_type,
                    "size_bytes": duplicate.file_size_bytes,
                    "extraction_status": duplicate.extraction_status,
                    "duplicate_warning": True,
                    "duplicate_id": str(duplicate.id),
                    "duplicate_filename": duplicate.filename,
                },
                request_id=_get_request_id(request),
                status_code=200,
            )

    try:
        from app.services.document_service import create_document
        from app.services.ingestion_service import start_ingestion

        doc = await create_document(
            session=session,
            tenant_id=tenant_id,
            teacher_id=teacher_id,
            filename=file.filename,
            file_bytes=file_bytes,
            mime_type=mime_type,
            file_extension=file_extension,
            content_hash=content_hash,
            allow_duplicate=force,
        )
    except Exception as e:
        return error_response(
            code="INTERNAL_ERROR",
            message=f"Failed to process upload: {e}",
            status_code=500,
            request_id=_get_request_id(request),
        )

    # Start async extraction in background
    start_ingestion(str(doc.id), str(tenant_id), background_tasks=background_tasks)

    return success_response(
        {
            "id": str(doc.id),
            "filename": doc.filename,
            "mime_type": doc.mime_type,
            "size_bytes": doc.file_size_bytes,
            "extraction_status": doc.extraction_status,
            "duplicate_warning": False,
            "duplicate_id": None,
            "duplicate_filename": None,
        },
        request_id=_get_request_id(request),
        status_code=201,
    )


@router.get("")
async def get_documents(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
    search: str | None = None,
    board: str | None = None,
    subject: str | None = None,
    grade: str | None = None,
    chapter: str | None = None,
    uploaded_after: str | None = None,
    status: str | None = None,
    limit: int = 50,
    offset: int = 0,
):
    if forbidden := _teacher_only_response(request, current_user):
        return forbidden

    tenant_id = _as_uuid(current_user["tenant_id"])
    teacher_id = _as_uuid(current_user["user_id"])

    docs, total = await list_documents(
        session,
        tenant_id,
        teacher_id=teacher_id,
        search=search,
        board=board,
        subject=subject,
        grade=grade,
        chapter=chapter,
        status=status,
        uploaded_after=uploaded_after,
        limit=limit,
        offset=offset,
    )

    data = [
        {
            "id": str(d.id),
            "filename": d.filename,
            "mime_type": d.mime_type,
            "size_bytes": d.file_size_bytes,
            "extraction_status": d.extraction_status,
            "board": d.board,
            "subject": d.subject,
            "grade": d.grade,
            "chapter": d.chapter,
            "chunk_count": d.chunk_count,
            "page_count": d.chunk_count,
            "created_at": d.created_at.isoformat(),
        }
        for d in docs
    ]

    return success_response(
        {"items": data, "total": total},
        request_id=_get_request_id(request),
    )


@router.get("/stats")
async def document_stats(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := _teacher_only_response(request, current_user):
        return forbidden

    tenant_id = _as_uuid(current_user["tenant_id"])
    teacher_id = _as_uuid(current_user["user_id"])

    stats = await get_document_stats(session, tenant_id, teacher_id)

    recent = [
        {
            "id": str(d.id),
            "filename": d.filename,
            "mime_type": d.mime_type,
            "chunk_count": d.chunk_count,
            "board": d.board,
            "subject": d.subject,
            "grade": d.grade,
            "chapter": d.chapter,
            "page_count": d.chunk_count,
        }
        for d in stats["recent"]
    ]

    return success_response(
        {"total": stats["total"], "recent": recent},
        request_id=_get_request_id(request),
    )


@router.get("/{document_id}")
async def get_document_detail(
    request: Request,
    document_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := _teacher_only_response(request, current_user):
        return forbidden

    tenant_id = _as_uuid(current_user["tenant_id"])
    doc = await get_document(session, tenant_id, uuid.UUID(document_id))

    result = {
        "id": str(doc.id),
        "filename": doc.filename,
        "mime_type": doc.mime_type,
        "size_bytes": doc.file_size_bytes,
        "extraction_status": doc.extraction_status,
        "board": doc.board,
        "subject": doc.subject,
        "grade": doc.grade,
        "chapter": doc.chapter,
        "chunk_count": doc.chunk_count,
        "page_count": doc.chunk_count,
        "created_at": doc.created_at.isoformat(),
        "content_hash": doc.content_hash,
        "storage_path": doc.storage_path,
    }

    if doc.chunks:
        result["chunks"] = [
            {
                "id": str(c.id),
                "page_number": c.page_number,
                "section_title": c.section_title,
                "text": c.text,
                "chunk_index": c.chunk_index,
            }
            for c in doc.chunks
        ]

    return success_response(result, request_id=_get_request_id(request))


@router.put("/{document_id}/metadata")
async def update_metadata(
    request: Request,
    document_id: str,
    body: DocumentMetadataUpdate,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if current_user.get("role") != "teacher":
        return error_response(
            code="FORBIDDEN",
            message="Only teachers can update documents",
            status_code=403,
            request_id=_get_request_id(request),
        )

    tenant_id = _as_uuid(current_user["tenant_id"])
    doc = await update_document_metadata(
        session,
        tenant_id,
        uuid.UUID(document_id),
        board=body.board,
        subject=body.subject,
        grade=body.grade,
        chapter=body.chapter,
    )

    return success_response(
        {
            "id": str(doc.id),
            "filename": doc.filename,
            "board": doc.board,
            "subject": doc.subject,
            "grade": doc.grade,
            "chapter": doc.chapter,
        },
        request_id=_get_request_id(request),
    )


@router.post("/{document_id}/retry-extraction")
async def retry_extraction(
    request: Request,
    document_id: str,
    background_tasks: BackgroundTasks,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := _teacher_only_response(request, current_user):
        return forbidden

    tenant_id = _as_uuid(current_user["tenant_id"])
    doc = await get_document(session, tenant_id, uuid.UUID(document_id))

    doc.extraction_status = "pending"
    doc.extraction_error = None
    await session.commit()

    from app.services.ingestion_service import start_ingestion

    start_ingestion(str(doc.id), str(tenant_id), background_tasks=background_tasks)

    return success_response(
        {"id": str(doc.id), "extraction_status": doc.extraction_status},
        request_id=_get_request_id(request),
    )
