"""One guest's whole ledger, read once: who they know, and what everyone owes.

An expense is saved once, by whoever added it, with "nobody" standing for them. Friends who are connected
see that same one from their side, so here everyone becomes who they are to the guest: "me", a friend of
theirs, or someone they only know through the friend who added it. A group's balances count everything
in it, but the guest is only shown the expenses they're part of.

Every number on Home, in a group or in an answer comes from here, so they always agree.
"""

import uuid
from dataclasses import replace
from datetime import date
from functools import cached_property
from typing import Literal

from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from server.days import today
from server.ledger.balances import NO_GROUP, Paid, Reason, Spent, nets, settle_group, why, with_me
from server.ledger.people import Someone, friends_of, shown, someone
from server.models import Expense, ExpenseShare, Friend, Group, GroupMember, Payment, User
from server.splits.draft import ME, Category, Face
from server.splits.telling import Around


class FriendView(BaseModel):
    id: uuid.UUID
    name: str
    called: str
    """What the guest calls them, when they chose another username."""
    colour: int
    face: Face | None
    on_paisay: bool
    mine: bool
    """A friend of the guest's. The others are only in an expense with them."""


class GroupView(BaseModel):
    id: uuid.UUID
    name: str
    cover: Literal["red", "blue", "green"]
    by: str | None = None
    """Whose group it is, when it isn't the guest's. Then only that person can change it."""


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


class ExpenseRow(BaseModel):
    split: uuid.UUID
    what: str
    category: Category
    day: date
    payer: str
    """Their name, or "You"."""
    amount: int
    mine: int
    """What it does to the guest's balance: lent above zero, borrowed below."""
    group: str | None
    """The group's name."""


class GroupPayment(BaseModel):
    batch: uuid.UUID
    day: date
    by: str
    to: str
    amount: int


class GroupPage(GroupRow):
    members: list[FriendView]
    expenses: list[ExpenseRow]
    payments: list[GroupPayment]
    transfers: list[Transfer]
    """Few payments that clear everyone, the biggest first."""


class _Circle:
    """Who a guest knows, and which groups they're in, their friends' groups too."""

    def __init__(self, db: Session, user: User):
        self._db, self._me = db, user.id
        mine = friends_of(db, user.id)
        names = shown(mine)
        self.friends = {str(friend.id): someone(friend, names[friend.id]) for friend in mine}
        self._accounts = {friend.account_id: str(friend.id) for friend in mine if friend.account_id}
        # The guest, in the lists of the friends they're connected to
        as_me = {
            row.user_id: row.id for row in db.scalars(select(Friend).where(Friend.account_id == user.id))
        }
        self._my_rows = list(as_me.values())
        theirs = select(Friend).where(Friend.user_id.in_(as_me)).order_by(Friend.created_at)
        self._rows = {row.id: row for row in (*mine, *db.scalars(theirs))}

        inside = select(GroupMember.group_id).where(GroupMember.friend_id.in_(self._my_rows))
        groups = select(Group).where(or_(Group.user_id == user.id, Group.id.in_(inside)))
        self.groups = {str(one.id): one for one in db.scalars(groups.order_by(Group.created_at.desc()))}
        self.members: dict[str, list[str]] = {
            id_: [] if self.is_mine(id_) else [self.who(group.user_id, None)]
            for id_, group in self.groups.items()
        }
        ids = [group.id for group in self.groups.values()]
        rows = select(GroupMember).join(Friend).where(GroupMember.group_id.in_(ids))
        for member in db.scalars(rows.order_by(Friend.created_at)):
            group = str(member.group_id)
            who = self.who(self.groups[group].user_id, member.friend_id)
            if who != ME:
                self.members[group].append(who)

    def is_mine(self, group: str) -> bool:
        return self.groups[group].user_id == self._me

    def who(self, owner: uuid.UUID, friend_id: uuid.UUID | None) -> str:
        """Who a friend in somebody's ledger is to the guest. None is that somebody."""
        row = self._rows[friend_id] if friend_id else None
        account = row.account_id if row else owner
        if account == self._me:
            return ME
        key = self._accounts.get(account) or str(account or row.id)
        seen = self.friends.get(key)
        if not seen and row:
            name = (row.account.name if row.account else None) or row.name
            self.friends[key] = replace(someone(row, name, mine=False), id=uuid.UUID(key), called=name)
        elif not seen:
            person = self._db.get(User, account)
            name = person.name or "Someone"
            self.friends[key] = Someone(account, name, name, 1, person.face, True, False, None)
        elif row and not seen.row:
            self.friends[key] = replace(seen, row=row.id, colour=row.colour)
        return key


