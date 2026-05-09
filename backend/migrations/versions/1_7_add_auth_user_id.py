"""1.7 — add auth_user_id column to users table for Neon Auth linkage"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "3c8d5e1a0b4f2g6h7i1j3k5l7m9n1o3p"
down_revision = "2b7f4a9c8d3e1f5b6c0a2d4e8f1a3b5c"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("auth_user_id", sa.Text(), nullable=True),
    )
    op.create_index(
        "ix_users_auth_user_id",
        "users",
        ["auth_user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_users_auth_user_id", table_name="users")
    op.drop_column("users", "auth_user_id")
