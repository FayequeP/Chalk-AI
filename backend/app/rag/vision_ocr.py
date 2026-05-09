from __future__ import annotations

import base64

from app.core.exceptions import InternalErrorException
from app.llm.gateway import vision_ocr as gateway_vision_ocr
from app.llm.pii_stripper import strip_pii


def normalize_ocr_result(raw_result: str | dict) -> dict:
    if isinstance(raw_result, dict):
        text = str(raw_result.get("text") or raw_result.get("extracted_text") or "")
        confidence = raw_result.get("confidence")
        return {
            "text": strip_pii(text),
            "confidence": float(confidence) if isinstance(confidence, int | float) else None,
        }
    return {"text": strip_pii(raw_result), "confidence": None}


async def ocr_image(image_bytes: bytes, mime_type: str = "image/png") -> str:
    try:
        result = await ocr_image_with_confidence(image_bytes, mime_type)
        return result["text"]
    except Exception as e:
        raise InternalErrorException(f"Vision OCR failed: {e}") from e


async def ocr_image_with_confidence(
    image_bytes: bytes,
    mime_type: str = "image/png",
) -> dict:
    base64_image = base64.b64encode(image_bytes).decode("utf-8")
    raw_result = await gateway_vision_ocr(base64_image, mime_type)
    return normalize_ocr_result(raw_result)


async def ocr_pdf_pages(pages: list[tuple[int, bytes]]) -> list[dict]:
    results = []
    for page_num, image_bytes in pages:
        result = await ocr_image_with_confidence(image_bytes, mime_type="image/png")
        results.append(
            {
                "page_number": page_num,
                "text": result["text"],
                "section_title": None,
                "ocr_confidence": result["confidence"],
            }
        )
    return results
