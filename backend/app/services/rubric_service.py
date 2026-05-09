from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException, ValidationException
from app.models.grading_session import GradingSession
from app.models.rubric import Rubric

LIKE_ESCAPE = "\\"

STARTER_TEMPLATES: list[dict[str, Any]] = [
    {
        "name": "CBSE 9-Point Essay",
        "subject": "English",
        "format": "marks_based",
        "criteria": [
            {
                "name": "Content",
                "max_marks": 5,
                "levels": [
                    {"label": "Strong", "marks": 5, "description": "Clear, accurate content"}
                ],
            },
            {
                "name": "Language",
                "max_marks": 3,
                "levels": [
                    {
                        "label": "Accurate",
                        "marks": 3,
                        "description": "Correct grammar and vocabulary",
                    }
                ],
            },
            {
                "name": "Presentation",
                "max_marks": 1,
                "levels": [{"label": "Neat", "marks": 1, "description": "Readable and organized"}],
            },
        ],
    },
    {
        "name": "CBSE MCQ Section",
        "subject": "General",
        "format": "marks_based",
        "criteria": [
            {
                "name": "MCQ Answers",
                "max_marks": 10,
                "per_question_marks": 1,
                "levels": [
                    {
                        "label": "Correct",
                        "marks": 1,
                        "description": "Exact match or acceptable variant",
                    },
                    {"label": "Incorrect", "marks": 0, "description": "Wrong answer or blank"},
                ],
            }
        ],
    },
    {
        "name": "ICSE Short Answer",
        "subject": "General",
        "format": "marks_based",
        "criteria": [
            {
                "name": "Accuracy",
                "max_marks": 3,
                "levels": [{"label": "Accurate", "marks": 3, "description": "Correct key points"}],
            },
            {
                "name": "Explanation",
                "max_marks": 2,
                "levels": [{"label": "Clear", "marks": 2, "description": "Clear reasoning"}],
            },
        ],
    },
    {
        "name": "University Percentage",
        "subject": "General",
        "format": "percentage_based",
        "criteria": [
            {
                "name": "Understanding",
                "max_marks": 30,
                "levels": [
                    {"label": "Excellent", "marks": 30, "description": "Deep understanding"}
                ],
            },
            {
                "name": "Analysis",
                "max_marks": 30,
                "levels": [{"label": "Excellent", "marks": 30, "description": "Strong analysis"}],
            },
            {
                "name": "Expression",
                "max_marks": 20,
                "levels": [{"label": "Clear", "marks": 20, "description": "Clear expression"}],
            },
            {
                "name": "Originality",
                "max_marks": 20,
                "levels": [{"label": "Original", "marks": 20, "description": "Original thinking"}],
            },
        ],
    },
    {
        "name": "Competency-Based",
        "subject": "General",
        "format": "competency_based",
        "criteria": [
            {
                "name": "Core Competency",
                "max_marks": 4,
                "levels": [
                    {"label": "Emerging", "marks": 1, "description": "Needs support"},
                    {"label": "Developing", "marks": 2, "description": "Partial mastery"},
                    {"label": "Proficient", "marks": 3, "description": "Meets expectation"},
                    {"label": "Advanced", "marks": 4, "description": "Exceeds expectation"},
                ],
            }
        ],
    },
]


def escape_like(value: str) -> str:
    return (
        value.replace(LIKE_ESCAPE, LIKE_ESCAPE * 2)
        .replace("%", f"{LIKE_ESCAPE}%")
        .replace("_", f"{LIKE_ESCAPE}_")
    )


def validate_criteria(criteria: list[dict[str, Any]]) -> None:
    if not criteria:
        raise ValidationException("At least one rubric criterion is required")
    for index, criterion in enumerate(criteria):
        if not str(criterion.get("name", "")).strip():
            raise ValidationException("Criterion name is required", {"index": index})
        if float(criterion.get("max_marks", 0) or 0) <= 0:
            raise ValidationException("Criterion max_marks must be positive", {"index": index})
        levels = criterion.get("levels")
        if not isinstance(levels, list) or not levels:
            raise ValidationException("Criterion levels are required", {"index": index})


def serialize_rubric(rubric: Rubric, last_used_at: datetime | None = None) -> dict[str, Any]:
    return {
        "id": str(rubric.id),
        "tenant_id": str(rubric.tenant_id),
        "teacher_id": str(rubric.teacher_id),
        "name": rubric.name,
        "description": rubric.description,
        "subject": rubric.subject,
        "format": rubric.format,
        "criteria": rubric.criteria,
        "is_template": rubric.is_template,
        "last_used_at": last_used_at.isoformat() if last_used_at else None,
        "created_at": rubric.created_at.isoformat(),
        "updated_at": rubric.updated_at.isoformat(),
    }


