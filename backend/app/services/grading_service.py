from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import RetryPolicy
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import ConflictException, NotFoundException
from app.llm.citation_validator import validate_citations
from app.llm.gateway import generate_json
from app.llm.pii_stripper import strip_pii
from app.llm.prompt_loader import load_prompt_template, render_template
from app.models.grading_session import GradingSession
from app.models.rubric import Rubric
from app.models.tenant import Tenant
from app.rag.retrieval import retrieve_relevant_chunks
from app.services.audit_service import write_audit_log
from app.services.ocr_review_service import get_ocr_status
from app.services.rubric_service import LIKE_ESCAPE, escape_like


def confidence_from_score(score: float) -> str:
    if score >= 80:
        return "high"
    if score >= 50:
        return "medium"
    return "low"


def compute_confidence(chunks: list[dict[str, Any]], payload: dict[str, Any]) -> tuple[str, float]:
    if isinstance(payload.get("confidence_score"), (int, float)):
        score = float(payload["confidence_score"])
        return confidence_from_score(score), score
    if chunks:
        avg = sum(float(chunk.get("score") or 0) for chunk in chunks) / len(chunks)
        score = max(0.0, min(100.0, avg * 100))
        return confidence_from_score(score), score
    return "low", 0.0


class GradingWorkflowState(TypedDict, total=False):
    tenant_id: uuid.UUID
    tenant_slug: str
    rubric_criteria: list[dict[str, Any]]
    question: str
    student_answer: str
    regeneration_notes: str | None
    safe_question: str
    safe_answer: str
    chunks: list[dict[str, Any]]
    system_prompt: str
    user_prompt: str
    ai_payload: dict[str, Any]
    confidence: str
    confidence_score: float


async def _strip_pii_node(state: GradingWorkflowState) -> dict[str, Any]:
    result = {
        "safe_question": strip_pii(state["question"]),
        "safe_answer": strip_pii(state["student_answer"]),
    }
    if state.get("regeneration_notes"):
        result["regeneration_notes"] = strip_pii(state["regeneration_notes"] or "")
    return result


async def _retrieve_node(state: GradingWorkflowState) -> dict[str, Any]:
    chunks = await retrieve_relevant_chunks(
        state["tenant_id"],
        state["tenant_slug"],
        f"{state['safe_question']}\n\n{state['safe_answer']}",
    )
    return {"chunks": chunks}


def _prompt_node(state: GradingWorkflowState) -> dict[str, Any]:
    prompts = load_prompt_template("grading-agent.yaml")
    user_prompt = render_template(
        prompts["user"],
        {
            "rubric_json": json.dumps(state["rubric_criteria"]),
            "retrieved_chunks": json.dumps(state.get("chunks", [])),
            "question": state["safe_question"],
            "student_answer": state["safe_answer"],
        },
    )
    notes = state.get("regeneration_notes")
    if notes:
        user_prompt = f"{user_prompt}\n\n## Teacher regeneration notes\n{notes}"
    return {"system_prompt": prompts["system"], "user_prompt": user_prompt}


async def _grade_node(state: GradingWorkflowState) -> dict[str, Any]:
    return {"ai_payload": await generate_json(state["system_prompt"], state["user_prompt"])}


def _validate_and_score_node(state: GradingWorkflowState) -> dict[str, Any]:
    chunks = state.get("chunks", [])
    ai_payload = dict(state["ai_payload"])
    validate_citations(ai_payload)
    confidence, confidence_score = compute_confidence(chunks, ai_payload)
    ai_payload["confidence"] = confidence
    ai_payload["confidence_score"] = confidence_score
    return {
        "ai_payload": ai_payload,
        "confidence": confidence,
        "confidence_score": confidence_score,
    }


