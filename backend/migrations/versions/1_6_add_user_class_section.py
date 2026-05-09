"""1.6 — add class_name and section columns to users table"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = "2b7f4a9c8d3e1f5b6c0a2d4e8f1a3b5c"
down_revision = "1a5e3f8b2c6d4e8a9f0b1c2d3e4f5a6b"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("class_name", sa.Text(), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("section", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "section")
    op.drop_column("users", "class_name")
