from __future__ import annotations

import uuid

from fastapi import Request
from fastapi.responses import JSONResponse

from app.core.middleware import _get_request_id
from app.core.response import error_response


def as_uuid(value) -> uuid.UUID:
    if isinstance(value, uuid.UUID):
        return value
    return uuid.UUID(str(value))


def teacher_only_response(request: Request, current_user: dict) -> JSONResponse | None:
    if current_user.get("role") == "teacher":
        return None
    return error_response(
        code="FORBIDDEN",
        message="Only teachers can access this resource",
        status_code=403,
        request_id=_get_request_id(request),
    )
