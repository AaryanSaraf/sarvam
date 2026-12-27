"""An expense told without a bill: "Last night I paid 630 for the cab, Rahul and Priya came along".

It becomes a bill with one line, so everything after that works as it does for a bill. Sarvam-105B
picks out what was said, Prism checks each part of it, and whatever is missing gets asked.
"""

import re
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date
from fractions import Fraction

from pydantic import Field, ValidationError

from server.ledger.days import day_said
from server.ledger.people import sound_alike
from server.sarvam.chat import ask_json
from server.sarvam.decide import decide_several
from server.splits.changes import MISSED, Changes, paise
from server.splits.draft import ME, MOST_MONEY, UNNAMED, Draft, Item
from server.splits.hearing import Reply, _Said
from server.splits.prompts import Known, Turn, called, told_conversation
from server.splits.replies import LANGUAGES, rupees
from server.splits.understand import LIKELY, Understood, note_money, start_money

CATEGORIES = {
    "food": "Food or drink: a restaurant, a cafe, chai, snacks, food delivery",
    "groceries": "Groceries, vegetables, milk or a supermarket",
    "travel": "Getting somewhere: cab, auto, metro, train, bus, flight, toll, parking",
    "bike": "Renting or repairing a scooter, a bike or a cycle",
    "stay": "Somewhere to stay: hotel, villa, homestay, house rent",
    "fuel": "Petrol, diesel or CNG",
    "bills": "A regular bill or recharge: electricity, water, wifi, phone, gas, maid, a subscription",
    "shopping": "Things bought in a shop: clothes, gifts, medicine, gadgets, furniture",
    "fun": "Going out: movie, tickets, games, sports, a party, a museum",
    "other": "Anything else, or it isn't clear",
}
_EVERYONE = ("everyone", "all")
_KIND = "What was the money in speaker_said or noted_before spent on?"
_LANGUAGE = "Which language is speaker_said in? Ignore names of people and things."
_TOPICS = {
    "money": "Does speaker_said mention a discount, coupon, offer, cashback or tip?",
    "undo": "Does the speaker want the last change taken back, like 'undo that' or 'pehle jaisa kar do', "
    "without saying what it should be instead?",
}


@dataclass(frozen=True)
class Around:
    """What the guest has already, to match names against."""

    friends: tuple[str, ...] = ()
    groups: tuple[tuple[uuid.UUID, str, tuple[str, ...]], ...] = ()
    """Its id, its name, and the friends in it."""
    today: date = date.min

    @property
    def known(self) -> Known:
        return Known(self.friends, tuple((name, people) for _, name, people in self.groups))


class Share(_Said):
    people: list[str]
    amount: str | None = None
    percent: str | None = None
    parts: str | None = None


class Told(_Said):
    """What Sarvam-105B heard. Only what was said this time."""

    what: str | None = None
    amount: str | None = None
    each: str | None = None
    people: list[str] = Field(default=[])
    not_in: list[str] = Field(default=[])
    paid_by: str | None = None
    when: str | None = None
    group: str | None = None
    shares: list[Share] = Field(default=[])


def tell(draft: Draft, turn: Turn, language: str, around: Around) -> Understood:
    changes, noted = Changes(draft), describe(draft, around)
    with ThreadPoolExecutor(3) as pool:
        state = around.known.state() | {"noted_before": noted} | turn.state()
        picks = {"kind": (_KIND, CATEGORIES), "language": (_LANGUAGE, LANGUAGES)}
        routed = pool.submit(decide_several, state, _TOPICS, picks)
        groups = [name for _, name, _ in around.groups]
        heard = pool.submit(ask_json, told_conversation(noted, groups, turn), max_tokens=400)
        topic, picked = routed.result()
        spoken = picked["language"][0] if picked["language"][1] >= 0.6 else language
        money = start_money(pool, draft, turn) if topic["money"] >= LIKELY and draft.items else None
        told, whole = read(heard.result())
        if not whole:
            changes.ask(MISSED)
        told = check(spelt_like_friends(told, turn.said, around), draft, state, around)
        apply(changes, told, around)
        # "No, Karan was there too" can score 0.7 as well, but it changes something
        if topic["undo"] >= (LIKELY if _same(changes.draft, draft) else 0.8):
            return Understood(Changes(draft), spoken, "", undo=True)
        if told.what or not draft.items:
            kind, sure = picked["kind"]
            changes.draft.category = kind if sure >= LIKELY else "other"
        if money:
            note_money(changes, money.result(), {**topic, "paid": 0.0, "bill": 0.0}, turn)
    return Understood(changes, spoken, "")


