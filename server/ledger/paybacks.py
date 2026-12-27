"""Someone paying someone back. PaiSay can't see money move, so it's only noted when they say so."""

import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from server.ledger.balances import NO_GROUP
from server.ledger.book import Book
from server.ledger.days import today
from server.models import Payment, User
from server.splits.draft import ME

Part = tuple[str | None, str, str, int]
"""The group it's for, who paid, who got it, and how much."""


def owed_between(book: Book, by: str, to: str, group: str | None = "all") -> int:
    """What `by` still has to pay `to`. Below zero when it's the other way round."""
    if ME in (by, to):
        return book.balance(by, group) if to == ME else -book.balance(to, group)
    wheres = book.groups if group == "all" else [group] if group else []
    amounts = [
        (one.by, one.amount)
        for where in wheres
        for one in book.transfers(where)
        if {one.by, one.to} == {by, to}
    ]
    return sum(amount if who == by else -amount for who, amount in amounts)


def parts(book: Book, by: str, to: str, amount: int, group: str | None = "all") -> list[Part]:
    """Which debts an amount pays off. All of it clears every group, also those owed the other way."""
    if group != "all":
        return [(group, by, to, amount)]
    wheres = [NO_GROUP, *book.groups]
    owed = {where: due for where in wheres if (due := owed_between(book, by, to, where))}
    if amount == sum(owed.values()):
        return [(where, by, to, due) if due > 0 else (where, to, by, -due) for where, due in owed.items()]
    found, left = [], amount
    for where, due in sorted(owed.items(), key=lambda one: -one[1]):
        if due > 0 and left:
            found.append((where, by, to, min(due, left)))
            left -= min(due, left)
    # More than was owed starts a debt the other way, that's only between these two
    return [*found, (NO_GROUP, by, to, left)] if left else found


def pay(db: Session, user: User, book: Book, paid: list[Part]) -> uuid.UUID:
    batch = uuid.uuid4()
    if any(one != ME and not book.friends[one].row for _, *both, _ in paid for one in both):
        raise HTTPException(404, "There's no friend here.")
    for group, by, to, amount in paid:
        where = uuid.UUID(group) if group else None
        payment = Payment(user_id=user.id, batch=batch, group_id=where, amount=amount, day=today())
        payment.paid_by, payment.paid_to = (None if one == ME else book.friends[one].row for one in (by, to))
        db.add(payment)
    return batch


def take_back(db: Session, user: User, batch: uuid.UUID) -> bool:
    """Undoes it. False when there's no such payment."""
    rows = list(db.scalars(select(Payment).where(Payment.batch == batch, Payment.user_id == user.id)))
    for row in rows:
        db.delete(row)
    return bool(rows)
