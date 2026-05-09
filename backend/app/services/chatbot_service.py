from __future__ import annotations

import json
import uuid
from typing import Any, AsyncGenerator

from app.llm.gateway import stream_text
from app.llm.pii_stripper import strip_pii
from app.llm.prompt_loader import load_prompt_template, render_template
from app.rag.retrieval import retrieve_relevant_chunks

NO_KB_MESSAGE = (
    "I can't find this in your syllabus materials. "
    "Try rephrasing your question to match topics from your course."
)


async def chat_stream(
    tenant_id: uuid.UUID,
    tenant_slug: str,
    question: str,
) -> AsyncGenerator[dict[str, Any], None]:
    """Stream chatbot response as a sequence of events.

    Yields chatbot event dicts.
    ZERO server persistence — stateless request/response.
    """
    safe_question = strip_pii(question)

    yield {"type": "status", "content": "Searching knowledge base..."}

    # Retrieve from shared RAG pipeline (same as A1/A3)
    try:
        chunks = await retrieve_relevant_chunks(
            tenant_id, tenant_slug, safe_question, top_k=5
        )
    except Exception:
        yield {
            "type": "error",
            "content": "Failed to search knowledge base. Please try again.",
        }
        return

    # Citation-or-reject: no chunks → refuse
    if not chunks:
        yield {"type": "no_kb", "content": NO_KB_MESSAGE}
        yield {"type": "done"}
        return

    # Build prompt
    prompts = load_prompt_template("chatbot-agent.yaml")
    user_prompt = render_template(
        prompts["user"],
        {
            "subject": chunks[0].get("source_document", "your course"),
            "question": safe_question,
            "retrieved_chunks": json.dumps(
                [
                    {
                        "text": c["text"],
                        "source": c["source_document"],
                        "page": c.get("page"),
                    }
                    for c in chunks
                ]
            ),
        },
    )

    # Send citations before streaming answer
    yield {
        "type": "citations",
        "data": [
            {
                "source_document": c["source_document"],
                "page": c.get("page"),
                "section": c.get("section"),
                "score": c.get("score"),
                "verified": True,
            }
            for c in chunks
        ],
    }

    # Stream LLM response token by token
    try:
        async for token in stream_text(prompts["system"], user_prompt):
            yield {"type": "token", "content": token}
    except Exception:
        yield {
            "type": "error",
            "content": "AI service temporarily unavailable. Please try again.",
        }
        return

    yield {"type": "done"}