def _same(one: Draft, other: Draft) -> bool:
    """105B can write down the day again, even when it's only the one we told it."""
    return one.model_dump(exclude={"day"}) == other.model_dump(exclude={"day"})


def describe(draft: Draft, around: Around) -> str:
    """The expense so far, in one line for the models."""
    if not draft.items:
        group = next((name for id_, name, _ in around.groups if id_ == draft.group), None)
        return f"nothing yet, but it's for {group}" if group else "nothing"
    item, names = draft.items[0], {person.id: called(person) for person in draft.people}
    parts = [item.name, rupees(item.amount).replace("₹", "Rs ") if item.amount else "amount not known"]
    if item.had:
        even = len({*item.had.values()}) == 1
        shares = [
            names[who] if even else f"{names[who]} ({_percent(part)})" for who, part in item.had.items()
        ]
        parts.append(f"shared by {', '.join(shares)}")
    if draft.paid_by:
        parts.append(f"paid by {names[draft.paid_by]}")
    if draft.day:
        parts.append(f"on {draft.day:%d %b}")
    if draft.group:
        parts += [f"for {name}" for id_, name, _ in around.groups if id_ == draft.group]
    return ", ".join(parts)


def _percent(part: Fraction) -> str:
    return f"{float(part * 100):.0f}%"


def read(reply: dict) -> tuple[Told, bool]:
    """What fits the shape, and whether that's all of it."""
    whole = True
    for key in [*reply]:
        try:
            Told.model_validate({key: reply[key]})
        except ValidationError:
            # A list it wrote as one name is common, and clear
            one = reply[key]
            reply[key] = [one] if key in ("people", "not_in") and isinstance(one, str) else None
            whole = whole and reply[key] is not None
            if reply[key] is None:
                del reply[key]
    return Told.model_validate(reply), whole


# --- Checking it against what was said

# Of a few ways to ask each thing, these told right from wrong best on the sentences in
# tests/live/expenses.py. Who paid was right 170 times out of 170, with every friend asked about.
_PAID = "Is there a word in speaker_said for {} paying, giving or spending the money?"
_IS_IN_IT = (
    "Does speaker_said name {} as someone who was there, or who shares this?",
    "Going by speaker_said, is {} one of the people this was spent on or shared with?",
)
_ENOUGH = {"paid": 0.8, "missed": 0.8}


def check(told: Told, draft: Draft, state: dict, around: Around) -> Told:
    """Leaves out what the speaker didn't say, and puts in the friends that 105B missed. What's still
    missing after that gets asked."""
    named = [*told.people, *told.not_in, *([told.paid_by] if told.paid_by else [])]
    here = [person.name for person in draft.people if person.id != ME]
    names = {name.casefold(): name for name in (*named, *here, *around.friends)}
    names = [name for key, name in names.items() if key not in ("me", *_EVERYONE)]
    asks = _questions_about(told)
    for n, name in enumerate(["Me", *names]):
        asks[f"paid {n}"] = _PAID.format(_who(name))
    for n, name in enumerate(names):
        asks |= {f"in {n}": _IS_IN_IT[0].format(name), f"in_too {n}": _IS_IN_IT[1].format(name)}
    chance, _ = decide_several(state, asks, {})

    kept = told.model_copy(deep=True)
    for key in ("amount", "each", "when", "group"):
        if chance.get(key, 1) < LIKELY:
            setattr(kept, key, None)
    for key in ("not_in", "shares"):
        setattr(
            kept, key, [one for n, one in enumerate(getattr(told, key)) if chance[f"{key} {n}"] >= LIKELY]
        )
    payer = max(range(len(names) + 1), key=lambda n: chance[f"paid {n}"])
    kept.paid_by = ["Me", *names][payer] if chance[f"paid {payer}"] >= _ENOUGH["paid"] else None

    said = state["speaker_said"]
    heard = {name.casefold() for name in told.people}
    out = {name.casefold() for name in kept.not_in}
    newcomers = {name[0].casefold() for name in told.people if name and name not in (*around.friends, *here)}
    kept.people = [name for name in told.people if name.casefold() in ("me", *_EVERYONE)]
    for n, name in enumerate(names):
        if name.casefold() in heard:
            in_it = max(chance[f"in {n}"], chance[f"in_too {n}"]) >= LIKELY
        else:
            in_it = chance[f"in {n}"] >= _ENOUGH["missed"] and name != kept.paid_by
            # "Abhi" was heard, and that isn't Abhishek yet. Nor is Rahul in it because Raju is
            in_it = in_it and _as_said(name, said) is None and name[0].casefold() not in newcomers
        if name.casefold() in heard and name in around.friends and name not in here:
            as_said = _as_said(name, said)
            name, in_it = as_said or name, in_it or bool(as_said)
        if in_it and name.casefold() not in out:
            kept.people.append(name)
    return kept


