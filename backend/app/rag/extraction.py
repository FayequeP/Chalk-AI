from __future__ import annotations

import io
from typing import TYPE_CHECKING

from app.core.exceptions import InternalErrorException
from app.llm.pii_stripper import strip_pii

if TYPE_CHECKING:
    pass


def extract_pdf_text(file_bytes: bytes) -> list[dict]:
    import fitz  # PyMuPDF

    pages = []
    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        for page_num, page in enumerate(doc, start=1):
            text = page.get_text()
            pages.append(
                {
                    "page_number": page_num,
                    "text": strip_pii(text),
                    "is_scanned": len(text.strip()) < 50,
                }
            )
        doc.close()
    except Exception as e:
        raise InternalErrorException(f"PDF extraction failed: {e}") from e
    return pages


def render_pdf_pages(file_bytes: bytes) -> list[tuple[int, bytes]]:
    import fitz

    images = []
    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        for page_num, page in enumerate(doc, start=1):
            pix = page.get_pixmap(dpi=96)
            images.append((page_num, pix.tobytes("png")))
        doc.close()
    except Exception as e:
        raise InternalErrorException(f"PDF rendering failed: {e}") from e
    return images


def extract_docx_text(file_bytes: bytes) -> list[dict]:
    from docx import Document

    paragraphs = []
    try:
        doc = Document(io.BytesIO(file_bytes))
        for para in doc.paragraphs:
            style = para.style.name if para.style else "Normal"
            text = strip_pii(para.text)
            if text.strip():
                paragraphs.append(
                    {
                        "page_number": None,
                        "section_title": style if "heading" in style.lower() else None,
                        "text": text,
                    }
                )
    except Exception as e:
        raise InternalErrorException(f"DOCX extraction failed: {e}") from e
    return paragraphs


def extract_txt_text(file_bytes: bytes) -> list[dict]:
    import chardet

    detected = chardet.detect(file_bytes)
    encoding = detected.get("encoding") or "utf-8"
    try:
        text = file_bytes.decode(encoding)
    except UnicodeDecodeError:
        text = file_bytes.decode("utf-8", errors="replace")

    return [{"page_number": None, "section_title": None, "text": strip_pii(text)}]


def detect_pdf_is_scanned(file_bytes: bytes) -> bool:
    pages = extract_pdf_text(file_bytes)
    if not pages:
        return True
    # If average text length per page is very low, likely scanned
    avg_len = sum(len(p["text"].strip()) for p in pages) / len(pages)
    return avg_len < 100


def extract_document(file_bytes: bytes, mime_type: str) -> dict:
    if mime_type == "application/pdf":
        pages = extract_pdf_text(file_bytes)
        is_scanned = detect_pdf_is_scanned(file_bytes)
        return {"pages": pages, "is_scanned": is_scanned}
    elif mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        paragraphs = extract_docx_text(file_bytes)
        return {"pages": paragraphs, "is_scanned": False}
    elif mime_type == "text/plain":
        text = extract_txt_text(file_bytes)
        return {"pages": text, "is_scanned": False}
    elif mime_type in {"image/jpeg", "image/png"}:
        return {"pages": [], "is_scanned": True}
    else:
        raise InternalErrorException(f"Unsupported MIME type for extraction: {mime_type}")
