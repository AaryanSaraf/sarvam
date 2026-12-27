import uuid
from datetime import UTC, date, datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class User(Base):
    """A guest ledger. There's no sign-in: whoever holds the cookie owns it."""

    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    # sha256 of the cookie, so a leaked database can't be used to open ledgers
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # The username connected friends see, also shown on payment links. The UPI ID is where the money goes
    name: Mapped[str | None] = mapped_column(String(30))
    upi_id: Mapped[str | None] = mapped_column(String(100))
    face: Mapped[str | None] = mapped_column(String(10))
    # server.ledger.talk.HomeTalk: the last thing said on Home, and what's waiting for a yes
    talk: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")


class Spending(Base):
    """What Sarvam cost on one day, across everyone. In millionths of a rupee."""

    __tablename__ = "spending"

    day: Mapped[date] = mapped_column(primary_key=True)
    amount: Mapped[int] = mapped_column(BigInteger)


class Split(Base):
    """One bill being split with Instant Split. It belongs to a guest and to no group."""

    __tablename__ = "splits"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # reading, then check, then split
    stage: Mapped[str] = mapped_column(String(10))
    # Goes up with every change, so a page showing an old copy can't overwrite a newer one
    version: Mapped[int] = mapped_column(default=1)
    # server.splits.draft.Draft. Always read and written whole, so it's one document
    draft: Mapped[dict] = mapped_column(JSONB)
    # Earlier drafts, newest last, for undo
    undo: Mapped[list] = mapped_column(JSONB, default=list)
    # The last thing said and our reply, or why the bill couldn't be read
    talk: Mapped[dict] = mapped_column(JSONB, default=dict)


# In the tables below, no friend (a null) always means the guest themself.


class Friend(Base):
    """Someone a guest splits with. It's the guest's own note of them until they accept an invite. Then it
    also says whose account they are, and they see the expenses they're part of."""

    __tablename__ = "friends"
    # One person can't be two of the same guest's friends
    __table_args__ = (UniqueConstraint("user_id", "account_id"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    account_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    account: Mapped[User | None] = relationship(foreign_keys=account_id, lazy="joined")
    # What the guest calls them, which goes on working when they talk
    name: Mapped[str] = mapped_column(String(30))
    # 1 to 8, as in the app's tokens. 1 is the guest's own
    colour: Mapped[int]
    face: Mapped[str | None] = mapped_column(String(10))
    # From here and not the database, whose clock stands still within one save. Friends are listed in the
    # order they were named
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), server_default=func.now()
    )


class Group(Base):
    __tablename__ = "groups"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(40))
    cover: Mapped[str] = mapped_column(String(5))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class GroupMember(Base):
    """Which friends are in a group. The guest always is."""

    __tablename__ = "group_members"

    group_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("groups.id", ondelete="CASCADE"), primary_key=True)
    friend_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("friends.id", ondelete="CASCADE"), primary_key=True
    )


class Expense(Base):
    """A split that was saved. Balances are worked out from these and from payments, never stored."""

    __tablename__ = "expenses"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    split_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("splits.id", ondelete="CASCADE"), unique=True)
    group_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("groups.id"), index=True)
    what: Mapped[str] = mapped_column(String(80))
    category: Mapped[str] = mapped_column(String(10))
    day: Mapped[date]
    paid_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("friends.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # The split as it was saved, because it can be changed again without saving
    draft: Mapped[dict] = mapped_column(JSONB)
    # The one it replaced, so a save can be undone. Null when that save was the first
    before: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))
    shares: Mapped[list["ExpenseShare"]] = relationship(cascade="all, delete-orphan", lazy="selectin")


class ExpenseShare(Base):
    __tablename__ = "expense_shares"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    expense_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("expenses.id", ondelete="CASCADE"), index=True)
    friend_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("friends.id"))
    amount: Mapped[int] = mapped_column(BigInteger)


class Payment(Base):
    """Someone paying someone back. One payback can clear several groups, and then it's a row for each."""

    __tablename__ = "payments"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # The same for rows that were saved together, so they're undone together
    batch: Mapped[uuid.UUID] = mapped_column(index=True)
    group_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("groups.id"))
    paid_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("friends.id"))
    paid_to: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("friends.id"))
    amount: Mapped[int] = mapped_column(BigInteger)
    day: Mapped[date]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PaymentLink(Base):
    """What a friend opens to pay the guest. It shows one amount and nothing else about the ledger."""

    __tablename__ = "payment_links"

    # Unguessable, because anyone with the address can open the page
    token: Mapped[str] = mapped_column(String(43), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    friend_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("friends.id", ondelete="CASCADE"))
    amount: Mapped[int] = mapped_column(BigInteger)
    # As they were when it was sent, so changing them later can't redirect a link that's already out
    name: Mapped[str] = mapped_column(String(30))
    upi_id: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Invite(Base):
    """A link that connects a friend to their own account, or everyone in a group to theirs. Whoever opens
    it says which name is them. A name is taken once that friend has an account."""

    __tablename__ = "invites"

    # Unguessable, because anyone with the address can take a name that's free
    token: Mapped[str] = mapped_column(String(43), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # One of these two
    friend_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("friends.id", ondelete="CASCADE"))
    group_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("groups.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