def spelt_like_friends(told: Told, said: str, around: Around) -> Told:
    """Names said in another script come back in English letters, and राहुल may not be spelt the way Rahul
    is in the list. A name that was in English letters already stays exactly as it is."""
    words = {word.casefold() for word in re.findall(r"[A-Za-z]+", said)}

    def spelt(name: str) -> str:
        if not name.strip() or name.casefold().split()[0] in words:
            return name
        same = [friend for friend in around.friends if sound_alike(friend, name)]
        return same[0] if len(same) == 1 else name

    told = told.model_copy(deep=True)
    told.people, told.not_in = [spelt(name) for name in told.people], [spelt(name) for name in told.not_in]
    told.paid_by = spelt(told.paid_by) if told.paid_by else None
    for share in told.shares:
        share.people = [spelt(name) for name in share.people]
    return told


def _as_said(name: str, said: str) -> str | None:
    """What they said, when 105B wrote a friend's name for it: "Raul" for Rahul, "Abhi" for Abhishek. It's
    for the speaker to say that they're the same."""
    words, first = re.findall(r"[A-Za-z]{3,}", said), name.split()[0].casefold()
    if any(word.casefold() == first for word in words):
        return None
    return next(
        (word for word in words if sound_alike(word, name) or first.startswith(word.casefold())), None
    )


def _questions_about(told: Told) -> dict[str, str]:
    """For everything but names, which are asked about whether 105B heard them or not."""
    asks = {}
    if (amount := paise(told.amount)) is not None:
        cost = rupees(amount)
        asks["amount"] = f"Did the speaker say that it cost {cost}, or correct the amount to {cost}?"
    if (each := paise(told.each)) is not None:
        asks["each"] = f"Did the speaker say that it came to {rupees(each)} for each person?"
    if told.when:
        asks["when"] = f"Did the speaker say that this was {told.when}?"
    if told.group:
        asks["group"] = f"Did the speaker say that this is for {told.group}?"
    for n, name in enumerate(told.not_in):
        asks[f"not_in {n}"] = (
            f"Did the speaker say that {_who(name)} wasn't part of this, or shouldn't pay a share of it?"
        )
    for n, share in enumerate(told.shares):
        names = " and ".join(map(_who, share.people))
        asks[f"shares {n}"] = f"Did the speaker say that the part of {names} is {_size(share)}?"
    return asks


def _size(share: Share) -> str:
    if share.amount:
        return rupees(paise(share.amount) or 0)
    return f"{share.percent.rstrip('% ')}%" if share.percent else f"{share.parts} times what others had"


def _who(name: str) -> str:
    return "the speaker" if name.casefold() == "me" else name


# --- Putting it on the split


def apply(changes: Changes, told: Told, around: Around) -> None:
    draft = changes.draft
    draft.no_bill = True
    if not draft.items:
        draft.items = [Item(id="i1", name=UNNAMED, quantity=1, amount=0)]
    item = draft.items[0]
    if told.what:
        item.name = (told.what[0].upper() + told.what[1:])[:80]
    if told.group:
        _set_group(changes, told.group, around)
    if told.when:
        if day := day_said(told.when, around.today):
            draft.day = day
        else:
            changes.ask("Which day was that?")

    joining = _seat(changes, told.people, around)
    leaving = {*_seat(changes, told.not_in, around)}
    if told.paid_by:
        changes.add_payer(Reply({"paid_by": [told.paid_by]}))
    first = not item.had
    if first:
        others = {*joining} - {ME} or {
            person for share in told.shares for person in _seat(changes, share.people, around)
        } - {ME}
        if not others and draft.group:
            joining += _seat(changes, ["everyone"], around)
        elif not others and draft.paid_by not in (None, ME):
            joining.append(draft.paid_by)  # "Rahul ne auto ke 120 diye"
        joining = [ME, *joining]
    _share_out(changes, item, told, [who for who in dict.fromkeys(joining) if who not in leaving], leaving)
    in_it = {ME, draft.paid_by, *item.had}
    draft.people = [person for person in draft.people if person.id in in_it]


