from __future__ import annotations

import uuid
from datetime import UTC, datetime, time
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.utils import as_uuid, teacher_only_response
from app.core.database import get_session
from app.core.middleware import _get_request_id
from app.core.neon_auth import get_current_user
from app.core.response import error_response, success_response
from app.services.audit_service import list_audit_logs, serialize_audit_log
from app.services.grading_service import (
    approve_grade,
    edit_grade,
    get_session_or_404,
    grading_stats,
    list_history,
    recent_activity,
    reject_grade,
    serialize_session,
    start_review,
    submit_for_grading,
)
from app.services.ocr_review_service import (
    accept_review_item,
    correct_review_item,
    get_ocr_status,
    list_review_items,
    serialize_ocr_item,
)

router = APIRouter(prefix="/api/grading")


class SubmitGradingRequest(BaseModel):
    rubric_id: str
    question: str = Field(..., min_length=1)
    student_answer: str = Field(..., min_length=1)
    student_id: str | None = None


class EditGradeRequest(BaseModel):
    final_feedback: dict[str, Any]


class RejectGradeRequest(BaseModel):
    notes: str | None = Field(None, max_length=2000)


class CorrectOcrRequest(BaseModel):
    correction: str = Field(..., min_length=1, max_length=4000)


def _parse_date_start(value: str | None) -> datetime | None:
    if not value:
        return None
    return datetime.combine(datetime.fromisoformat(value).date(), time.min, tzinfo=UTC)


def _parse_date_end(value: str | None) -> datetime | None:
    if not value:
        return None
    return datetime.combine(datetime.fromisoformat(value).date(), time.max, tzinfo=UTC)


def _pages_to_answer(pages: list[dict[str, Any]]) -> str:
    return "\n\n".join(str(page.get("text") or "").strip() for page in pages).strip()


async def _extract_uploaded_answer(file: UploadFile) -> tuple[str, list[dict[str, Any]]]:
    from app.rag.extraction import extract_document, render_pdf_pages
    from app.rag.vision_ocr import ocr_image_with_confidence, ocr_pdf_pages
    from app.services.storage_service import validate_file

    file_bytes = await file.read()
    mime_type, _file_extension = validate_file(file, file_bytes)
    extracted = extract_document(file_bytes, mime_type)
    pages = extracted["pages"]

    if mime_type in {"image/jpeg", "image/png"}:
        ocr_result = await ocr_image_with_confidence(file_bytes, mime_type=mime_type)
        pages = [
            {
                "page_number": 1,
                "section_title": None,
                "text": ocr_result["text"],
                "ocr_confidence": ocr_result["confidence"],
                "image_url": file.filename or "uploaded image",
            }
        ]
    elif mime_type == "application/pdf" and extracted["is_scanned"]:
        pages = await ocr_pdf_pages(render_pdf_pages(file_bytes))
        for page in pages:
            page["image_url"] = f"{file.filename or 'uploaded PDF'}#page={page.get('page_number')}"

    return _pages_to_answer(pages), pages


async def _queue_grading_ocr_review_items(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    grading_session_id: uuid.UUID,
    pages: list[dict[str, Any]],
) -> None:
    from app.services.ingestion_service import low_confidence_ocr_pages
    from app.services.ocr_review_service import create_review_item

    for page in low_confidence_ocr_pages(pages):
        await create_review_item(
            session,
            tenant_id,
            grading_session_id,
            image_url=str(page.get("image_url") or "uploaded answer"),
            extracted_text=page.get("text"),
            confidence=float(page["ocr_confidence"]),
            commit=False,
        )
    await session.commit()


