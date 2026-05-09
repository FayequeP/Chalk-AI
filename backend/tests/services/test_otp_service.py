import unittest
from unittest.mock import patch

from app.services.otp_service import (
    MAX_ATTEMPTS,
    OTPCooldownError,
    OTPInvalidError,
    generate_and_store_otp,
    verify_otp,
)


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


class OTPServiceTests(unittest.TestCase):
    def _mock_redis(self):
        self.mock_redis = MockRedis()
        patcher = patch("app.services.otp_service.get_redis", return_value=self.mock_redis)
        patcher.start()
        self.addCleanup(patcher.stop)

    def setUp(self):
        self._mock_redis()

    def test_generate_otp_stores_hashed_value(self):
        import asyncio

        async def _run():
            otp = await generate_and_store_otp("test@school.edu")
            self.assertEqual(len(otp), 6)
            self.assertTrue(otp.isdigit())
            stored = await self.mock_redis.get("otp:test@school.edu")
            self.assertIsNotNone(stored)
            self.assertNotEqual(stored, otp)

        asyncio.run(_run())

    def test_cooldown_blocks_resend(self):
        import asyncio

        async def _run():
            await generate_and_store_otp("test@school.edu")
            with self.assertRaises(OTPCooldownError) as ctx:
                await generate_and_store_otp("test@school.edu")
            self.assertEqual(ctx.exception.retry_after, 30)

        asyncio.run(_run())

    def test_verify_correct_otp(self):
        import asyncio

        async def _run():
            otp = await generate_and_store_otp("test@school.edu")
            result = await verify_otp("test@school.edu", otp)
            self.assertTrue(result["verified"])
            stored = await self.mock_redis.get("otp:test@school.edu")
            self.assertIsNone(stored)

        asyncio.run(_run())

    def test_verify_wrong_otp_tracks_attempts(self):
        import asyncio

        async def _run():
            await generate_and_store_otp("test@school.edu")
            with self.assertRaises(OTPInvalidError) as ctx:
                await verify_otp("test@school.edu", "000000")
            self.assertFalse(ctx.exception.exhausted)
            self.assertEqual(ctx.exception.remaining_attempts, 2)

        asyncio.run(_run())

    def test_max_attempts_invalidates_otp(self):
        import asyncio

        async def _run():
            await generate_and_store_otp("test@school.edu")
            for i in range(MAX_ATTEMPTS):
                try:
                    await verify_otp("test@school.edu", "000000")
                except OTPInvalidError as exc:
                    if i == MAX_ATTEMPTS - 1:
                        self.assertTrue(exc.exhausted)
                        self.assertEqual(exc.remaining_attempts, 0)

            stored = await self.mock_redis.get("otp:test@school.edu")
            self.assertIsNone(stored)

        asyncio.run(_run())


if __name__ == "__main__":
    unittest.main()
