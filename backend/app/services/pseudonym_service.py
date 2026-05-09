from __future__ import annotations

import hashlib
import hmac
import uuid

from app.core.config import get_settings

_settings = get_settings()


def generate_pseudonym(student_id: uuid.UUID, tenant_salt: str) -> str:
    key = tenant_salt.encode("utf-8")
    message = str(student_id).encode("utf-8")
    return hmac.new(key, message, hashlib.sha256).hexdigest()
