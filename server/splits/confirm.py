"""Checking corrections to the bill, money that isn't on it, and who left, against what was said.

When there's nothing to note, 105B tends to copy the examples in its instructions, so a
sentence about who had the thali could add a papad to the bill. Prism gets a yes or no
question about every change, and what the speaker didn't say goes back to how it was.
"""

import re
from concurrent.futures import ThreadPoolExecutor
from typing import Literal

from server.sarvam.decide import decide
from server.splits.changes import paise
from server.splits.draft import Draft
from server.splits.prompts import Turn
from server.splits.replies import rupees, size
from server.splits.sums import follow_lines


def confirm(draft: Draft, before: Draft, turn: Turn) -> None:
    """Takes back any change to the bill or the money that the speaker didn't ask for."""
    _confirm_equal_parts(draft, before, turn)
    questions = differences(before, draft)
    if not questions:
        return
    state = {
        "bill": [f"{item.name}, quantity {item.quantity}, {rupees(item.amount)}" for item in before.items],
        "noted_before": [f"{extra.name} {size(extra)}" for extra in before.extras] or "nothing",
    } | turn.state()
    chance, _ = decide(state, {f"{part} {n}": q for part, qs in questions.items() for n, q in enumerate(qs)})
    unsaid = {name.split()[0] for name, likely in chance.items() if likely < 0.5}
    take_back(draft, before, unsaid)


def _confirm_equal_parts(draft: Draft, before: Draft, turn: Turn) -> None:
    """In "split the rest equally, and we got 90 off", it's the food that's equal, not the 90."""
    was = {extra.id for extra in before.extras if extra.equally}
    new = {extra.id: extra for extra in draft.extras if extra.equally and extra.id not in was}
    if not new:
        return
    question = "Did the speaker say that the {} should be divided equally between people?"
    state = {"bill": [item.name for item in before.items]} | turn.state()
    chance, _ = decide(state, {id_: question.format(extra.kind) for id_, extra in new.items()})
    for id_, extra in new.items():
        # Any "equally" in the sentence scores high, but one about this scores 0.97
        extra.equally = chance[id_] >= 0.93


def amount_paid(turn: Turn, draft: Draft) -> str | None:
    """The number they said they paid. From "we paid 4300, there was an offer", 105B tends to work
    out the offer and leave out the 4300. A number already noted as a discount or tip isn't it."""
    noted = {0, None, *(extra.amount for extra in draft.extras)}
    said = [n for n in re.findall(r"\d[\d,]*(?:\.\d+)?", turn.said) if paise(n) not in noted]
    if not said:
        return None
    question = "Did the speaker say that {} was paid in the end?"
    chance, _ = decide(
        turn.state(), {str(n): question.format(rupees(paise(number))) for n, number in enumerate(said)}
    )
    likeliest = max(chance, key=lambda n: chance[n])
    return said[int(likeliest)] if chance[likeliest] >= 0.5 else None


# Each is fooled by other things: the first by refusals, the second by "Rahul had the same as before"
_UNDO = {
    "undo": "Is speaker_said only asking to undo, like 'undo that', 'pehle jaisa kar do' or 'change it back "
    "to how it was', with no name, amount or day in it?",
    "like_before": "Does speaker_said have words for 'like before', 'as it was', 'the previous one' or "
    "'undo'?",
}


def is_undo(said: str) -> bool:
    """Asked with nothing but the sentence, because knowing what they'd been asked brought it down to 0.55.
    On its own it came to 0.93 or more in eleven languages, and anything else to 0.58 at most."""
    chance, _ = decide({"speaker_said": said}, _UNDO)
    return (chance["undo"] + chance["like_before"]) / 2 >= 0.75


Answer = Literal["yes", "no", "more"]


