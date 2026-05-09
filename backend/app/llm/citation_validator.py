from __future__ import annotations

from typing import Any

from app.core.exceptions import ValidationException


def _list_has_items(value: Any) -> bool:
    return isinstance(value, list) and len(value) > 0


def has_citations(payload: dict[str, Any]) -> bool:
    if _list_has_items(payload.get("citations")):
        return True
    breakdown = payload.get("per_criteria_breakdown")
    if not isinstance(breakdown, list):
        return False
    return any(
        _list_has_items(item.get("citations")) for item in breakdown if isinstance(item, dict)
    )


def validate_citations(payload: dict[str, Any]) -> None:
    if not has_citations(payload):
        raise ValidationException("AI grading output must include at least one citation")
