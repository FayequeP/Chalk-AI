"""3.1-3.6 — create Epic 3 grading tables"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "3e1f3a4b5c6d7e8f9a0b1c2d3e4f5a6b"
down_revision = "2a1b3c4d5e6f7g8h9i0j1k2l3m4n5o6p"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "rubrics",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "tenant_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("tenants.id"),
            nullable=False,
        ),
        sa.Column(
            "teacher_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id"),
            nullable=False,
        ),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("subject", sa.Text(), nullable=True),
        sa.Column("format", sa.Text(), nullable=False),
        sa.Column("criteria", postgresql.JSONB(), nullable=False),
        sa.Column("is_template", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "format IN ('marks_based', 'percentage_based', 'competency_based')",
            name="chk_rubrics_format",
        ),
    )
    op.create_index("ix_rubrics_tenant_teacher", "rubrics", ["tenant_id", "teacher_id"])
    op.create_index("ix_rubrics_template", "rubrics", ["tenant_id", "teacher_id", "is_template"])

    op.create_table(
        "grading_sessions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False
        ),
        sa.Column(
            "teacher_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False
        ),
        sa.Column(
            "student_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True
        ),
        sa.Column(
            "rubric_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rubrics.id"), nullable=False
        ),
        sa.Column("status", sa.Text(), nullable=False, server_default=sa.text("'draft'")),
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("student_answer", sa.Text(), nullable=False),
        sa.Column("ai_feedback", postgresql.JSONB(), nullable=True),
        sa.Column("final_feedback", postgresql.JSONB(), nullable=True),
        sa.Column("confidence", sa.Text(), nullable=True),
        sa.Column("confidence_score", sa.Numeric(5, 2), nullable=True),
        sa.Column("total_score", sa.Numeric(10, 2), nullable=True),
        sa.Column("max_score", sa.Numeric(10, 2), nullable=True),
        sa.Column("rejection_notes", sa.Text(), nullable=True),
        sa.Column("review_started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "status IN ('draft', 'pending_review', 'approved', 'edited', 'rejected')",
            name="chk_grading_sessions_status",
        ),
        sa.CheckConstraint(
            "confidence IS NULL OR confidence IN ('high', 'medium', 'low')",
            name="chk_grading_sessions_confidence",
        ),
    )
    op.create_index(
        "ix_grading_sessions_tenant_teacher", "grading_sessions", ["tenant_id", "teacher_id"]
    )
    op.create_index("ix_grading_sessions_status", "grading_sessions", ["tenant_id", "status"])
    op.create_index("ix_grading_sessions_created", "grading_sessions", ["tenant_id", "created_at"])

    op.create_table(
        "audit_log",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False
        ),
        sa.Column(
            "grading_session_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("grading_sessions.id"),
            nullable=False,
        ),
        sa.Column("pseudo_student_id", sa.Text(), nullable=False),
        sa.Column(
            "teacher_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False
        ),
        sa.Column("action", sa.Text(), nullable=False),
        sa.Column("confidence", sa.Text(), nullable=True),
        sa.Column("details", postgresql.JSONB(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "action IN ('grade_draft', 'grade_approve', 'grade_edit', 'grade_reject')",
            name="chk_audit_log_action",
        ),
    )
    op.create_index("ix_audit_log_session", "audit_log", ["tenant_id", "grading_session_id"])
    op.execute("REVOKE UPDATE, DELETE ON audit_log FROM PUBLIC")

    op.create_table(
        "ocr_review_queue",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False
        ),
        sa.Column(
            "grading_session_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("grading_sessions.id"),
            nullable=True,
        ),
        sa.Column("image_url", sa.Text(), nullable=False),
        sa.Column("extracted_text", sa.Text(), nullable=True),
        sa.Column("confidence", sa.Numeric(5, 2), nullable=False),
        sa.Column("status", sa.Text(), nullable=False, server_default=sa.text("'pending'")),
        sa.Column("teacher_correction", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "status IN ('pending', 'reviewed', 'skipped')",
            name="chk_ocr_review_queue_status",
        ),
    )
    op.create_index(
        "ix_ocr_review_queue_session", "ocr_review_queue", ["tenant_id", "grading_session_id"]
    )
    op.create_index("ix_ocr_review_queue_status", "ocr_review_queue", ["tenant_id", "status"])

    for table in ("rubrics", "grading_sessions", "audit_log", "ocr_review_queue"):
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"""
            CREATE POLICY tenant_isolation_{table} ON {table}
            USING (tenant_id::text = current_setting('app.current_tenant', true))
            """
        )


def downgrade() -> None:
    for table in ("ocr_review_queue", "audit_log", "grading_sessions", "rubrics"):
        op.execute(f"DROP POLICY IF EXISTS tenant_isolation_{table} ON {table}")
        op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
    op.drop_table("ocr_review_queue")
    op.drop_table("audit_log")
    op.drop_table("grading_sessions")
    op.drop_table("rubrics")