def around(db: Session, user: User) -> Around:
    """For matching what someone says against. Only what's theirs, because that's all they can add to."""
    circle = _Circle(db, user)
    names = {id_: friend.called for id_, friend in circle.friends.items()}
    groups = tuple(
        (group.id, group.name, tuple(names[one] for one in circle.members[id_]))
        for id_, group in circle.groups.items()
        if circle.is_mine(id_)
    )
    return Around(tuple(names[id_] for id_, one in circle.friends.items() if one.mine), groups, today())


class Book(_Circle):
    def __init__(self, db: Session, user: User):
        super().__init__(db, user)
        ids = [group.id for group in self.groups.values()]
        in_it = select(ExpenseShare.expense_id).where(ExpenseShare.friend_id.in_(self._my_rows))
        expenses = select(Expense).where(
            or_(
                Expense.user_id == user.id,
                Expense.group_id.in_(ids),
                Expense.paid_by.in_(self._my_rows),
                Expense.id.in_(in_it),
            )
        )
        payments = select(Payment).where(
            or_(
                Payment.user_id == user.id,
                Payment.group_id.in_(ids),
                Payment.paid_by.in_(self._my_rows),
                Payment.paid_to.in_(self._my_rows),
            )
        )
        spent = list(db.scalars(expenses.order_by(Expense.day.desc(), Expense.created_at.desc())))
        paid = list(db.scalars(payments.order_by(Payment.day.desc(), Payment.created_at.desc())))
        named = {row for one in (*spent, *paid) for row in _named(one)} - self._rows.keys()
        self._rows |= {row.id: row for row in db.scalars(select(Friend).where(Friend.id.in_(named)))}

        self._spent, self._paid = [], []
        self.expenses: dict[str, Expense] = {}
        self.payments: dict[str, Payment] = {}
        for one in spent:
            if self._counts(one):
                who = {self.who(one.user_id, share.friend_id): share.amount for share in one.shares}
                entry = Spent(str(one.id), _group(one), self.who(one.user_id, one.paid_by), who)
                self._spent.append(entry)
                if one.user_id == user.id or ME in who or entry.paid_by == ME:
                    self.expenses[entry.id] = one
        for one in paid:
            if self._counts(one):
                by, to = (self.who(one.user_id, friend) for friend in (one.paid_by, one.paid_to))
                entry = Paid(str(one.id), _group(one), by, to, one.amount)
                self._paid.append(entry)
                if one.user_id == user.id or ME in (by, to) or (entry.group and self.is_mine(entry.group)):
                    self.payments[entry.id] = one
        self._places = {
            id_: {self.who(group.user_id, None): ME}
            | {self.who(group.user_id, row.id): str(row.id) for row in self._list_of(group.user_id)}
            for id_, group in self.groups.items()
        }

    def _list_of(self, owner: uuid.UUID) -> list[Friend]:
        return [row for row in self._rows.values() if row.user_id == owner]

    def _counts(self, one: Expense | Payment) -> bool:
        """Whether everyone it names is still connected. Someone who's been disconnected keeps what they
        added, and it stops counting for the others."""
        group = _group(one)
        if group and group not in self.groups:
            return False
        owner = self.groups[group].user_id if group else self._me
        inside = {owner} | {row.account_id for row in self._list_of(owner)}
        return {one.user_id, *(self._rows[row].user_id for row in _named(one))} <= inside

    def _place(self, group: str | None, who: str) -> str:
        """Their id in the list of the group's owner, which is the same whoever is looking."""
        return self._places.get(group, {}).get(who, who)

    @cached_property
    def owes(self) -> dict[str, dict[str | None, int]]:
        """What each friend owes the guest, by group. Only those who aren't settled."""
        return with_me(self._spent, self._paid, self._place)

    def balance(self, friend: str, group: str | None | Literal["all"] = "all") -> int:
        by_group = self.owes.get(friend, {})
        return sum(by_group.values()) if group == "all" else by_group.get(group, 0)

    def group_balance(self, group: str) -> int:
        """What the guest gets back from it. Below zero, what they owe."""
        return self._nets(group).get(ME, 0)

    def transfers(self, group: str) -> list[Transfer]:
        """Few payments that clear everyone. In a friend's group, only the guest's own."""
        settled = settle_group(group, self._spent, self._paid, self._place)
        return [
            Transfer(by=one.by, to=one.to, amount=one.amount)
            for one in settled
            if self.is_mine(group) or ME in (one.by, one.to)
        ]

    def _nets(self, group: str) -> dict[str, int]:
        return nets(*([one for one in every if one.group == group] for every in (self._spent, self._paid)))

    # --- What the app shows

    def friend(self, friend: str) -> FriendView:
        return FriendView.model_validate(self.friends[friend], from_attributes=True)

    def group(self, group: str) -> GroupView:
        one = self.groups[group]
        by = None if self.is_mine(group) else self.friends[self.who(one.user_id, None)].name
        return GroupView(id=one.id, name=one.name, cover=one.cover, by=by)

    def home(self) -> Home:
        rows = [
            FriendRow(**dict(self.friend(id_)), balance=self.balance(id_), about=self._about(id_))
            for id_, friend in self.friends.items()
            if friend.mine or self.balance(id_)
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
        return GroupPage(
            **dict(self.group_row(group)),
            members=[self.friend(friend) for friend in self.members[group]],
            expenses=self.expense_rows(group),
            payments=[
                GroupPayment(
                    batch=self.payments[one.id].batch,
                    day=self.payments[one.id].day,
                    by=one.by,
                    to=one.to,
                    amount=one.amount,
                )
                for one in self._paid
                if one.group == group and one.id in self.payments
            ],
            transfers=self.transfers(group),
        )

    def expense_rows(self, group: str | Literal["all"] = "all") -> list[ExpenseRow]:
        """The ones the guest is part of, newest first."""
        rows = []
        for one in self._spent:
            seen = self.expenses.get(one.id)
            if not seen or group not in ("all", one.group):
                continue
            total, by_me = sum(one.shares.values()), one.paid_by == ME
            rows.append(
                ExpenseRow(
                    split=seen.split_id,
                    what=seen.what,
                    category=seen.category,
                    day=seen.day,
                    payer="You" if by_me else self.friends[one.paid_by].name,
                    amount=total,
                    mine=(total if by_me else 0) - one.shares.get(ME, 0),
                    group=self.groups[one.group].name if one.group else None,
                )
            )
        return rows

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
            # In a friend's group, always from the guest's side: from the other it's expenses they can't see
            theirs = owed >= 0 and (where is NO_GROUP or self.is_mine(where))
            by, to, sign = (friend, ME, 1) if theirs else (ME, friend, -1)
            for reason in why(by, to, where, self._spent, self._paid, self._place):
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
            by = self.who(paid.user_id, paid.paid_by)
            who = "You" if by == ME else self.friends[by].name
            return Line(kind="payment", what=f"{who} paid", amount=amount, day=paid.day, batch=paid.batch)
        other = "you" if reason.id == ME else self.friends[reason.id].name
        what = f"Goes to {other}" if reason.amount < 0 else f"Comes from {other}"
        return Line(kind="other", what=what, amount=amount)


def _group(one: Expense | Payment) -> str | None:
    return str(one.group_id) if one.group_id else NO_GROUP


def _named(one: Expense | Payment) -> set[uuid.UUID]:
    """Every friend it names."""
    shares = {share.friend_id for share in one.shares} if isinstance(one, Expense) else {one.paid_to}
    return (shares | {one.paid_by}) - {None}
