from __future__ import annotations

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.utils import as_uuid, teacher_only_response
from app.core.database import get_session
from app.core.middleware import _get_request_id
from app.core.neon_auth import get_current_user
from app.core.response import success_response
from app.services.rubric_service import (
    create_rubric,
    duplicate_rubric,
    get_rubric,
    list_rubrics,
    rubric_last_used_map,
    serialize_rubric,
    soft_delete_rubric,
    update_rubric,
)

router = APIRouter(prefix="/api/rubrics")


class RubricRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: str | None = Field(None, max_length=2000)
    subject: str | None = Field(None, max_length=255)
    format: str = Field(..., pattern="^(marks_based|percentage_based|competency_based)$")
    criteria: list[dict[str, Any]] = Field(..., min_length=1)


@router.post("")
async def create_rubric_api(
    request: Request,
    body: RubricRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    rubric = await create_rubric(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        name=body.name,
        description=body.description,
        subject=body.subject,
        format=body.format,
        criteria=body.criteria,
    )
    return success_response(
        serialize_rubric(rubric), request_id=_get_request_id(request), status_code=201
    )


@router.get("")
async def list_rubrics_api(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
    search: str | None = None,
    subject: str | None = None,
    include_templates: bool = True,
    limit: int = 50,
    offset: int = 0,
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    tenant_id = as_uuid(current_user["tenant_id"])
    teacher_id = as_uuid(current_user["user_id"])
    rubrics, total = await list_rubrics(
        session,
        tenant_id,
        teacher_id,
        search=search,
        subject=subject,
        include_templates=include_templates,
        limit=limit,
        offset=offset,
    )
    last_used = await rubric_last_used_map(
        session,
        tenant_id,
        teacher_id,
        [rubric.id for rubric in rubrics],
    )
    return success_response(
        {
            "items": [
                serialize_rubric(rubric, last_used.get(rubric.id)) for rubric in rubrics
            ],
            "total": total,
        },
        request_id=_get_request_id(request),
    )


@router.get("/{rubric_id}")
async def get_rubric_api(
    request: Request,
    rubric_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    rubric = await get_rubric(session, as_uuid(current_user["tenant_id"]), uuid.UUID(rubric_id))
    return success_response(serialize_rubric(rubric), request_id=_get_request_id(request))


@router.put("/{rubric_id}")
async def update_rubric_api(
    request: Request,
    rubric_id: str,
    body: RubricRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    rubric = await update_rubric(
        session,
        as_uuid(current_user["tenant_id"]),
        uuid.UUID(rubric_id),
        name=body.name,
        description=body.description,
        subject=body.subject,
        format=body.format,
        criteria=body.criteria,
    )
    return success_response(serialize_rubric(rubric), request_id=_get_request_id(request))


@router.post("/{rubric_id}/duplicate")
async def duplicate_rubric_api(
    request: Request,
    rubric_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    rubric = await duplicate_rubric(
        session,
        as_uuid(current_user["tenant_id"]),
        as_uuid(current_user["user_id"]),
        uuid.UUID(rubric_id),
    )
    return success_response(
        serialize_rubric(rubric), request_id=_get_request_id(request), status_code=201
    )


@router.delete("/{rubric_id}")
async def delete_rubric_api(
    request: Request,
    rubric_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := teacher_only_response(request, current_user):
        return forbidden
    rubric = await soft_delete_rubric(
        session, as_uuid(current_user["tenant_id"]), uuid.UUID(rubric_id)
    )
    return success_response(
        {"id": str(rubric.id), "deleted": True}, request_id=_get_request_id(request)
    )
