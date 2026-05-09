from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import Any

from dotenv import dotenv_values
from pydantic import BaseModel, ConfigDict


class Settings(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    app_env: str = "local"
    app_debug: bool = True
    database_url: str = ""
    redis_url: str = "redis://localhost:6379"
    aws_region: str = "ap-south-1"
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""
    jwt_secret: str = "change-me-in-production"
    otp_expiry_seconds: int = 600
    session_timeout_minutes: int = 30
    neon_auth_base_url: str = ""
    neon_auth_cookie_name: str = "__Secure-neon-auth.session_token"
    # Local file storage
    uploads_dir: str = ""
    # Qdrant
    qdrant_url: str = ""
    qdrant_api_key: str = ""
    # Bedrock
    aws_bearer_token_bedrock: str = ""


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    backend_dir = Path(__file__).resolve().parents[2]
    app_env = os.getenv("APP_ENV", "local")
    env_values = _load_env_files(backend_dir=backend_dir, app_env=app_env)
    merged_values = {**env_values, **os.environ}
    normalized_values = {
        key.lower(): value
        for key, value in merged_values.items()
        if value not in (None, "")
    }
    normalized_values.setdefault("app_env", app_env)
    return Settings.model_validate(normalized_values)


def _load_env_files(*, backend_dir: Path, app_env: str) -> dict[str, Any]:
    env_paths = [backend_dir / ".env", backend_dir / f".env.{app_env}"]
    loaded: dict[str, Any] = {}
    for env_path in env_paths:
        if env_path.exists():
            loaded.update(dotenv_values(env_path))
    return loaded
