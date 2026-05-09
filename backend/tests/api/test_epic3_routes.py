from __future__ import annotations

import inspect
import unittest

from app.api import grading as grading_api
from app.api import rubrics as rubrics_api
from app.llm import gateway
from app.main import app
from app.services import audit_service, grading_service, ocr_review_service, rubric_service


class Epic3RouteTests(unittest.TestCase):
    def test_epic3_routes_are_registered(self) -> None:
        paths = {route.path for route in app.routes}
        expected = {
            "/api/rubrics",
            "/api/rubrics/{rubric_id}",
            "/api/rubrics/{rubric_id}/duplicate",
            "/api/grading/submit",
            "/api/grading/submit-upload",
            "/api/grading/history",
            "/api/grading/stats",
            "/api/grading/activity",
            "/api/grading/{grading_session_id}",
            "/api/grading/{grading_session_id}/start-review",
            "/api/grading/{grading_session_id}/approve",
            "/api/grading/{grading_session_id}/edit",
            "/api/grading/{grading_session_id}/reject",
            "/api/grading/{grading_session_id}/audit",
            "/api/grading/{grading_session_id}/ocr-review",
            "/api/grading/{grading_session_id}/ocr-status",
            "/api/grading/ocr-review/{item_id}/accept",
            "/api/grading/ocr-review/{item_id}/correct",
        }
        self.assertTrue(expected.issubset(paths))

    def test_rubric_crud_duplicate_and_template_contracts(self) -> None:
        methods_by_path: dict[str, set[str]] = {}
        for route in app.routes:
            if hasattr(route, "methods"):
                methods_by_path.setdefault(route.path, set()).update(route.methods)
        self.assertIn("POST", methods_by_path["/api/rubrics"])
        self.assertIn("GET", methods_by_path["/api/rubrics"])
        self.assertIn("GET", methods_by_path["/api/rubrics/{rubric_id}"])
        self.assertIn("PUT", methods_by_path["/api/rubrics/{rubric_id}"])
        self.assertIn("DELETE", methods_by_path["/api/rubrics/{rubric_id}"])
        self.assertIn("POST", methods_by_path["/api/rubrics/{rubric_id}/duplicate"])
        self.assertGreaterEqual(len(rubric_service.STARTER_TEMPLATES), 5)

    def test_grading_upload_route_contract(self) -> None:
        api_source = inspect.getsource(grading_api.submit_grading_upload_api)
        for snippet in [
            "Form(...)",
            "UploadFile",
            "_extract_uploaded_answer",
            "submit_for_grading",
            "_queue_grading_ocr_review_items",
        ]:
            self.assertIn(snippet, api_source)

    def test_history_stats_filter_contracts(self) -> None:
        history_source = inspect.getsource(grading_service.list_history)
        stats_source = inspect.getsource(grading_service.grading_stats)
        api_source = inspect.getsource(grading_api.history_api)
        for snippet in [
            "status",
            "rubric_id",
            "subject",
            "date_from",
            "date_to",
            "limit",
            "offset",
        ]:
            self.assertIn(snippet, history_source)
            self.assertIn(snippet, api_source)
        for snippet in ["papers_graded_today", "avg_confidence", "avg_review_seconds"]:
            self.assertIn(snippet, stats_source)
        self.assertIn("escape=LIKE_ESCAPE", history_source)
        self.assertIn("GradingSession.status.in_(graded_statuses)", stats_source)

    def test_audit_and_ocr_service_contracts(self) -> None:
        audit_source = inspect.getsource(audit_service.write_audit_log)
        ocr_source = inspect.getsource(ocr_review_service)
        self.assertIn("session.add(log)", audit_source)
        self.assertNotIn(".delete(", audit_source)
        self.assertNotIn(".update(", audit_source)
        for snippet in [
            "create_review_item",
            "list_review_items",
            "accept_review_item",
            "correct_review_item",
            "get_ocr_status",
            "ConflictException",
            'OcrReviewItem.status == "pending"',
        ]:
            self.assertIn(snippet, ocr_source)

    def test_rubric_api_returns_last_used_metadata(self) -> None:
        source = inspect.getsource(rubrics_api.list_rubrics_api)
        self.assertIn("rubric_last_used_map", source)
        self.assertIn("last_used.get", source)

    def test_gateway_uses_bedrock_system_parameter(self) -> None:
        source = inspect.getsource(gateway.generate_text)
        gateway_source = inspect.getsource(gateway)
        self.assertIn('system=[{"text": system_prompt}]', source)
        self.assertIn('[{"text": user_prompt}]', source)
        self.assertNotIn("system_prompt}\\n\\n{user_prompt", source)
        self.assertIn("partial(", gateway_source)
        self.assertIn("client.invoke_model", gateway_source)
        self.assertIn("partial(client.converse", gateway_source)

    def test_audit_migration_revokes_update_delete(self) -> None:
        with open(
            "migrations/versions/3_1_3_6_create_epic3_grading.py",
            encoding="utf-8",
        ) as migration:
            self.assertIn(
                "REVOKE UPDATE, DELETE ON audit_log FROM PUBLIC",
                migration.read(),
            )


if __name__ == "__main__":
    unittest.main()
