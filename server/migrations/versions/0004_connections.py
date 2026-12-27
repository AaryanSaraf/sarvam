"""friends connected to their own accounts, and the invites that connect them"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "friends",
        sa.Column("account_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_friends_account_id", "friends", ["account_id"])
    op.create_unique_constraint("friends_user_id_account_id_key", "friends", ["user_id", "account_id"])
    op.create_table(
        "invites",
        sa.Column("token", sa.String(43), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("friend_id", sa.Uuid(), sa.ForeignKey("friends.id", ondelete="CASCADE")),
        sa.Column("group_id", sa.Uuid(), sa.ForeignKey("groups.id", ondelete="CASCADE")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_invites_user_id", "invites", ["user_id"])


def downgrade() -> None:
    op.drop_table("invites")
    op.drop_column("friends", "account_id")
