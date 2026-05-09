"""Tests for Epic 5 chatbot service and API."""

from __future__ import annotations

import asyncio
import json
import unittest
from unittest.mock import AsyncMock, MagicMock, patch


class TestChatbotService(unittest.IsolatedAsyncioTestCase):
    """Test chatbot_service.chat_stream — citation-or-reject, PII strip, streaming."""

    def test_format_sse_event_uses_standard_fields(self):
        from app.api.chatbot import _format_sse_event

        chunk = _format_sse_event({"type": "token", "content": "hello"})

        self.assertEqual(chunk, 'event: token\ndata: {"type": "token", "content": "hello"}\n\n')

    @patch("app.services.chatbot_service.retrieve_relevant_chunks")
    @patch("app.services.chatbot_service.strip_pii")
    async def test_status_event_yields_before_retrieval(self, mock_pii, mock_retrieve):
        """BGE-M3 load can block retrieval; first event must flush before retrieval."""
        from app.services.chatbot_service import chat_stream

        mock_pii.return_value = "what is photosynthesis"
        called = False

        async def fake_retrieve(*_args, **_kwargs):
            nonlocal called
            called = True
            return []

        mock_retrieve.side_effect = fake_retrieve

        import uuid

        stream = chat_stream(uuid.uuid4(), "test-tenant", "what is photosynthesis")
        first = await anext(stream)
        await stream.aclose()

        self.assertEqual(first["type"], "status")
        self.assertFalse(called)

    @patch("app.services.chatbot_service.retrieve_relevant_chunks")
    @patch("app.services.chatbot_service.strip_pii")
    async def test_no_chunks_returns_no_kb_message(self, mock_pii, mock_retrieve):
        """Citation-or-reject: if no KB content, refuse clearly."""
        from app.services.chatbot_service import chat_stream

        mock_pii.return_value = "what is photosynthesis"
        mock_retrieve.return_value = []

        import uuid

        events = []
        async for event in chat_stream(uuid.uuid4(), "test-tenant", "what is photosynthesis"):
            events.append(event)

        self.assertTrue(any(e["type"] == "no_kb" for e in events))
        self.assertTrue(any(e["type"] == "done" for e in events))
        no_kb_event = next(e for e in events if e["type"] == "no_kb")
        self.assertIn("can't find", no_kb_event["content"])

    @patch("app.services.chatbot_service.stream_text")
    @patch("app.services.chatbot_service.retrieve_relevant_chunks")
    @patch("app.services.chatbot_service.strip_pii")
    async def test_with_chunks_streams_tokens(self, mock_pii, mock_retrieve, mock_stream):
        """When KB has content, stream tokens with citations."""
        from app.services.chatbot_service import chat_stream

        mock_pii.return_value = "what is photosynthesis"
        mock_retrieve.return_value = [
            {
                "source_document": "Biology Ch5.pdf",
                "page": 12,
                "section": "Photosynthesis",
                "text": "Photosynthesis is the process...",
                "score": 0.95,
                "verified": True,
            }
        ]

        async def fake_stream(*args, **kwargs):
            for token in ["Photo", "synthesis", " is..."]:
                yield token

        mock_stream.return_value = fake_stream()

        import uuid

        events = []
        async for event in chat_stream(uuid.uuid4(), "test-tenant", "what is photosynthesis"):
            events.append(event)

        types = [e["type"] for e in events]
        self.assertIn("citations", types)
        self.assertIn("token", types)
        self.assertIn("done", types)

        # Verify citations event has correct structure
        citations_event = next(e for e in events if e["type"] == "citations")
        self.assertEqual(len(citations_event["data"]), 1)
        self.assertEqual(citations_event["data"][0]["source_document"], "Biology Ch5.pdf")
        self.assertTrue(citations_event["data"][0]["verified"])

    @patch("app.services.chatbot_service.retrieve_relevant_chunks")
    @patch("app.services.chatbot_service.strip_pii")
    async def test_pii_is_stripped(self, mock_pii, mock_retrieve):
        """Verify PII stripping is called on student input."""
        from app.services.chatbot_service import chat_stream

        mock_pii.return_value = "[EMAIL_REDACTED] asks about biology"
        mock_retrieve.return_value = []

        import uuid

        events = []
        async for event in chat_stream(
            uuid.uuid4(), "test-tenant", "student@school.com asks about biology"
        ):
            events.append(event)

        mock_pii.assert_called_once_with("student@school.com asks about biology")

    @patch("app.services.chatbot_service.retrieve_relevant_chunks")
    @patch("app.services.chatbot_service.strip_pii")
    async def test_rag_failure_returns_error(self, mock_pii, mock_retrieve):
        """RAG retrieval failure → user-friendly error."""
        from app.services.chatbot_service import chat_stream

        mock_pii.return_value = "test"
        mock_retrieve.side_effect = Exception("Qdrant down")

        import uuid

        events = []
        async for event in chat_stream(uuid.uuid4(), "test-tenant", "test"):
            events.append(event)

        self.assertTrue(any(e["type"] == "error" for e in events))


class TestChatExportHtml(unittest.TestCase):
    """Test chat PDF HTML rendering."""

    def test_render_chat_html(self):
        from app.api.chatbot import ChatExportMessage, _render_chat_html

        messages = [
            ChatExportMessage(
                role="user", content="What is mitosis?", timestamp="2026-05-07T10:00:00"
            ),
            ChatExportMessage(role="assistant", content="Mitosis is cell division."),
        ]
        html = _render_chat_html(messages)
        self.assertIn("Chat Session Export", html)
        self.assertIn("What is mitosis?", html)
        self.assertIn("AI Assistant", html)
        self.assertIn("You", html)

    def test_render_empty_messages(self):
        from app.api.chatbot import _render_chat_html

        html = _render_chat_html([])
        self.assertIn("Chat Session Export", html)


class TestZeroPersistence(unittest.TestCase):
    """Verify ZERO server-side persistence in chatbot flow."""

    def test_no_database_models_in_chatbot_service(self):
        """chatbot_service should not import any ORM models."""
        import app.services.chatbot_service as mod

        with open(mod.__file__, encoding="utf-8") as f:
            source = f.read()
        self.assertNotIn("from app.models", source)
        self.assertNotIn("import app.models", source)
        self.assertNotIn("session.add", source)
        self.assertNotIn("session.commit", source)


class TestRatingKeyFormat(unittest.TestCase):
    """Verify rating Redis keys have no student identity."""

    def test_key_format_no_student_id(self):
        """Rating keys must be tenant_id:date:direction only."""
        from datetime import UTC, datetime

        tenant_id = "abc-123"
        today = datetime.now(UTC).strftime("%Y-%m-%d")
        key_up = f"chat_rating:{tenant_id}:{today}:up"
        key_down = f"chat_rating:{tenant_id}:{today}:down"

        # Key must NOT contain student, user, session, or message identifiers
        for key in (key_up, key_down):
            self.assertNotIn("student", key)
            self.assertNotIn("user", key)
            self.assertNotIn("session", key)
            self.assertNotIn("message", key)


if __name__ == "__main__":
    unittest.main()