def _build_grading_graph():
    graph = StateGraph(GradingWorkflowState)
    graph.add_node("strip_pii", _strip_pii_node)
    graph.add_node("retrieve", _retrieve_node)
    graph.add_node("prompt", _prompt_node)
    graph.add_node(
        "grade",
        _grade_node,
        retry_policy=RetryPolicy(
            initial_interval=0.01,
            max_interval=0.01,
            max_attempts=2,
            jitter=False,
            retry_on=Exception,
        ),
    )
    graph.add_node("validate_and_score", _validate_and_score_node)
    graph.add_edge(START, "strip_pii")
    graph.add_edge("strip_pii", "retrieve")
    graph.add_edge("retrieve", "prompt")
    graph.add_edge("prompt", "grade")
    graph.add_edge("grade", "validate_and_score")
    graph.add_edge("validate_and_score", END)
    return graph.compile()


_GRADING_GRAPH = _build_grading_graph()


async def run_grading_workflow(
    *,
    tenant_id: uuid.UUID,
    tenant_slug: str,
    rubric_criteria: list[dict[str, Any]],
    question: str,
    student_answer: str,
    regeneration_notes: str | None = None,
) -> GradingWorkflowState:
    return await _GRADING_GRAPH.ainvoke(
        {
            "tenant_id": tenant_id,
            "tenant_slug": tenant_slug,
            "rubric_criteria": rubric_criteria,
            "question": question,
            "student_answer": student_answer,
            "regeneration_notes": regeneration_notes,
        }
    )


def serialize_session(session: GradingSession) -> dict[str, Any]:
    rubric = session.rubric
    return {
        "id": str(session.id),
        "tenant_id": str(session.tenant_id),
        "teacher_id": str(session.teacher_id),
        "student_id": str(session.student_id) if session.student_id else None,
        "rubric_id": str(session.rubric_id),
        "rubric_name": rubric.name if rubric else None,
        "rubric_subject": rubric.subject if rubric else None,
        "status": session.status,
        "question": session.question,
        "student_answer": session.student_answer,
        "ai_feedback": session.ai_feedback,
        "final_feedback": session.final_feedback,
        "confidence": session.confidence,
        "confidence_score": (
            float(session.confidence_score) if session.confidence_score is not None else None
        ),
        "total_score": float(session.total_score) if session.total_score is not None else None,
        "max_score": float(session.max_score) if session.max_score is not None else None,
        "rejection_notes": session.rejection_notes,
        "review_started_at": (
            session.review_started_at.isoformat() if session.review_started_at else None
        ),
        "created_at": session.created_at.isoformat(),
        "updated_at": session.updated_at.isoformat(),
    }


async def get_session_or_404(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    grading_session_id: uuid.UUID,
) -> GradingSession:
    result = await db.execute(
        select(GradingSession)
        .options(selectinload(GradingSession.rubric))
        .where(
            GradingSession.id == grading_session_id,
            GradingSession.tenant_id == tenant_id,
        )
    )
    grading_session = result.scalar_one_or_none()
    if grading_session is None:
        raise NotFoundException("Grading session not found")
    return grading_session


async def _get_tenant_slug(db: AsyncSession, tenant_id: uuid.UUID) -> str:
    tenant_result = await db.execute(select(Tenant).where(Tenant.id == tenant_id))
    tenant = tenant_result.scalar_one_or_none()
    return tenant.slug if tenant else str(tenant_id)


def _apply_workflow_result(
    grading_session: GradingSession,
    workflow_result: GradingWorkflowState,
) -> None:
    ai_payload = workflow_result["ai_payload"]
    confidence_score = workflow_result["confidence_score"]
    grading_session.ai_feedback = ai_payload
    grading_session.confidence = workflow_result["confidence"]
    grading_session.confidence_score = Decimal(str(round(confidence_score, 2)))
    grading_session.total_score = Decimal(str(ai_payload.get("total_score") or 0))
    grading_session.max_score = Decimal(str(ai_payload.get("max_score") or 0))


