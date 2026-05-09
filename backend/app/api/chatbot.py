from __future__ import annotations

import json
from datetime import UTC, datetime
from html import escape
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.utils import as_uuid
from app.core.database import get_session
from app.core.middleware import _get_request_id
from app.core.neon_auth import get_current_user
from app.core.response import error_response, success_response
from app.models.document import Document
from app.models.tenant import Tenant

router = APIRouter(prefix="/api/chat")


def _student_only_response(request: Request, current_user: dict):
    if current_user.get("role") == "student":
        return None
    return error_response(
        code="FORBIDDEN",
        message="Only students can access this resource",
        status_code=403,
        request_id=_get_request_id(request),
    )


# --- Story 5.1: Chat Message (SSE Streaming) ---


class ChatMessageRequest(BaseModel):
    question: str


def _format_sse_event(event: dict[str, Any]) -> str:
    return f"event: {event['type']}\ndata: {json.dumps(event)}\n\n"


@router.post("/message")
async def chat_message(
    request: Request,
    body: ChatMessageRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
) -> StreamingResponse:
    if forbidden := _student_only_response(request, current_user):
        raise HTTPException(status_code=403, detail="Only students can access this resource")

    if not body.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    tenant_id = as_uuid(current_user["tenant_id"])
    # Resolve tenant slug for RAG collection
    result = await session.execute(select(Tenant).where(Tenant.id == tenant_id))
    tenant = result.scalar_one_or_none()
    tenant_slug = tenant.slug if tenant else str(tenant_id)

    from app.services.chatbot_service import chat_stream

    async def event_stream():
        async for event in chat_stream(tenant_id, tenant_slug, body.question):
            yield _format_sse_event(event)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache"},
    )


# --- Story 5.1: KB Status Check ---


@router.get("/kb-status")
async def kb_status(
    request: Request,
    current_user: Annotated[dict, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_session)],
):
    if forbidden := _student_only_response(request, current_user):
        return forbidden

    tenant_id = as_uuid(current_user["tenant_id"])
    result = await session.execute(
        select(func.count(Document.id)).where(
            Document.tenant_id == tenant_id,
            Document.extraction_status == "complete",
        )
    )
    count = result.scalar() or 0
    return success_response(
        {"has_content": count > 0},
        request_id=_get_request_id(request),
    )


# --- Story 5.2: Anonymous Rating ---


class RateRequest(BaseModel):
    rating: str  # "up" or "down"
    tenant_id: str


@router.post("/rate")
async def rate_response(
    request: Request,
    body: RateRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
):
    if forbidden := _student_only_response(request, current_user):
        return forbidden

    if body.rating not in ("up", "down"):
        return error_response(
            code="VALIDATION_ERROR",
            message="Rating must be 'up' or 'down'",
            status_code=400,
            request_id=_get_request_id(request),
        )

    from app.core.redis_client import get_redis

    r = await get_redis()
    today = datetime.now(UTC).strftime("%Y-%m-%d")
    key = f"chat_rating:{body.tenant_id}:{today}:{body.rating}"
    await r.incr(key)

    return success_response(
        {"status": "recorded"},
        request_id=_get_request_id(request),
    )


# --- Story 5.2: Chat PDF Export ---


class ChatExportMessage(BaseModel):
    role: str
    content: str
    timestamp: str | None = None


class ChatExportRequest(BaseModel):
    messages: list[ChatExportMessage]


def _render_chat_html(messages: list[ChatExportMessage]) -> str:
    body: list[str] = ["<h1>Chat Session Export</h1>"]
    for msg in messages:
        role_label = "You" if msg.role == "user" else "AI Assistant"
        ts = (
            f' <span style="color:#888;font-size:12px">({escape(msg.timestamp)})</span>'
            if msg.timestamp
            else ""
        )
        body.append(
            f'<div style="margin-bottom:16px">'
            f"<p><strong>{role_label}</strong>{ts}</p>"
            f"<p>{escape(msg.content)}</p>"
            f"</div>"
        )
    return (
        '<!doctype html><html><head><meta charset="utf-8"><style>'
        "@page{size:A4;margin:24mm}body{font-family:Arial,sans-serif;color:#111827}"
        "h1{font-size:24px;color:#7c3aed}p{margin:4px 0;line-height:1.6}"
        "</style></head><body>" + "".join(body) + "</body></html>"
    )


@router.post("/export-pdf")
async def export_chat_pdf(
    request: Request,
    body: ChatExportRequest,
    current_user: Annotated[dict, Depends(get_current_user)],
):
    if forbidden := _student_only_response(request, current_user):
        return forbidden

    if not body.messages:
        return error_response(
            code="VALIDATION_ERROR",
            message="No messages to export",
            status_code=400,
            request_id=_get_request_id(request),
        )

    try:
        from weasyprint import HTML
    except Exception:
        return error_response(
            code="INTERNAL_ERROR",
            message="PDF rendering is unavailable",
            status_code=500,
            request_id=_get_request_id(request),
        )

    html = _render_chat_html(body.messages)
    pdf_bytes = HTML(string=html).write_pdf()

    # Messages processed → PDF generated → messages discarded. Zero persistence.
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="chalk-ai-chat-export.pdf"'},
    )
