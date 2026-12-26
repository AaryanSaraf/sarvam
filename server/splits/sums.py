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
    too_much_for: list[str] = []
    """People it would have taken below zero. What they couldn't take isn't in the amount."""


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
            parts[who] = max(int(exact), -self.given[who])

        def ahead(who: Who) -> Fraction:
            return self.given[who] + parts.get(who, 0) - self.exact[who]

        # The paise lost to rounding go to whoever is furthest behind over the whole bill. When money
        # comes off, they come from whoever is furthest ahead and still has some. Now and then that's
        # nobody on this line, and then it's someone else.
        while lost := amount - sum(parts.values()):
            if lost > 0:
                parts[min(parts, key=ahead)] += 1
            else:
                left = {who: given + parts.get(who, 0) for who, given in self.given.items()}
                who = max((who for who in left if left[who] > 0), key=lambda who: (who in parts, ahead(who)))
                parts[who] = parts.get(who, 0) - 1
        for who, part in parts.items():
            self.given[who] += part
            self.lines[who].append(Line(id=line_id, amount=part))
        self.total += amount

    def take(self, line_id: str, amount: int, weights: Weights) -> list[str]:
        """Takes money off, but nobody goes below zero.

        What someone can't take waits on what nobody has been given yet, because that may turn out to be
        theirs. If there isn't enough of that either, this returns who it was too much for.
        """
        whole = sum(weights.values())
        wanted = {who: amount * weight / whole for who, weight in weights.items() if weight > 0}
        parts = {who: min(part, max(self.exact[who], self.given[who])) for who, part in wanted.items()}
        short = [who for who in parts if who and parts[who] < wanted[who]]
        missing, unclaimed = amount - sum(parts.values()), self.exact[NOBODY] - parts.get(NOBODY, 0)
        parts[NOBODY] = parts.get(NOBODY, 0) + min(missing, unclaimed)
        self.share(line_id, -min(floor(sum(parts.values())), self.total), parts)
        return short if missing > unclaimed else []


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
        amount, shares = _size(extra, base), weights(extra.equally, extra.people)
        before, too_much_for = ledger.total, []
        if extra.kind in ("discount", "cashback"):
            too_much_for = ledger.take(extra.id, amount, shares)
        else:
            ledger.share(extra.id, amount, shares)
        extras.append(ExtraSum(id=extra.id, amount=ledger.total - before, too_much_for=too_much_for))

    def reach(line_id: str, target: int | None) -> None:
        if target is not None and target != ledger.total:
            gap, shares = target - ledger.total, weights(False, [])
            whole = sum(shares.values())
            if any(ledger.exact[who] + gap * weight / whole < 0 for who, weight in shares.items()):
                shares = dict(ledger.exact)  # some had money off already, so by what each still has to pay
            ledger.share(line_id, gap, shares)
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


def _size(extra: Extra, base: int) -> int:
    if extra.percent is None:
        return extra.amount or 0
    amount = round(base * extra.percent / 100)
    return amount if extra.up_to is None else min(amount, extra.up_to)
