"""One guest's whole ledger, read once: who they know, and what everyone owes.

Every number on Home, in a group or in an answer comes from here, so they always agree.
"""

import uuid
from datetime import date
from functools import cached_property
from typing import Literal

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from server.ledger.balances import NO_GROUP, Paid, Reason, Spent, nets, settle, why, with_me
from server.ledger.days import today
from server.ledger.people import friends_of
from server.models import Expense, Friend, Group, GroupMember, Payment, User
from server.splits.draft import ME, Category, Face
from server.splits.telling import Around


class FriendView(BaseModel):
    id: uuid.UUID
    name: str
    colour: int
    face: Face | None


class GroupView(BaseModel):
    id: uuid.UUID
    name: str
    cover: Literal["red", "blue", "green"]


class FriendRow(FriendView):
    balance: int
    """What they owe the guest. Below zero, what the guest owes them."""
    about: str
    """What it's for, in a few words."""


class GroupRow(GroupView):
    people: int
    balance: int


class Home(BaseModel):
    to_come: int
    to_give: int
    friends: list[FriendRow]
    groups: list[GroupRow]


class Line(BaseModel):
    """One of the things behind a number."""

    kind: Literal["expense", "payment", "other"]
    what: str
    amount: int
    category: Category | None = None
    day: date | None = None
    split: uuid.UUID | None = None
    """What to open to see it."""
    batch: uuid.UUID | None = None
    """For a payment."""


class Transfer(BaseModel):
    by: str
    to: str
    amount: int


class GroupExpense(BaseModel):
    split: uuid.UUID
    what: str
    category: Category
    day: date
    paid_by: str
    amount: int
    mine: int
    """What it does to the guest's balance: lent above zero, borrowed below."""


class GroupPayment(BaseModel):
    batch: uuid.UUID
    day: date
    by: str
    to: str
    amount: int


class GroupPage(GroupRow):
    members: list[FriendView]
    expenses: list[GroupExpense]
    payments: list[GroupPayment]
    transfers: list[Transfer]
    """Few payments that clear everyone, the biggest first."""


def _key(friend_id: uuid.UUID | None) -> str:
    return str(friend_id) if friend_id else ME


class _Circle:
    """Who a guest knows, and which groups they're in."""

    def __init__(self, db: Session, user: User):
        self.friends = {str(friend.id): friend for friend in friends_of(db, user.id)}
        groups = select(Group).where(Group.user_id == user.id).order_by(Group.created_at.desc())
        self.groups = {str(group.id): group for group in db.scalars(groups)}
        self.members: dict[str, list[str]] = {group: [] for group in self.groups}
        inside = select(GroupMember).join(Group).join(Friend).where(Group.user_id == user.id)
        for member in db.scalars(inside.order_by(Friend.created_at)):
            self.members[str(member.group_id)].append(str(member.friend_id))


def around(db: Session, user: User) -> Around:
    """For matching what someone says against."""
    circle = _Circle(db, user)
    groups = tuple(
        (group.id, group.name, tuple(circle.friends[one].name for one in circle.members[id_]))
        for id_, group in circle.groups.items()
    )
    return Around(tuple(friend.name for friend in circle.friends.values()), groups, today())


