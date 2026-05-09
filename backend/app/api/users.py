from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.middleware import _get_request_id
from app.core.neon_auth import get_current_user
from app.core.response import error_response, success_response
from app.models.tenant import Tenant
from app.models.user import User

router = APIRouter(prefix="/api/users")


class UserProfileResponse(BaseModel):
    id: str
    email: str
    role: str
    name: str
    tenant_id: str
    class_name: str | None = None
    section: str | None = None
    auth_user_id: str | None = None


class UpdateProfileRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    class_name: str | None = Field(None, max_length=100)
    section: str | None = Field(None, max_length=50)


class OnboardRequest(BaseModel):
    role: str = Field(..., pattern="^(teacher|student)$")
    name: str = Field(..., min_length=1, max_length=255)
    email: str = Field(..., min_length=1, max_length=255)
    class_name: str | None = Field(None, max_length=100)
    section: str | None = Field(None, max_length=50)


@router.get("/me")
async def get_me(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if current_user.get("onboarding"):
        return error_response(
            code="ONBOARDING_REQUIRED",
            message="Complete onboarding before continuing.",
            status_code=404,
            request_id=_get_request_id(request),
        )

    result = await session.execute(select(User).where(User.id == current_user["user_id"]))
    user = result.scalar_one_or_none()
    if user is None:
        return error_response(
            code="USER_NOT_FOUND",
            message="User not found",
            status_code=404,
            request_id=_get_request_id(request),
        )
    return success_response(
        {
            "id": str(user.id),
            "email": user.email,
            "role": user.role,
            "name": user.name,
            "tenant_id": str(user.tenant_id),
            "class_name": user.class_name,
            "section": user.section,
            "auth_user_id": user.auth_user_id,
        },
        request_id=_get_request_id(request),
    )


@router.post("/onboard")
async def onboard(
    request: Request,
    body: OnboardRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if not current_user.get("onboarding"):
        return error_response(
            code="ALREADY_ONBOARDED",
            message="User already has a profile.",
            status_code=409,
            request_id=_get_request_id(request),
        )

    result = await session.execute(select(Tenant).where(Tenant.slug == "default-dev"))
    tenant = result.scalar_one_or_none()
    if tenant is None:
        return error_response(
            code="TENANT_MISSING",
            message="Default tenant not found. Run migrations.",
            status_code=500,
            request_id=_get_request_id(request),
        )

    email = body.email.lower().strip()
    existing_result = await session.execute(
        select(User).where(User.tenant_id == tenant.id, User.email == email)
    )
    existing = existing_result.scalar_one_or_none()
    if existing is not None:
        if not existing.auth_user_id:
            existing.auth_user_id = current_user["auth_user_id"]
            await session.commit()
            await session.refresh(existing)
        return success_response(
            {
                "id": str(existing.id),
                "email": existing.email,
                "role": existing.role,
                "name": existing.name,
                "tenant_id": str(existing.tenant_id),
                "class_name": existing.class_name,
                "section": existing.section,
                "auth_user_id": existing.auth_user_id,
            },
            request_id=_get_request_id(request),
        )

    user = User(
        auth_user_id=current_user["auth_user_id"],
        tenant_id=tenant.id,
        email=email,
        name=body.name.strip(),
        role=body.role,
        class_name=body.class_name.strip() if body.class_name else None,
        section=body.section.strip() if body.section else None,
    )
    session.add(user)
    await session.flush()

    from app.models import StudentPseudonymMap
    from app.services.pseudonym_service import generate_pseudonym

    pseudo_id = generate_pseudonym(user.id, tenant.salt_key)
    mapping = StudentPseudonymMap(
        student_id=user.id,
        tenant_id=tenant.id,
        pseudo_id=pseudo_id,
    )
    session.add(mapping)
    await session.commit()
    await session.refresh(user)

    return success_response(
        {
            "id": str(user.id),
            "email": user.email,
            "role": user.role,
            "name": user.name,
            "tenant_id": str(user.tenant_id),
            "class_name": user.class_name,
            "section": user.section,
            "auth_user_id": user.auth_user_id,
        },
        request_id=_get_request_id(request),
        status_code=201,
    )


@router.put("/me")
async def update_me(
    request: Request,
    body: UpdateProfileRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    result = await session.execute(select(User).where(User.id == current_user["user_id"]))
    user = result.scalar_one_or_none()
    if user is None:
        return error_response(
            code="USER_NOT_FOUND",
            message="User not found",
            status_code=404,
            request_id=_get_request_id(request),
        )
    user.name = body.name.strip()
    if body.class_name is not None:
        user.class_name = body.class_name.strip() or None
    if body.section is not None:
        user.section = body.section.strip() or None
    await session.commit()
    return success_response(
        {
            "id": str(user.id),
            "email": user.email,
            "role": user.role,
            "name": user.name,
            "tenant_id": str(user.tenant_id),
            "class_name": user.class_name,
            "section": user.section,
            "auth_user_id": user.auth_user_id,
        },
        request_id=_get_request_id(request),
    )
