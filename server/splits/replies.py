"""What to say back: the next thing we need to know, or who owes what.

Our code decides what's missing and does it in plain English. Sarvam-105B only puts that
sentence into the speaker's language, and is ignored if it changes a number or who owes whom.
"""

import re
from collections.abc import Collection
from dataclasses import dataclass
from fractions import Fraction
from functools import lru_cache
from typing import Literal

from server.sarvam import SarvamProblem
from server.sarvam.chat import ask
from server.sarvam.decide import decide
from server.splits.draft import ME, UNNAMED, Draft, Extra, Item
from server.splits.sums import Sums

LANGUAGES = {
    "hi-IN": "Hindi or Hinglish",
    "en-IN": "English",
    "bn-IN": "Bengali",
    "ta-IN": "Tamil",
    "te-IN": "Telugu",
    "kn-IN": "Kannada",
    "ml-IN": "Malayalam",
    "mr-IN": "Marathi",
    "gu-IN": "Gujarati",
    "pa-IN": "Punjabi",
    "od-IN": "Odia",
}

Topic = Literal[
    "unclear", "same", "start", "amount", "people", "over", "left", "paid", "payer", "done", "saved"
]


@dataclass(frozen=True)
class Next:
    topic: Topic
    text: str
    about: tuple[str, ...] = ()
    """Ids of the items it asks about, to point them out on the bill."""
    too_much: str = ""
    """The money off this asks about, because it's more than someone's share."""


@dataclass(frozen=True)
class Asked:
    """What was asked before. These are only asked once, because they may not know."""

    about_paying: bool = False
    who_paid: bool = False
    too_much: Collection[str] = ()
    """The `too_much` of earlier questions."""


START = Next("start", "Who was there, and who had what?")
SAVED = Next("saved", "Saved.")
WHAT_ELSE = Next("unclear", "OK. What should I change?")
_OFFER = " Shall I save it?"


def what_next(draft: Draft, sums: Sums, problems: list[str], asked: Asked) -> Next:
    if problems:
        return Next("unclear", " ".join(problems[:2]))
    if draft.no_bill:
        if not draft.items or not draft.items[0].amount:
            named = draft.items and draft.items[0].name != UNNAMED
            return Next("amount", f"How much was the {draft.items[0].name}?" if named else "How much was it?")
        if len(draft.people) < 2:
            return Next("people", "Who was it with?")
    names = {item.id: item for item in draft.items}
    for item in sums.items:
        if item.over:
            line = names[item.id]
            given = _amount(line.quantity + item.over)
            text = f"The bill has {line.quantity} {line.name}, but that makes {given}. Who had how many?"
            return Next("over", text, about=(line.id,))
    called = {person.id: "you" if person.id == ME else person.name for person in draft.people}
    extras = {extra.id: extra for extra in draft.extras}
    capped = ""
    for extra in sums.extras:
        if extra.too_much_for:
            line, who = extras[extra.id], listed([called[person] for person in extra.too_much_for])
            too_much = f"The {size(line)} {line.kind} is more than {who} had to pay"
            about = f"{line.id} {size(line)} {' '.join(sorted(line.people))}"
            if about not in asked.too_much:
                return Next("over", f"{too_much}. How much was it, and who was it for?", too_much=about)
            capped += f" {too_much}, so only {rupees(-extra.amount)} of it counts."
    unfinished = [item for item in sums.items if item.left]
    # "Rahul had 4" is only clear when nothing else is being asked about
    in_pieces = [item for item in unfinished if names[item.id].waits_for_pieces]
    asking = in_pieces[:1] or unfinished
    left = [_what_is_left(names[item.id], item.left) for item in asking]
    if left and not any(item.had or item.pieces for item in draft.items):
        return START
    if left:
        # "And 1 more thing" is no shorter than its name
        most = 4 if len(left) == 4 else 3
        named = left[:most] + ([f"{len(left) - most} more things"] if len(left) > most else [])
        return Next("left", f"Who had {listed(named)}?", about=tuple(item.id for item in asking[:most]))
    who_paid_matters = draft.paid_by is None and len(draft.people) > 1
    owed = draft.paid_by and any(person.amount for person in sums.people if person.id != draft.paid_by)
    offer = _OFFER if owed else ""
    if draft.no_bill:
        if who_paid_matters:
            return Next("payer", f"Who paid the {rupees(sums.total)}?")
        return Next("done", f"{_each(sums, called)}.{capped}{offer}")
    told = draft.paid is not None or any(not extra.printed for extra in draft.extras)
    if not told and not asked.about_paying:
        ask = "Who paid, and was it" if who_paid_matters else "Was it" if draft.paid_by else "Did you pay"
        return Next("paid", f"{ask} the full {rupees(sums.total)}, or was there a discount, tip or cashback?")
    if who_paid_matters and not asked.who_paid:
        return Next("payer", f"Who paid the {rupees(sums.total)}?")
    return Next("done", f"That's everything{_settled(draft, sums, called)}.{capped}{offer}")


