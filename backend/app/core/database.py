from __future__ import annotations

from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import declarative_base

from app.core.config import get_settings

settings = get_settings()

# Convert postgresql:// to asyncpg driver and strip libpq query params
# that asyncpg does not accept (sslmode, channel_binding).
_database_url = settings.database_url
if _database_url.startswith("postgresql://"):
    _async_database_url = _database_url.replace("postgresql://", "postgresql+asyncpg://", 1)
elif _database_url.startswith("postgresql+asyncpg://"):
    _async_database_url = _database_url
else:
    _async_database_url = _database_url

# Remove unsupported query params for asyncpg
_parsed = urlparse(_async_database_url)
if _parsed.query:
    _qs = parse_qs(_parsed.query)
    for _key in ("sslmode", "channel_binding"):
        _qs.pop(_key, None)
    _parsed = _parsed._replace(query=urlencode(_qs, doseq=True) if _qs else "")
    _async_database_url = urlunparse(_parsed)

engine = create_async_engine(
    _async_database_url if _async_database_url else "postgresql+asyncpg://localhost/dummy",
    echo=settings.app_debug,
    pool_pre_ping=True,
)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)

Base = declarative_base()


async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


get_session = get_db
