from __future__ import annotations

import uuid
from typing import Any

from qdrant_client.models import FieldCondition, Filter, MatchAny, MatchValue

from app.core.exceptions import InternalErrorException
from app.llm.gateway import embed_texts
from app.rag.vector_store import _collection_name, _get_client


def _citation_from_payload(payload: dict[str, Any], score: float) -> dict[str, Any]:
    return {
        "source_document": payload.get("source_document") or "Knowledge base",
        "page": payload.get("page_number"),
        "section": payload.get("section_title"),
        "text": payload.get("text", ""),
        "score": score,
        "document_id": payload.get("document_id"),
        "chunk_index": payload.get("chunk_index"),
        "verified": True,
    }


async def retrieve_relevant_chunks(
    tenant_id: uuid.UUID,
    tenant_slug: str,
    query: str,
    top_k: int = 5,
    document_ids: list[uuid.UUID] | None = None,
) -> list[dict[str, Any]]:
    if not query.strip():
        return []
    query_embedding = (await embed_texts([query], input_type="search_query"))[0]
    client = _get_client()
    try:
        must = [
            FieldCondition(
                key="tenant_id",
                match=MatchValue(value=str(tenant_id)),
            )
        ]
        if document_ids:
            must.append(
                FieldCondition(
                    key="document_id",
                    match=MatchAny(any=[str(document_id) for document_id in document_ids]),
                )
            )
        results = await client.query_points(
            collection_name=_collection_name(tenant_slug),
            query=query_embedding,
            query_filter=Filter(must=must),
            with_payload=True,
            limit=top_k,
        )
    except Exception as e:
        raise InternalErrorException(f"Qdrant retrieval failed: {e}") from e
    chunks = []
    for point in results.points:
        payload = point.payload or {}
        chunks.append(_citation_from_payload(payload, float(point.score or 0)))
    return chunks
