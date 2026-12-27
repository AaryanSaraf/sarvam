"""Who owes whom, worked out from the expenses and payments every time it's asked. Plain code on whole
paise: no model touches a number here, and no balance is ever stored.

In a group, only what each person is owed in total matters, so its debts are cleared in as few
payments as we can find. Rahul may pay you for something Karan bought. Outside a group nobody has
agreed to that, so there it's only ever between the two people it happened to.
"""

from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from typing import Literal

from server.splits.draft import ME

NO_GROUP = None

Order = Callable[[str | None, str], str]
"""How to order the people in a group when amounts are the same. Two people looking at one group know its
people by different ids, and both have to come to the same payments."""


def by_id(group: str | None, who: str) -> str:
    return who


@dataclass(frozen=True)
class Spent:
    id: str
    group: str | None
    paid_by: str
    shares: dict[str, int] = field(hash=False)


@dataclass(frozen=True)
class Paid:
    id: str
    group: str | None
    by: str
    to: str
    amount: int


@dataclass(frozen=True)
class Transfer:
    by: str
    to: str
    amount: int


@dataclass(frozen=True)
class Reason:
    """One part of what someone owes. All of them add up to it exactly."""

    kind: Literal["expense", "payment", "other"]
    """`other` is the part of a group's debt that goes to somebody else in it."""
    id: str
    """The expense's or the payment's. For `other`, the person's."""
    amount: int


def nets(spent: Iterable[Spent], paid: Iterable[Paid]) -> dict[str, int]:
    """What each person should get back. Below zero, what they still owe. Adds up to nothing."""
    net: dict[str, int] = defaultdict(int)
    for one in spent:
        for who, amount in one.shares.items():
            net[who] -= amount
            net[one.paid_by] += amount
    for one in paid:
        net[one.by] += one.amount
        net[one.to] -= one.amount
    return dict(net)


def settle(net: dict[str, int], place: Callable[[str], str] = str) -> list[Transfer]:
    """Payments that clear everyone. Each one clears at least one person and the last clears two, so
    there are always fewer payments than people."""
    owed = {who: amount for who, amount in net.items() if amount > 0}
    owing = {who: -amount for who, amount in net.items() if amount < 0}

    def most(amounts: dict[str, int]) -> str:
        return max(
            amounts, key=lambda who: (amounts[who], place(who))
        )  # the same on a tie, so it never jumps about

    transfers = []
    while owing:
        # Someone who owes just what another is owed clears both at once
        exact = (
            (by, to)
            for by in sorted(owing, key=place)
            for to in sorted(owed, key=place)
            if owing[by] == owed[to]
        )
        by, to = next(exact, None) or (most(owing), most(owed))
        amount = min(owing[by], owed[to])
        transfers.append(Transfer(by, to, amount))
        for amounts, who in ((owing, by), (owed, to)):
            amounts[who] -= amount
            if not amounts[who]:
                del amounts[who]
    return sorted(transfers, key=lambda one: (-one.amount, place(one.by), place(one.to)))


def settle_group(group: str, spent: list[Spent], paid: list[Paid], order: Order = by_id) -> list[Transfer]:
    return settle(nets(_only(spent, group), _only(paid, group)), lambda who: order(group, who))


def with_me(spent: list[Spent], paid: list[Paid], order: Order = by_id) -> dict[str, dict[str | None, int]]:
    """What each friend owes the guest, by group. Below zero is what the guest owes them. Friends who are
    all settled aren't in it."""
    owes: dict[str, dict[str | None, int]] = defaultdict(lambda: defaultdict(int))
    for group in dict.fromkeys(one.group for one in (*spent, *paid)):
        here, back = _only(spent, group), _only(paid, group)
        if group is NO_GROUP:
            for one in here:
                if one.paid_by == ME:
                    for who, amount in one.shares.items():
                        if who != ME:
                            owes[who][group] += amount
                elif ME in one.shares:
                    owes[one.paid_by][group] -= one.shares[ME]
            for one in back:
                if one.to == ME:
                    owes[one.by][group] -= one.amount
                elif one.by == ME:
                    owes[one.to][group] += one.amount
        else:
            for transfer in settle_group(group, here, back, order):
                if transfer.to == ME:
                    owes[transfer.by][group] += transfer.amount
                elif transfer.by == ME:
                    owes[transfer.to][group] -= transfer.amount
    left = {who: {group: amount for group, amount in by.items() if amount} for who, by in owes.items()}
    return {who: by for who, by in left.items() if by}


def why(
    by: str, to: str, group: str | None, spent: list[Spent], paid: list[Paid], order: Order = by_id
) -> list[Reason]:
    """Why `by` owes `to` what they do in this group, or outside any."""
    here, back = _only(spent, group), _only(paid, group)
    reasons = []
    for one in here:
        if group is NO_GROUP and one.paid_by not in (by, to):
            continue
        if one.paid_by != by:
            amount = one.shares.get(by, 0)
        elif group is NO_GROUP:
            amount = -one.shares.get(to, 0)
        else:  # what they paid for everybody else counts for them
            amount = one.shares.get(by, 0) - sum(one.shares.values())
        if amount:
            reasons.append(Reason("expense", one.id, amount))
    for one in back:
        between_them = {one.by, one.to} == {by, to}
        if one.by == by and (between_them or group is not NO_GROUP):
            reasons.append(Reason("payment", one.id, -one.amount))
        elif one.to == by and (between_them or group is not NO_GROUP):
            reasons.append(Reason("payment", one.id, one.amount))
    if group is not NO_GROUP:
        for transfer in settle_group(group, here, back, order):
            if transfer.by == by and transfer.to != to:
                reasons.append(Reason("other", transfer.to, -transfer.amount))
            elif transfer.to == by and transfer.by != to:
                reasons.append(Reason("other", transfer.by, transfer.amount))
    return reasons


def _only(entries: list, group: str | None) -> list:
    return [one for one in entries if one.group == group]