async def submit_for_grading(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    *,
    rubric_id: uuid.UUID,
    question: str,
    student_answer: str,
    student_id: uuid.UUID | None = None,
) -> GradingSession:
    rubric_result = await db.execute(
        select(Rubric).where(
            Rubric.id == rubric_id,
            Rubric.tenant_id == tenant_id,
            Rubric.deleted_at.is_(None),
        )
    )
    rubric = rubric_result.scalar_one_or_none()
    if rubric is None:
        raise NotFoundException("Rubric not found")
    workflow_result = await run_grading_workflow(
        tenant_id=tenant_id,
        tenant_slug=await _get_tenant_slug(db, tenant_id),
        rubric_criteria=rubric.criteria,
        question=question,
        student_answer=student_answer,
    )

    grading_session = GradingSession(
        tenant_id=tenant_id,
        teacher_id=teacher_id,
        student_id=student_id,
        rubric_id=rubric_id,
        status="pending_review",
        question=question,
        student_answer=student_answer,
    )
    _apply_workflow_result(grading_session, workflow_result)
    db.add(grading_session)
    await db.flush()
    await write_audit_log(db, grading_session, "grade_draft", details={"source": "ai"})
    await db.commit()
    await db.refresh(grading_session)
    return grading_session


async def start_review(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    grading_session_id: uuid.UUID,
) -> GradingSession:
    grading_session = await get_session_or_404(db, tenant_id, grading_session_id)
    if grading_session.status != "pending_review":
        raise ConflictException("Only pending grades can be reviewed")
    if grading_session.review_started_at is None:
        grading_session.review_started_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(grading_session)
    return grading_session


async def _assert_pending(grading_session: GradingSession) -> None:
    if grading_session.status != "pending_review":
        raise ConflictException("Grade is not pending review")


async def _assert_approve_allowed(
    db: AsyncSession,
    grading_session: GradingSession,
) -> None:
    await _assert_pending(grading_session)
    status = await get_ocr_status(db, grading_session.tenant_id, grading_session.id)
    if not status["resolved"]:
        raise ConflictException("Resolve all flagged handwriting segments before approving")
    if grading_session.review_started_at is None:
        raise ConflictException("Please review the feedback before approving")
    tenant_result = await db.execute(select(Tenant).where(Tenant.id == grading_session.tenant_id))
    tenant = tenant_result.scalar_one_or_none()
    min_seconds = tenant.min_review_seconds if tenant else 5
    elapsed = (datetime.now(UTC) - grading_session.review_started_at).total_seconds()
    if elapsed < min_seconds:
        raise ConflictException("Please review the feedback before approving")


async def approve_grade(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    grading_session_id: uuid.UUID,
) -> GradingSession:
    grading_session = await get_session_or_404(db, tenant_id, grading_session_id)
    await _assert_approve_allowed(db, grading_session)
    grading_session.status = "approved"
    if grading_session.final_feedback is None:
        grading_session.final_feedback = grading_session.ai_feedback
    grading_session.updated_at = datetime.utcnow()
    await write_audit_log(
        db,
        grading_session,
        "grade_approve",
        details={"status": "approved"},
    )
    await db.commit()
    await db.refresh(grading_session)
    return grading_session


async def edit_grade(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    grading_session_id: uuid.UUID,
    final_feedback: dict[str, Any],
) -> GradingSession:
    grading_session = await get_session_or_404(db, tenant_id, grading_session_id)
    await _assert_pending(grading_session)
    grading_session.final_feedback = final_feedback
    grading_session.updated_at = datetime.utcnow()
    await write_audit_log(
        db,
        grading_session,
        "grade_edit",
        details={"final_feedback": final_feedback},
    )
    await db.commit()
    await db.refresh(grading_session)
    return grading_session


