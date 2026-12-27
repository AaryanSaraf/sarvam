"""Puts what was heard on the split.

The model only copies the speaker's own names and numbers. This checks each one against
the draft and does the arithmetic. What doesn't fit becomes a question, never a guess.
"""

import re
from collections import Counter
from decimal import Decimal, InvalidOperation
from fractions import Fraction

from pydantic import ValidationError

from server.splits.draft import (
    MAX_EXTRAS,
    MAX_ITEMS,
    MAX_PEOPLE,
    ME,
    MOST_MONEY,
    Draft,
    Extra,
    Item,
    Person,
    new_id,
)
from server.splits.hearing import BillFix, Had, MoneySaid, NotHad, Rename, Reply
from server.splits.sums import follow_lines, work_out

MISSED = "I missed part of that. Could you say it again?"


class Changes:
    """A copy of a draft with changes made to it, and questions about what didn't fit."""

    def __init__(self, draft: Draft):
        self.draft = draft.model_copy(deep=True)
        self.problems: list[str] = []
        """In plain English."""
        self._about: dict[str, str] = {}
        """The id of the item a problem is about, if it's about one."""
        self.swept: set[str] = set()
        """Items that changed without being named, or that weren't named and so didn't change."""
        self._removed: set[str] = set()
        """Names of items just taken off the bill, which the same sentence will mention."""

    def ask(self, problem: str, item: Item | None = None) -> None:
        if problem not in self.problems:
            self.problems.append(problem)
        if item:
            self._about[problem] = item.id

    def in_question(self) -> set[str]:
        return {self._about[problem] for problem in self.problems if problem in self._about}

    def forget(self, items: set[str]) -> None:
        """Drops the questions about these, because who had them has been worked out again."""
        self.problems = [problem for problem in self.problems if self._about.get(problem) not in items]

    # --- Who had what

    def add_who(
        self,
        reply: Reply,
        only: set[str] | None = None,
        named: set[str] | None = None,
        keep_others: bool = False,
        swap_each: bool = False,
    ) -> None:
        """`only` limits it to who had some items, for when part of an earlier reply is redone.

        `named` is the items they named, when nothing else should change. `keep_others` is for "the
        rest was mine", which leaves what others had alone. `swap_each` reads "one each" as "one
        between them", and the other way round.
        """
        allowed = only if only is not None else named
        if only is not None:
            self.forget(only)
        else:
            for rename in reply.parts("rename", Rename):
                self._rename(rename.old, rename.new)
            for name in reply.names("people"):
                self._seat(name)
            for name in reply.names("left"):
                self.leave(name)
        for entry in reply.parts("not_had", NotHad):
            item = self._find_item(entry.item)
            if item and (allowed is None or item.id in allowed):
                self._take_off(item, entry)
        by_item: dict[str, list[Had]] = {}
        for entry in reply.parts("had", Had):
            item = self._find_item(entry.item)
            if item and (allowed is None or item.id in allowed):
                entry.each = bool(entry.each) != swap_each
                by_item.setdefault(item.id, []).append(entry)
        everything_left = reply.names("everything_left")
        for item_id, entries in by_item.items():
            self._give(item_id, entries, keep_others or bool(everything_left))
        if only is None and (rest := self.seat_all(everything_left)):
            self.sweep(rest)
        if reply.missed:
            self.ask(MISSED)

    def ask_each(self, reply: Reply, other: Draft, items: set[str]) -> None:
        """ "One each" or "one between them"? Keeps what's the same both ways, and asks about the rest.

        `other` is the split with the other meaning.
        """
        for entry in reply.parts("had", Had):
            item, of = self._find_item(entry.item), _counts(entry)
            people, number = self.seat_all(entry.people), getattr(entry, of) or "all"
            if not item or item.id not in items or len(people) < 2 or _clean(number) in ("all", "rest"):
                continue
            what = {
                "units": item.name,
                "pieces": f"pieces of the {item.name}",
                "share": f"of the {item.name}",
            }
            them = "you" if ME in people else "them"
            self.ask(
                f"Did {self._called({*people})} have {number} {what[of]} each, or {number} between {them}?",
                item,
            )
        swapped = {item.id: item for item in other.items}
        for item in self.draft.items:
            if item.id in items:
                either = swapped[item.id]
                item.had = {who: units for who, units in item.had.items() if either.had.get(who) == units}
                item.pieces = {who: n for who, n in item.pieces.items() if either.pieces.get(who) == n}

    def _find_item(self, called: str) -> Item | None:
        """By id. The model sometimes writes the name it was shown instead."""
        items = self.draft.items
        item = next((item for item in items if item.id == called), None) or next(
            (item for item in items if _clean(item.name) == _clean(called)), None
        )
        if not item and not any(_clean(called) in gone for gone in self._removed):
            self.ask("I couldn't match one thing you said to the bill. Which item was it?")
        return item

    def _take_off(self, item: Item, entry: NotHad) -> None:
        people = (
            [person.id for person in map(self._find, entry.people) if person]
            if entry.people
            else [*{*item.had, *item.pieces}]
        )
        for who in people:
            _remove(item, who)

    def sweep(self, people: list[str], besides: set[str] = frozenset()) -> None:
        """Shares out whatever nobody has been given yet, `besides` some items."""
        if not people:
            return
        for item in self.draft.items:
            left = item.quantity - sum(item.had.values(), Fraction(0))
            if left > 0 and item.id not in besides:
                if item.waits_for_pieces and not item.pieces.keys() <= {*people}:
                    self._ask_pieces(item, {*people} - item.pieces.keys() or {*people})
                    continue
                item.had |= {who: item.had.get(who, Fraction(0)) + left / len(people) for who in people}
                item.pieces = {}  # they no longer say what everyone had
                self.swept.add(item.id)

    def _give(self, item_id: str, entries: list[Had], keep_others: bool) -> None:
        """Works out units per person from everything said about one item.

        A number belongs to the people named with it and leaves everyone else alone. "all"
        describes the whole item, so it replaces what was there. "rest" is what's left over,
        and so is "all" with `keep_others`. Pieces divide what the other numbers leave.
        """
        item = self._find_item(item_id)
        if not item:
            return
        counted: dict[str, Fraction] = {}
        pieces: dict[str, Fraction] = {}
        sharing: dict[str, Fraction] = {}
        whole = False
        heard = [(entry, self.seat_all(entry.people)) for entry in entries]
        times = Counter(who for _, people in heard for who in people)
        for entry, people in heard:
            if not people:
                continue
            parts = _ratio(entry.ratio, len(people))
            # "60 and 40 percent" of one plate can come as that ratio with "40%" for units, and "two for
            # him, one each for us" as 2:1:1 with "2"
            shared_out = len(set(parts)) > 1 and (item.quantity == 1 or sum(parts) == item.quantity)
            of = "units" if shared_out else _counts(entry)
            try:
                units = None if shared_out else _units(entry, item.quantity)
            except ValueError:
                self.ask(f"How much of the {item.name} did {' and '.join(entry.people)} have?", item)
                continue
            if units == 0:
                for who in people:
                    _remove(item, who)
                continue
            if units is None:
                whole = whole or not (keep_others or _clean(getattr(entry, of) or "all") == "rest")
                sharing |= dict(zip(people, parts, strict=True))
                continue
            # "Half and half" is half each, even when it's noted as a half between them
            each = entry.each or (units < 1 and units * len(people) == item.quantity)
            said = {
                who: units if each else units * part / sum(parts)
                for who, part in zip(people, parts, strict=True)
            }
            noted_already = item.quantity == 1 and units < 1 and said.items() <= item.had.items()
            if noted_already and any(times[who] > 1 for who in people):
                continue  # the model repeats what's noted, and then gives one of them a new number
            numbers = pieces if of == "pieces" else counted
            for who, number in said.items():
                numbers[who] = numbers.get(who, Fraction(0)) + number
        named = {*counted, *pieces, *sharing}
        if not named:
            return

        others = {} if whole else {who: units for who, units in item.had.items() if who not in named}
        noted = {} if whole else {who: count for who, count in item.pieces.items() if who not in named}
        number = sum(counted.values())
        if (item.quantity == 1 and (pieces or noted or number > 1)) or (noted and number > item.quantity):
            # Nobody had four of a single plate, so that's pieces of it, and so is a one next to it
            pieces |= {who: count for who, count in counted.items() if count >= 1}
            counted = {who: share for who, share in counted.items() if share < 1}
        item.pieces = noted | pieces
        if item.pieces:
            self._divide(item, counted, others, sharing)
            return
        given_out = item.quantity == 1 and sum(item.had.values(), Fraction(0)) == 1
        joins = bool(given_out and others and number == 1 and len(counted) == 1)  # "I had one too"
        if joins:
            sharing, counted = sharing | dict.fromkeys(counted, Fraction(1)), {}
        if given_out and counted:
            # The plate was all given out, so the others make room for a new number, or fill what it leaves
            sharing, others = sharing or others, {}
        had = others | counted
        if sharing:
            left = item.quantity - sum(had.values(), Fraction(0))
            if left <= 0 and not whole and not joins:
                sharing = {}  # "the rest", and there isn't any
            elif left <= 0 and item.quantity == 1:
                # Joining a plate that was already shared out: a portion like the others had
                left = sum(had.values(), Fraction(0)) / len(had) * len(sharing)
            elif left <= 0:
                self.ask(f"All {item.quantity} of the {item.name} are taken already. Who had how many?", item)
                return
            for who, part in sharing.items():
                had[who] = had.get(who, Fraction(0)) + left * part / sum(sharing.values())
        if not had:
            return
        taken = sum(had.values(), Fraction(0))
        if sharing and item.quantity == 1 and taken > 1:  # someone joined, so every portion gets smaller
            had = {who: units / taken for who, units in had.items()}
        item.had = had

    def _divide(
        self,
        item: Item,
        counted: dict[str, Fraction],
        others: dict[str, Fraction],
        sharing: dict[str, Fraction],
    ) -> None:
        """Works out units from pieces. The plate stays as it was until there are enough of them to do it."""
        others = {who: units for who, units in others.items() if who not in item.pieces}
        unsure = {*sharing} - {*counted, *item.pieces}
        all_given_out = sum(item.had.values(), Fraction(0)) == item.quantity
        if all_given_out:
            unsure |= {*others}  # they only had what filled the plate, and that has just changed
        fixed = others | counted
        left = item.quantity - sum(fixed.values(), Fraction(0))
        if left <= 0:
            unsure |= {*fixed}
        if unsure:
            self._ask_pieces(item, unsure)
        if unsure or (len(item.pieces) == 1 and not all_given_out):
            item.had = item.had | counted
            return
        whole = sum(item.pieces.values())
        item.had = fixed | {who: left * count / whole for who, count in item.pieces.items()}

    def _ask_pieces(self, item: Item, people: set[str]) -> None:
        self.ask(f"How many pieces of the {item.name} did {self._called(people)} have?", item)

    # --- People, by the names the model uses

    def _called(self, people: set[str]) -> str:
        return " and ".join(
            "you" if one.id == ME else one.name for one in self.draft.people if one.id in people
        )

    def _find(self, name: str) -> Person | None:
        if _is_me(name):
            return next((person for person in self.draft.people if person.id == ME), None)
        return next((person for person in self.draft.people if _clean(person.name) == _clean(name)), None)

    def _seat(self, name: str) -> Person | None:
        """The person with this name, added if they're new."""
        if _is_everyone(name) or not name.strip():
            return None
        known = self._find(name)
        if known:
            return known
        people = self.draft.people
        if len(people) >= MAX_PEOPLE:
            self.ask(f"I can split between {MAX_PEOPLE} people at most.")
            return None
        if _is_me(name):
            person = Person(id=ME, name="Me")
        else:
            person = Person(id=new_id("p", people), name=_short_name(name))
        people.append(person)
        return person

    def seat_all(self, names: list[str]) -> list[str]:
        """Ids for a list of names. "everyone" is whoever is at the table by now."""
        ids: list[str] = []
        for name in names:
            if _is_everyone(name):
                ids += [person.id for person in self.draft.people]
            elif person := self._seat(name):
                ids.append(person.id)
        return list(dict.fromkeys(ids))

    def _rename(self, old: str, new: str) -> None:
        person, taken = self._find(old), self._find(new)
        if _is_me(new):
            return  # "That wasn't Meera's, it was mine" is about a dish
        if not person:
            self.ask(f"I don't have anyone called {_short_name(old)}. Whose name should I change?")
        elif taken and taken is not person:
            self.ask(f"There's already someone called {taken.name}.")
        else:
            person.name, person.friend = _short_name(new), None  # so it may be another friend, or a new one

    def leave(self, name: str) -> None:
        person = self._find(name)
        if not person:
            return
        self.draft.people.remove(person)
        if self.draft.paid_by == person.id:
            self.draft.paid_by = None
        for item in self.draft.items:
            _remove(item, person.id)
        for extra in [extra for extra in self.draft.extras if person.id in extra.people]:
            extra.people.remove(person.id)
            if not extra.people:  # it was only theirs, and an empty list would mean everyone
                self.draft.extras.remove(extra)

    # --- Money

    def add_payer(self, reply: Reply) -> None:
        names = reply.names("paid_by")
        if len(names) == 1 and not _is_everyone(names[0]) and (payer := self._seat(names[0])):
            self.draft.paid_by = payer.id
        elif names:
            self.ask("I can only note one person who paid. Who should that be?")

    def add_money(self, reply: Reply) -> None:
        before = self.draft.model_copy(deep=True)
        paid = reply.text("paid")
        for said in reply.parts("money", MoneySaid):
            # "We paid 1500, there was some offer": what was paid already says how much it was
            if not paid or said.id or said.amount or said.percent:
                self._set_extra(said)
        follow_lines(before, self.draft)
        if paid:
            self._set_paid(paid)
        if reply.missed:
            self.ask(MISSED)

    def _set_extra(self, said: MoneySaid) -> None:
        extras = self.draft.extras
        known = next((extra for extra in extras if extra.id == said.id), None)
        if said.remove:
            if known:
                extras.remove(known)
            return
        kind = said.kind or (known.kind if known else None)
        if not kind:
            self.ask("Was that a discount, a tip or cashback?")
            return
        label = {"charge": "extra charge"}.get(kind, kind)

        fields = known.model_dump() if known else {"id": new_id("x", extras), "name": label.capitalize()}
        fields["kind"] = kind
        if said.name:
            fields["name"] = said.name[:80]
        if said.percent:
            fields |= {"percent": said.percent.rstrip("% "), "up_to": paise(said.up_to), "amount": None}
        elif said.amount:
            amount = paise(said.amount)
            fields |= {"amount": abs(amount) if amount else None, "percent": None, "up_to": None}
        if said.people is not None:
            everyone = any(map(_is_everyone, said.people))
            fields["people"] = [] if everyone else self.seat_all(said.people)
        if said.equally is not None:
            fields["equally"] = said.equally
        try:
            extra = Extra.model_validate(fields)
        except ValidationError:
            self.ask(f"How much was the {label}?")
            return

        if known:
            extras[extras.index(known)] = extra
        elif any(extra == other.model_copy(update={"id": extra.id, "name": extra.name}) for other in extras):
            pass  # said again, not a second one
        elif len(extras) >= MAX_EXTRAS:
            self.ask(f"I can keep {MAX_EXTRAS} charges and discounts at most.")
        else:
            extras.append(extra)

    def _set_paid(self, said: str) -> None:
        amount = paise(said)
        bill = work_out(self.draft.model_copy(update={"paid": None})).total
        # Far from the bill is a misheard number, or the price of one item
        if amount is None or amount <= 0 or (bill and not bill / 10 <= amount <= bill * 10):
            self.ask("How much was paid in the end?")
        else:
            self.draft.paid = amount

    # --- The printed bill

    def add_bill(self, reply: Reply) -> None:
        before = self.draft.model_copy(deep=True)
        money = {extra.id for extra in self.draft.extras}
        for fix in reply.parts("bill", BillFix):
            if fix.item not in money:  # the job for money hears about those too
                self._fix_line(fix)
        follow_lines(before, self.draft)
        if reply.missed:
            self.ask(MISSED)

    def _fix_line(self, fix: BillFix) -> None:
        items = self.draft.items
        amount, quantity = paise(fix.amount), _count(fix.quantity)
        if amount is not None and amount < 0:
            amount = None
        if fix.item == "new":
            if not fix.name or amount is None:
                self.ask(f"How much was the {fix.name[:80] if fix.name else 'extra item'}?")
            elif len(items) < MAX_ITEMS:
                items.append(
                    Item(id=new_id("i", items), name=fix.name[:80], quantity=quantity or 1, amount=amount)
                )
        elif item := self._find_item(fix.item):
            if fix.remove:
                items.remove(item)
                self._removed |= {item.id, _clean(item.name)}
            else:
                item.name = fix.name[:80] if fix.name else item.name
                item.quantity = quantity or item.quantity
                item.amount = item.amount if amount is None else amount


