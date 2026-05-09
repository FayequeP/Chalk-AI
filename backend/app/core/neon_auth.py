from __future__ import annotations

from typing import Annotated, Any

import httpx
from fastapi import Depends, Request
from fastapi.security import APIKeyCookie
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_session
from app.core.exceptions import UnauthorizedException
from app.models.user import User

_settings = get_settings()
_cookie_scheme = APIKeyCookie(name=_settings.neon_auth_cookie_name, auto_error=False)


async def get_current_user(
    request: Request,
    token: Annotated[str | None, Depends(_cookie_scheme)],
    session: Annotated[AsyncSession, Depends(get_session)],
) -> dict[str, Any]:
    """Validate Neon Auth session via Neon Auth API."""
    if token is None:
        auth = request.headers.get("Authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:]
    if not token:
        raise UnauthorizedException()

    # Validate session with Neon Auth API via frontend proxy
    # TODO: Configure NEON_AUTH_BASE_URL in backend .env for production
    neon_auth_url = _settings.neon_auth_base_url or "http://localhost:3000/api/auth"

    try:
        # Pass the session cookie instead of Bearer token
        cookies = {_settings.neon_auth_cookie_name: token}
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{neon_auth_url}/get-session",
                cookies=cookies,
                timeout=5.0,
            )
            if response.status_code != 200:
                raise UnauthorizedException(f"Session validation failed: {response.status_code}")
            session_data = response.json()
            if not session_data:
                raise UnauthorizedException("Invalid session response from Neon Auth")
            auth_user_id = session_data.get("user", {}).get("id")
            if not auth_user_id:
                raise UnauthorizedException("No user ID in session response")
    except (httpx.RequestError, httpx.TimeoutException) as e:
        raise UnauthorizedException(f"Failed to validate session: {str(e)}") from e

    # Look up our app user by the linked auth_user_id
    result = await session.execute(
        select(User).where(User.auth_user_id == auth_user_id)
    )
    user = result.scalar_one_or_none()
    if user is None:
        # First-time sign-in: return auth info so caller can redirect to onboarding
        return {
            "auth_user_id": auth_user_id,
            "onboarding": True,
        }

    return {
        "user_id": user.id,
        "tenant_id": user.tenant_id,
        "role": user.role,
        "email": user.email,
        "name": user.name,
        "auth_user_id": auth_user_id,
    }


async def get_current_user_optional(
    request: Request,
    token: Annotated[str | None, Depends(_cookie_scheme)],
    session: Annotated[AsyncSession, Depends(get_session)],
) -> dict[str, Any] | None:
    try:
        return await get_current_user(request, token, session)
    except UnauthorizedException:
        return None