class Book(_Circle):
    def __init__(self, db: Session, user: User):
        super().__init__(db, user)
        newest_first = (Expense.day.desc(), Expense.created_at.desc())
        self.expenses = {
            str(one.id): one
            for one in db.scalars(select(Expense).where(Expense.user_id == user.id).order_by(*newest_first))
        }
        self.payments = {
            str(one.id): one
            for one in db.scalars(
                select(Payment)
                .where(Payment.user_id == user.id)
                .order_by(Payment.day.desc(), Payment.created_at.desc())
            )
        }
        self._spent = [
            Spent(id_, _group(one), _key(one.paid_by), {_key(s.friend_id): s.amount for s in one.shares})
            for id_, one in self.expenses.items()
        ]
        self._paid = [
            Paid(id_, _group(one), _key(one.paid_by), _key(one.paid_to), one.amount)
            for id_, one in self.payments.items()
        ]

    @cached_property
    def owes(self) -> dict[str, dict[str | None, int]]:
        """What each friend owes the guest, by group. Only those who aren't settled."""
        return with_me(self._spent, self._paid)

    def balance(self, friend: str, group: str | None | Literal["all"] = "all") -> int:
        by_group = self.owes.get(friend, {})
        return sum(by_group.values()) if group == "all" else by_group.get(group, 0)

    def group_balance(self, group: str) -> int:
        """What the guest gets back from it. Below zero, what they owe."""
        return self._nets(group).get(ME, 0)

    def transfers(self, group: str) -> list[Transfer]:
        return [Transfer(by=one.by, to=one.to, amount=one.amount) for one in settle(self._nets(group))]

    def _nets(self, group: str) -> dict[str, int]:
        return nets(*([one for one in every if one.group == group] for every in (self._spent, self._paid)))

    # --- What the app shows

    def friend(self, friend: str) -> FriendView:
        return FriendView.model_validate(self.friends[friend], from_attributes=True)

    def group(self, group: str) -> GroupView:
        return GroupView.model_validate(self.groups[group], from_attributes=True)

    def home(self) -> Home:
        rows = [
            FriendRow(**dict(self.friend(id_)), balance=self.balance(id_), about=self._about(id_))
            for id_ in self.friends
        ]
        # The most to come first, then what's owed, then everyone who's settled
        rows.sort(key=lambda row: (row.balance == 0, -row.balance))
        return Home(
            to_come=sum(row.balance for row in rows if row.balance > 0),
            to_give=-sum(row.balance for row in rows if row.balance < 0),
            friends=rows,
            groups=[self.group_row(group) for group in self.groups],
        )

    def group_row(self, group: str) -> GroupRow:
        people = len(self.members[group]) + 1
        return GroupRow(**dict(self.group(group)), people=people, balance=self.group_balance(group))

    def group_page(self, group: str) -> GroupPage:
        expenses = []
        for one in self.expenses.values():
            if _group(one) == group:
                total = sum(share.amount for share in one.shares)
                my_part = sum(share.amount for share in one.shares if share.friend_id is None)
                expenses.append(
                    GroupExpense(
                        split=one.split_id,
                        what=one.what,
                        category=one.category,
                        day=one.day,
                        paid_by=_key(one.paid_by),
                        amount=total,
                        mine=(total if one.paid_by is None else 0) - my_part,
                    )
                )
        return GroupPage(
            **dict(self.group_row(group)),
            members=[self.friend(friend) for friend in self.members[group]],
            expenses=expenses,
            payments=[
                GroupPayment(
                    batch=one.batch,
                    day=one.day,
                    by=_key(one.paid_by),
                    to=_key(one.paid_to),
                    amount=one.amount,
                )
                for one in self.payments.values()
                if _group(one) == group
            ],
            transfers=self.transfers(group),
        )

    def _about(self, friend: str) -> str:
        parts, owes = [], self.owes.get(friend, {})
        for group in sorted(owes, key=lambda group: -abs(owes[group])):
            things = [line for line in self.lines(friend, group) if line.kind == "expense"]
            only = things[0].what if len(things) == 1 else ""
            if group is NO_GROUP:
                parts.append(only or f"{len(things)} expenses")
            else:
                name = self.groups[group].name
                alone = only and len(owes) == 1
                parts.append(f"{name}, {only}" if alone else name)
        return " and ".join(parts) if len(parts) < 3 else f"{parts[0]} and {len(parts) - 1} more"

    def lines(self, friend: str, group: str | None | Literal["all"] = "all") -> list[Line]:
        """What's behind a friend's balance. The amounts add up to it, sign and all."""
        found = []
        for where in self.owes.get(friend, {}) if group == "all" else [group]:
            owed = self.balance(friend, where)
            by, to, sign = (friend, ME, 1) if owed >= 0 else (ME, friend, -1)
            for reason in why(by, to, where, self._spent, self._paid):
                found.append(self._line(reason, sign))
        return sorted(found, key=lambda line: line.day or date.min, reverse=True)

    def _line(self, reason: Reason, sign: int) -> Line:
        amount = sign * reason.amount
        if reason.kind == "expense":
            one = self.expenses[reason.id]
            about = {"category": one.category, "day": one.day, "split": one.split_id}
            return Line(kind="expense", what=one.what, amount=amount, **about)
        if reason.kind == "payment":
            paid = self.payments[reason.id]
            who = "You" if paid.paid_by is None else self.friends[str(paid.paid_by)].name
            return Line(kind="payment", what=f"{who} paid", amount=amount, day=paid.day, batch=paid.batch)
        other = "you" if reason.id == ME else self.friends[reason.id].name
        what = f"Goes to {other}" if reason.amount < 0 else f"Comes from {other}"
        return Line(kind="other", what=what, amount=amount)


def _group(one: Expense | Payment) -> str | None:
    return str(one.group_id) if one.group_id else NO_GROUP
