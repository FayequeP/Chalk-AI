"""Unit tests for Epic 6 feedback service helpers."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import MagicMock

from app.services.feedback_service import serialize_student_feedback


def _make_session(
    *,
    total_score=8,
    max_score=10,
    status="approved",
    teacher_name="Ms. Smith",
    rubric_name="Math Quiz",
    rubric_subject="Mathematics",
):
    rubric = SimpleNamespace(name=rubric_name, subject=rubric_subject)
    teacher = SimpleNamespace(name=teacher_name)
    return SimpleNamespace(
        id="00000000-0000-0000-0000-000000000001",
        rubric=rubric,
        teacher=teacher,
        status=status,
        question="What is 2+2?",
        total_score=total_score,
        max_score=max_score,
        final_feedback={
            "per_criteria_breakdown": [
                {"criterion": "Accuracy", "score": 8, "max_score": 10, "feedback": "Good"}
            ],
            "total_score": total_score,
            "max_score": max_score,
            "feedback_text": "Well done",
            "citations": [{"source_document": "textbook.pdf", "page": 5}],
        },
        updated_at=MagicMock(isoformat=lambda: "2026-05-07T12:00:00"),
    )


def test_serialize_includes_teacher_name():
    session = _make_session()
    result = serialize_student_feedback(session)
    assert result["teacher_name"] == "Ms. Smith"


def test_serialize_excludes_confidence_and_ai_feedback():
    session = _make_session()
    result = serialize_student_feedback(session)
    assert "ai_feedback" not in result
    assert "confidence" not in result
    assert "confidence_score" not in result


def test_serialize_includes_final_feedback_breakdown():
    session = _make_session()
    result = serialize_student_feedback(session)
    assert result["final_feedback"]["per_criteria_breakdown"] is not None
    assert len(result["final_feedback"]["per_criteria_breakdown"]) == 1
    assert result["final_feedback"]["per_criteria_breakdown"][0]["criterion"] == "Accuracy"


def test_serialize_includes_citations():
    session = _make_session()
    result = serialize_student_feedback(session)
    assert result["final_feedback"]["citations"] is not None
    assert result["final_feedback"]["citations"][0]["source_document"] == "textbook.pdf"


def test_serialize_handles_none_scores():
    session = _make_session(total_score=None, max_score=None)
    result = serialize_student_feedback(session)
    assert result["total_score"] is None
    assert result["max_score"] is None


def test_serialize_handles_missing_rubric():
    session = _make_session()
    session.rubric = None
    result = serialize_student_feedback(session)
    assert result["rubric_name"] is None
    assert result["rubric_subject"] is None


def test_serialize_handles_missing_teacher():
    session = _make_session()
    session.teacher = None
    result = serialize_student_feedback(session)
    assert result["teacher_name"] == "Teacher"


def test_serialize_handles_empty_final_feedback():
    session = _make_session()
    session.final_feedback = None
    result = serialize_student_feedback(session)
    assert result["final_feedback"]["per_criteria_breakdown"] is None
