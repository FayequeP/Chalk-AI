from __future__ import annotations

import re

PII_PATTERNS = [
    (re.compile(r"[\w.-]+@[\w.-]+\.\w+", re.IGNORECASE), "[EMAIL_REDACTED]"),
    (re.compile(r"\b\d{4}[-\s]?\d{4}[-\s]?\d{4}\b"), "[ID_REDACTED]"),
    (re.compile(r"\b\d{10}\b"), "[PHONE_REDACTED]"),
    (re.compile(r"\b[A-Z]{2,}\d{2,}[A-Z]?\d*\b"), "[ROLL_REDACTED]"),
]


def strip_pii(text: str) -> str:
    result = text
    for pattern, replacement in PII_PATTERNS:
        result = pattern.sub(replacement, result)
    return result
