from __future__ import annotations

import unittest
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from app.core.exceptions import ValidationException
from app.services.document_service import create_document, list_documents


class MockSession:
    def __init__(self) -> None:
        self.added: list[object] = []
        self.committed = False

    def add(self, obj) -> None:
        self.added.append(obj)

    async def flush(self) -> None:
        for obj in self.added:
            if getattr(obj, "id", None) is None:
                obj.id = uuid.uuid4()

    async def commit(self) -> None:
        self.committed = True

    async def refresh(self, obj) -> None:
        return None


class MockResult:
    def __init__(self, *, scalar_value=None, rows=None) -> None:
        self._scalar_value = scalar_value
        self._rows = rows or []

    def scalar(self):
        return self._scalar_value

    def scalars(self):
        return self

    def all(self):
        return self._rows

    def scalar_one_or_none(self):
        return self._scalar_value


class RecordingSession:
    def __init__(self, rows=None, total: int = 0) -> None:
        self.rows = rows or []
        self.total = total
        self.statements: list[str] = []

    async def execute(self, stmt):
        self.statements.append(str(stmt))
        if len(self.statements) == 1:
            return MockResult(scalar_value=self.total)
        return MockResult(rows=self.rows)


class DocumentServiceTests(unittest.IsolatedAsyncioTestCase):
    async def test_create_document_allows_forced_duplicate_upload(self) -> None:
        session = MockSession()
        duplicate = SimpleNamespace(id=uuid.uuid4(), filename="existing.pdf")

        with patch(
            "app.services.document_service.check_duplicate",
            new=AsyncMock(return_value=duplicate),
        ) as check_duplicate_mock, patch(
            "app.services.document_service.write_file_to_disk", new=AsyncMock()
        ) as upload_mock:
            document = await create_document(
                session=session,
                tenant_id=uuid.uuid4(),
                teacher_id=uuid.uuid4(),
                filename="copy.pdf",
                file_bytes=b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n",
                mime_type="application/pdf",
                file_extension=".pdf",
                content_hash="hash-123",
                allow_duplicate=True,
            )

        self.assertTrue(session.committed)
        self.assertEqual(document.filename, "copy.pdf")
        self.assertTrue(document.storage_path.endswith(".pdf"))
        check_duplicate_mock.assert_not_awaited()
        upload_mock.assert_awaited_once()

    async def test_create_document_rejects_duplicate_when_not_forced(self) -> None:
        session = MockSession()
        duplicate = SimpleNamespace(id=uuid.uuid4(), filename="existing.pdf")

        with patch(
            "app.services.document_service.check_duplicate",
            new=AsyncMock(return_value=duplicate),
        ):
            with self.assertRaises(ValidationException):
                await create_document(
                    session=session,
                    tenant_id=uuid.uuid4(),
                    teacher_id=uuid.uuid4(),
                    filename="copy.pdf",
                    file_bytes=b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n",
                    mime_type="application/pdf",
                    file_extension=".pdf",
                    content_hash="hash-123",
                    allow_duplicate=False,
                )

    async def test_list_documents_searches_chunks_and_filters(self) -> None:
        session = RecordingSession()
        tenant_id = uuid.uuid4()
        teacher_id = uuid.uuid4()

        docs, total = await list_documents(
            session=session,
            tenant_id=tenant_id,
            teacher_id=teacher_id,
            search="algebra",
            chapter="Quadratics",
            uploaded_after="2026-05-01",
            limit=10,
            offset=0,
        )

        self.assertEqual(docs, [])
        self.assertEqual(total, 0)
        query_sql = "\n".join(session.statements)
        self.assertIn("document_chunks", query_sql)
        self.assertIn("like", query_sql.lower())
        self.assertIn("chapter", query_sql)
        self.assertIn("created_at", query_sql)
