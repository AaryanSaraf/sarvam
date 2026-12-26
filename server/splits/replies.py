"""What to say back: the next thing we need to know, or who owes what.

Our code decides what's missing and does it in plain English. Sarvam-105B only puts that
sentence into the speaker's language, and is ignored if it changes a number.
"""

import re
from dataclasses import dataclass
from fractions import Fraction
from functools import lru_cache
from typing import Literal

from server.sarvam import SarvamProblem
from server.sarvam.chat import ask
from server.splits.draft import ME, Draft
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

Topic = Literal["unclear", "start", "over", "left", "paid", "done"]


@dataclass(frozen=True)
class Next:
    topic: Topic
    text: str


START = Next("start", "Who was there, and who had what?")


def what_next(draft: Draft, sums: Sums, problems: list[str], asked_about_paying: bool) -> Next:
    if problems:
        return Next("unclear", " ".join(problems[:2]))
    names = {item.id: item for item in draft.items}
    for item in sums.items:
        if item.over:
            line = names[item.id]
            given = _amount(line.quantity + item.over)
            return Next(
                "over", f"The bill has {line.quantity} {line.name}, but that makes {given}. Who had how many?"
            )
    left = [
        _what_is_left(names[item.id].name, names[item.id].quantity, item.left)
        for item in sums.items
        if item.left
    ]
    if left and not any(item.had for item in draft.items):
        return START
    if left:
        more = len(left) - 3
        named = left[:3] + ([f"{more} more thing{'s' * (more > 1)}"] if more > 0 else [])
        return Next("left", f"Who had {_and(named)}?")
    told = draft.paid is not None or any(not extra.printed for extra in draft.extras)
    if not told and not asked_about_paying:
        return Next(
            "paid", f"Did you pay the full {rupees(sums.total)}, or was there a discount, tip or cashback?"
        )
    if len(sums.people) > 6:
        return Next("done", f"That's everything, split between {len(sums.people)} people.")
    called = {person.id: "you" if person.id == ME else person.name for person in draft.people}
    others_first = sorted(sums.people, key=lambda person: person.id == ME)
    owed = _and([f"{called[person.id]} {rupees(person.amount)}" for person in others_first])
    return Next("done", f"That's everything. {owed[0].upper()}{owed[1:]}.")


def _what_is_left(name: str, quantity: int, left: Fraction) -> str:
    if left == quantity:
        return f"the {name}" if quantity == 1 else f"the {quantity} {name}"
    if left.denominator > 1:
        return f"the rest of the {name}"
    return f"the other {'' if left == 1 else f'{left} '}{name}"


def _amount(units: Fraction) -> str:
    return f"{float(units):.2f}".rstrip("0").rstrip(".")


def _and(parts: list[str]) -> str:
    return parts[0] if len(parts) == 1 else f"{', '.join(parts[:-1])} and {parts[-1]}"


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
    except SarvamProblem:
        return text
    return said if said and _numbers(said) == _numbers(text) else text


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
        {"role": "user", "content": text},
    ]
    return " ".join(ask(messages, max_tokens=60 + 4 * len(text)).split()).strip('"')


def _numbers(text: str) -> set[str]:
    return set(re.findall(r"\d+(?:[.,]\d+)*", text))
