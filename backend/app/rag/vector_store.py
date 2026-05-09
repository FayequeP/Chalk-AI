from __future__ import annotations

import uuid

from qdrant_client import AsyncQdrantClient
from qdrant_client.models import (
    Distance,
    PayloadSchemaType,
    PointStruct,
    VectorParams,
)

from app.core.config import get_settings
from app.core.exceptions import InternalErrorException

_settings = get_settings()

_client: AsyncQdrantClient | None = None


def _get_client() -> AsyncQdrantClient:
    global _client
    if _client is None:
        _client = AsyncQdrantClient(
            url=_settings.qdrant_url,
            api_key=_settings.qdrant_api_key or None,
        )
    return _client


def _collection_name(tenant_slug: str) -> str:
    return f"kb_{tenant_slug}"


async def ensure_collection(tenant_slug: str) -> None:
    """Create the collection if it does not exist and ensure payload indexes."""
    client = _get_client()
    collection_name = _collection_name(tenant_slug)
    try:
        collections = await client.get_collections()
        if collection_name in [c.name for c in collections.collections]:
            # Collection exists — ensure indexes are present (idempotent)
            await _ensure_payload_indexes(client, collection_name)
            return
        await client.create_collection(
            collection_name=collection_name,
            vectors_config=VectorParams(size=1024, distance=Distance.COSINE),
        )
        await _ensure_payload_indexes(client, collection_name)
    except Exception as e:
        raise InternalErrorException(f"Qdrant collection setup failed: {e}") from e


async def _ensure_payload_indexes(
    client: AsyncQdrantClient, collection_name: str
) -> None:
    """Create payload indexes required for filtered queries (idempotent)."""
    for field_name in ("tenant_id", "document_id"):
        await client.create_payload_index(
            collection_name=collection_name,
            field_name=field_name,
            field_schema=PayloadSchemaType.KEYWORD,
        )


async def upsert_chunks(
    tenant_slug: str,
    chunks: list[dict],
    embeddings: list[list[float]],
) -> None:
    if len(chunks) != len(embeddings):
        raise InternalErrorException("Chunk count mismatch with embeddings")

    client = _get_client()
    collection_name = _collection_name(tenant_slug)
    await ensure_collection(tenant_slug)

    points = []
    for chunk, vector in zip(chunks, embeddings, strict=False):
        chunk_key = f"{chunk['document_id']}:{chunk['chunk_index']}"
        point_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, chunk_key))
        points.append(
            PointStruct(
                id=point_id,
                vector=vector,
                payload={
                    "tenant_id": chunk["tenant_id"],
                    "document_id": chunk["document_id"],
                    "teacher_id": chunk["teacher_id"],
                    "source_document": chunk.get("filename", ""),
                    "page_number": chunk.get("page_number"),
                    "section_title": chunk.get("section_title"),
                    "board": chunk.get("board"),
                    "subject": chunk.get("subject"),
                    "grade": chunk.get("grade"),
                    "chapter": chunk.get("chapter"),
                    "chunk_index": chunk["chunk_index"],
                    "upload_timestamp": chunk.get("created_at", ""),
                    "text": chunk["text"],
                },
            )
        )

    try:
        await client.upsert(collection_name=collection_name, points=points)
    except Exception as e:
        raise InternalErrorException(f"Qdrant upsert failed: {e}") from e
