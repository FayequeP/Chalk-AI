from __future__ import annotations

import asyncio
import uuid
from typing import TYPE_CHECKING, Any

from sqlalchemy import select

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal
from app.models.document import Document, DocumentChunk
from app.rag.chunking import chunk_pages
from app.rag.embedding import embed_chunks
from app.rag.extraction import extract_document, render_pdf_pages
from app.rag.vector_store import upsert_chunks

if TYPE_CHECKING:
    from fastapi import BackgroundTasks

_settings = get_settings()
OCR_REVIEW_CONFIDENCE_THRESHOLD = 70.0


def should_queue_ocr_review(confidence: Any) -> bool:
    return (
        isinstance(confidence, int | float)
        and float(confidence) < OCR_REVIEW_CONFIDENCE_THRESHOLD
    )


def low_confidence_ocr_pages(pages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [page for page in pages if should_queue_ocr_review(page.get("ocr_confidence"))]


async def _queue_low_confidence_ocr_pages(
    session,
    doc: Document,
    pages: list[dict[str, Any]],
) -> None:
    from app.services.ocr_review_service import create_review_item

    for page in low_confidence_ocr_pages(pages):
        page_number = page.get("page_number")
        image_url = (
            f"{doc.storage_path}#page={page_number}"
            if page_number is not None
            else doc.storage_path
        )
        await create_review_item(
            session,
            doc.tenant_id,
            None,
            image_url=image_url,
            extracted_text=page.get("text"),
            confidence=float(page["ocr_confidence"]),
            commit=False,
        )


def start_ingestion(
    document_id: str,
    tenant_id: str,
    background_tasks: BackgroundTasks | None = None,
) -> None:
    if background_tasks is not None:
        background_tasks.add_task(_run_ingestion, document_id, tenant_id)
    else:
        asyncio.create_task(_run_ingestion(document_id, tenant_id))


async def _run_ingestion(document_id: str, tenant_id: str) -> None:
    async with AsyncSessionLocal() as session:
        try:
            result = await session.execute(
                select(Document).where(
                    Document.id == uuid.UUID(document_id),
                    Document.tenant_id == uuid.UUID(tenant_id),
                )
            )
            doc = result.scalar_one_or_none()
            if doc is None:
                return

            doc.extraction_status = "processing"
            await session.commit()

            # Read from local disk
            from app.services.storage_service import read_file_from_disk

            try:
                file_bytes = read_file_from_disk(doc.storage_path)
            except Exception as e:
                doc.extraction_status = "failed"
                doc.extraction_error = f"File read failed: {e}"
                await session.commit()
                return

            extracted = extract_document(file_bytes, doc.mime_type)
            pages = extracted["pages"]

            if doc.mime_type in {"image/jpeg", "image/png"}:
                from app.rag.vision_ocr import ocr_image_with_confidence

                ocr_result = await ocr_image_with_confidence(file_bytes, mime_type=doc.mime_type)
                pages = [
                    {
                        "page_number": 1,
                        "section_title": None,
                        "text": ocr_result["text"],
                        "ocr_confidence": ocr_result["confidence"],
                    }
                ]
            elif doc.mime_type == "application/pdf" and extracted["is_scanned"]:
                from app.rag.vision_ocr import ocr_pdf_pages

                rendered = render_pdf_pages(file_bytes)
                pages = await ocr_pdf_pages(rendered)

            await _queue_low_confidence_ocr_pages(session, doc, pages)

            # Chunking
            chunk_dicts = await asyncio.to_thread(chunk_pages, pages, doc)

            # Save chunks to DB
            db_chunks = []
            for c in chunk_dicts:
                db_chunks.append(
                    DocumentChunk(
                        document_id=doc.id,
                        tenant_id=doc.tenant_id,
                        page_number=c.get("page_number"),
                        section_title=c.get("section_title"),
                        text=c["text"],
                        chunk_index=c["chunk_index"],
                    )
                )
            session.add_all(db_chunks)

            # Embeddings
            texts = [c["text"] for c in chunk_dicts]
            if texts:
                embeddings = await embed_chunks(texts)

                # Augment chunks with metadata for Qdrant
                for c in chunk_dicts:
                    c["filename"] = doc.filename
                    c["board"] = doc.board
                    c["subject"] = doc.subject
                    c["grade"] = doc.grade
                    c["chapter"] = doc.chapter
                    c["created_at"] = doc.created_at.isoformat()

                # Get tenant slug for Qdrant
                from app.models.tenant import Tenant

                tenant_result = await session.execute(
                    select(Tenant).where(Tenant.id == doc.tenant_id)
                )
                tenant = tenant_result.scalar_one_or_none()
                tenant_slug = tenant.slug if tenant else str(doc.tenant_id)

                await upsert_chunks(tenant_slug, chunk_dicts, embeddings)

            doc.chunk_count = len(chunk_dicts)
            doc.extraction_status = "complete"
            doc.extraction_error = None
            await session.commit()

        except Exception as e:
            try:
                await session.rollback()
            except Exception:
                pass

            # Re-fetch doc in new session to update status
            async with AsyncSessionLocal() as failure_session:
                result = await failure_session.execute(
                    select(Document).where(
                        Document.id == uuid.UUID(document_id),
                        Document.tenant_id == uuid.UUID(tenant_id),
                    )
                )
                doc = result.scalar_one_or_none()
                if doc:
                    doc.extraction_status = "failed"
                    doc.extraction_error = str(e)
                    await failure_session.commit()
