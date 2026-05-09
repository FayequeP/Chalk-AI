import unittest
import uuid
from unittest.mock import patch

from app.core.auth import create_session_token, create_temp_token

from app.core.config import get_settings
from tests.conftest import create_test_client

_settings = get_settings()


class MockResult:
    def __init__(self, scalar):
        self._scalar = scalar

    def scalar_one_or_none(self):
        return self._scalar


class MockAsyncSession:
    def __init__(self, user=None, tenant=None):
        self._user = user
        self._tenant = tenant
        self.committed = False
        self.flushed = False

    async def execute(self, stmt):
        stmt_str = str(stmt)
        if "slug" in stmt_str and "tenants" in stmt_str.lower():
            return MockResult(self._tenant)
        if "email" in stmt_str and "users" in stmt_str.lower():
            return MockResult(self._user)
        return MockResult(None)

    async def flush(self):
        self.flushed = True

    async def commit(self):
        self.committed = True

    async def refresh(self, obj):
        pass

    def add(self, obj):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        pass


class MockRedis:
    def __init__(self):
        self.store = {}
        self.ttls = {}

    async def get(self, key):
        return self.store.get(key)

    async def exists(self, key):
        return 1 if key in self.store else 0

    async def ttl(self, key):
        return self.ttls.get(key, 0)

    async def set(self, key, value, *, ex=None, **kwargs):
        self.store[key] = value
        if ex is not None:
            self.ttls[key] = ex

    async def delete(self, *keys):
        for k in keys:
            self.store.pop(k, None)
            self.ttls.pop(k, None)

    def pipeline(self):
        return MockPipeline(self)


class MockPipeline:
    def __init__(self, redis):
        self._redis = redis
        self._ops = []

    def set(self, key, value, *, ex=None):
        self._ops.append(("set", key, value, ex))
        return self

    def delete(self, *keys):
        self._ops.append(("delete", keys))
        return self

    async def execute(self):
        for op in self._ops:
            if op[0] == "set":
                await self._redis.set(op[1], op[2], ex=op[3])
            elif op[0] == "delete":
                await self._redis.delete(*op[1])
        return []


def _make_mock_redis():
    return MockRedis()


def _make_mock_db_factory(user=None, tenant=None):
    def factory():
        return MockAsyncSession(user=user, tenant=tenant)

    return factory


class AuthIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.mock_redis = MockRedis()
        self.redis_patcher = patch(
            "app.services.otp_service.get_redis",
            return_value=self.mock_redis,
        )
        self.redis_patcher.start()

    def tearDown(self):
        self.redis_patcher.stop()

    def _client(self):
        return create_test_client()

    def test_otp_send_returns_wrapped_success(self):
        with self._client() as client:
            response = client.post("/api/auth/otp/send", json={"email": "teacher@school.edu"})
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["data"]["message"], "OTP sent")
        self.assertIsNone(payload["error"])
        self.assertIn("retryAfter", payload["meta"])

    def test_otp_send_cooldown(self):
        with self._client() as client:
            client.post("/api/auth/otp/send", json={"email": "teacher@school.edu"})
            response = client.post("/api/auth/otp/send", json={"email": "teacher@school.edu"})
        self.assertEqual(response.status_code, 429)
        payload = response.json()
        self.assertEqual(payload["error"]["code"], "OTP_COOLDOWN")
        self.assertIn("retryAfter", payload["error"]["details"])

    def test_otp_verify_existing_user_returns_jwt(self):
        tenant_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_user = type("User", (), {
            "id": user_id,
            "tenant_id": tenant_id,
            "email": "teacher@school.edu",
            "role": "teacher",
            "name": "Mrs. Sharma",
        })()
        mock_tenant = type("Tenant", (), {"id": tenant_id})()

        db_patcher = patch(
            "app.api.auth.AsyncSessionLocal",
            _make_mock_db_factory(user=mock_user, tenant=mock_tenant),
        )
        db_patcher.start()
        self.addCleanup(db_patcher.stop)

        # Generate OTP first
        with self._client() as client:
            send_resp = client.post("/api/auth/otp/send", json={"email": "teacher@school.edu"})
        self.assertEqual(send_resp.status_code, 200)
        otp = None
        for k, v in self.mock_redis.store.items():
            if k.startswith("otp:"):
                # brute force 6-digit from stored hash using pepper
                from app.services.otp_service import _hash_otp
                for i in range(1000000):
                    candidate = f"{i:06d}"
                    if _hash_otp(candidate) == v:
                        otp = candidate
                        break
        self.assertIsNotNone(otp)

        with self._client() as client:
            response = client.post(
                "/api/auth/otp/verify",
                json={"email": "teacher@school.edu", "otp": otp},
            )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("token", payload["data"])
        self.assertEqual(payload["data"]["user"]["role"], "teacher")

    def test_otp_verify_new_user_returns_temp_token(self):
        tenant_id = uuid.uuid4()
        mock_tenant = type("Tenant", (), {"id": tenant_id})()

        db_patcher = patch(
            "app.api.auth.AsyncSessionLocal",
            _make_mock_db_factory(user=None, tenant=mock_tenant),
        )
        db_patcher.start()
        self.addCleanup(db_patcher.stop)

        with self._client() as client:
            client.post("/api/auth/otp/send", json={"email": "new@school.edu"})

        otp = None
        for k, v in self.mock_redis.store.items():
            if k.startswith("otp:"):
                from app.services.otp_service import _hash_otp
                for i in range(1000000):
                    candidate = f"{i:06d}"
                    if _hash_otp(candidate) == v:
                        otp = candidate
                        break
        self.assertIsNotNone(otp)

        with self._client() as client:
            response = client.post(
                "/api/auth/otp/verify",
                json={"email": "new@school.edu", "otp": otp},
            )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertTrue(payload["data"]["isNewUser"])
        self.assertIn("tempToken", payload["data"])

    def test_register_with_temp_token_creates_user(self):
        tenant_id = uuid.uuid4()
        mock_tenant = type("Tenant", (), {
            "id": tenant_id,
            "salt_key": "dev-salt",
        })()

        db_patcher = patch(
            "app.api.auth.AsyncSessionLocal",
            _make_mock_db_factory(user=None, tenant=mock_tenant),
        )
        db_patcher.start()
        self.addCleanup(db_patcher.stop)

        temp_token = create_temp_token("new@school.edu")

        with self._client() as client:
            response = client.post(
                "/api/auth/register",
                json={
                    "tempToken": temp_token,
                    "role": "student",
                    "name": "Rahul Kumar",
                },
            )
        self.assertEqual(response.status_code, 201)
        payload = response.json()
        self.assertIn("token", payload["data"])
        self.assertEqual(payload["data"]["user"]["role"], "student")

    def test_me_endpoint_returns_current_user(self):
        tenant_id = uuid.uuid4()
        user_id = uuid.uuid4()
        token = create_session_token(user_id, tenant_id, "teacher")

        with self._client() as client:
            response = client.get(
                "/api/auth/me",
                headers={"Authorization": f"Bearer {token}"},
            )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(str(user_id), payload["data"]["id"])
        self.assertEqual("teacher", payload["data"]["role"])

    def test_invalid_otp_verify_tracks_attempts(self):
        with self._client() as client:
            client.post("/api/auth/otp/send", json={"email": "teacher@school.edu"})
            response = client.post(
                "/api/auth/otp/verify",
                json={"email": "teacher@school.edu", "otp": "000000"},
            )
        self.assertEqual(response.status_code, 401)
        payload = response.json()
        self.assertEqual(payload["error"]["code"], "OTP_INVALID")
        self.assertIn("remainingAttempts", payload["error"]["details"])


if __name__ == "__main__":
    unittest.main()
