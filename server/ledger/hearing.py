"""What a sentence on Home is, and what's in it. Nothing here changes the ledger.

Prism decides which it is. Sarvam-105B picks out the names and numbers in a payback or a new group,
and Prism checks them. A question needs no 105B: Prism matches it to the friends and groups there are.
"""

import re
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

from pydantic import Field, ValidationError

from server.ledger.book import Book
from server.ledger.prompts import group_conversation, payback_conversation
from server.sarvam.chat import ask_json
from server.sarvam.decide import decide_several
from server.splits.changes import paise
from server.splits.draft import ME, Category
from server.splits.hearing import _Said
from server.splits.prompts import Turn
from server.splits.replies import LANGUAGES, rupees
from server.splits.telling import CATEGORIES, Around

DOING = {
    "expense": "Telling what money was spent on, like a cab, lunch, petrol, rent or tickets, also when it "
    "says who paid for it or doesn't say how much",
    "payback": "Telling that someone gave money back or settled up. No thing or place it was spent on is "
    "named, like 'Rahul ne paise de diye' or 'I paid Priya back'",
    "question": "Asking about this money, like how much a friend owes, how much was spent, or the total",
    "group": "Asking to make a new group of friends",
    "undo": "Asking to take back the last thing that was saved",
    "other": "Anything that isn't about money or friends, or it can't be told",
}
_SAME = "Answering what they were asked, or correcting what's in noted_before, like another amount or name"
_DOING = "What is the speaker doing in speaker_said?"
_WENT = (
    "What happened in speaker_said?",
    {
        "handed": "Money went straight from one friend to another, to give back, to settle, to lend, or as "
        "their part of something",
        "bought": "Someone paid for food, travel, a thing or a service, for themselves or with friends",
    },
)
_LANGUAGE = "Which language is speaker_said in? Ignore names of people and things."
# One choice alone takes "auto ke 120" for a question now and then. These help to tell
_HINTS = {
    "spent": "Does the speaker tell what some money was spent on, like a cab, lunch, tickets or petrol?",
    "bought": "Does speaker_said name something that was bought, eaten, booked or used, like dinner, a cab "
    "or a ticket?",
    "settled": "Does the speaker say that someone gave money back, or settled what they owed?",
    "handed": "Does the speaker say that one friend handed money to another, not for buying something?",
    "asks": "Is speaker_said a question?",
    "wants": "Does the speaker want to be told an amount, or who owes whom?",
    "group": "Does the speaker want a new group to be made?",
    "undo": "Does the speaker want the last thing taken back or removed?",
}
SURE = 0.6


@dataclass(frozen=True)
class Heard:
    doing: str
    """A key of DOING, or "same"."""
    language: str


def what_is_it(turn: Turn, around: Around, language: str, noted: str = "") -> Heard:
    """`noted` is what's waiting for a yes, and then it can also be "same": more about that."""
    state = around.known.state() | ({"noted_before": noted} if noted else {}) | turn.state()
    options = DOING | ({"same": _SAME} if noted else {})
    picks = {"doing": (_DOING, options), "went": _WENT, "language": (_LANGUAGE, LANGUAGES)}
    chance, picked = decide_several(state, _HINTS, picks)
    spoken, certain = picked["language"]
    went, sure = picked["went"]
    handed_over = sure if went == "handed" else 1 - sure
    return Heard(_doing(chance, picked["doing"][0], handed_over), spoken if certain >= SURE else language)


def _doing(chance: dict[str, float], pick: str, handed_over: float) -> str:
    """Where the answers separate, measured with tests/live/home.py."""
    if pick == "same":
        return pick
    if chance["group"] >= 0.85:
        return "group"
    if pick == "undo" or chance["undo"] >= 0.75:
        return "undo"
    if chance["asks"] >= 0.42:
        return "other" if pick == "other" and chance["wants"] < 0.5 else "question"
    # "I gave Tara 150 for the wifi" names what it was for, but isn't a new expense. Money from one friend
    # to another scored 0.81 or more, expenses 0.65 or less
    if handed_over >= 0.73:
        return "payback"
    if chance["spent"] + chance["bought"] >= 0.5:  # expenses came to 0.68 or more, other paybacks to 0.12
        return "expense"
    return "payback" if max(chance["settled"], chance["handed"]) >= 0.5 else "other"


# --- Questions


@dataclass(frozen=True)
class Asked:
    """What a question is about, matched to what there is."""

    about: str
    """A key of _ABOUT."""
    mine: bool = False
    """Only their own part of what was spent."""
    friend: str | None = None
    group: str | None = None
    category: Category | None = None
    unknown: bool = False
    """It's about someone, or a group, that isn't there."""


