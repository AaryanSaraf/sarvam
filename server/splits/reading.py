"""Turns what Document AI read into a draft for the person to check."""

import re

from server.splits.changes import paise
from server.splits.draft import MAX_EXTRAS, MAX_ITEMS, MOST_MONEY, Draft, Extra, Item

ONE_RUPEE = 100
ROUND_OFF = "Round off"


def to_draft(read: dict) -> Draft:
    lines = [line for line in _rows(read, "items") if line.get("name")][:MAX_ITEMS]
    total = _money(read.get("total"))
    items = [_item(line, trust_rate=False) for line in lines]
    extras = _extras(read)
    if total:
        tips = sum(extra.amount for extra in extras if _TIP.search(extra.name))
        readings = [
            (items, extras, total),
            # The rate sometimes lands in the amount column
            ([_item(line, trust_rate=True) for line in lines], extras, total),
            # "Includes GST of 71.43": it's in the prices already
            (items, [], total),
            # A bill split by seat has the tax for each seat, then again for the table
            (items, _without_repeats(extras, items), total),
            # "You saved 20" is news about the prices, not something to take off them
            (items, [extra for extra in extras if extra.kind == "charge"], total),
            # A tip written by hand under the printed total
            (items, extras, total + tips),
        ]
        fits = next((one for one in readings if _close(_sum(one[0]) + _added(one[1]), one[2])), None)
        if fits:
            items, extras, total = fits
            # Lines without a price are notes for the kitchen, like "no onion"
            items = [item for item in items if item.amount]
            extras = _rounded_off(items, extras, total)
    for number, item in enumerate(items, 1):
        item.id = f"i{number}"
    for number, extra in enumerate(extras, 1):
        extra.id = f"x{number}"
    return Draft(place=_text(read.get("place")), items=items, extras=extras, total=total)


_TIP = re.compile(r"\b(tips?|gratuity)\b", re.IGNORECASE)


def _rounded_off(items: list[Item], extras: list[Extra], total: int) -> list[Extra]:
    """The last few paise. Round-off is in the smallest print, and many bills leave it out."""
    extras = [extra for extra in extras if extra.name != ROUND_OFF]
    left = total - _sum(items) - _added(extras)
    if left:
        extras.append(_printed("charge" if left > 0 else "discount", ROUND_OFF, abs(left)))
    return extras


def _printed(kind: str, name: str, amount: int) -> Extra:
    return Extra(id="x", kind=kind, name=name, amount=amount, printed=True)


def _without_repeats(extras: list[Extra], items: list[Item]) -> list[Extra]:
    """Leaves out a line that's the sum of the others with its name, or that was read as a dish too."""
    dishes = {(item.name, item.amount) for item in items}
    extras = [extra for extra in extras if (extra.name, extra.amount) not in dishes]
    kept = []
    for extra in extras:
        others = [
            other.amount
            for other in extras
            if other is not extra
            and (other.kind, other.name.casefold()) == (extra.kind, extra.name.casefold())
        ]
        if len(others) < 2 or sum(others) != extra.amount:
            kept.append(extra)
    return kept


def _item(line: dict, trust_rate: bool) -> Item:
    quantity, rate, amount = (
        _number(line.get("quantity")),
        _money(line.get("rate")),
        _money(line.get("amount")),
    )
    whole = int(quantity) if quantity and quantity == int(quantity) and 1 <= quantity <= 999 else 1
    if rate and (amount is None or trust_rate):
        amount = round(rate * (quantity or 1))
    # Half a kilo is one thing to share, not half of one
    return Item(
        id="i",
        name=_text(line["name"]) or "Item",
        quantity=whole,
        amount=min(amount or 0, MOST_MONEY),
    )


def _extras(read: dict) -> list[Extra]:
    found = [("charge", row) for row in _rows(read, "charges")]
    found += [("discount", row) for row in _rows(read, "discounts")]
    if round_off := paise(str(read.get("round_off") or "")):
        kind = "charge" if round_off > 0 else "discount"
        found.append((kind, {"name": ROUND_OFF, "amount": abs(round_off) / 100}))
    extras = []
    for kind, row in found[:MAX_EXTRAS]:
        if amount := _money(row.get("amount")):
            name = _text(row.get("name")) or kind.capitalize()
            extras.append(_printed(kind, name, amount))
    return extras


def _rows(read: dict, key: str) -> list[dict]:
    rows = read.get(key)
    return [row for row in rows if isinstance(row, dict)] if isinstance(rows, list) else []


def _sum(items: list[Item]) -> int:
    return sum(item.amount for item in items)


def _added(extras: list[Extra]) -> int:
    return sum(extra.amount if extra.kind == "charge" else -extra.amount for extra in extras)


def _close(a: int, b: int) -> bool:
    return abs(a - b) <= ONE_RUPEE


def _money(value) -> int | None:
    """Discounts are printed both as 67.25 and as -67.25, so the sign is dropped."""
    amount = paise(str(value)) if value is not None else None
    return min(abs(amount), MOST_MONEY) if amount else None


def _number(value) -> float | None:
    try:
        return float(re.sub(r"[^\d.]", "", str(value)))
    except ValueError:
        return None


def _text(value) -> str:
    return " ".join(str(value or "").split())[:80].strip()
