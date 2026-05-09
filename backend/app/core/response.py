from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi.responses import JSONResponse


def build_meta(*, request_id: str | None) -> dict[str, str]:
    return {
        "request_id": request_id or "",
        "timestamp": datetime.now(UTC).isoformat(),
    }


def success_response(
    data: dict[str, Any],
    *,
    request_id: str | None,
    status_code: int = 200,
    **meta_extra: Any,
) -> JSONResponse:
    meta = build_meta(request_id=request_id)
    meta.update(meta_extra)
    return JSONResponse(
        status_code=status_code,
        content={
            "data": data,
            "meta": meta,
            "error": None,
        },
    )


def error_response(
    *,
    code: str,
    message: str,
    status_code: int,
    request_id: str | None,
    details: dict[str, Any] | None = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "data": None,
            "meta": build_meta(request_id=request_id),
            "error": {
                "code": code,
                "message": message,
                "details": details,
            },
        },
    )
