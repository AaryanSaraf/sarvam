"""What each person owes. Plain code: no model touches a number here.

Everything is exact fractions until it's handed out, and then every line of the bill
gives out exactly its own amount, so the shares always add up to the total.
"""

from fractions import Fraction
from math import floor
from typing import Literal

from pydantic import BaseModel

from server.splits.draft import MOST_MONEY, Draft, Extra

NOBODY = None
Who = str | None
Weights = dict[Who, Fraction]


class Line(BaseModel):
    """One person's part of one line."""

    id: str
    amount: int


class PersonSum(BaseModel):
    id: str
    amount: int
    lines: list[Line]


class ItemSum(BaseModel):
    id: str
    left: Fraction
    """Units nobody has been given."""
    over: Fraction
    """Units given out beyond what's on the bill."""


class ExtraSum(BaseModel):
    id: str
    amount: int
    """With its sign: negative takes money off."""


class Sums(BaseModel):
    lines_total: int
    """The items and printed charges added up, to hold against the printed total."""
    total: int
    unassigned: int
    """The part of the total that belongs to nobody yet."""
    people: list[PersonSum]
    items: list[ItemSum]
    extras: list[ExtraSum]


# Ids for the two lines we work out ourselves
BILL_GAP: Literal["billgap"] = "billgap"
PAID_GAP: Literal["paidgap"] = "paidgap"


class _Ledger:
    """Hands out whole paise line by line and remembers who has been rounded down so far."""

    def __init__(self, people: list[str]):
        self.exact: Weights = dict.fromkeys([*people, NOBODY], Fraction(0))
        self.given: dict[Who, int] = dict.fromkeys(self.exact, 0)
        self.lines: dict[Who, list[Line]] = {who: [] for who in self.exact}
        self.total = 0

    def share(self, line_id: str, amount: int, weights: Weights) -> None:
        weights = {who: weight for who, weight in weights.items() if weight > 0} or {NOBODY: Fraction(1)}
        whole = sum(weights.values())
        parts: dict[Who, int] = {}
        for who, weight in weights.items():
            exact = amount * weight / whole
            self.exact[who] += exact
            parts[who] = floor(exact)
        # The paise lost to rounding go to whoever is furthest behind over the whole bill
        behind = sorted(parts, key=lambda who: self.given[who] + parts[who] - self.exact[who])
        for who in behind[: amount - sum(parts.values())]:
            parts[who] += 1
        for who, part in parts.items():
            self.given[who] += part
            self.lines[who].append(Line(id=line_id, amount=part))
        self.total += amount


def work_out(draft: Draft) -> Sums:
    people = [person.id for person in draft.people]
    ledger = _Ledger(people)

    items = []
    for item in draft.items:
        taken = sum(item.had.values(), Fraction(0))
        left = max(item.quantity - taken, Fraction(0))
        ledger.share(item.id, item.amount, {**item.had, NOBODY: left})
        items.append(ItemSum(id=item.id, left=left, over=max(taken - item.quantity, Fraction(0))))
    food = dict(ledger.exact)

    def weights(equally: bool, only: list[str]) -> Weights:
        if equally:
            return dict.fromkeys(only or people, Fraction(1))
        if only:
            theirs = {who: food[who] for who in only}
            return theirs if any(theirs.values()) else dict.fromkeys(only, Fraction(1))
        return food if any(food.values()) else dict.fromkeys(people, Fraction(1))

    extras = []

    def add(extra: Extra, base: int) -> None:
        amount = _signed(extra, base, ledger.total)
        ledger.share(extra.id, amount, weights(extra.equally, extra.people))
        extras.append(ExtraSum(id=extra.id, amount=amount))

    def reach(line_id: str, target: int | None) -> None:
        if target is not None and target != ledger.total:
            gap = target - ledger.total
            ledger.share(line_id, gap, weights(False, []))
            extras.append(ExtraSum(id=line_id, amount=gap))

    # In the order the money moves: the printed bill, what came off or went on before
    # paying, what was paid, then tips and cashback.
    food_total = ledger.total
    printed = [extra for extra in draft.extras if extra.printed]
    for extra in printed:
        if extra.kind == "discount":
            add(extra, food_total)
    taxable = ledger.total  # one base for every tax, so 2.5% twice is 5%
    for extra in printed:
        if extra.kind != "discount":
            add(extra, taxable)
    lines_total = ledger.total
    reach(BILL_GAP, draft.total)

    bill = ledger.total
    told = [extra for extra in draft.extras if not extra.printed]
    for extra in told:
        if extra.kind in ("discount", "charge"):
            add(extra, bill)
    reach(PAID_GAP, draft.paid)

    paid = ledger.total
    for extra in told:
        if extra.kind in ("tip", "cashback"):
            add(extra, paid)

    return Sums(
        lines_total=lines_total,
        total=ledger.total,
        unassigned=ledger.given[NOBODY],
        people=[PersonSum(id=who, amount=ledger.given[who], lines=ledger.lines[who]) for who in people],
        items=items,
        extras=extras,
    )


def follow_lines(before: Draft, after: Draft) -> None:
    """Moves the printed total along with a correction to the lines, if they agreed before.

    If they didn't, the correction is more likely to be what was missing.
    """
    if after.total is None or not after.total == before.total == work_out(before).lines_total:
        return
    after.total = min(max(work_out(after).lines_total, 0), MOST_MONEY)


def _signed(extra: Extra, base: int, running: int) -> int:
    if extra.percent is None:
        amount = extra.amount or 0
    else:
        amount = round(base * extra.percent / 100)
        if extra.up_to is not None:
            amount = min(amount, extra.up_to)
    if extra.kind in ("discount", "cashback"):
        return -min(amount, running)  # nothing can take off more than there is
    return amount
