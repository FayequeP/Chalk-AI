from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException, ValidationException
from app.models.class_enrollment import ClassEnrollment, ClassInvite

if TYPE_CHECKING:
    pass

INVITE_EXPIRY_HOURS = 168


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def create_invite(
    session: AsyncSession, teacher_id: uuid.UUID, tenant_id: uuid.UUID
) -> tuple[ClassInvite, str]:
    raw_token = secrets.token_urlsafe(32)[:40]
    invite = ClassInvite(
        teacher_id=teacher_id,
        tenant_id=tenant_id,
        token=_hash_token(raw_token),
        expires_at=datetime.now(UTC) + timedelta(hours=INVITE_EXPIRY_HOURS),
    )
    session.add(invite)
    await session.commit()
    await session.refresh(invite)
    return invite, raw_token


async def list_invites(
    session: AsyncSession, teacher_id: uuid.UUID, tenant_id: uuid.UUID
):
    result = await session.execute(
        select(ClassInvite)
        .where(
            ClassInvite.teacher_id == teacher_id,
            ClassInvite.tenant_id == tenant_id,
        )
        .order_by(ClassInvite.created_at.desc())
    )
    return result.scalars().all()


async def join_by_token(
    session: AsyncSession,
    token: str,
    student_id: uuid.UUID,
    tenant_id: uuid.UUID,
) -> ClassEnrollment:
    result = await session.execute(
        select(ClassInvite).where(
            ClassInvite.token == _hash_token(token),
            ClassInvite.tenant_id == tenant_id,
        )
    )
    invite = result.scalar_one_or_none()

    if not invite:
        raise NotFoundException("Invite not found")

    if invite.revoked_at:
        raise ValidationException("This invite has been revoked")

    if invite.expires_at < datetime.now(UTC):
        raise ValidationException("This invite has expired")

    # Verify student is in same tenant
    result = await session.execute(
        select(ClassEnrollment).where(
            ClassEnrollment.student_id == student_id,
            ClassEnrollment.tenant_id == tenant_id,
        )
    )
    existing = result.scalar_one_or_none()
    if existing:
        raise ValidationException("You are already enrolled in this class")

    enrollment = ClassEnrollment(
        tenant_id=tenant_id,
        teacher_id=invite.teacher_id,
        student_id=student_id,
        invite_id=invite.id,
    )
    session.add(enrollment)
    await session.commit()
    await session.refresh(enrollment)
    return enrollment


async def get_roster(
    session: AsyncSession, teacher_id: uuid.UUID, tenant_id: uuid.UUID
):
    result = await session.execute(
        select(ClassEnrollment)
        .where(
            ClassEnrollment.teacher_id == teacher_id,
            ClassEnrollment.tenant_id == tenant_id,
        )
        .order_by(ClassEnrollment.created_at.desc())
    )
    return result.scalars().all()
