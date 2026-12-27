"""A number and what's behind it: a friend's page, or the answer to a question."""

from typing import Literal

from pydantic import BaseModel

from server.ledger.book import Book, FriendView, GroupView, Line
from server.splits.draft import ME, Category

Everywhere = Literal["all"]


class Answer(BaseModel):
    title: str
    amount: int
    way: Literal["in", "owed", "even"]
    """Coming to the guest, owed by them, or neither."""
    note: str
    """What the lines are."""
    lines: list[Line]
    friend: FriendView | None = None
    group: GroupView | None = None

    @property
    def can_remind(self) -> bool:
        return bool(self.friend) and self.way == "in"


def about_friend(book: Book, friend: str, group: str | None | Everywhere = "all") -> Answer:
    who, owed = book.friend(friend), book.balance(friend, group)
    lines = book.lines(friend, group)
    if owed < 0:  # so that they add up to the amount on screen, which has no sign
        lines = [line.model_copy(update={"amount": -line.amount}) for line in lines]
    way = "in" if owed > 0 else "owed" if owed < 0 else "even"
    title = {
        "in": f"{who.name} owes you",
        "owed": f"You owe {who.name}",
        "even": f"You and {who.name} are settled",
    }[way]
    return Answer(
        title=title,
        amount=abs(owed),
        way=way,
        note=_note(lines, who.name if owed > 0 else "You"),
        lines=lines,
        friend=who,
        group=book.group(group) if group not in (None, "all") else None,
    )


def _note(lines: list[Line], who: str) -> str:
    expenses = [line for line in lines if line.kind == "expense"]
    count = f"{len(expenses)} expense{'s' * (len(expenses) != 1)}"
    if lines and all(line.kind == "expense" and line.amount > 0 for line in lines):
        return f"{'Your' if who == 'You' else f'{who}’s'} share of {count}"
    return "What it’s made of" if lines else ""


def about_everyone(book: Book) -> Answer:
    """What everyone owes the guest, and what they owe."""
    home = book.home()
    net = home.to_come - home.to_give
    lines = [Line(kind="other", what=row.name, amount=row.balance) for row in home.friends if row.balance]
    title = "You get back" if net > 0 else "You owe" if net < 0 else "You're all settled"
    way = "in" if net > 0 else "owed" if net < 0 else "even"
    return Answer(title=title, amount=abs(net), way=way, note="By friend" if lines else "", lines=lines)


def about_group(book: Book, group: str) -> Answer:
    here, net = book.group(group), book.group_balance(group)
    lines = []
    for one in book.transfers(group):
        if ME in (one.by, one.to):
            friend, sign = (one.by, 1) if one.to == ME else (one.to, -1)
            lines.append(Line(kind="other", what=book.friends[friend].name, amount=sign * one.amount))
    title = {
        1: f"You get back from {here.name}",
        -1: f"You owe for {here.name}",
        0: f"You're settled in {here.name}",
    }[(net > 0) - (net < 0)]
    way = "in" if net > 0 else "owed" if net < 0 else "even"
    return Answer(
        title=title, amount=abs(net), way=way, note="By friend" if lines else "", lines=lines, group=here
    )


def spent(book: Book, group: str | None, category: Category | None, whose: str | None = None) -> Answer:
    """What it all cost, or only one person's part of it."""
    lines = []
    for one in book.expenses.values():
        if group and str(one.group_id) != group or category and one.category != category:
            continue
        parts = {str(share.friend_id or ME): share.amount for share in one.shares}
        amount = parts.get(whose, 0) if whose else sum(parts.values())
        if amount:
            about = {"category": one.category, "day": one.day, "split": one.split_id}
            lines.append(Line(kind="expense", what=one.what, amount=amount, **about))
    of = " ".join(
        part
        for part in (
            f"on {_CALLED[category]}" if category else "",
            f"for {book.groups[group].name}" if group else "",
        )
        if part
    )
    count = f"{len(lines)} expense{'s' * (len(lines) != 1)}"
    owner = "Your" if whose == ME else f"{book.friends[whose].name}’s" if whose else ""
    return Answer(
        title=f"{f'{owner} part of what was spent' if owner else 'Spent'} {of or 'in all'}",
        amount=sum(line.amount for line in lines),
        way="even",
        note=f"{owner} share of {count}" if owner else count,
        lines=lines,
        friend=book.friend(whose) if whose not in (None, ME) else None,
        group=book.group(group) if group else None,
    )


_CALLED = {
    "food": "food",
    "groceries": "groceries",
    "travel": "travel",
    "bike": "bikes",
    "stay": "places to stay",
    "fuel": "fuel",
    "bills": "bills",
    "shopping": "shopping",
    "fun": "going out",
    "other": "other things",
}