# Of a few ways to ask each of these, the ones that told tests/live/home.py apart best
_ABOUT = {
    "owed": "What has to be given or got back: 'kitna dena hai', 'kitna milna hai', 'kitna baaki hai', who "
    "owes whom, the 'hisaab', or whether someone has paid or is settled",
    "spent": "What was spent or what something cost: 'kitna kharcha hua', 'kitne ka tha', or someone's share "
    "of it",
}
_MINE = "Does speaker_said use a word like I, me, my, maine, mera or எனக்கு for whose spending it is?"
_ABOUT_GROUP = "Is speaker_said about {}?"
_NAMES_GROUP = "Is there a word in speaker_said that names {}?"


def _asks_about_groups(groups: dict) -> dict[str, str]:
    asks = {f"about {id_}": _ABOUT_GROUP.format(group.name) for id_, group in groups.items()}
    return asks | {f"names {id_}": _NAMES_GROUP.format(group.name) for id_, group in groups.items()}


def _group_named(chance: dict[str, float], groups: dict) -> str | None:
    """Petrol sounds like it's about a trip, and "the flat" isn't quite its name. Together the two
    questions tell: when a group is named, they score at least 0.96 and 0.15, and never both without."""
    named = [id_ for id_ in groups if chance[f"about {id_}"] >= 0.5 and chance[f"names {id_}"] >= 0.12]
    return max(named, key=lambda id_: chance[f"names {id_}"], default=None)


def understand_question(turn: Turn, book: Book) -> Asked:
    state = {
        "friends": [friend.called for friend in book.friends.values()],
        "groups": [group.name for group in book.groups.values()],
    } | turn.state()
    asks = {
        f"friend {id_}": f"Is speaker_said about {friend.called}?" for id_, friend in book.friends.items()
    }
    asks |= _asks_about_groups(book.groups)
    asks |= {
        f"on {kind}": f"Is speaker_said only about money spent on this: {what}?"
        for kind, what in CATEGORIES.items()
        if kind != "other"
    }
    asks["unknown"] = "Does speaker_said name a person or a group that isn't in friends or groups?"
    asks["mine"] = _MINE
    pick = ("What does the speaker want to know about?", _ABOUT)
    chance, picked = decide_several(state, asks, {"about": pick})

    def likeliest(kind: str, enough: float) -> str | None:
        found = {key.split(" ", 1)[1]: one for key, one in chance.items() if key.startswith(f"{kind} ")}
        best = max(found, key=lambda key: found[key], default=None)
        return best if best and found[best] >= enough else None

    friend, group, (about, sure) = (
        likeliest("friend", 0.5),
        _group_named(chance, book.groups),
        picked["about"],
    )
    mine, category = chance["mine"] >= 0.5, likeliest("on", 0.6)
    if about == "owed" or sure < 0.65 and not mine and not category:
        about, mine, category = "owed", False, None  # "Goa ka hisaab" is about how things stand
    unknown = chance["unknown"] >= 0.6 and not friend and not group
    return Asked(about, mine, friend, group, category, unknown)


# --- Paying back


@dataclass
class Payback:
    by: str | None = None
    to: str | None = None
    """Friends' ids, or ME."""
    amount: int | None = None
    everything: bool = False
    group: str | None = None
    either_way: bool = False
    """They're settled, without a word on who paid. What was owed says that."""
    problem: str = ""

    def in_words(self, book: Book) -> str:
        """For the models."""
        if not self.by or not self.to:
            return "nothing"
        names = {id_: friend.called for id_, friend in book.friends.items()} | {ME: "Me"}
        much = f"Rs {rupees(self.amount).strip('₹')}" if self.amount else "money"
        unknown = "" if self.amount or self.everything else ", how much isn't known"
        return f"{names[self.by]} gave {much} to {names[self.to]}{unknown}"


class _PaybackSaid(_Said):
    from_: str | None = Field(default=None, validation_alias="from")
    to: str | None = None
    amount: str | None = None


_SAYS_WHO = (
    "Does speaker_said say who gave money or whose debt it was, like 'Rahul ne diye', 'I paid' or 'my dues'?"
)


