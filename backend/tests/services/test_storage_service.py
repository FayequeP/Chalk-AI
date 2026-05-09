import asyncio
import io
import unittest
import uuid
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from app.core.exceptions import InternalErrorException
from app.services.storage_service import (
    build_storage_path,
    read_file_from_disk,
    validate_file,
    write_file_to_disk,
)


class MockUploadFile(SimpleNamespace):
    pass


def _make_docx_bytes() -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types></Types>")
        archive.writestr("word/document.xml", "<w:document />")
    return buffer.getvalue()


class StorageServiceTests(unittest.TestCase):
    def test_validate_file_accepts_matching_pdf(self) -> None:
        file = MockUploadFile(filename="notes.pdf", content_type="application/pdf")
        mime_type, extension = validate_file(file, b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n")

        self.assertEqual(mime_type, "application/pdf")
        self.assertEqual(extension, ".pdf")

    def test_validate_file_accepts_docx_zip_container(self) -> None:
        file = MockUploadFile(
            filename="chapter.docx",
            content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
        mime_type, extension = validate_file(file, _make_docx_bytes())

        self.assertEqual(
            mime_type,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
        self.assertEqual(extension, ".docx")

    def test_validate_file_rejects_extension_mime_mismatch(self) -> None:
        file = MockUploadFile(filename="notes.txt", content_type="text/plain")

        with self.assertRaises(InternalErrorException):
            validate_file(file, b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n")

    def test_local_storage_writes_and_reads_under_uploads_dir(self) -> None:
        with TemporaryDirectory() as uploads_dir:
            with patch(
                "app.services.storage_service._settings",
                SimpleNamespace(uploads_dir=uploads_dir),
            ):
                storage_path = build_storage_path(uuid.uuid4(), uuid.uuid4(), ".txt")
                asyncio.run(write_file_to_disk(b"hello", storage_path))

                self.assertEqual(read_file_from_disk(storage_path), b"hello")
                self.assertTrue((Path(uploads_dir) / storage_path).exists())

    def test_local_storage_rejects_path_traversal(self) -> None:
        with TemporaryDirectory() as uploads_dir:
            with patch(
                "app.services.storage_service._settings",
                SimpleNamespace(uploads_dir=uploads_dir),
            ):
                with self.assertRaises(InternalErrorException):
                    read_file_from_disk("../outside.txt")

    def test_validate_file_accepts_detectable_non_utf8_txt(self) -> None:
        file = MockUploadFile(filename="notes.txt", content_type="text/plain")
        mime_type, extension = validate_file(file, "café".encode("cp1252"))

        self.assertEqual(mime_type, "text/plain")
        self.assertEqual(extension, ".txt")
