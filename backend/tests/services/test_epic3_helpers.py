from __future__ import annotations

import asyncio
import unittest
import uuid
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import patch

from langgraph.graph import StateGraph

from app.core.exceptions import ConflictException, ValidationException
from app.llm.citation_validator import has_citations, validate_citations
from app.llm.gateway import generate_text
from app.llm.prompt_loader import load_prompt_template, render_template
from app.rag.vision_ocr import normalize_ocr_result
from app.services import ocr_review_service
from app.services.grading_service import (
    _prompt_node,
    _validate_and_score_node,
    approve_grade,
    compute_confidence,
    confidence_from_score,
    edit_grade,
    run_grading_workflow,
    start_review,
)
from app.services.ingestion_service import low_confidence_ocr_pages, should_queue_ocr_review
from app.services.pseudonym_service import generate_pseudonym
from app.services.rubric_service import (
    STARTER_TEMPLATES,
    escape_like,
    soft_delete_rubric,
    validate_criteria,
)


class Epic3HelperTests(unittest.TestCase):
    def test_starter_templates_cover_required_patterns(self) -> None:
        names = {template["name"] for template in STARTER_TEMPLATES}
        self.assertIn("CBSE 9-Point Essay", names)
        self.assertIn("CBSE MCQ Section", names)
        self.assertIn("ICSE Short Answer", names)
        self.assertIn("University Percentage", names)
        self.assertIn("Competency-Based", names)

    def test_validate_criteria_requires_levels(self) -> None:
        with self.assertRaises(ValidationException):
            validate_criteria([{"name": "Content", "max_marks": 5, "levels": []}])

    def test_citation_validator_rejects_missing_citations(self) -> None:
        self.assertFalse(has_citations({"feedback_text": "No source"}))
        with self.assertRaises(ValidationException):
            validate_citations({"feedback_text": "No source"})

    def test_grading_workflow_does_not_fabricate_missing_citations(self) -> None:
        with self.assertRaises(ValidationException):
            _validate_and_score_node(
                {
                    "ai_payload": {"feedback_text": "No source"},
                    "chunks": [{"source_document": "Doc", "score": 0.9}],
                }
            )

    def test_citation_validator_accepts_nested_citations(self) -> None:
        payload = {"per_criteria_breakdown": [{"citations": [{"source_document": "Doc"}]}]}
        self.assertTrue(has_citations(payload))
        validate_citations(payload)

    def test_prompt_loader_renders_grading_template(self) -> None:
        prompts = load_prompt_template("grading-agent.yaml")
        rendered = render_template(
            prompts["user"],
            {"question": "Q", "student_answer": "A", "rubric_json": "{}", "retrieved_chunks": "[]"},
        )
        self.assertIn("## Rubric", rendered)
        self.assertIn("Q", rendered)
        self.assertIn("A", rendered)

    def test_confidence_thresholds(self) -> None:
        self.assertEqual(confidence_from_score(80), "high")
        self.assertEqual(confidence_from_score(50), "medium")
        self.assertEqual(confidence_from_score(49), "low")
        self.assertEqual(compute_confidence([{"score": 0.9}], {})[0], "high")

    def test_escape_like_escapes_wildcards(self) -> None:
        self.assertEqual(escape_like(r"a\b%c_d"), r"a\\b\%c\_d")

    def test_soft_delete_sets_updated_at_naive(self) -> None:
        rubric = SimpleNamespace(deleted_at=None, updated_at=None)

        class FakeSession:
            committed = False

            async def commit(self) -> None:
                self.committed = True

        async def fake_get_rubric(*_args):
            return rubric

        async def run():
            session = FakeSession()
            with patch("app.services.rubric_service.get_rubric", new=fake_get_rubric):
                result = await soft_delete_rubric(
                    session,
                    uuid.UUID("00000000-0000-0000-0000-000000000001"),
                    uuid.UUID("00000000-0000-0000-0000-000000000002"),
                )
            return session, result

        session, result = asyncio.run(run())
        self.assertIs(result, rubric)
        self.assertIsNotNone(rubric.deleted_at.tzinfo)
        self.assertIsNone(rubric.updated_at.tzinfo)
        self.assertTrue(session.committed)

    def test_pseudonym_is_hmac_sha256_hex(self) -> None:
        pseudo = generate_pseudonym(uuid.UUID("00000000-0000-0000-0000-000000000001"), "salt")
        self.assertEqual(len(pseudo), 64)
        self.assertNotIn("00000000", pseudo)

    def test_grading_prompt_includes_regeneration_notes(self) -> None:
        result = _prompt_node(
            {
                "rubric_criteria": [{"name": "Content", "max_marks": 5, "levels": []}],
                "chunks": [],
                "safe_question": "Question",
                "safe_answer": "Answer",
                "regeneration_notes": "Be stricter about citations",
            }
        )
        self.assertIn("Teacher regeneration notes", result["user_prompt"])
        self.assertIn("Be stricter about citations", result["user_prompt"])

    def test_langgraph_dependency_is_available(self) -> None:
        self.assertIs(StateGraph is not None, True)

    def test_langgraph_workflow_retries_transient_llm_failure(self) -> None:
        attempts = 0

        async def fake_generate_json(_system_prompt: str, _user_prompt: str) -> dict:
            nonlocal attempts
            attempts += 1
            if attempts == 1:
                raise RuntimeError("transient")
            return {
                "total_score": 4,
                "max_score": 5,
                "feedback_text": "Good",
                "citations": [{"source_document": "Doc"}],
            }

        async def fake_retrieve(*_args) -> list[dict]:
            return [
                {
                    "source_document": "Doc",
                    "page": 1,
                    "section": "Section",
                    "text": "Source text",
                    "score": 0.9,
                    "verified": True,
                }
            ]

        async def run() -> dict:
            with (
                patch("app.services.grading_service.generate_json", new=fake_generate_json),
                patch("app.services.grading_service.retrieve_relevant_chunks", new=fake_retrieve),
            ):
                return await run_grading_workflow(
                    tenant_id=uuid.UUID("00000000-0000-0000-0000-000000000001"),
                    tenant_slug="tenant",
                    rubric_criteria=[{"name": "Content", "max_marks": 5, "levels": []}],
                    question="Question",
                    student_answer="Answer",
                )

        result = asyncio.run(run())
        self.assertEqual(attempts, 2)
        self.assertEqual(result["confidence"], "high")

    def test_generate_text_sends_system_prompt_separately(self) -> None:
        captured = {}

        async def fake_converse_model(_model_id, messages, **kwargs) -> dict:
            captured["messages"] = messages
            captured.update(kwargs)
            return {"output": {"message": {"content": [{"text": "ok"}]}}}

        async def run() -> str:
            with patch("app.llm.gateway.converse_model", new=fake_converse_model):
                return await generate_text("system prompt", "user prompt")

        self.assertEqual(asyncio.run(run()), "ok")
        self.assertEqual(captured["system"], [{"text": "system prompt"}])
        self.assertEqual(captured["messages"][0]["content"][0]["text"], "user prompt")

    def test_edit_grade_saves_draft_and_keeps_pending_review(self) -> None:
        grading_session = SimpleNamespace(status="pending_review", final_feedback=None)
        final_feedback = {"feedback_text": "Teacher edited draft"}

        class FakeSession:
            committed = False

            async def commit(self) -> None:
                self.committed = True

            async def refresh(self, _item) -> None:
                return None

        async def fake_get_session_or_404(*_args):
            return grading_session

        async def fake_write_audit_log(*_args, **_kwargs):
            return None

        async def run():
            session = FakeSession()
            with (
                patch(
                    "app.services.grading_service.get_session_or_404", new=fake_get_session_or_404
                ),
                patch("app.services.grading_service.write_audit_log", new=fake_write_audit_log),
            ):
                result = await edit_grade(
                    session,
                    uuid.UUID("00000000-0000-0000-0000-000000000001"),
                    uuid.UUID("00000000-0000-0000-0000-000000000002"),
                    final_feedback,
                )
            return session, result

        session, result = asyncio.run(run())
        self.assertEqual(result.status, "pending_review")
        self.assertEqual(result.final_feedback, final_feedback)
        self.assertTrue(session.committed)

    def test_approve_grade_publishes_existing_draft_feedback(self) -> None:
        draft = {"feedback_text": "Teacher edited draft"}
        grading_session = SimpleNamespace(
            status="pending_review", final_feedback=draft, ai_feedback={}
        )

        class FakeSession:
            committed = False

            async def commit(self) -> None:
                self.committed = True

            async def refresh(self, _item) -> None:
                return None

        async def fake_get_session_or_404(*_args):
            return grading_session

        async def fake_assert_approve_allowed(*_args):
            return None

        async def fake_write_audit_log(*_args, **_kwargs):
            return None

        async def run():
            session = FakeSession()
            with (
                patch(
                    "app.services.grading_service.get_session_or_404", new=fake_get_session_or_404
                ),
                patch(
                    "app.services.grading_service._assert_approve_allowed",
                    new=fake_assert_approve_allowed,
                ),
                patch("app.services.grading_service.write_audit_log", new=fake_write_audit_log),
            ):
                result = await approve_grade(
                    session,
                    uuid.UUID("00000000-0000-0000-0000-000000000001"),
                    uuid.UUID("00000000-0000-0000-0000-000000000002"),
                )
            return session, result

        session, result = asyncio.run(run())
        self.assertEqual(result.status, "approved")
        self.assertIs(result.final_feedback, draft)
        self.assertTrue(session.committed)

    def test_start_review_does_not_overwrite_existing_timestamp(self) -> None:
        existing = datetime(2026, 5, 7, tzinfo=UTC)
        grading_session = SimpleNamespace(
            status="pending_review",
            review_started_at=existing,
        )

        class FakeSession:
            async def commit(self) -> None:
                return None

            async def refresh(self, _item) -> None:
                return None

        async def fake_get_session_or_404(*_args):
            return grading_session

        async def run():
            with patch(
                "app.services.grading_service.get_session_or_404",
                new=fake_get_session_or_404,
            ):
                return await start_review(
                    FakeSession(),
                    uuid.UUID("00000000-0000-0000-0000-000000000001"),
                    uuid.UUID("00000000-0000-0000-0000-000000000002"),
                )

        result = asyncio.run(run())
        self.assertIs(result.review_started_at, existing)

    def test_ocr_review_rejects_already_resolved_items(self) -> None:
        async def fake_get_review_item(*_args):
            return SimpleNamespace(status="reviewed")

        class FakeSession:
            async def commit(self) -> None:
                raise AssertionError("commit should not run")

            async def refresh(self, _item) -> None:
                raise AssertionError("refresh should not run")

        async def run_accept() -> None:
            with patch(
                "app.services.ocr_review_service.get_review_item",
                new=fake_get_review_item,
            ):
                await ocr_review_service.accept_review_item(
                    FakeSession(),
                    uuid.UUID("00000000-0000-0000-0000-000000000001"),
                    uuid.UUID("00000000-0000-0000-0000-000000000002"),
                )

        with self.assertRaises(ConflictException):
            asyncio.run(run_accept())

    def test_ocr_confidence_routing_requires_explicit_low_confidence(self) -> None:
        self.assertTrue(should_queue_ocr_review(69.9))
        self.assertFalse(should_queue_ocr_review(70))
        self.assertFalse(should_queue_ocr_review(None))
        pages = [
            {"text": "low", "ocr_confidence": 12},
            {"text": "high", "ocr_confidence": 98},
            {"text": "unknown"},
        ]
        self.assertEqual(low_confidence_ocr_pages(pages), [pages[0]])

    def test_ocr_result_normalization_does_not_fabricate_confidence(self) -> None:
        text_only = normalize_ocr_result("Student text")
        self.assertEqual(text_only["text"], "Student text")
        self.assertIsNone(text_only["confidence"])
        structured = normalize_ocr_result({"text": "Student text", "confidence": 42})
        self.assertEqual(structured["confidence"], 42.0)


if __name__ == "__main__":
    unittest.main()
