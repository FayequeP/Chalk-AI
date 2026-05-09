import unittest
import uuid
from datetime import UTC, datetime

from app.core.auth import create_session_token, create_temp_token, decode_token

from app.core.exceptions import UnauthorizedException


class JWTEncodeDecodeTests(unittest.TestCase):
    def test_session_token_round_trip(self):
        user_id = uuid.uuid4()
        tenant_id = uuid.uuid4()
        token = create_session_token(user_id, tenant_id, "teacher")
        payload = decode_token(token)
        self.assertEqual(payload["user_id"], str(user_id))
        self.assertEqual(payload["tenant_id"], str(tenant_id))
        self.assertEqual(payload["role"], "teacher")
        self.assertIn("exp", payload)
        self.assertIn("iat", payload)

    def test_temp_token_round_trip(self):
        token = create_temp_token("student@school.edu")
        payload = decode_token(token)
        self.assertEqual(payload["email"], "student@school.edu")
        self.assertEqual(payload["type"], "temp")

    def test_expired_token_raises(self):
        from app.core.auth import _encode

        payload = {
            "user_id": str(uuid.uuid4()),
            "tenant_id": str(uuid.uuid4()),
            "role": "student",
            "iat": datetime.now(UTC).timestamp(),
            "exp": datetime.now(UTC).timestamp() - 1,
        }
        token = _encode(payload)
        with self.assertRaises(UnauthorizedException) as ctx:
            decode_token(token)
        self.assertIn("expired", str(ctx.exception.message).lower())

    def test_malformed_token_raises(self):
        with self.assertRaises(UnauthorizedException):
            decode_token("not.a.token")


if __name__ == "__main__":
    unittest.main()