def _remove(item: Item, who: str) -> None:
    """If they'd shared one plate, the others had their portion of it."""
    item.pieces.pop(who, None)
    portion = item.had.pop(who, None)
    if portion and item.had and item.quantity == 1:
        had = sum(item.had.values(), Fraction(0))
        item.had = {other: units * (had + portion) / had for other, units in item.had.items()}


def _clean(text: str) -> str:
    return " ".join(text.split()).casefold()


def _short_name(name: str) -> str:
    return " ".join(name.split())[:30]


def _is_me(name: str) -> bool:
    return _clean(name) in ("me", "i", "myself", "speaker", "the speaker") or _clean(name).startswith("me (")


def _is_everyone(name: str) -> bool:
    return _clean(name) in ("everyone", "all")


def _counts(entry: Had) -> str:
    """What the number in it is a number of."""
    return "pieces" if entry.pieces else "share" if entry.share else "units"


def _units(entry: Had, quantity: int) -> Fraction | None:
    """None for "all", "100%" and "rest". Raises ValueError for anything that isn't a usable number."""
    of = _counts(entry)
    text = getattr(entry, of) or "all"
    if _clean(text) in ("all", "rest"):
        return None
    percent = text.endswith("%")
    try:
        units = sum((Fraction(part) for part in text.rstrip("% ").split()), Fraction(0))
    except ZeroDivisionError as error:
        raise ValueError(text) from error
    if percent:
        units /= 100
    if percent or of == "share":
        if units == 1:
            return None
        units *= quantity
    units = units.limit_denominator(1000)
    if not 0 <= units <= 9999:
        raise ValueError(text)
    return units


def _count(said: str | None) -> int | None:
    try:
        count = int(Fraction(said or ""))
    except (ValueError, ZeroDivisionError):
        return None
    return count if 1 <= count <= 999 else None


def _ratio(said: list | None, count: int) -> list[Fraction]:
    try:
        parts = [Fraction(str(part).strip().rstrip("% ")) for part in said or []]
    except (ValueError, ZeroDivisionError):
        parts = []
    if len(parts) != count or any(part <= 0 for part in parts):
        return [Fraction(1)] * count
    return parts


def paise(said: str | None) -> int | None:
    """ "1,169.50" or "Rs 1169.5" to 116950. None when it isn't an amount."""
    digits = re.sub(r"(?i)rs\.?|inr|[₹,\s]|/-", "", said or "")
    try:
        amount = Decimal(digits) * 100
    except InvalidOperation:
        return None
    return round(amount) if amount.is_finite() and abs(amount) <= MOST_MONEY else None
