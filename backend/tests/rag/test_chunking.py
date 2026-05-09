from __future__ import annotations

import unittest
import uuid
from datetime import UTC, datetime
from types import SimpleNamespace

from app.rag.chunking import chunk_pages


class ChunkingTests(unittest.TestCase):
    def test_chunk_pages_splits_text_and_preserves_metadata(self) -> None:
        document = SimpleNamespace(
            tenant_id=uuid.uuid4(),
            id=uuid.uuid4(),
            teacher_id=uuid.uuid4(),
            board="CBSE",
            subject="Maths",
            grade="10",
            chapter="Quadratics",
            filename="notes.pdf",
            created_at=datetime(2026, 5, 1, tzinfo=UTC),
        )
        pages = [
            {
                "page_number": 2,
                "section_title": "Introduction",
                "text": "This is a sample page. It should be chunked locally.",
            }
        ]

        chunks = chunk_pages(pages, document)

        self.assertEqual(len(chunks), 1)
        self.assertEqual(chunks[0]["text"], pages[0]["text"])
        self.assertEqual(chunks[0]["page_number"], 2)
        self.assertEqual(chunks[0]["section_title"], "Introduction")
        self.assertEqual(chunks[0]["board"], "CBSE")
        self.assertEqual(chunks[0]["subject"], "Maths")
        self.assertEqual(chunks[0]["chapter"], "Quadratics")
        self.assertEqual(chunks[0]["filename"], "notes.pdf")
        self.assertEqual(chunks[0]["document_id"], str(document.id))
