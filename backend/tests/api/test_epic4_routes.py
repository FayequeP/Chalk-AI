from __future__ import annotations

import inspect
import unittest

from app.api import content as content_api
from app.api import student as student_api
from app.main import app
from app.services import content_generation_service, content_service, pdf_service


class Epic4RouteTests(unittest.TestCase):
    def test_epic4_routes_are_registered(self) -> None:
        paths = {route.path for route in app.routes}
        expected = {
            "/api/content/generate",
            "/api/content",
            "/api/content/save",
            "/api/content/export-pdf",
            "/api/content/{content_id}",
            "/api/content/{content_id}/share",
            "/api/student/materials",
            "/api/student/materials/{token}",
            "/api/student/materials/{token}/export-pdf",
        }
        self.assertTrue(expected.issubset(paths))

    def test_epic4_route_methods(self) -> None:
        methods_by_path: dict[str, set[str]] = {}
        for route in app.routes:
            if hasattr(route, "methods"):
                methods_by_path.setdefault(route.path, set()).update(route.methods)
        self.assertIn("POST", methods_by_path["/api/content/generate"])
        self.assertIn("GET", methods_by_path["/api/content"])
        self.assertIn("POST", methods_by_path["/api/content/save"])
        self.assertIn("POST", methods_by_path["/api/content/export-pdf"])
        self.assertIn("GET", methods_by_path["/api/content/{content_id}"])
        self.assertIn("POST", methods_by_path["/api/content/{content_id}/share"])
        self.assertIn("GET", methods_by_path["/api/student/materials"])
        self.assertIn("GET", methods_by_path["/api/student/materials/{token}"])
        self.assertIn("POST", methods_by_path["/api/student/materials/{token}/export-pdf"])

    def test_content_generation_uses_shared_rag_and_gateway(self) -> None:
        source = inspect.getsource(content_generation_service)
        for snippet in [
            "retrieve_relevant_chunks",
            "strip_pii",
            "load_prompt_template(\"content-agent.yaml\")",
            "generate_json",
            "validate_citations",
            "StateGraph",
            "document_ids=state[\"source_document_ids\"]",
        ]:
            self.assertIn(snippet, source)
        self.assertNotIn("boto3.client", source)

    def test_content_service_enforces_student_share_guards(self) -> None:
        source = inspect.getsource(content_service.get_student_material)
        self.assertIn("SharedContent.tenant_id == tenant_id", source)
        self.assertIn("SharedContent.share_token == token", source)
        self.assertIn("item.expires_at is None", source)
        self.assertIn("item.expires_at <= now", source)
        self.assertIn("This content is no longer available.", source)

    def test_review_patch_contracts(self) -> None:
        content_source = inspect.getsource(content_api)
        student_source = inspect.getsource(student_api)
        service_source = inspect.getsource(content_service)
        self.assertIn("source_docs: list[uuid.UUID]", content_source)
        self.assertIn("content_id: uuid.UUID", content_source)
        self.assertNotIn("uuid.UUID(content_id)", content_source)
        self.assertIn("teacher_only_response(request, current_user)", content_source)
        self.assertIn("data[\"regenerated\"]", content_source)
        self.assertIn("limit: int = 50", content_source)
        self.assertIn("limit: int = 50", student_source)
        self.assertIn("include_answer_key=False", student_source)
        self.assertIn("Content title is required", service_source)
        self.assertIn(".limit(limit)", service_source)
        self.assertIn(".offset(offset)", service_source)

    def test_pdf_service_lazy_imports_weasyprint(self) -> None:
        source = inspect.getsource(pdf_service.render_pdf_bytes)
        self.assertIn("from weasyprint import HTML", source)
        routes_source = "\n".join(inspect.getsource(route.endpoint) for route in app.routes)
        self.assertIn("application/pdf", routes_source)


if __name__ == "__main__":
    unittest.main()
