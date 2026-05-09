"""1.5 — create class_invites and class_enrollments tables with RLS"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "1a5e3f8b2c6d4e8a9f0b1c2d3e4f5a6b"
down_revision = "6f94e16556f14ab6945097444c4c2a05"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Class invites
    op.create_table(
        "class_invites",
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
        sa.Column("token", sa.String(64), nullable=False, index=True),
        sa.Column(
            "expires_at",
            sa.DateTime(timezone=True),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.Column(
            "revoked_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("tenant_id", "token", name="uq_invites_tenant_token"),
    )

    # Class enrollments
    op.create_table(
        "class_enrollments",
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
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id"),
            nullable=False,
        ),
        sa.Column(
            "invite_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("class_invites.id"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "tenant_id", "student_id", name="uq_enrollments_tenant_student"
        ),
    )

    # Enable RLS
    op.execute("ALTER TABLE class_invites ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE class_enrollments ENABLE ROW LEVEL SECURITY")

    # RLS policies
    op.execute(
        """
        CREATE POLICY tenant_isolation_class_invites ON class_invites
        USING (tenant_id::text = current_setting('app.current_tenant', true))
        """
    )
    op.execute(
        """
        CREATE POLICY tenant_isolation_class_enrollments ON class_enrollments
        USING (tenant_id::text = current_setting('app.current_tenant', true))
        """
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS tenant_isolation_class_invites ON class_invites")
    op.execute("DROP POLICY IF EXISTS tenant_isolation_class_enrollments ON class_enrollments")
    op.execute("ALTER TABLE class_invites DISABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE class_enrollments DISABLE ROW LEVEL SECURITY")
    op.drop_table("class_enrollments")
    op.drop_table("class_invites")
