import json
import unittest

from fastapi import APIRouter, Query

from app.core.exceptions import NotFoundException
from app.core.response import success_response
from tests.conftest import create_test_client

test_router = APIRouter(prefix="/api/test")


@test_router.get("/validation")
async def validation_probe(required_value: int = Query(...)):
    return success_response(
        {"required_value": required_value},
        request_id="test-request",
    )


@test_router.get("/not-found")
async def not_found_probe():
    raise NotFoundException()


class HealthEndpointTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        from app.main import app

        if not any(route.path == "/api/test/validation" for route in app.routes):
            app.include_router(test_router)

    def test_health_endpoint_returns_wrapped_ok_status(self) -> None:
        with create_test_client() as client:
            response = client.get("/api/health")

        self.assertEqual(response.status_code, 200)

        payload = response.json()
        self.assertEqual(payload["data"], {"status": "ok"})
        self.assertIsNone(payload["error"])
        self.assertIn("request_id", payload["meta"])
        self.assertIn("timestamp", payload["meta"])

    def test_success_response_builds_standard_wrapper(self) -> None:
        response = success_response({"status": "ok"}, request_id="req-123")
        payload = json.loads(response.body)

        self.assertEqual(payload["data"], {"status": "ok"})
        self.assertIsNone(payload["error"])
        self.assertEqual(payload["meta"]["request_id"], "req-123")
        self.assertIn("timestamp", payload["meta"])

    def test_validation_errors_use_standard_wrapper(self) -> None:
        with create_test_client() as client:
            response = client.get("/api/test/validation")

        self.assertEqual(response.status_code, 400)

        payload = response.json()
        self.assertIsNone(payload["data"])
        self.assertEqual(payload["error"]["code"], "VALIDATION_ERROR")
        self.assertEqual(payload["error"]["message"], "Validation failed")
        self.assertIn("request_id", payload["meta"])
        self.assertIn("timestamp", payload["meta"])

    def test_app_exceptions_use_standard_wrapper(self) -> None:
        with create_test_client() as client:
            response = client.get("/api/test/not-found")

        self.assertEqual(response.status_code, 404)

        payload = response.json()
        self.assertIsNone(payload["data"])
        self.assertEqual(payload["error"]["code"], "NOT_FOUND")
        self.assertEqual(payload["error"]["message"], "Resource not found")
        self.assertIn("request_id", payload["meta"])
        self.assertIn("timestamp", payload["meta"])

    def test_unknown_routes_use_standard_wrapper(self) -> None:
        with create_test_client() as client:
            response = client.get("/api/does-not-exist")

        self.assertEqual(response.status_code, 404)

        payload = response.json()
        self.assertIsNone(payload["data"])
        self.assertEqual(payload["error"]["code"], "NOT_FOUND")
        self.assertIn("request_id", payload["meta"])
        self.assertIn("timestamp", payload["meta"])


if __name__ == "__main__":
    unittest.main()
