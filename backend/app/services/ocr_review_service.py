from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictException, NotFoundException, ValidationException
from app.models.ocr_review import OcrReviewItem


def serialize_ocr_item(item: OcrReviewItem) -> dict[str, Any]:
    return {
        "id": str(item.id),
        "tenant_id": str(item.tenant_id),
        "grading_session_id": str(item.grading_session_id) if item.grading_session_id else None,
        "image_url": item.image_url,
        "extracted_text": item.extracted_text,
        "confidence": float(item.confidence),
        "status": item.status,
        "teacher_correction": item.teacher_correction,
        "created_at": item.created_at.isoformat(),
    }


async def create_review_item(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    grading_session_id: uuid.UUID | None,
    *,
    image_url: str,
    extracted_text: str | None,
    confidence: float,
    commit: bool = True,
) -> OcrReviewItem:
    item = OcrReviewItem(
        tenant_id=tenant_id,
        grading_session_id=grading_session_id,
        image_url=image_url,
        extracted_text=extracted_text,
        confidence=Decimal(str(confidence)),
    )
    session.add(item)
    if commit:
        await session.commit()
        await session.refresh(item)
    else:
        await session.flush()
    return item


async def list_review_items(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    grading_session_id: uuid.UUID,
) -> list[OcrReviewItem]:
    result = await session.execute(
        select(OcrReviewItem)
        .where(
            OcrReviewItem.tenant_id == tenant_id,
            OcrReviewItem.grading_session_id == grading_session_id,
        )
        .order_by(OcrReviewItem.created_at.asc())
    )
    return list(result.scalars().all())


async def get_review_item(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    item_id: uuid.UUID,
) -> OcrReviewItem:
    result = await session.execute(
        select(OcrReviewItem).where(
            OcrReviewItem.id == item_id,
            OcrReviewItem.tenant_id == tenant_id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise NotFoundException("OCR review item not found")
    return item


async def accept_review_item(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    item_id: uuid.UUID,
) -> OcrReviewItem:
    item = await get_review_item(session, tenant_id, item_id)
    if item.status != "pending":
        raise ConflictException("OCR review item already resolved")
    item.status = "reviewed"
    await session.commit()
    await session.refresh(item)
    return item


async def correct_review_item(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    item_id: uuid.UUID,
    correction: str,
) -> OcrReviewItem:
    if not correction.strip():
        raise ValidationException("Correction text is required")
    item = await get_review_item(session, tenant_id, item_id)
    if item.status != "pending":
        raise ConflictException("OCR review item already resolved")
    item.teacher_correction = correction.strip()
    item.status = "reviewed"
    await session.commit()
    await session.refresh(item)
    return item


async def get_ocr_status(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    grading_session_id: uuid.UUID,
) -> dict[str, Any]:
    total_result = await session.execute(
        select(func.count()).where(
            OcrReviewItem.tenant_id == tenant_id,
            OcrReviewItem.grading_session_id == grading_session_id,
        )
    )
    pending_result = await session.execute(
        select(func.count()).where(
            OcrReviewItem.tenant_id == tenant_id,
            OcrReviewItem.grading_session_id == grading_session_id,
            OcrReviewItem.status == "pending",
        )
    )
    total = total_result.scalar() or 0
    pending = pending_result.scalar() or 0
    return {"total": total, "pending": pending, "resolved": pending == 0}
