"""friends, groups, saved expenses, paybacks and payment links"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def _id() -> sa.Column:
    return sa.Column("id", sa.Uuid(), primary_key=True)


def _owner() -> sa.Column:
    return sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)


def _made() -> sa.Column:
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def _friend(name: str) -> sa.Column:
    return sa.Column(name, sa.Uuid(), sa.ForeignKey("friends.id"), nullable=True)


def upgrade() -> None:
    op.add_column("users", sa.Column("name", sa.String(30)))
    op.add_column("users", sa.Column("upi_id", sa.String(100)))
    op.add_column("users", sa.Column("face", sa.String(10)))
    op.add_column("users", sa.Column("talk", JSONB(), server_default="{}", nullable=False))

    op.create_table(
        "friends",
        _id(),
        _owner(),
        sa.Column("name", sa.String(30), nullable=False),
        sa.Column("colour", sa.Integer(), nullable=False),
        sa.Column("face", sa.String(10)),
        _made(),
    )
    op.create_table(
        "groups",
        _id(),
        _owner(),
        sa.Column("name", sa.String(40), nullable=False),
        sa.Column("cover", sa.String(5), nullable=False),
        _made(),
    )
    op.create_table(
        "group_members",
        sa.Column("group_id", sa.Uuid(), sa.ForeignKey("groups.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("friend_id", sa.Uuid(), sa.ForeignKey("friends.id", ondelete="CASCADE"), primary_key=True),
    )
    op.create_table(
        "expenses",
        _id(),
        _owner(),
        sa.Column(
            "split_id",
            sa.Uuid(),
            sa.ForeignKey("splits.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("group_id", sa.Uuid(), sa.ForeignKey("groups.id")),
        sa.Column("what", sa.String(80), nullable=False),
        sa.Column("category", sa.String(10), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        _friend("paid_by"),
        _made(),
        sa.Column("draft", JSONB(), nullable=False),
        sa.Column("before", JSONB()),
    )
    op.create_table(
        "expense_shares",
        _id(),
        sa.Column("expense_id", sa.Uuid(), sa.ForeignKey("expenses.id", ondelete="CASCADE"), nullable=False),
        _friend("friend_id"),
        sa.Column("amount", sa.BigInteger(), nullable=False),
    )
    op.create_table(
        "payments",
        _id(),
        _owner(),
        sa.Column("batch", sa.Uuid(), nullable=False),
        sa.Column("group_id", sa.Uuid(), sa.ForeignKey("groups.id")),
        _friend("paid_by"),
        _friend("paid_to"),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        _made(),
    )
    op.create_table(
        "payment_links",
        sa.Column("token", sa.String(43), primary_key=True),
        _owner(),
        sa.Column("friend_id", sa.Uuid(), sa.ForeignKey("friends.id", ondelete="CASCADE"), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("name", sa.String(30), nullable=False),
        sa.Column("upi_id", sa.String(100), nullable=False),
        _made(),
    )
    for table in ("friends", "groups", "expenses", "payments", "payment_links"):
        op.create_index(f"ix_{table}_user_id", table, ["user_id"])
    op.create_index("ix_expenses_group_id", "expenses", ["group_id"])
    op.create_index("ix_expense_shares_expense_id", "expense_shares", ["expense_id"])
    op.create_index("ix_payments_batch", "payments", ["batch"])


def downgrade() -> None:
    for table in ("payment_links", "payments", "expense_shares", "expenses"):
        op.drop_table(table)
    for table in ("group_members", "groups", "friends"):
        op.drop_table(table)
    for column in ("name", "upi_id", "face", "talk"):
        op.drop_column("users", column)
