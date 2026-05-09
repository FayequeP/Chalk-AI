import unittest
from unittest.mock import patch

from app.llm import gateway


class GatewayConfigTests(unittest.TestCase):
    def test_gateway_uses_locked_model_ids(self) -> None:
        self.assertEqual(gateway.BGE_M3_MODEL_ID, "BAAI/bge-m3")
        self.assertEqual(gateway.BEDROCK_QWEN_VL_MODEL_ID, "qwen.qwen3-vl-235b-a22b")

    def test_get_bedrock_client_uses_configured_iam_keys(self) -> None:
        gateway._bedrock_client = None
        settings = gateway._settings.model_copy(
            update={
                "aws_access_key_id": "test-access-key",
                "aws_secret_access_key": "test-secret-key",
                "aws_bearer_token_bedrock": "",
                "aws_region": "us-west-2",
            }
        )

        with (
            patch.object(gateway, "_settings", settings),
            patch.object(gateway.boto3, "client") as client,
        ):
            gateway._get_bedrock_client()

        client.assert_called_once()
        _, kwargs = client.call_args
        self.assertEqual(kwargs["region_name"], "us-west-2")
        self.assertEqual(kwargs["aws_access_key_id"], "test-access-key")
        self.assertEqual(kwargs["aws_secret_access_key"], "test-secret-key")

    def test_image_format_from_mime_type(self) -> None:
        self.assertEqual(gateway._image_format_from_mime_type("image/jpeg"), "jpeg")
        self.assertEqual(gateway._image_format_from_mime_type("image/png"), "png")
