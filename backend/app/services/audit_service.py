from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException
from app.models.audit_log import AuditLog
from app.models.grading_session import GradingSession
from app.models.tenant import Tenant
from app.services.pseudonym_service import generate_pseudonym


def serialize_audit_log(log: AuditLog) -> dict[str, Any]:
    return {
        "id": str(log.id),
        "tenant_id": str(log.tenant_id),
        "grading_session_id": str(log.grading_session_id),
        "pseudo_student_id": log.pseudo_student_id,
        "teacher_id": str(log.teacher_id),
        "action": log.action,
        "confidence": log.confidence,
        "details": log.details,
        "created_at": log.created_at.isoformat(),
    }


async def _tenant_salt(session: AsyncSession, tenant_id: uuid.UUID) -> str:
    result = await session.execute(select(Tenant).where(Tenant.id == tenant_id))
    tenant = result.scalar_one_or_none()
    if tenant is None:
        raise NotFoundException("Tenant not found")
    return tenant.salt_key


async def write_audit_log(
    session: AsyncSession,
    grading_session: GradingSession,
    action: str,
    *,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    salt = await _tenant_salt(session, grading_session.tenant_id)
    pseudo_source = grading_session.student_id or grading_session.id
    log = AuditLog(
        tenant_id=grading_session.tenant_id,
        grading_session_id=grading_session.id,
        pseudo_student_id=generate_pseudonym(pseudo_source, salt),
        teacher_id=grading_session.teacher_id,
        action=action,
        confidence=grading_session.confidence,
        details=details or {},
    )
    session.add(log)
    await session.flush()
    return log


async def list_audit_logs(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    grading_session_id: uuid.UUID,
) -> list[AuditLog]:
    result = await session.execute(
        select(AuditLog)
        .where(
            AuditLog.tenant_id == tenant_id,
            AuditLog.grading_session_id == grading_session_id,
        )
        .order_by(AuditLog.created_at.asc())
    )
    return list(result.scalars().all())
