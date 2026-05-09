from __future__ import annotations

from pathlib import Path

from app.core.exceptions import InternalErrorException

_PROMPT_DIR = Path(__file__).resolve().parents[2] / "prompts"


def _parse_block_yaml(text: str) -> dict[str, str]:
    prompts: dict[str, str] = {}
    current_key: str | None = None
    current_lines: list[str] = []
    for line in text.splitlines():
        if line.endswith(": |") and not line.startswith(" "):
            if current_key is not None:
                prompts[current_key] = "\n".join(current_lines).strip()
            current_key = line.split(":", 1)[0].strip()
            current_lines = []
            continue
        if current_key is not None:
            current_lines.append(line[2:] if line.startswith("  ") else line)
    if current_key is not None:
        prompts[current_key] = "\n".join(current_lines).strip()
    return prompts


def load_prompt_template(name: str) -> dict[str, str]:
    path = _PROMPT_DIR / name
    if not path.exists():
        raise InternalErrorException(f"Prompt template not found: {name}")
    prompts = _parse_block_yaml(path.read_text(encoding="utf-8"))
    if "system" not in prompts or "user" not in prompts:
        raise InternalErrorException(f"Prompt template must define system and user: {name}")
    return prompts


def render_template(template: str, values: dict[str, str]) -> str:
    rendered = template
    for key, value in values.items():
        rendered = rendered.replace("{" + key + "}", value)
    return rendered
