from __future__ import annotations

import unittest

from app.rag.extraction import extract_document


class ExtractionTests(unittest.TestCase):
    def test_extract_document_marks_images_for_vision_ocr(self) -> None:
        for mime_type in ("image/jpeg", "image/png"):
            with self.subTest(mime_type=mime_type):
                result = extract_document(b"fake-image-bytes", mime_type)

                self.assertEqual(result["pages"], [])
                self.assertTrue(result["is_scanned"])