async def reject_grade(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    grading_session_id: uuid.UUID,
    notes: str | None,
) -> GradingSession:
    grading_session = await get_session_or_404(db, tenant_id, grading_session_id)
    await _assert_pending(grading_session)
    rubric_criteria = grading_session.rubric.criteria
    question = grading_session.question
    student_answer = grading_session.student_answer
    grading_session.status = "rejected"
    grading_session.rejection_notes = notes.strip() if notes else None
    rejection_notes = grading_session.rejection_notes
    grading_session.updated_at = datetime.utcnow()
    await write_audit_log(
        db,
        grading_session,
        "grade_reject",
        details={"notes": grading_session.rejection_notes},
    )
    await db.commit()
    await db.refresh(grading_session)

    workflow_result = await run_grading_workflow(
        tenant_id=tenant_id,
        tenant_slug=await _get_tenant_slug(db, tenant_id),
        rubric_criteria=rubric_criteria,
        question=question,
        student_answer=student_answer,
        regeneration_notes=rejection_notes,
    )
    grading_session.status = "pending_review"
    grading_session.final_feedback = None
    grading_session.review_started_at = None
    grading_session.updated_at = datetime.utcnow()
    _apply_workflow_result(grading_session, workflow_result)
    await write_audit_log(
        db,
        grading_session,
        "grade_draft",
        details={"source": "ai", "regenerated": True, "notes": grading_session.rejection_notes},
    )
    await db.commit()
    await db.refresh(grading_session)
    return grading_session


async def list_history(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    *,
    status: str | None = None,
    rubric_id: uuid.UUID | None = None,
    subject: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[GradingSession], int]:
    query = (
        select(GradingSession)
        .options(selectinload(GradingSession.rubric))
        .join(Rubric)
        .where(
            GradingSession.tenant_id == tenant_id,
            GradingSession.teacher_id == teacher_id,
        )
    )
    if status:
        query = query.where(GradingSession.status == status)
    if rubric_id:
        query = query.where(GradingSession.rubric_id == rubric_id)
    if subject:
        query = query.where(
            Rubric.subject.ilike(
                f"%{escape_like(subject)}%",
                escape=LIKE_ESCAPE,
            )
        )
    if date_from:
        query = query.where(GradingSession.created_at >= date_from)
    if date_to:
        query = query.where(GradingSession.created_at <= date_to)
    count_result = await db.execute(select(func.count()).select_from(query.subquery()))
    total = count_result.scalar() or 0
    result = await db.execute(
        query.order_by(GradingSession.created_at.desc()).limit(limit).offset(offset)
    )
    return list(result.scalars().all()), total


async def grading_stats(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
) -> dict[str, Any]:
    today = datetime.now(UTC).date()
    graded_statuses = ("approved", "edited")
    today_count = await db.scalar(
        select(func.count()).where(
            GradingSession.tenant_id == tenant_id,
            GradingSession.teacher_id == teacher_id,
            func.date(GradingSession.created_at) == today,
            GradingSession.status.in_(graded_statuses),
        )
    )
    avg_confidence = await db.scalar(
        select(func.avg(GradingSession.confidence_score)).where(
            GradingSession.tenant_id == tenant_id,
            GradingSession.teacher_id == teacher_id,
            GradingSession.confidence_score.is_not(None),
            GradingSession.status.in_(graded_statuses),
        )
    )
    avg_review_seconds = await db.scalar(
        select(
            func.avg(
                func.extract(
                    "epoch",
                    GradingSession.updated_at - GradingSession.review_started_at,
                )
            )
        ).where(
            GradingSession.tenant_id == tenant_id,
            GradingSession.teacher_id == teacher_id,
            GradingSession.review_started_at.is_not(None),
            GradingSession.status.in_(["approved", "edited", "rejected"]),
        )
    )
    return {
        "papers_graded_today": today_count or 0,
        "avg_confidence": float(avg_confidence) if avg_confidence is not None else None,
        "avg_review_seconds": float(avg_review_seconds) if avg_review_seconds is not None else None,
    }


async def recent_activity(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    limit: int = 10,
) -> list[dict[str, Any]]:
    sessions, _ = await list_history(
        db,
        tenant_id,
        teacher_id,
        status=None,
        limit=limit,
        offset=0,
    )
    return [
        {
            "id": str(session.id),
            "action": session.status,
            "score": float(session.total_score) if session.total_score is not None else None,
            "max_score": float(session.max_score) if session.max_score is not None else None,
            "status": session.status,
            "created_at": session.updated_at.isoformat(),
            "rubric_name": session.rubric.name if session.rubric else None,
            "student_label": "Pseudonymized student",
        }
        for session in sessions
    ]