def _seat(changes: Changes, names: list[str], around: Around) -> list[str]:
    group = next((people for id_, _, people in around.groups if id_ == changes.draft.group), None)
    if group is not None and any(name.casefold() in _EVERYONE for name in names):
        names = [name for name in names if name.casefold() not in _EVERYONE] + ["Me", *group]
    return changes.seat_all(names)


def _set_group(changes: Changes, name: str, around: Around) -> None:
    said = name.casefold().removesuffix(" group").removesuffix(" trip").strip()
    for id_, known, _ in around.groups:
        if known.casefold().removesuffix(" trip").strip() == said:
            changes.draft.group = id_
            return
    changes.ask(f"You don't have a group called {name[:40]}. Which one is it for?")


def _share_out(changes: Changes, item: Item, told: Told, joining: list[str], leaving: set[str]) -> None:
    """Works out everyone's part. `had` holds the sizes of the parts until `fit` turns them into parts of
    one whole."""
    was_had, was_fixed, was_amount = item.had, item.fixed, item.amount
    sizes = {who: size for who, size in item.had.items() if who not in leaving}
    usual = sum(sizes.values(), Fraction(0)) / len(sizes) if sizes else Fraction(1)
    sizes = dict.fromkeys(joining, usual) | sizes
    fixed = {who: amount for who, amount in item.fixed.items() if who in sizes}
    percents: dict[str, Fraction] = {}
    for share in told.shares:
        for who in changes.seat_all(share.people):
            sizes.setdefault(who, usual)
            fixed.pop(who, None)
            if amount := paise(share.amount):
                fixed[who] = abs(amount)
            elif part := _number(share.percent):
                percents[who] = part / 100
            elif times := _number(share.parts):
                sizes[who] = usual * times
    item.had, item.fixed = sizes, fixed
    amount, each = paise(told.amount), paise(told.each)
    if amount:
        item.amount = min(abs(amount), MOST_MONEY)
    elif each:
        item.amount = min(abs(each) * len(sizes), MOST_MONEY)
    if problem := fit(item, percents):
        changes.ask(problem)
        item.fixed = was_fixed if was_had else {}
        item.had = was_had or sizes
        item.amount = was_amount or item.amount
        fit(item)


def fit(item: Item, percents: dict[str, Fraction] | None = None) -> str | None:
    """Turns the sizes in `had` into parts of one whole, with the parts that were said as amounts kept to
    the paisa. Returns what to ask when they can't be."""
    if not item.had:
        return None
    if not item.amount and item.fixed.keys() == item.had.keys():
        item.amount = sum(item.fixed.values())  # "200 mine and 300 Rahul's"
    set_ = dict(percents or {})
    if item.amount:
        set_ |= {who: Fraction(amount, item.amount) for who, amount in item.fixed.items()}
    free = {who: size for who, size in item.had.items() if who not in set_}
    left = 1 - sum(set_.values(), Fraction(0))
    if left < 0:
        return f"Those parts come to more than {rupees(item.amount)}. How much was each one's?"
    if left and not free:
        return f"That leaves {rupees(round(left * item.amount))}. Whose is that?"
    whole = sum(free.values(), Fraction(0))
    parts = {who: set_[who] if who in set_ else left * size / whole for who, size in item.had.items()}
    item.had = {who: part for who, part in parts.items() if part}
    return None


def follow_parts(before: Draft, after: Draft) -> None:
    """After a change by hand. Parts that were said as amounts stay so when the total changes, and stop
    being so once somebody's part is changed."""
    if not after.no_bill:
        return
    was = {item.id: item for item in before.items}
    for item in after.items:
        old = was.get(item.id)
        if item.fixed and old and item.had == old.had and item.amount != old.amount:
            if not fit(item):
                continue
        if not old or item.had != old.had or item.amount != old.amount:
            item.fixed = {}


def _number(said: str | None) -> Fraction | None:
    try:
        number = Fraction((said or "").rstrip("% x"))
    except (ValueError, ZeroDivisionError):
        return None
    return number if number > 0 else None
