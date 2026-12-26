"""splits"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "splits",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("stage", sa.String(10), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("draft", JSONB(), nullable=False),
        sa.Column("undo", JSONB(), nullable=False),
        sa.Column("talk", JSONB(), nullable=False),
    )
    op.create_index("ix_splits_user_id", "splits", ["user_id"])


def downgrade() -> None:
    op.drop_table("splits")
