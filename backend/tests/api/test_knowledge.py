from __future__ import annotations

import sys
import unittest
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

from app.core.database import get_session
from app.core.neon_auth import get_current_user
from app.main import app
from tests.conftest import create_test_client


class DummySession:
    pass


class KnowledgeApiTests(unittest.TestCase):
    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def _override_user(self, user: dict) -> None:
        app.dependency_overrides[get_current_user] = lambda: user
        app.dependency_overrides[get_session] = lambda: DummySession()

    def test_teacher_can_force_duplicate_upload(self) -> None:
        tenant_id = uuid.uuid4()
        teacher_id = uuid.uuid4()
        user = {
            "role": "teacher",
            "tenant_id": str(tenant_id),
            "user_id": str(teacher_id),
        }
        self._override_user(user)

        created_doc = SimpleNamespace(
            id=uuid.uuid4(),
            filename="copy.pdf",
            mime_type="application/pdf",
            file_size_bytes=16,
            extraction_status="pending",
        )

        start_mock = Mock()
        with patch(
            "app.services.storage_service.compute_sha256", return_value="hash-123"
        ), patch(
            "app.services.storage_service.validate_file",
            return_value=("application/pdf", ".pdf"),
        ), patch(
            "app.services.document_service.check_duplicate", new=AsyncMock()
        ) as duplicate_mock, patch(
            "app.services.document_service.create_document",
            new=AsyncMock(return_value=created_doc),
        ) as create_mock, patch.dict(
            sys.modules,
            {"app.services.ingestion_service": SimpleNamespace(start_ingestion=start_mock)},
        ):
            with create_test_client() as client:
                response = client.post(
                    "/api/documents/upload?force=true",
                    files={
                        "file": (
                            "copy.pdf",
                            b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n",
                            "application/pdf",
                        )
                    },
                )

        self.assertEqual(response.status_code, 201)
        payload = response.json()
        self.assertTrue(payload["data"]["duplicate_warning"] is False)
        self.assertEqual(create_mock.call_args.kwargs["allow_duplicate"], True)
        self.assertEqual(create_mock.call_args.kwargs["content_hash"], "hash-123")
        duplicate_mock.assert_not_awaited()
        start_mock.assert_called_once()

    def test_teacher_gets_duplicate_warning_without_force(self) -> None:
        tenant_id = uuid.uuid4()
        teacher_id = uuid.uuid4()
        user = {
            "role": "teacher",
            "tenant_id": str(tenant_id),
            "user_id": str(teacher_id),
        }
        self._override_user(user)

        duplicate_doc = SimpleNamespace(
            id=uuid.uuid4(),
            filename="existing.pdf",
            mime_type="application/pdf",
            file_size_bytes=16,
            extraction_status="complete",
        )

        with patch(
            "app.services.storage_service.compute_sha256", return_value="hash-123"
        ), patch(
            "app.services.storage_service.validate_file",
            return_value=("application/pdf", ".pdf"),
        ), patch(
            "app.services.document_service.check_duplicate",
            new=AsyncMock(return_value=duplicate_doc),
        ), patch(
            "app.services.document_service.create_document", new=AsyncMock()
        ) as create_mock:
            with create_test_client() as client:
                response = client.post(
                    "/api/documents/upload",
                    files={
                        "file": (
                            "copy.pdf",
                            b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n",
                            "application/pdf",
                        )
                    },
                )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertTrue(payload["data"]["duplicate_warning"])
        self.assertEqual(payload["data"]["duplicate_id"], str(duplicate_doc.id))
        create_mock.assert_not_awaited()

    def test_stats_route_is_not_shadowed_by_document_detail(self) -> None:
        tenant_id = uuid.uuid4()
        teacher_id = uuid.uuid4()
        user = {
            "role": "teacher",
            "tenant_id": tenant_id,
            "user_id": teacher_id,
        }
        self._override_user(user)
        recent_doc = SimpleNamespace(
            id=uuid.uuid4(),
            filename="notes.pdf",
            mime_type="application/pdf",
            chunk_count=3,
            board="CBSE",
            subject="Math",
            grade="10",
            chapter="Quadratics",
        )

        with patch(
            "app.api.knowledge.get_document_stats",
            new=AsyncMock(return_value={"total": 1, "recent": [recent_doc]}),
        ) as stats_mock, patch("app.api.knowledge.get_document", new=AsyncMock()) as detail_mock:
            with create_test_client() as client:
                response = client.get("/api/documents/stats")

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["data"]["total"], 1)
        self.assertEqual(payload["data"]["recent"][0]["filename"], "notes.pdf")
        stats_mock.assert_awaited_once()
        detail_mock.assert_not_awaited()

    def test_student_cannot_access_document_management_endpoints(self) -> None:
        tenant_id = uuid.uuid4()
        student_id = uuid.uuid4()
        user = {
            "role": "student",
            "tenant_id": str(tenant_id),
            "user_id": str(student_id),
        }
        self._override_user(user)
        document_id = uuid.uuid4()

        with create_test_client() as client:
            responses = {
                "list": client.get("/api/documents"),
                "detail": client.get(f"/api/documents/{document_id}"),
                "retry": client.post(f"/api/documents/{document_id}/retry-extraction"),
                "stats": client.get("/api/documents/stats"),
            }

        for name, response in responses.items():
            with self.subTest(endpoint=name):
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.json()["error"]["code"], "FORBIDDEN")
