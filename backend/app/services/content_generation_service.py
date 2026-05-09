from __future__ import annotations

import json
import uuid
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import RetryPolicy
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException, ValidationException
from app.llm.citation_validator import validate_citations
from app.llm.gateway import generate_json
from app.llm.pii_stripper import strip_pii
from app.llm.prompt_loader import load_prompt_template, render_template
from app.models.document import Document
from app.models.tenant import Tenant
from app.rag.retrieval import retrieve_relevant_chunks
from app.services.grading_service import confidence_from_score

QUESTION_TYPES = {"mcq", "short_answer", "long_answer"}
CONTENT_TYPES = QUESTION_TYPES | {"summary"}


class ContentGenerationState(TypedDict, total=False):
    tenant_id: uuid.UUID
    tenant_slug: str
    content_type: str
    source_document_ids: list[uuid.UUID]
    count: int
    difficulty: str
    safe_query: str
    chunks: list[dict[str, Any]]
    system_prompt: str
    user_prompt: str
    ai_payload: dict[str, Any]
    content: dict[str, Any]


def _score_to_confidence(score: Any, chunks: list[dict[str, Any]]) -> tuple[str, float]:
    if isinstance(score, int | float):
        confidence_score = max(0.0, min(100.0, float(score)))
    elif chunks:
        confidence_score = max(
            0.0,
            min(100.0, sum(float(chunk.get("score") or 0) for chunk in chunks) / len(chunks) * 100),
        )
    else:
        confidence_score = 0.0
    return confidence_from_score(confidence_score), confidence_score


async def _strip_pii_node(state: ContentGenerationState) -> dict[str, Any]:
    query = f"{state['content_type']} {state['difficulty']} assessment content"
    return {"safe_query": strip_pii(query)}


async def _retrieve_node(state: ContentGenerationState) -> dict[str, Any]:
    chunks = await retrieve_relevant_chunks(
        state["tenant_id"],
        state["tenant_slug"],
        state["safe_query"],
        top_k=8,
        document_ids=state["source_document_ids"],
    )
    return {"chunks": chunks}


def _prompt_node(state: ContentGenerationState) -> dict[str, Any]:
    prompts = load_prompt_template("content-agent.yaml")
    user_prompt = render_template(
        prompts["user"],
        {
            "content_type": state["content_type"],
            "difficulty": state["difficulty"],
            "count": str(state["count"]),
            "retrieved_chunks": json.dumps(state.get("chunks", [])),
        },
    )
    return {"system_prompt": prompts["system"], "user_prompt": user_prompt}


async def _generate_node(state: ContentGenerationState) -> dict[str, Any]:
    return {"ai_payload": await generate_json(state["system_prompt"], state["user_prompt"])}


def _normalize_question(
    question: dict[str, Any],
    *,
    content_type: str,
    index: int,
    chunks: list[dict[str, Any]],
) -> dict[str, Any]:
    validate_citations(question)
    confidence, confidence_score = _score_to_confidence(question.get("confidence_score"), chunks)
    normalized = {
        "id": str(question.get("id") or f"q{index + 1}"),
        "question": str(question.get("question") or "").strip(),
        "answer": str(question.get("answer") or question.get("correct_answer") or "").strip(),
        "citations": question.get("citations") or [],
        "confidence": confidence,
        "confidence_score": confidence_score,
        "status": "pending",
    }
    if not normalized["question"] or not normalized["answer"]:
        raise ValidationException("Generated question is missing required text")
    if content_type == "mcq":
        options = question.get("options")
        if not isinstance(options, list) or len(options) != 4:
            raise ValidationException("Generated MCQs must include exactly 4 options")
        normalized["options"] = [str(option) for option in options]
        normalized["correct_answer"] = str(question.get("correct_answer") or "").strip()
        if not normalized["correct_answer"]:
            raise ValidationException("Generated MCQs must include a correct answer")
    return normalized


