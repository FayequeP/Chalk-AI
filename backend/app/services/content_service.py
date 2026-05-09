from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException, ValidationException
from app.models.shared_content import SharedContent

CONTENT_TYPES = {"quiz", "summary", "questions"}
DEFAULT_LIMIT = 50
MAX_LIMIT = 100


def serialize_content(item: SharedContent) -> dict[str, Any]:
    return {
        "id": str(item.id),
        "tenant_id": str(item.tenant_id),
        "teacher_id": str(item.teacher_id),
        "content_type": item.content_type,
        "title": str(item.content.get("title") or "Untitled material"),
        "content": item.content,
        "share_token": item.share_token,
        "expires_at": item.expires_at.isoformat() if item.expires_at else None,
        "shared_at": item.shared_at.isoformat() if item.shared_at else None,
        "created_at": item.created_at.isoformat(),
    }


async def save_content(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    *,
    content_type: str,
    content: dict[str, Any],
) -> SharedContent:
    if content_type not in CONTENT_TYPES:
        raise ValidationException("Unsupported content type")
    title = content.get("title")
    if not isinstance(title, str) or not title.strip():
        raise ValidationException("Content title is required")
    item = SharedContent(
        tenant_id=tenant_id,
        teacher_id=teacher_id,
        content_type=content_type,
        content=content,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return item


async def get_teacher_content(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    content_id: uuid.UUID,
) -> SharedContent:
    result = await db.execute(
        select(SharedContent).where(
            SharedContent.id == content_id,
            SharedContent.tenant_id == tenant_id,
            SharedContent.teacher_id == teacher_id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise NotFoundException("Content not found")
    return item


async def list_teacher_content(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    *,
    limit: int = DEFAULT_LIMIT,
    offset: int = 0,
) -> list[SharedContent]:
    limit = max(1, min(limit, MAX_LIMIT))
    offset = max(0, offset)
    result = await db.execute(
        select(SharedContent)
        .where(
            SharedContent.tenant_id == tenant_id,
            SharedContent.teacher_id == teacher_id,
        )
        .order_by(SharedContent.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(result.scalars().all())


async def share_content(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    content_id: uuid.UUID,
) -> SharedContent:
    item = await get_teacher_content(db, tenant_id, teacher_id, content_id)
    now = datetime.now(UTC)
    if item.share_token and item.expires_at and item.expires_at > now:
        return item
    item.share_token = secrets.token_urlsafe(24)
    item.expires_at = now + timedelta(days=7)
    item.shared_at = now
    await db.commit()
    await db.refresh(item)
    return item


async def list_student_materials(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    *,
    limit: int = DEFAULT_LIMIT,
    offset: int = 0,
) -> list[SharedContent]:
    now = datetime.now(UTC)
    limit = max(1, min(limit, MAX_LIMIT))
    offset = max(0, offset)
    result = await db.execute(
        select(SharedContent)
        .where(
            SharedContent.tenant_id == tenant_id,
            SharedContent.share_token.is_not(None),
            SharedContent.expires_at.is_not(None),
            SharedContent.expires_at > now,
        )
        .order_by(SharedContent.shared_at.desc().nullslast(), SharedContent.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(result.scalars().all())


async def get_student_material(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    token: str,
) -> SharedContent:
    now = datetime.now(UTC)
    result = await db.execute(
        select(SharedContent).where(
            SharedContent.tenant_id == tenant_id,
            SharedContent.share_token == token,
        )
    )
    item = result.scalar_one_or_none()
    if item is None or item.expires_at is None or item.expires_at <= now:
        raise NotFoundException("This content is no longer available.")
    return item