async def rubric_last_used_map(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    rubric_ids: list[uuid.UUID],
) -> dict[uuid.UUID, datetime]:
    if not rubric_ids:
        return {}
    result = await session.execute(
        select(GradingSession.rubric_id, func.max(GradingSession.created_at))
        .where(
            GradingSession.tenant_id == tenant_id,
            GradingSession.teacher_id == teacher_id,
            GradingSession.rubric_id.in_(rubric_ids),
        )
        .group_by(GradingSession.rubric_id)
    )
    return {rubric_id: last_used for rubric_id, last_used in result.all() if last_used}


async def ensure_starter_templates(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
) -> None:
    result = await session.execute(
        select(Rubric.name).where(
            Rubric.tenant_id == tenant_id,
            Rubric.teacher_id == teacher_id,
            Rubric.is_template.is_(True),
            Rubric.deleted_at.is_(None),
        )
    )
    existing = set(result.scalars().all())
    missing = [template for template in STARTER_TEMPLATES if template["name"] not in existing]
    if not missing:
        return
    for template in missing:
        session.add(
            Rubric(
                tenant_id=tenant_id,
                teacher_id=teacher_id,
                name=template["name"],
                description="Starter template",
                subject=template["subject"],
                format=template["format"],
                criteria=template["criteria"],
                is_template=True,
            )
        )
    await session.commit()


async def create_rubric(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    *,
    name: str,
    format: str,
    criteria: list[dict[str, Any]],
    description: str | None = None,
    subject: str | None = None,
    is_template: bool = False,
) -> Rubric:
    validate_criteria(criteria)
    rubric = Rubric(
        tenant_id=tenant_id,
        teacher_id=teacher_id,
        name=name.strip(),
        description=description.strip() if description else None,
        subject=subject.strip() if subject else None,
        format=format,
        criteria=criteria,
        is_template=is_template,
    )
    session.add(rubric)
    await session.commit()
    await session.refresh(rubric)
    return rubric


async def get_rubric(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    rubric_id: uuid.UUID,
) -> Rubric:
    result = await session.execute(
        select(Rubric).where(
            Rubric.id == rubric_id,
            Rubric.tenant_id == tenant_id,
            Rubric.deleted_at.is_(None),
        )
    )
    rubric = result.scalar_one_or_none()
    if rubric is None:
        raise NotFoundException("Rubric not found")
    return rubric


async def list_rubrics(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    *,
    search: str | None = None,
    subject: str | None = None,
    include_templates: bool = True,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Rubric], int]:
    await ensure_starter_templates(session, tenant_id, teacher_id)
    query = select(Rubric).where(
        Rubric.tenant_id == tenant_id,
        Rubric.teacher_id == teacher_id,
        Rubric.deleted_at.is_(None),
    )
    if not include_templates:
        query = query.where(Rubric.is_template.is_(False))
    if subject:
        query = query.where(
            Rubric.subject.ilike(
                f"%{escape_like(subject)}%",
                escape=LIKE_ESCAPE,
            )
        )
    if search:
        escaped_search = escape_like(search)
        query = query.where(
            or_(
                Rubric.name.ilike(f"%{escaped_search}%", escape=LIKE_ESCAPE),
                Rubric.subject.ilike(f"%{escaped_search}%", escape=LIKE_ESCAPE),
            )
        )
    total_result = await session.execute(select(func.count()).select_from(query.subquery()))
    total = total_result.scalar() or 0
    result = await session.execute(
        query.order_by(Rubric.is_template.desc(), Rubric.updated_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(result.scalars().all()), total


async def update_rubric(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    rubric_id: uuid.UUID,
    *,
    name: str,
    format: str,
    criteria: list[dict[str, Any]],
    description: str | None = None,
    subject: str | None = None,
) -> Rubric:
    validate_criteria(criteria)
    rubric = await get_rubric(session, tenant_id, rubric_id)
    rubric.name = name.strip()
    rubric.description = description.strip() if description else None
    rubric.subject = subject.strip() if subject else None
    rubric.format = format
    rubric.criteria = criteria
    rubric.is_template = False
    rubric.updated_at = datetime.now(UTC).replace(tzinfo=None)
    await session.commit()
    await session.refresh(rubric)
    return rubric


async def duplicate_rubric(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    teacher_id: uuid.UUID,
    rubric_id: uuid.UUID,
) -> Rubric:
    source = await get_rubric(session, tenant_id, rubric_id)
    return await create_rubric(
        session,
        tenant_id,
        teacher_id,
        name=f"{source.name} Copy",
        description=source.description,
        subject=source.subject,
        format=source.format,
        criteria=source.criteria,
    )


async def soft_delete_rubric(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    rubric_id: uuid.UUID,
) -> Rubric:
    rubric = await get_rubric(session, tenant_id, rubric_id)
    rubric.deleted_at = datetime.now(UTC)
    rubric.updated_at = rubric.deleted_at.replace(tzinfo=None)
    await session.commit()
    return rubric
