from __future__ import annotations

import asyncio
import unittest
import uuid
from types import SimpleNamespace

from app.core.exceptions import ValidationException
from app.services.content_generation_service import normalize_content_payload
from app.services.content_service import save_content, serialize_content
from app.services.pdf_service import render_content_html


class Epic4HelperTests(unittest.TestCase):
    def test_normalize_mcq_requires_four_options_and_citations(self) -> None:
        source_id = uuid.UUID("00000000-0000-0000-0000-000000000001")
        content = normalize_content_payload(
            {
                "title": "Chemistry quiz",
                "questions": [
                    {
                        "question": "What is a covalent bond?",
                        "options": ["A", "B", "C", "D"],
                        "correct_answer": "A",
                        "answer": "A",
                        "confidence_score": 91,
                        "citations": [{"source_document": "Chemistry.pdf"}],
                    }
                ],
            },
            content_type="mcq",
            count=5,
            difficulty="Medium",
            source_document_ids=[source_id],
            chunks=[],
        )
        self.assertEqual(content["content_type"], "quiz")
        self.assertEqual(content["questions"][0]["confidence"], "high")
        self.assertEqual(len(content["questions"][0]["options"]), 4)

    def test_normalize_rejects_uncited_question(self) -> None:
        with self.assertRaises(ValidationException):
            normalize_content_payload(
                {
                    "questions": [
                        {
                            "question": "Uncited?",
                            "answer": "No source",
                        }
                    ]
                },
                content_type="short_answer",
                count=5,
                difficulty="Easy",
                source_document_ids=[uuid.UUID("00000000-0000-0000-0000-000000000001")],
                chunks=[],
            )

    def test_normalize_summary_with_citations(self) -> None:
        content = normalize_content_payload(
            {
                "title": "Chapter summary",
                "summary": "Atoms share electrons in covalent bonds.",
                "confidence_score": 72,
                "citations": [{"source_document": "Chemistry.pdf", "page": 7}],
            },
            content_type="summary",
            count=1,
            difficulty="Easy",
            source_document_ids=[uuid.UUID("00000000-0000-0000-0000-000000000001")],
            chunks=[],
        )
        self.assertEqual(content["content_type"], "summary")
        self.assertEqual(content["confidence"], "medium")

    def test_pdf_html_contains_questions_sources_and_answer_key(self) -> None:
        html = render_content_html(
            {
                "title": "Quiz",
                "questions": [
                    {
                        "question": "Question?",
                        "options": ["A", "B", "C", "D"],
                        "answer": "A",
                        "citations": [{"source_document": "Doc.pdf", "page": 1}],
                    }
                ],
            }
        )
        self.assertIn("Question?", html)
        self.assertIn("Doc.pdf", html)
        self.assertIn("Answer Key", html)

    def test_save_content_requires_title(self) -> None:
        class FakeSession:
            async def commit(self) -> None:
                raise AssertionError("commit should not run")

            async def refresh(self, _item) -> None:
                raise AssertionError("refresh should not run")

        async def run() -> None:
            await save_content(
                FakeSession(),
                uuid.UUID("00000000-0000-0000-0000-000000000001"),
                uuid.UUID("00000000-0000-0000-0000-000000000002"),
                content_type="quiz",
                content={"questions": []},
            )

        with self.assertRaises(ValidationException):
            asyncio.run(run())

    def test_serialize_content_preserves_title_from_payload(self) -> None:
        item = SimpleNamespace(
            id=uuid.UUID("00000000-0000-0000-0000-000000000001"),
            tenant_id=uuid.UUID("00000000-0000-0000-0000-000000000002"),
            teacher_id=uuid.UUID("00000000-0000-0000-0000-000000000003"),
            content_type="quiz",
            content={"title": "Algebra quiz"},
            share_token=None,
            expires_at=None,
            shared_at=None,
            created_at=SimpleNamespace(isoformat=lambda: "2026-05-07T00:00:00"),
        )
        self.assertEqual(serialize_content(item)["title"], "Algebra quiz")


if __name__ == "__main__":
    unittest.main()
