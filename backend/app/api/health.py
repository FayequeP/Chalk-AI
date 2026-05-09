from __future__ import annotations

from fastapi import APIRouter, Request

from app.core.response import success_response

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
async def health_check(request: Request):
    return success_response(
        {"status": "ok"},
        request_id=getattr(request.state, "request_id", None),
    )
