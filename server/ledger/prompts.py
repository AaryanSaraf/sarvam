"""What Sarvam-105B is told on Home: two small jobs, for paying back and for a new group."""

import json

from server.splits.prompts import ALWAYS, Known, Turn

_PAYBACK = f"""You listen to one person saying that someone gave money back, or settled what they owed, and note it as JSON.
{ALWAYS}

from: name of whoever gave the money, in Latin letters. The speaker is "Me".
to: name of whoever got it. The speaker is "Me".
amount: the number they say. "all" when they say all of it, everything, "poore", "saare", settled or cleared. Leave it out when they don't say how much."""

_GROUP = f"""You listen to one person asking for a new group of friends, and note it as JSON.
{ALWAYS}

name: what the group is called, in Latin letters, without the word "group".
people: names of everyone in it, in full, in Latin letters. The speaker is always in it, so leave "Me" out.
not_in: names of people who shouldn't be in it after all.
A name can be new. Write what you heard, and never a listed friend whose name only sounds a little like it."""


def _turn(noted: str, known: Known, turn: Turn) -> str:
    return f"Noted: {noted}\n{known.lines()}\nYou asked: {turn.asked or 'nothing'}\nThey said: {turn.said}"


def _example(said: str, reply: dict, noted: str = "nothing", asked: str = "") -> list[dict]:
    known = Known(("Neha", "Vikram"), (("Manali", ("Neha", "Vikram")), ("Office", ("Neha",))))
    return [
        {"role": "user", "content": _turn(noted, known, Turn(asked, said))},
        {"role": "assistant", "content": json.dumps(reply, ensure_ascii=False, separators=(",", ":"))},
    ]


_PAYBACK_EXAMPLES = [
    *_example("Neha ने मुझे 400 लौटा दिए", {"from": "Neha", "to": "Me", "amount": "400"}),
    *_example("I've cleared everything with Vikram", {"from": "Me", "to": "Vikram", "amount": "all"}),
    *_example("விக்ரம் மணாலி காசு குடுத்துட்டான்", {"from": "Vikram", "to": "Me"}),
    *_example("Vikram ne Neha ko 250 de diye", {"from": "Vikram", "to": "Neha", "amount": "250"}),
    *_example(
        "sab de diye",
        {"amount": "all"},
        "Neha gave money to Me, how much isn't known",
        "How much did Neha give you, all ₹900 or a part of it?",
    ),
    *_example(
        "नहीं, 300 दिए थे",
        {"amount": "300"},
        "Neha gave Rs 900 to Me",
        "Neha paid you ₹900. Shall I save it?",
    ),
]
_GROUP_EXAMPLES = [
    *_example(
        "नया group बनाओ, Book club, मैं, Neha और Anjali", {"name": "Book club", "people": ["Neha", "Anjali"]}
    ),
    *_example("make a group for the Pune wedding", {"name": "Pune wedding"}),
    *_example(
        "Vikram aur Neha",
        {"people": ["Vikram", "Neha"]},
        "a group called Pune wedding",
        "Who's in Pune wedding?",
    ),
    *_example(
        "Neha nahi, Anjali",
        {"people": ["Anjali"], "not_in": ["Neha"]},
        "a group called Pune wedding, with Vikram and Neha",
        "Pune wedding, with Vikram and Neha. Shall I make it?",
    ),
]


def payback_conversation(noted: str, known: Known, turn: Turn) -> list[dict]:
    return _conversation(_PAYBACK, _PAYBACK_EXAMPLES, noted, known, turn)


def group_conversation(noted: str, known: Known, turn: Turn) -> list[dict]:
    return _conversation(_GROUP, _GROUP_EXAMPLES, noted, known, turn)


def _conversation(rules: str, examples: list[dict], noted: str, known: Known, turn: Turn) -> list[dict]:
    return [
        {"role": "system", "content": rules},
        *examples,
        {"role": "user", "content": _turn(noted, known, turn)},
    ]
