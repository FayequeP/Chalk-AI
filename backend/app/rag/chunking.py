from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.models.document import Document


CHUNK_WORD_COUNT = 500
CHUNK_WORD_OVERLAP = 50


def _split_text(text: str) -> list[str]:
    normalized_text = " ".join(text.split())
    words = text.split()
    if not words:
        return []
    if len(words) <= CHUNK_WORD_COUNT:
        return [normalized_text]

    chunks = []
    start = 0
    while start < len(words):
        end = min(start + CHUNK_WORD_COUNT, len(words))
        chunks.append(" ".join(words[start:end]))
        if end == len(words):
            break
        start = end - CHUNK_WORD_OVERLAP
    return chunks


def _chunk_pages_sync(
    pages: list[dict],
    document: Document,
) -> list[dict]:
    chunks: list[dict] = []
    for page in pages:
        text = (page.get("text") or "").strip()
        if not text:
            continue

        for chunk_text in _split_text(text):
            chunks.append(
                {
                    "tenant_id": str(document.tenant_id),
                    "document_id": str(document.id),
                    "teacher_id": str(document.teacher_id),
                    "page_number": page.get("page_number"),
                    "section_title": page.get("section_title"),
                    "text": chunk_text,
                    "chunk_index": len(chunks),
                    "board": document.board,
                    "subject": document.subject,
                    "grade": document.grade,
                    "chapter": document.chapter,
                    "filename": document.filename,
                    "created_at": document.created_at.isoformat(),
                }
            )

    return chunks


def chunk_pages(
    pages: list[dict],
    document: Document,
) -> list[dict]:
    return _chunk_pages_sync(pages, document)
