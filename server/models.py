import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class User(Base):
    """A guest ledger. There's no sign-in: whoever holds the cookie owns it."""

    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    # sha256 of the cookie, so a leaked database can't be used to open ledgers
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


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
