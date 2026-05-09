from __future__ import annotations

import asyncio
import base64
import importlib
import json
import re
import os
from functools import partial
from threading import Lock
from typing import Any

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from app.core.config import get_settings
from app.core.exceptions import LlmUnavailableException

_settings = get_settings()
_bedrock_client = None
_bge_model = None
_bge_model_lock = Lock()

BEDROCK_QWEN_VL_MODEL_ID = "qwen.qwen3-vl-235b-a22b"
BEDROCK_QWEN_TEXT_MODEL_ID = "qwen.qwen3-235b-a22b-2507-v1:0"
BGE_M3_MODEL_ID = "BAAI/bge-m3"
BGE_M3_BATCH_SIZE = 8

_THINK_TAG_RE = re.compile(r"<think>[\s\S]*?</think>|^[\s\S]*?</think>", re.DOTALL)


def _get_bedrock_client():
    global _bedrock_client
    if _bedrock_client is None:
        client_kwargs: dict[str, Any] = {
            "region_name": _settings.aws_region,
            "config": Config(retries={"max_attempts": 3, "mode": "adaptive"}),
        }
        if _settings.aws_access_key_id and _settings.aws_secret_access_key:
            client_kwargs["aws_access_key_id"] = _settings.aws_access_key_id
            client_kwargs["aws_secret_access_key"] = _settings.aws_secret_access_key
        elif _settings.aws_bearer_token_bedrock:
            os.environ["AWS_BEARER_TOKEN_BEDROCK"] = _settings.aws_bearer_token_bedrock
        _bedrock_client = boto3.client(
            "bedrock-runtime",
            **client_kwargs,
        )
    return _bedrock_client


def _get_bge_model():
    global _bge_model
    if _bge_model is None:
        with _bge_model_lock:
            if _bge_model is None:
                sentence_transformers = importlib.import_module("sentence_transformers")
                SentenceTransformer = sentence_transformers.SentenceTransformer
                _bge_model = SentenceTransformer(BGE_M3_MODEL_ID)
    return _bge_model


def _encode_bge_texts(texts: list[str]) -> list[list[float]]:
    model = _get_bge_model()
    return model.encode(
        texts,
        batch_size=BGE_M3_BATCH_SIZE,
        normalize_embeddings=True,
        show_progress_bar=False,
    ).tolist()


async def invoke_model(
    model_id: str,
    body: dict[str, Any],
    max_retries: int = 2,
    timeout: float = 60.0,
) -> dict[str, Any]:
    client = _get_bedrock_client()
    last_error = None
    body_json = json.dumps(body)

    for attempt in range(max_retries + 1):
        try:
            loop = asyncio.get_event_loop()
            response = await asyncio.wait_for(
                loop.run_in_executor(
                    None,
                    partial(
                        client.invoke_model,
                        modelId=model_id,
                        body=body_json,
                        contentType="application/json",
                        accept="application/json",
                    ),
                ),
                timeout=timeout,
            )
            response_body = json.loads(response["body"].read())
            return response_body
        except TimeoutError:
            last_error = "Timeout"
        except ClientError as e:
            last_error = str(e)
        except Exception as e:
            last_error = str(e)

        if attempt < max_retries:
            wait = 2**attempt
            await asyncio.sleep(wait)

    raise LlmUnavailableException(
        f"Bedrock call failed after {max_retries + 1} attempts: {last_error}"
    )


async def converse_model(
    model_id: str,
    messages: list[dict[str, Any]],
    inference_config: dict[str, Any] | None = None,
    system: list[dict[str, str]] | None = None,
    max_retries: int = 2,
    timeout: float = 60.0,
) -> dict[str, Any]:
    client = _get_bedrock_client()
    last_error = None
    request: dict[str, Any] = {
        "modelId": model_id,
        "messages": messages,
        "inferenceConfig": inference_config or {},
    }
    if system:
        request["system"] = system

    for attempt in range(max_retries + 1):
        try:
            loop = asyncio.get_event_loop()
            response = await asyncio.wait_for(
                loop.run_in_executor(
                    None,
                    partial(client.converse, **request),
                ),
                timeout=timeout,
            )
            return response
        except TimeoutError:
            last_error = "Timeout"
        except ClientError as e:
            last_error = str(e)
        except Exception as e:
            last_error = str(e)

        if attempt < max_retries:
            wait = 2**attempt
            await asyncio.sleep(wait)

    raise LlmUnavailableException(
        f"Bedrock call failed after {max_retries + 1} attempts: {last_error}"
    )