def hear_payback(turn: Turn, book: Book, around: Around, noted: Payback) -> Payback:
    """What was said this time, on top of what's `noted`."""
    names = {id_: friend.called for id_, friend in book.friends.items()}
    asks = {f"to_me {id_}": f"Did {name} give money to the speaker?" for id_, name in names.items()}
    asks |= {f"by_me {id_}": f"Did the speaker give money to {name}?" for id_, name in names.items()}
    asks["all"] = "Does the speaker say that all of it was paid, or that everything is settled now?"
    asks["who"] = _SAYS_WHO
    asks |= _asks_about_groups(book.groups)
    state = around.known.state() | turn.state()
    with ThreadPoolExecutor(2) as pool:
        judged = pool.submit(decide_several, state, asks, {})
        said = _shaped(
            _PaybackSaid,
            ask_json(payback_conversation(noted.in_words(book), around.known, turn), max_tokens=150),
        )
        chance, _ = judged.result()
    found = Payback(noted.by, noted.to, noted.amount, noted.everything, noted.group)
    pairs = {(id_, ME): chance[f"to_me {id_}"] for id_ in names} | {
        (ME, id_): chance[f"by_me {id_}"] for id_ in names
    }
    heard = (_match(said.from_, names), _match(said.to, names))
    if None not in heard and heard[0] != heard[1] and (ME not in heard or pairs[heard] >= 0.5):
        found.by, found.to = heard
    elif pairs and (best := max(pairs, key=lambda pair: pairs[pair])) and pairs[best] >= 0.6:
        found.by, found.to = best
    elif not noted.by:
        name = said.from_ if said.from_ and said.from_.casefold() != "me" else said.to
        known = name and _match(name, names)
        found.problem = (
            f"I don't have anyone called {name[:30]}. Who was it?" if name and not known else "Who paid whom?"
        )
    found.group = _group_named(chance, book.groups) or found.group
    if (amount := paise(said.amount)) and rupees(abs(amount)).strip("₹") in _numbers(turn.said):
        found.amount, found.everything = abs(amount), False
    elif chance["all"] >= 0.5:
        found.amount, found.everything = None, True
        # The ones that say it scored 0.84 or more, and "Priya and I are settled" 0.55 at most
        found.either_way = chance["who"] < 0.7 and not noted.by
    return found


def _numbers(said: str) -> set[str]:
    """Every number they said, the way `rupees` would write it."""
    found = (paise(number) for number in re.findall(r"\d[\d,]*(?:\.\d+)?", said))
    return {rupees(amount).strip("₹") for amount in found if amount}


def _match(name: str | None, names: dict[str, str]) -> str | None:
    if not name:
        return None
    if name.casefold() in ("me", "i", "speaker"):
        return ME
    whole = [id_ for id_, one in names.items() if one.casefold() == name.casefold()]
    first = [id_ for id_, one in names.items() if one.casefold().split()[0] == name.casefold()]
    return whole[0] if whole else first[0] if len(first) == 1 else None


# --- A new group


@dataclass
class NewGroup:
    name: str = ""
    people: list[str] = field(default_factory=list)
    """Friends' names the way we have them, and new names as heard."""

    def in_words(self) -> str:
        people = f"with {' and '.join(self.people)}" if self.people else ""
        return (
            ", ".join(part for part in (self.name and f"a group called {self.name}", people) if part)
            or "nothing"
        )


class _GroupSaid(_Said):
    name: str | None = None
    people: list[str] = Field(default=[])
    not_in: list[str] = Field(default=[])


def hear_group(turn: Turn, around: Around, noted: NewGroup) -> NewGroup:
    so_far = noted.in_words()
    said = _shaped(_GroupSaid, ask_json(group_conversation(so_far, around.known, turn), max_tokens=200))
    names = {name.casefold(): name for name in (*said.people, *around.friends)}
    asks = {f"in {key}": f"Does the speaker want {name} in the group?" for key, name in names.items()}
    if said.name:
        asks["name"] = f"Should the group be called {said.name}, going by speaker_said?"
    chance, _ = decide_several(around.known.state() | {"noted_before": so_far} | turn.state(), asks, {})
    # "Tara nahi, Priya" can leave both of them out
    out = {name.casefold() for name in said.not_in if chance.get(f"in {name.casefold()}", 0) < 0.5}
    people = [name for name in noted.people if name.casefold() not in out]
    here = {name.casefold() for name in people} | {"me", "everyone"}
    heard = {name.casefold() for name in said.people}
    for key, name in names.items():
        if key not in here and key not in out and chance[f"in {key}"] >= (0.5 if key in heard else 0.8):
            people.append(name)
    name = said.name if said.name and chance["name"] >= 0.5 else ""
    return NewGroup((name[:1].upper() + name[1:])[:40] or noted.name, people)


def _shaped(shape, reply: dict):
    """What fits, without the parts that don't."""
    try:
        return shape.model_validate(reply)
    except ValidationError as error:
        for problem in error.errors():
            reply.pop(problem["loc"][0], None)
        return shape.model_validate(reply)
