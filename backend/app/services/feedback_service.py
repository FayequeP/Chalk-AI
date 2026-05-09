from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundException
from app.models.grading_session import GradingSession
from app.models.rubric import Rubric

_VISIBLE_STATUSES = ("approved", "edited")


def serialize_student_feedback(session: GradingSession) -> dict[str, Any]:
    """Student-safe serializer — NO confidence, NO ai_feedback."""
    rubric = session.rubric
    teacher = session.teacher
    fb = session.final_feedback or {}
    return {
        "id": str(session.id),
        "rubric_name": rubric.name if rubric else None,
        "rubric_subject": rubric.subject if rubric else None,
        "status": session.status,
        "question": session.question,
        "total_score": float(session.total_score) if session.total_score is not None else None,
        "max_score": float(session.max_score) if session.max_score is not None else None,
        "teacher_name": teacher.name if teacher else "Teacher",
        "final_feedback": {
            "per_criteria_breakdown": fb.get("per_criteria_breakdown"),
            "total_score": fb.get("total_score"),
            "max_score": fb.get("max_score"),
            "feedback_text": fb.get("feedback_text"),
            "citations": fb.get("citations"),
        },
        "updated_at": session.updated_at.isoformat(),
    }


async def list_student_feedback(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    student_id: uuid.UUID,
    *,
    limit: int = 50,
    offset: int = 0,
) -> list[GradingSession]:
    limit = max(1, min(limit, 100))
    offset = max(0, offset)
    result = await db.execute(
        select(GradingSession)
        .options(selectinload(GradingSession.rubric), selectinload(GradingSession.teacher))
        .where(
            GradingSession.tenant_id == tenant_id,
            GradingSession.student_id == student_id,
            GradingSession.status.in_(_VISIBLE_STATUSES),
        )
        .order_by(GradingSession.updated_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(result.scalars().all())


async def get_student_feedback(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    student_id: uuid.UUID,
    session_id: uuid.UUID,
) -> GradingSession:
    result = await db.execute(
        select(GradingSession)
        .options(selectinload(GradingSession.rubric), selectinload(GradingSession.teacher))
        .where(
            GradingSession.id == session_id,
            GradingSession.tenant_id == tenant_id,
            GradingSession.student_id == student_id,
            GradingSession.status.in_(_VISIBLE_STATUSES),
        )
    )
    session = result.scalar_one_or_none()
    if session is None:
        raise NotFoundException("Feedback not found")
    return session


async def get_feedback_stats(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    student_id: uuid.UUID,
    session_id: uuid.UUID,
) -> dict[str, float]:
    session = await get_student_feedback(db, tenant_id, student_id, session_id)
    total = float(session.total_score) if session.total_score is not None else 0
    mx = float(session.max_score) if session.max_score is not None else 0
    this_pct = round((total / mx) * 100, 1) if mx > 0 else 0

    # Class average: all approved/edited sessions for same rubric in tenant
    avg_result = await db.execute(
        select(
            func.avg(
                GradingSession.total_score * 100.0 / func.nullif(GradingSession.max_score, 0)
            )
        ).where(
            GradingSession.tenant_id == tenant_id,
            GradingSession.rubric_id == session.rubric_id,
            GradingSession.status.in_(_VISIBLE_STATUSES),
            GradingSession.max_score > 0,
        )
    )
    class_avg = avg_result.scalar()
    class_avg_pct = round(float(class_avg), 1) if class_avg is not None else 0

    # Personal best: max score % for student on same rubric
    best_result = await db.execute(
        select(
            func.max(
                GradingSession.total_score * 100.0 / func.nullif(GradingSession.max_score, 0)
            )
        ).where(
            GradingSession.tenant_id == tenant_id,
            GradingSession.student_id == student_id,
            GradingSession.rubric_id == session.rubric_id,
            GradingSession.status.in_(_VISIBLE_STATUSES),
            GradingSession.max_score > 0,
        )
    )
    best = best_result.scalar()
    personal_best_pct = round(float(best), 1) if best is not None else 0

    return {
        "this_test_pct": this_pct,
        "class_avg_pct": class_avg_pct,
        "personal_best_pct": personal_best_pct,
    }
