from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.utils import as_uuid
from app.core.database import get_session
from app.core.middleware import _get_request_id
from app.core.neon_auth import get_current_user
from app.core.response import error_response, success_response
from app.services.content_service import (
    get_student_material,
    list_student_materials,
    serialize_content,
)
from app.services.feedback_service import (
    get_feedback_stats,
    get_student_feedback,
    list_student_feedback,
    serialize_student_feedback,
)
from app.services.pdf_service import render_pdf_bytes

router = APIRouter(prefix="/api/student")


def _student_only_response(request: Request, current_user: dict):
    if current_user.get("role") == "student":
        return None
    return error_response(
        code="FORBIDDEN",
        message="Only students can access this resource",
        status_code=403,
        request_id=_get_request_id(request),
    )


@router.get("/materials")
async def list_materials_api(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
    limit: int = 50,
    offset: int = 0,
):
    if forbidden := _student_only_response(request, current_user):
        return forbidden
    items = await list_student_materials(
        session,
        as_uuid(current_user["tenant_id"]),
        limit=limit,
        offset=offset,
    )
    return success_response(
        {"items": [serialize_content(item) for item in items]},
        request_id=_get_request_id(request),
    )


@router.get("/materials/{token}")
async def get_material_api(
    request: Request,
    token: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := _student_only_response(request, current_user):
        return forbidden
    item = await get_student_material(session, as_uuid(current_user["tenant_id"]), token)
    return success_response(serialize_content(item), request_id=_get_request_id(request))


@router.post("/materials/{token}/export-pdf")
async def export_material_pdf_api(
    request: Request,
    token: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := _student_only_response(request, current_user):
        return forbidden
    item = await get_student_material(session, as_uuid(current_user["tenant_id"]), token)
    pdf = render_pdf_bytes(item.content, include_answer_key=False)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="chalk-ai-material.pdf"'},
    )


@router.get("/feedback")
async def list_feedback_api(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
    limit: int = 50,
    offset: int = 0,
):
    if forbidden := _student_only_response(request, current_user):
        return forbidden
    items = await list_student_feedback(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        limit=limit,
        offset=offset,
    )
    return success_response(
        {"items": [serialize_student_feedback(item) for item in items]},
        request_id=_get_request_id(request),
    )


@router.get("/feedback/{feedback_id}")
async def get_feedback_api(
    request: Request,
    feedback_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := _student_only_response(request, current_user):
        return forbidden
    item = await get_student_feedback(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        as_uuid(feedback_id),
    )
    return success_response(
        serialize_student_feedback(item),
        request_id=_get_request_id(request),
    )


@router.get("/feedback/{feedback_id}/stats")
async def feedback_stats_api(
    request: Request,
    feedback_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := _student_only_response(request, current_user):
        return forbidden
    stats = await get_feedback_stats(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        as_uuid(feedback_id),
    )
    return success_response(stats, request_id=_get_request_id(request))


@router.get("/dashboard")
async def dashboard_api(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := _student_only_response(request, current_user):
        return forbidden
    tenant_id = as_uuid(current_user["tenant_id"])
    student_id = as_uuid(current_user["user_id"])
    feedback_items = await list_student_feedback(
        session, tenant_id, student_id, limit=3
    )
    material_items = await list_student_materials(
        session, tenant_id, limit=3
    )
    return success_response(
        {
            "recent_feedback": [serialize_student_feedback(f) for f in feedback_items],
            "recommended_materials": [serialize_content(m) for m in material_items],
            "feedback_count": len(feedback_items),
            "materials_count": len(material_items),
        },
        request_id=_get_request_id(request),
    )
