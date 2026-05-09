from __future__ import annotations

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.utils import as_uuid, teacher_only_response
from app.core.database import get_session
from app.core.middleware import _get_request_id
from app.core.neon_auth import get_current_user
from app.core.response import success_response
from app.services.content_generation_service import generate_content
from app.services.content_service import (
    get_teacher_content,
    list_teacher_content,
    save_content,
    serialize_content,
    share_content,
)
from app.services.pdf_service import render_pdf_bytes

router = APIRouter(prefix="/api/content")


class GenerateContentRequest(BaseModel):
    content_type: str = Field(..., pattern="^(mcq|short_answer|long_answer|summary)$")
    source_docs: list[uuid.UUID] = Field(..., min_length=1)
    count: int = 5
    difficulty: str = Field(..., pattern="^(Easy|Medium|Hard)$")


class SaveContentRequest(BaseModel):
    content_type: str = Field(..., pattern="^(quiz|summary|questions)$")
    content: dict[str, Any]


class ExportPdfRequest(BaseModel):
    content: dict[str, Any]
    include_answer_key: bool = True


@router.post("/generate")
async def generate_content_api(
    request: Request,
    body: GenerateContentRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    content = await generate_content(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        content_type=body.content_type,
        source_document_ids=body.source_docs,
        count=body.count,
        difficulty=body.difficulty,
    )
    return success_response(content, request_id=_get_request_id(request))


@router.get("")
async def list_content_api(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
    limit: int = 50,
    offset: int = 0,
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    items = await list_teacher_content(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        limit=limit,
        offset=offset,
    )
    return success_response(
        {"items": [serialize_content(item) for item in items]},
        request_id=_get_request_id(request),
    )


@router.post("/save")
async def save_content_api(
    request: Request,
    body: SaveContentRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    item = await save_content(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        content_type=body.content_type,
        content=body.content,
    )
    return success_response(
        serialize_content(item),
        request_id=_get_request_id(request),
        status_code=201,
    )


@router.post("/export-pdf")
async def export_pdf_api(
    request: Request,
    body: ExportPdfRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    pdf = render_pdf_bytes(body.content, include_answer_key=body.include_answer_key)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="chalk-ai-content.pdf"'},
    )


@router.get("/{content_id}")
async def get_content_api(
    request: Request,
    content_id: uuid.UUID,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    item = await get_teacher_content(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        content_id,
    )
    return success_response(serialize_content(item), request_id=_get_request_id(request))


@router.post("/{content_id}/share")
async def share_content_api(
    request: Request,
    content_id: uuid.UUID,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    previous_item = await get_teacher_content(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        content_id,
    )
    previous_token = previous_item.share_token
    item = await share_content(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        content_id,
    )
    data = serialize_content(item)
    data["share_url"] = f"/materials?token={item.share_token}"
    data["regenerated"] = bool(previous_token and previous_token != item.share_token)
    return success_response(data, request_id=_get_request_id(request))
