from __future__ import annotations

from dataclasses import dataclass
from http import HTTPStatus
from typing import Any


@dataclass(slots=True)
class AppException(Exception):
    code: str
    message: str
    status_code: int
    details: dict[str, Any] | None = None


class ValidationException(AppException):
    def __init__(
        self,
        message: str = "Validation failed",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            code="VALIDATION_ERROR",
            message=message,
            status_code=HTTPStatus.BAD_REQUEST,
            details=details,
        )


class UnauthorizedException(AppException):
    def __init__(self, message: str = "Authentication required") -> None:
        super().__init__(
            code="UNAUTHORIZED",
            message=message,
            status_code=HTTPStatus.UNAUTHORIZED,
        )


class ForbiddenException(AppException):
    def __init__(self, message: str = "Access denied") -> None:
        super().__init__(
            code="FORBIDDEN",
            message=message,
            status_code=HTTPStatus.FORBIDDEN,
        )


class NotFoundException(AppException):
    def __init__(self, message: str = "Resource not found") -> None:
        super().__init__(
            code="NOT_FOUND",
            message=message,
            status_code=HTTPStatus.NOT_FOUND,
        )


class ConflictException(AppException):
    def __init__(self, message: str = "Resource conflict") -> None:
        super().__init__(
            code="CONFLICT",
            message=message,
            status_code=HTTPStatus.CONFLICT,
        )


class InternalErrorException(AppException):
    def __init__(self, message: str = "Internal server error") -> None:
        super().__init__(
            code="INTERNAL_ERROR",
            message=message,
            status_code=HTTPStatus.INTERNAL_SERVER_ERROR,
        )


class LlmUnavailableException(AppException):
    def __init__(self, message: str = "LLM service unavailable") -> None:
        super().__init__(
            code="LLM_UNAVAILABLE",
            message=message,
            status_code=HTTPStatus.SERVICE_UNAVAILABLE,
        )