def who_is(name: str, friends: list[str]) -> str:
    """Someone new, who may be one of these."""
    if len(friends) == 1 and friends[0] != name:
        return f"Is {name} your friend {friends[0]}, or someone new?"
    return f"Which {name} is it: {', '.join(friends)}, or someone new?"


def _settled(draft: Draft, sums: Sums, called: dict[str, str]) -> str:
    """What it comes to for the speaker, or everyone's share when it isn't known who paid."""
    mine = next((person.amount for person in sums.people if person.id == ME), 0)
    if draft.paid_by == ME and mine < sums.total:
        return f". You paid, so {rupees(sums.total - mine)} comes back to you"
    if draft.paid_by not in (None, ME) and mine:
        payer = called[draft.paid_by]
        return f". {payer} paid, so you owe {payer} {rupees(mine)}"
    if len(sums.people) > 6:
        return f", split between {len(sums.people)} people"
    others_first = sorted(sums.people, key=lambda person: person.id == ME)
    return ". " + _capital(
        listed([f"{called[person.id]} {rupees(person.amount)}" for person in others_first])
    )


def _each(sums: Sums, called: dict[str, str]) -> str:
    """ "₹210 each", or what each one's part comes to."""
    parts = [person for person in sums.people if person.amount]
    amounts = sorted(person.amount for person in parts)
    if len(parts) > 1 and amounts[-1] - amounts[0] <= 1:  # the odd paisa goes to someone
        return f"{rupees(amounts[0])} each"
    others_first = sorted(parts, key=lambda person: person.id == ME)
    return _capital(listed([f"{called[person.id]} {rupees(person.amount)}" for person in others_first]))


def _capital(text: str) -> str:
    return text[:1].upper() + text[1:]


def _what_is_left(item: Item, left: Fraction) -> str:
    if item.waits_for_pieces:
        return f"the other pieces of the {item.name}"
    if left == item.quantity:
        return f"the {item.name}" if left == 1 else f"the {left} {item.name}"
    if left.denominator > 1:
        return f"the rest of the {item.name}"
    return f"the other {'' if left == 1 else f'{left} '}{item.name}"


def _amount(units: Fraction) -> str:
    return f"{float(units):.2f}".rstrip("0").rstrip(".")


def listed(parts: list[str]) -> str:
    """ "Rahul, Priya and Karan"."""
    return parts[0] if len(parts) == 1 else f"{', '.join(parts[:-1])} and {parts[-1]}"


def size(extra: Extra) -> str:
    return rupees(extra.amount or 0) if extra.percent is None else f"{float(extra.percent):g}%"


def rupees(paise: int) -> str:
    """For spoken replies. On screen, web/src/money.ts does this."""
    whole, part = divmod(abs(paise), 100)
    text = str(whole)
    if len(text) > 3:
        head = text[:-3]
        text = ",".join([head[max(i - 2, 0) : i] for i in range(len(head), 0, -2)][::-1] + [text[-3:]])
    return f"{'-' if paise < 0 else ''}₹{text}{f'.{part:02}' if part else ''}"


def in_their_language(text: str, language: str) -> str:
    if language == "en-IN":
        return text
    try:
        said = _translated(text, language)
        is_right = bool(said) and _numbers(said) == _numbers(text) and not _is_swapped(text, said)
    except SarvamProblem:
        return text
    return said if is_right else text


# What our own English lines say when it matters who gave money to whom
_WHO_PAYS = re.compile(r"\b(owes?|paid|give|get back|coming to you)\b")