def answer_to_offer(turn: Turn) -> Answer:
    """What they said to "Shall I save it?". Anything besides a plain yes or no is a correction."""
    questions = {
        "yes": "Does the speaker agree to what they were asked, like 'haan', 'yes' or 'kar do'? Asking "
        "for things to go back to how they were isn't agreeing.",
        "no": "Does the speaker refuse what they were asked, like 'nahi', 'no', 'not yet' or 'rehne do'?",
        "more": "Besides agreeing or refusing, does speaker_said have a name, an amount, a dish, a day "
        "or a correction in it?",
    }
    with ThreadPoolExecutor(1) as pool:
        undo = pool.submit(is_undo, turn.said)
        chance, _ = decide(turn.state(), questions)
    if undo.result() or chance["more"] >= 0.5:
        return "more"
    # Only a clear yes saves. Those scored 0.82 or more, while "থাক", which is "let it be", got up to 0.66
    if chance["yes"] >= 0.7 and chance["yes"] > chance["no"]:
        return "yes"
    return "no" if chance["no"] >= 0.5 else "more"


def who_left(draft: Draft, names: list[str], turn: Turn) -> list[str]:
    """Only those the speaker really did leave out, because their shares go with them."""
    if not names:
        return []
    state = {
        "bill": [item.name for item in draft.items],
        "people": [person.name for person in draft.people],
    } | turn.state()
    question = "Did the speaker say that {} wasn't there, or shouldn't be in the split?"
    chance, _ = decide(state, {str(n): question.format(name) for n, name in enumerate(names)})
    return [name for n, name in enumerate(names) if chance[str(n)] >= 0.5]


def differences(before: Draft, after: Draft) -> dict[str, list[str]]:
    """What changed on the bill and in the money, as yes or no questions, by the id of what changed."""
    questions: dict[str, list[str]] = {}
    was = {item.id: item for item in before.items}
    for item in after.items:
        old = was.pop(item.id, None)
        if not old:
            questions[item.id] = [f"Did the speaker say that {item.name} is missing from the bill?"]
            continue
        changed = []
        if item.name != old.name:
            changed.append(f"Did the speaker say that the {old.name} on the bill is really {item.name}?")
        if item.quantity != old.quantity:
            changed.append(
                f"Did the speaker say that the bill's quantity for the {old.name} should be {item.quantity}?"
            )
        if item.amount != old.amount:
            price = rupees(item.amount)
            changed.append(f"Did the speaker say that the bill's price for the {old.name} should be {price}?")
        if changed:
            questions[item.id] = changed
    for item in was.values():
        questions[item.id] = [f"Did the speaker say that the {item.name} should be taken off the bill?"]

    extras = {extra.id: extra for extra in before.extras}
    for extra in after.extras:
        old_extra = extras.pop(extra.id, None)
        if not old_extra or size(extra) != size(old_extra):
            questions[extra.id] = [f"Did the speaker mention {_A_KIND[extra.kind]} of {size(extra)}?"]
    for extra in extras.values():
        questions[extra.id] = [f"Did the speaker say that the {extra.name} was taken off or never happened?"]
    if after.paid != before.paid:
        questions["paid"] = [f"Did the speaker say that {rupees(after.paid or 0)} was paid in the end?"]
    return questions


_A_KIND = {
    "discount": "a discount",
    "charge": "an extra charge",
    "tip": "a tip",
    "cashback": "cashback or money back",
}


def take_back(draft: Draft, before: Draft, ids: set[str]) -> None:
    """Puts these parts back as they were. Who had what stays, unless the item itself goes."""
    for kind in ("items", "extras"):
        was = {part.id: part for part in getattr(before, kind)}
        now = {part.id: part for part in getattr(draft, kind)}
        kept = []
        for part_id in dict.fromkeys([*was, *now]):
            part = now.get(part_id)
            if part_id in ids:
                had = {"had": part.had, "pieces": part.pieces} if kind == "items" and part else {}
                part = was[part_id].model_copy(update=had, deep=True) if part_id in was else None
            if part:
                kept.append(part)
        setattr(draft, kind, kept)
    if "paid" in ids:
        draft.paid = before.paid
    draft.total = before.total
    follow_lines(before, draft)
