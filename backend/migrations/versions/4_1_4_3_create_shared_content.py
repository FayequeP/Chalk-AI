from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "4a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d"
down_revision = "3e1f3a4b5c6d7e8f9a0b1c2d3e4f5a6b"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "shared_content",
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
        sa.Column("content_type", sa.Text(), nullable=False),
        sa.Column("content", postgresql.JSONB(), nullable=False),
        sa.Column("share_token", sa.Text(), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("shared_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "content_type IN ('quiz', 'summary', 'questions')",
            name="chk_shared_content_type",
        ),
        sa.UniqueConstraint("share_token", name="uq_shared_content_share_token"),
    )
    op.create_index(
        "ix_shared_content_tenant_teacher",
        "shared_content",
        ["tenant_id", "teacher_id"],
    )
    op.create_index("ix_shared_content_token", "shared_content", ["tenant_id", "share_token"])
    op.execute("ALTER TABLE shared_content ENABLE ROW LEVEL SECURITY")
    op.execute(
        """
        CREATE POLICY tenant_isolation_shared_content ON shared_content
        USING (tenant_id::text = current_setting('app.current_tenant', true))
        """
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS tenant_isolation_shared_content ON shared_content")
    op.execute("ALTER TABLE shared_content DISABLE ROW LEVEL SECURITY")
    op.drop_table("shared_content")
