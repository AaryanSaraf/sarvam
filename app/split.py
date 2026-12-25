"""Who had what, and what each person owes. Plain code: no model touches the money.

All money is in integer paise. A claim is a group of people sharing some units of
one item: {"item": "i1", "units": "2", "people": ["Rahul"], "shared": False}.
"""

from fractions import Fraction


def to_units(value) -> Fraction | None:
    """None means the person didn't say how many."""
    try:
        units = Fraction(str(value)).limit_denominator(12)
    except (ValueError, ZeroDivisionError):
        return None
    return units if 0 < units <= 999 else None


def claims_on(table, item_id):
    return [c for c in table["claims"] if c["item"] == item_id]


def claimed_units(table, item_id) -> Fraction:
    return sum((Fraction(c["units"]) for c in claims_on(table, item_id)), Fraction(0))


def find_item(table, item_id):
    return next((i for i in table["items"] if i["id"] == item_id), None)


def release(table, item_id, people):
    """These people did not have this item."""
    for c in claims_on(table, item_id):
        c["people"] = [p for p in c["people"] if p not in people]
    table["claims"] = [c for c in table["claims"] if c["people"]]


def claim(table, item_id, people, units=None, shared=False):
    """These people had this item, either one person's units or one shared portion."""
    item = find_item(table, item_id)
    people = list(dict.fromkeys(people))
    if not item or not people:
        return
    units = to_units(units) if units is not None else None
    together = shared or len(people) > 1
    groups = [c for c in claims_on(table, item_id) if c["shared"]]

    if together:
        # "Paneer mera bhi tha" joins the portion already being shared.
        joining = next(
            (g for g in groups if set(g["people"]) & set(people)),
            groups[0] if groups and len(people) == 1 else None,
        )
        members = list(dict.fromkeys((joining["people"] if joining else []) + people))
        kept = Fraction(joining["units"]) if joining else None
        release(table, item_id, members)
        left = item["qty"] - claimed_units(table, item_id)
        units = units or kept or (left if left > 0 else Fraction(item["qty"]))
        people = members
    else:
        if units is None and any(people[0] in g["people"] for g in groups):
            return  # already counted in the shared portion
        release(table, item_id, people)
        units = units or Fraction(1)

    table["claims"].append(
        {"item": item_id, "units": str(units), "people": people, "shared": together}
    )


def share_all(table, item_id):
    """Settle a clash: everyone who claimed the item shares all of it."""
    people = [p for c in claims_on(table, item_id) for p in c["people"]]
    item = find_item(table, item_id)
    if item and people:
        release(table, item_id, people)
        claim(table, item_id, people, item["qty"], shared=True)


def allocate(total: int, weights: list[Fraction]) -> list[int]:
    """Split total paise by weight so the parts always add up exactly."""
    whole = sum(weights, Fraction(0))
    if whole == 0:
        return [0] * len(weights)
    exact = [total * w / whole for w in weights]
    parts = [int(e) for e in exact]
    by_remainder = sorted(range(len(parts)), key=lambda i: parts[i] - exact[i])
    for i in by_remainder[: total - sum(parts)]:
        parts[i] += 1
    return parts


def compute(table) -> dict:
    """Each person's share of what was actually paid.

    Taxes, charges and discounts are spread in proportion to what people ate, by
    scaling item prices to the amount paid.
    """
    owed = {m: Fraction(0) for m in table["members"]}
    unclaimed = Fraction(0)
    items = []
    for item in table["items"]:
        taken = claimed_units(table, item["id"])
        base = max(Fraction(item["qty"]), taken)
        for c in claims_on(table, item["id"]):
            each = item["amount"] * Fraction(c["units"]) / base / len(c["people"])
            for p in c["people"]:
                owed[p] += each
        left = max(item["qty"] - taken, Fraction(0))
        unclaimed += item["amount"] * left / base
        items.append({"id": item["id"], "left": float(left), "over": float(max(taken - item["qty"], 0))})

    parts = allocate(table["paid"], [*owed.values(), unclaimed])
    return {
        "items": items,
        "people": dict(zip(owed, parts)),
        "unclaimed": parts[-1],
        "settled": bool(items) and all(i["left"] == 0 and i["over"] == 0 for i in items),
    }


def bill_warning(table) -> str | None:
    """Catch misread bills: the items should agree with a printed figure."""
    items = sum(i["amount"] for i in table["items"])
    if not table["items"] or not table["printed_total"]:
        return None
    charges = sum(c["amount"] for c in table["charges"])
    printed = [table["printed_total"], table["printed_total"] - charges]
    if table["subtotal"]:
        printed.append(table["subtotal"])
    if any(abs(items - p) <= 150 for p in printed):
        return None
    return (
        f"These items add up to ₹{items / 100:,.2f}, which doesn't match the printed bill. "
        "Check for a missed or misread line."
    )
