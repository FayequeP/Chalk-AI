from __future__ import annotations

from app.llm.gateway import embed_texts

BATCH_SIZE = 8  # BGE-M3 local CPU batch size


async def embed_chunks(texts: list[str]) -> list[list[float]]:
    all_embeddings = []
    for i in range(0, len(texts), BATCH_SIZE):
        batch = texts[i : i + BATCH_SIZE]
        embeddings = await embed_texts(batch, input_type="search_document")
        all_embeddings.extend(embeddings)
    return all_embeddings
