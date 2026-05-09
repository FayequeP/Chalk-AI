from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.middleware import _get_request_id
from app.core.neon_auth import get_current_user
from app.core.response import error_response, success_response
from app.services.class_service import create_invite, get_roster, join_by_token, list_invites

router = APIRouter(prefix="/api/classes")


@router.post("/invites")
async def post_invite(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if current_user["role"] != "teacher":
        return error_response(
            code="FORBIDDEN",
            message="Only teachers can create invites",
            status_code=403,
            request_id=_get_request_id(request),
        )
    invite, raw_token = await create_invite(
        session, current_user["user_id"], current_user["tenant_id"]
    )
    return success_response(
        {
            "id": str(invite.id),
            "token": raw_token,
            "expires_at": invite.expires_at.isoformat(),
            "created_at": invite.created_at.isoformat(),
        },
        request_id=_get_request_id(request),
    )


@router.get("/invites")
async def get_invites(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if current_user["role"] != "teacher":
        return error_response(
            code="FORBIDDEN",
            message="Only teachers can list invites",
            status_code=403,
            request_id=_get_request_id(request),
        )
    invites = await list_invites(session, current_user["user_id"], current_user["tenant_id"])
    return success_response(
        [
            {
                "id": str(i.id),
                "expires_at": i.expires_at.isoformat(),
                "created_at": i.created_at.isoformat(),
                "revoked_at": i.revoked_at.isoformat() if i.revoked_at else None,
            }
            for i in invites
        ],
        request_id=_get_request_id(request),
    )


@router.post("/join/{token}")
async def post_join(
    token: str,
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if current_user["role"] != "student":
        return error_response(
            code="FORBIDDEN",
            message="Only students can join classes",
            status_code=403,
            request_id=_get_request_id(request),
        )
    enrollment = await join_by_token(
        session, token, current_user["user_id"], current_user["tenant_id"]
    )
    return success_response(
        {
            "id": str(enrollment.id),
            "teacher_id": str(enrollment.teacher_id),
            "student_id": str(enrollment.student_id),
            "created_at": enrollment.created_at.isoformat(),
        },
        request_id=_get_request_id(request),
    )


@router.get("/roster")
async def get_roster_api(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if current_user["role"] != "teacher":
        return error_response(
            code="FORBIDDEN",
            message="Only teachers can view the roster",
            status_code=403,
            request_id=_get_request_id(request),
        )
    roster = await get_roster(session, current_user["user_id"], current_user["tenant_id"])
    return success_response(
        [
            {
                "id": str(r.id),
                "student_id": str(r.student_id),
                "student_name": r.student.name,
                "created_at": r.created_at.isoformat(),
            }
            for r in roster
        ],
        request_id=_get_request_id(request),
    )
