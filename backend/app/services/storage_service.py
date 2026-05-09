from __future__ import annotations

import hashlib
import uuid
import zipfile
from io import BytesIO
from pathlib import Path
from typing import TYPE_CHECKING

from app.core.config import get_settings
from app.core.exceptions import InternalErrorException

if TYPE_CHECKING:
    from starlette.datastructures import UploadFile

_settings = get_settings()

ALLOWED_MIME_TYPES_BY_EXTENSION = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
}
MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB


def _get_uploads_dir() -> Path:
    if _settings.uploads_dir:
        return Path(_settings.uploads_dir)
    backend_dir = Path(__file__).resolve().parents[2]
    return backend_dir / "uploads"


def compute_sha256(file_bytes: bytes) -> str:
    return hashlib.sha256(file_bytes).hexdigest()


def _looks_like_docx(file_bytes: bytes) -> bool:
    if not zipfile.is_zipfile(BytesIO(file_bytes)):
        return False

    try:
        with zipfile.ZipFile(BytesIO(file_bytes)) as archive:
            names = set(archive.namelist())
    except Exception:
        return False

    return "[Content_Types].xml" in names and any(name.startswith("word/") for name in names)


def validate_file(file: UploadFile, file_bytes: bytes) -> tuple[str, str]:
    if len(file_bytes) > MAX_FILE_SIZE:
        raise InternalErrorException("File too large. Maximum size is 50MB.")

    import filetype

    extension = Path(file.filename or "").suffix.lower()
    if extension not in ALLOWED_MIME_TYPES_BY_EXTENSION:
        raise InternalErrorException(
            "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG."
        )

    expected_mime = ALLOWED_MIME_TYPES_BY_EXTENSION[extension]
    declared_mime = (file.content_type or "").lower()
    kind = filetype.guess(file_bytes)
    guessed_mime = kind.mime.lower() if kind else ""

    if extension == ".txt":
        if declared_mime and declared_mime not in {expected_mime, "application/octet-stream"}:
            raise InternalErrorException(
                "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG."
            )
        if guessed_mime and guessed_mime != expected_mime:
            raise InternalErrorException(
                "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG."
            )
        try:
            file_bytes.decode("utf-8")
        except UnicodeDecodeError as e:
            import chardet

            detected = chardet.detect(file_bytes)
            encoding = detected.get("encoding")
            if not encoding:
                raise InternalErrorException(
                    "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG."
                ) from e
            try:
                file_bytes.decode(encoding)
            except UnicodeDecodeError as inner_e:
                raise InternalErrorException(
                    "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG."
                ) from inner_e
        return expected_mime, extension

    if declared_mime and declared_mime != expected_mime:
        raise InternalErrorException(
            "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG."
        )

    if extension == ".docx":
        if guessed_mime and guessed_mime not in {expected_mime, "application/zip"}:
            raise InternalErrorException(
                "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG."
            )
        if not _looks_like_docx(file_bytes):
            raise InternalErrorException(
                "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG."
            )
        return expected_mime, extension

    if guessed_mime and guessed_mime != expected_mime:
        raise InternalErrorException(
            "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG."
        )

    if extension == ".pdf" and not file_bytes.startswith(b"%PDF"):
        raise InternalErrorException(
            "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG."
        )

    return expected_mime, extension


def build_storage_path(tenant_id: uuid.UUID, document_id: uuid.UUID, extension: str) -> str:
    return f"tenants/{tenant_id}/documents/{document_id}{extension}"


def _resolve_path(storage_path: str) -> Path:
    base = _get_uploads_dir().resolve()
    dest = (base / storage_path).resolve()
    if not dest.is_relative_to(base):
        raise InternalErrorException("Invalid storage path")
    return dest


async def write_file_to_disk(file_bytes: bytes, storage_path: str) -> None:
    dest = _resolve_path(storage_path)
    try:
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(file_bytes)
    except Exception as e:
        raise InternalErrorException(f"File write failed: {e}") from e


def read_file_from_disk(storage_path: str) -> bytes:
    dest = _resolve_path(storage_path)
    try:
        return dest.read_bytes()
    except Exception as e:
        raise InternalErrorException(f"File read failed: {e}") from e