def normalize_content_payload(
    payload: dict[str, Any],
    *,
    content_type: str,
    count: int,
    difficulty: str,
    source_document_ids: list[uuid.UUID],
    chunks: list[dict[str, Any]],
) -> dict[str, Any]:
    if content_type == "summary":
        validate_citations(payload)
        confidence, confidence_score = _score_to_confidence(payload.get("confidence_score"), chunks)
        summary = str(payload.get("summary") or "").strip()
        if not summary:
            raise ValidationException("Generated summary is empty")
        return {
            "title": str(payload.get("title") or "Generated summary").strip(),
            "content_type": "summary",
            "subtype": "summary",
            "difficulty": difficulty,
            "source_document_ids": [str(document_id) for document_id in source_document_ids],
            "summary": summary,
            "citations": payload.get("citations") or [],
            "confidence": confidence,
            "confidence_score": confidence_score,
        }

    questions = payload.get("questions")
    if not isinstance(questions, list) or not questions:
        raise ValidationException("Generated content must include questions")
    normalized_questions = [
        _normalize_question(question, content_type=content_type, index=index, chunks=chunks)
        for index, question in enumerate(questions[:count])
        if isinstance(question, dict)
    ]
    if not normalized_questions:
        raise ValidationException("Generated content must include valid questions")
    return {
        "title": str(payload.get("title") or "Generated questions").strip(),
        "content_type": "quiz" if content_type == "mcq" else "questions",
        "subtype": content_type,
        "difficulty": difficulty,
        "source_document_ids": [str(document_id) for document_id in source_document_ids],
        "questions": normalized_questions,
    }


def _validate_node(state: ContentGenerationState) -> dict[str, Any]:
    content = normalize_content_payload(
        dict(state["ai_payload"]),
        content_type=state["content_type"],
        count=state["count"],
        difficulty=state["difficulty"],
        source_document_ids=state["source_document_ids"],
        chunks=state.get("chunks", []),
    )
    return {"content": content}


def _build_content_generation_graph():
    graph = StateGraph(ContentGenerationState)
    graph.add_node("strip_pii", _strip_pii_node)
    graph.add_node("retrieve", _retrieve_node)
    graph.add_node("prompt", _prompt_node)
    graph.add_node(
        "generate",
        _generate_node,
        retry_policy=RetryPolicy(
            initial_interval=0.01,
            max_interval=0.01,
            max_attempts=2,
            jitter=False,
            retry_on=Exception,
        ),
    )
    graph.add_node("validate", _validate_node)
    graph.add_edge(START, "strip_pii")
    graph.add_edge("strip_pii", "retrieve")
    graph.add_edge("retrieve", "prompt")
    graph.add_edge("prompt", "generate")
    graph.add_edge("generate", "validate")
    graph.add_edge("validate", END)
    return graph.compile()


_CONTENT_GRAPH = _build_content_generation_graph()


async def _get_tenant_slug(db: AsyncSession, tenant_id: uuid.UUID) -> str:
    tenant_result = await db.execute(select(Tenant).where(Tenant.id == tenant_id))
    tenant = tenant_result.scalar_one_or_none()
    return tenant.slug if tenant else str(tenant_id)


async def _validate_source_documents(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    source_document_ids: list[uuid.UUID],
) -> None:
    result = await db.execute(
        select(Document.id).where(
            Document.tenant_id == tenant_id,
            Document.teacher_id == teacher_id,
            Document.id.in_(source_document_ids),
            Document.extraction_status == "complete",
        )
    )
    found = {row[0] for row in result.all()}
    if found != set(source_document_ids):
        raise NotFoundException("One or more source documents are unavailable")


async def generate_content(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    *,
    content_type: str,
    source_document_ids: list[uuid.UUID],
    count: int,
    difficulty: str,
) -> dict[str, Any]:
    if content_type not in CONTENT_TYPES:
        raise ValidationException("Unsupported content type")
    if not source_document_ids:
        raise ValidationException("At least one source document is required")
    if content_type != "summary" and count not in {5, 10, 15, 20}:
        raise ValidationException("Question count must be 5, 10, 15, or 20")
    await _validate_source_documents(db, tenant_id, teacher_id, source_document_ids)
    result = await _CONTENT_GRAPH.ainvoke(
        {
            "tenant_id": tenant_id,
            "tenant_slug": await _get_tenant_slug(db, tenant_id),
            "content_type": content_type,
            "source_document_ids": source_document_ids,
            "count": 1 if content_type == "summary" else count,
            "difficulty": difficulty,
        }
    )
    return result["content"]