@lru_cache(maxsize=500)
def _is_swapped(text: str, said: str) -> bool:
    """105B can turn "Rahul owes you" into "you owe Rahul". In ten languages that scored 0.75 or more here,
    and a right line 0.25 or less."""
    if not _WHO_PAYS.search(text):
        return False
    question = "Has the translation swapped who has to give the money and who gets it?"
    chance, _ = decide({"english": text, "translation": said}, {"swapped": question})
    return chance["swapped"] >= 0.5


# One line each way, because a style is easier to copy than to describe
_LINE = "Who had the 2 Masala Dosa and the Filter Coffee?"
_LIKE_THIS = {
    "hi-IN": "2 Masala Dosa और Filter Coffee किसने ली थी?",
    "bn-IN": "2টো Masala Dosa আর Filter Coffee কে নিয়েছিল?",
    "ta-IN": "2 Masala Dosa-வும் Filter Coffee-யும் யார் சாப்பிட்டாங்க?",
    "te-IN": "2 Masala Dosa, Filter Coffee ఎవరు తీసుకున్నారు?",
    "kn-IN": "2 Masala Dosa ಮತ್ತು Filter Coffee ಯಾರು ತಗೊಂಡ್ರು?",
    "ml-IN": "2 Masala Dosa-യും Filter Coffee-യും ആരാ കഴിച്ചത്?",
    "mr-IN": "2 Masala Dosa आणि Filter Coffee कोणी घेतली होती?",
    "gu-IN": "2 Masala Dosa અને Filter Coffee કોણે લીધી હતી?",
    "pa-IN": "2 Masala Dosa ਅਤੇ Filter Coffee ਕਿਸਨੇ ਲਈ ਸੀ?",
    "od-IN": "2 Masala Dosa ଆଉ Filter Coffee କିଏ ନେଇଥିଲା?",
}

_OWING = "Priya owes you ₹350. You owe Karan ₹90."
_OWING_LIKE_THIS = {
    "hi-IN": "Priya को आपको ₹350 देने हैं। आपको Karan को ₹90 देने हैं।",
    "bn-IN": "Priya আপনাকে ₹350 দেবে। আপনাকে Karan-কে ₹90 দিতে হবে।",
    "ta-IN": "Priya உங்களுக்கு ₹350 தரணும். நீங்க Karan-க்கு ₹90 தரணும்.",
    "te-IN": "Priya మీకు ₹350 ఇవ్వాలి. మీరు Karan కి ₹90 ఇవ్వాలి.",
    "kn-IN": "Priya ನಿಮಗೆ ₹350 ಕೊಡಬೇಕು. ನೀವು Karan ಗೆ ₹90 ಕೊಡಬೇಕು.",
    "ml-IN": "Priya നിങ്ങൾക്ക് ₹350 തരണം. നിങ്ങൾ Karan-ന് ₹90 കൊടുക്കണം.",
    "mr-IN": "Priya ने तुम्हाला ₹350 द्यायचे आहेत. तुम्ही Karan ला ₹90 द्यायचे आहेत.",
    "gu-IN": "Priya એ તમને ₹350 આપવાના છે. તમારે Karan ને ₹90 આપવાના છે.",
    "pa-IN": "Priya ਨੇ ਤੁਹਾਨੂੰ ₹350 ਦੇਣੇ ਹਨ। ਤੁਸੀਂ Karan ਨੂੰ ₹90 ਦੇਣੇ ਹਨ।",
    "od-IN": "Priya ଆପଣଙ୍କୁ ₹350 ଦେବାର ଅଛି। ଆପଣ Karan କୁ ₹90 ଦେବାର ଅଛି।",
}


@lru_cache(maxsize=500)
def _translated(text: str, language: str) -> str:
    rules = (
        f"Say the line in {LANGUAGES[language]}, the way a friend would out loud, in that language's own "
        "script, with the polite word for you. Leave names, dishes, numbers, ₹ amounts and everyday English "
        "words like discount and cashback in Latin letters, exactly as they are. Add nothing. Reply with "
        "only the line."
    )
    messages = [
        {"role": "system", "content": rules},
        {"role": "user", "content": _LINE},
        {"role": "assistant", "content": _LIKE_THIS[language]},
        {"role": "user", "content": _OWING},
        {"role": "assistant", "content": _OWING_LIKE_THIS[language]},
        {"role": "user", "content": text},
    ]
    return " ".join(ask(messages, max_tokens=60 + 4 * len(text)).split()).strip('"')


def _numbers(text: str) -> set[str]:
    return set(re.findall(r"\d+(?:[.,]\d+)*", text))