@router.post("/submit")
async def submit_grading_api(
    request: Request,
    body: SubmitGradingRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    grading_session = await submit_for_grading(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        rubric_id=uuid.UUID(body.rubric_id),
        question=body.question,
        student_answer=body.student_answer,
        student_id=uuid.UUID(body.student_id) if body.student_id else None,
    )
    return success_response(
        serialize_session(grading_session), request_id=_get_request_id(request), status_code=201
    )


@router.post("/submit-upload")
async def submit_grading_upload_api(
    request: Request,
    rubric_id: Annotated[str, Form(...)],
    question: Annotated[str, Form(...)],
    file: Annotated[UploadFile, File(...)],
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
    student_id: Annotated[str | None, Form()] = None,
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    if not question.strip():
        return error_response(
            code="VALIDATION_ERROR",
            message="Question cannot be empty",
            status_code=400,
            request_id=_get_request_id(request),
        )

    try:
        student_answer, pages = await _extract_uploaded_answer(file)
    except Exception as e:
        return error_response(
            code="VALIDATION_ERROR",
            message=str(e),
            status_code=400,
            request_id=_get_request_id(request),
        )

    if not student_answer:
        return error_response(
            code="VALIDATION_ERROR",
            message="Could not extract text from uploaded answer",
            status_code=400,
            request_id=_get_request_id(request),
        )

    tenant_id = as_uuid(current_user["tenant_id"])
    grading_session = await submit_for_grading(
        session,
        tenant_id,
        as_uuid(current_user["user_id"]),
        rubric_id=uuid.UUID(rubric_id),
        question=question,
        student_answer=student_answer,
        student_id=uuid.UUID(student_id) if student_id else None,
    )
    await _queue_grading_ocr_review_items(session, tenant_id, grading_session.id, pages)
    return success_response(
        serialize_session(grading_session), request_id=_get_request_id(request), status_code=201
    )


@router.get("/history")
async def history_api(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
    status: str | None = None,
    rubric_id: str | None = None,
    subject: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    limit: int = 50,
    offset: int = 0,
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    sessions, total = await list_history(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        status=status,
        rubric_id=uuid.UUID(rubric_id) if rubric_id else None,
        subject=subject,
        date_from=_parse_date_start(date_from),
        date_to=_parse_date_end(date_to),
        limit=limit,
        offset=offset,
    )
    return success_response(
        {"items": [serialize_session(item) for item in sessions], "total": total},
        request_id=_get_request_id(request),
    )


@router.get("/stats")
async def stats_api(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    stats = await grading_stats(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
    )
    return success_response(stats, request_id=_get_request_id(request))


@router.get("/activity")
async def activity_api(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    activity = await recent_activity(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
    )
    return success_response({"items": activity}, request_id=_get_request_id(request))


@router.get("/{grading_session_id}")
async def get_grading_api(
    request: Request,
    grading_session_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    grading_session = await get_session_or_404(
        session,
        as_uuid(current_user["tenant_id"]),
        uuid.UUID(grading_session_id),
    )
    return success_response(serialize_session(grading_session), request_id=_get_request_id(request))


@router.patch("/{grading_session_id}/start-review")
async def start_review_api(
    request: Request,
    grading_session_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    grading_session = await start_review(
        session, as_uuid(current_user["tenant_id"]), uuid.UUID(grading_session_id)
    )
    return success_response(serialize_session(grading_session), request_id=_get_request_id(request))


@router.patch("/{grading_session_id}/approve")
async def approve_api(
    request: Request,
    grading_session_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    grading_session = await approve_grade(
        session, as_uuid(current_user["tenant_id"]), uuid.UUID(grading_session_id)
    )
    return success_response(serialize_session(grading_session), request_id=_get_request_id(request))


@router.patch("/{grading_session_id}/edit")
async def edit_api(
    request: Request,
    grading_session_id: str,
    body: EditGradeRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    grading_session = await edit_grade(
        session,
        as_uuid(current_user["tenant_id"]),
        uuid.UUID(grading_session_id),
        body.final_feedback,
    )
    return success_response(serialize_session(grading_session), request_id=_get_request_id(request))


@router.patch("/{grading_session_id}/reject")
async def reject_api(
    request: Request,
    grading_session_id: str,
    body: RejectGradeRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    grading_session = await reject_grade(
        session, as_uuid(current_user["tenant_id"]), uuid.UUID(grading_session_id), body.notes
    )
    return success_response(serialize_session(grading_session), request_id=_get_request_id(request))


@router.get("/{grading_session_id}/audit")
async def audit_api(
    request: Request,
    grading_session_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    logs = await list_audit_logs(
        session, as_uuid(current_user["tenant_id"]), uuid.UUID(grading_session_id)
    )
    return success_response(
        {"items": [serialize_audit_log(log) for log in logs]}, request_id=_get_request_id(request)
    )


@router.get("/{grading_session_id}/ocr-review")
async def ocr_review_api(
    request: Request,
    grading_session_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    items = await list_review_items(
        session, as_uuid(current_user["tenant_id"]), uuid.UUID(grading_session_id)
    )
    return success_response(
        {"items": [serialize_ocr_item(item) for item in items]}, request_id=_get_request_id(request)
    )


@router.get("/{grading_session_id}/ocr-status")
async def ocr_status_api(
    request: Request,
    grading_session_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    status = await get_ocr_status(
        session, as_uuid(current_user["tenant_id"]), uuid.UUID(grading_session_id)
    )
    return success_response(status, request_id=_get_request_id(request))


@router.patch("/ocr-review/{item_id}/accept")
async def accept_ocr_api(
    request: Request,
    item_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    item = await accept_review_item(session, as_uuid(current_user["tenant_id"]), uuid.UUID(item_id))
    return success_response(serialize_ocr_item(item), request_id=_get_request_id(request))


@router.patch("/ocr-review/{item_id}/correct")
async def correct_ocr_api(
    request: Request,
    item_id: str,
    body: CorrectOcrRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    item = await correct_review_item(
        session, as_uuid(current_user["tenant_id"]), uuid.UUID(item_id), body.correction
    )
    return success_response(serialize_ocr_item(item), request_id=_get_request_id(request))