async def generate_text(
    system_prompt: str,
    user_prompt: str,
    model_id: str = BEDROCK_QWEN_TEXT_MODEL_ID,
    max_retries: int = 2,
    timeout: float = 60.0,
) -> str:
    response = await converse_model(
        model_id,
        [
            {
                "role": "user",
                "content": [{"text": user_prompt}],
            }
        ],
        system=[{"text": system_prompt}],
        inference_config={"maxTokens": 4096, "temperature": 0.2},
        max_retries=max_retries,
        timeout=timeout,
    )
    content = response.get("output", {}).get("message", {}).get("content", [])
    if isinstance(content, list):
        raw = "\n".join(
            block.get("text", "") for block in content if isinstance(block, dict)
        ).strip()
    elif isinstance(content, str):
        raw = content.strip()
    else:
        choices = response.get("choices", [])
        raw = choices[0].get("message", {}).get("content", "").strip() if choices else ""
    # Strip Qwen3 thinking tags that can corrupt downstream JSON parsing
    return _THINK_TAG_RE.sub("", raw).strip()


async def stream_text(
    system_prompt: str,
    user_prompt: str,
    model_id: str = BEDROCK_QWEN_TEXT_MODEL_ID,
    timeout: float = 60.0,
):
    """Async generator that yields text tokens from Bedrock converse_stream."""
    client = _get_bedrock_client()
    request = {
        "modelId": model_id,
        "messages": [{"role": "user", "content": [{"text": user_prompt}]}],
        "system": [{"text": system_prompt}],
        "inferenceConfig": {"maxTokens": 4096, "temperature": 0.2},
    }
    loop = asyncio.get_event_loop()
    response = await asyncio.wait_for(
        loop.run_in_executor(None, partial(client.converse_stream, **request)),
        timeout=timeout,
    )
    in_think = False
    for event in response.get("stream", []):
        if "contentBlockDelta" in event:
            text = event["contentBlockDelta"].get("delta", {}).get("text", "")
            if not text:
                continue
            # Strip <think> blocks from streaming output
            if "<think>" in text:
                in_think = True
            if in_think:
                if "</think>" in text:
                    in_think = False
                    text = text.split("</think>", 1)[1]
                    if text:
                        yield text
                continue
            yield text


async def generate_json(
    system_prompt: str,
    user_prompt: str,
    model_id: str = BEDROCK_QWEN_TEXT_MODEL_ID,
    max_retries: int = 2,
    timeout: float = 60.0,
) -> dict[str, Any]:
    text = await generate_text(system_prompt, user_prompt, model_id, max_retries, timeout)
    try:
        return json.loads(text)
    except json.JSONDecodeError as exc:
        start = text.find("{")
        end = text.rfind("}")
        if start >= 0 and end > start:
            try:
                return json.loads(text[start : end + 1])
            except json.JSONDecodeError as fallback_exc:
                raise LlmUnavailableException("LLM did not return valid JSON") from fallback_exc
        raise LlmUnavailableException("LLM did not return valid JSON") from exc


async def embed_texts(
    texts: list[str],
    model_id: str = BGE_M3_MODEL_ID,
    input_type: str = "search_document",
    output_dimension: int = 1024,
    max_retries: int = 2,
    timeout: float = 300.0,
) -> list[list[float]]:
    if not texts:
        return []

    try:
        loop = asyncio.get_running_loop()
        embeddings = await asyncio.wait_for(
            loop.run_in_executor(
                None,
                _encode_bge_texts,
                texts,
            ),
            timeout=timeout,
        )
        if len(embeddings) != len(texts):
            raise LlmUnavailableException("Unexpected BGE-M3 embedding count")
        return embeddings
    except TimeoutError as exc:
        raise LlmUnavailableException(
            f"BGE-M3 embedding timeout after {timeout:.0f}s for {len(texts)} texts"
        ) from exc
    except LlmUnavailableException:
        raise
    except Exception as e:
        raise LlmUnavailableException(f"BGE-M3 embedding failed: {str(e)}") from e


def _image_format_from_mime_type(mime_type: str) -> str:
    if mime_type == "image/jpeg":
        return "jpeg"
    if mime_type == "image/png":
        return "png"
    return "png"


async def vision_ocr(
    image_base64: str,
    mime_type: str = "image/png",
    model_id: str = BEDROCK_QWEN_VL_MODEL_ID,
) -> str:
    if image_base64.startswith("data:"):
        image_base64 = image_base64.split(",", 1)[1]
    image_bytes = base64.b64decode(image_base64)
    messages = [
        {
            "role": "user",
            "content": [
                {
                    "text": (
                        "Extract all text from this document image. "
                        "Return only the extracted text, preserving layout and formatting "
                        "as much as possible. "
                        "Do not add any commentary "
                        "or explanation."
                    ),
                },
                {
                    "image": {
                        "format": _image_format_from_mime_type(mime_type),
                        "source": {"bytes": image_bytes},
                    },
                },
            ],
        }
    ]
    response = await converse_model(
        model_id,
        messages,
        inference_config={"maxTokens": 4096},
    )
    choices = response.get("choices", [])
    if choices:
        return choices[0].get("message", {}).get("content", "")
    # Qwen might return in different format
    content = response.get("output", {}).get("message", {}).get("content", [])
    if isinstance(content, list):
        return "\n".join(
            block.get("text", "") for block in content if isinstance(block, dict)
        ).strip()
    return response.get("output", {}).get("message", {}).get("content", "")
