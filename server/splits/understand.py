"""From a few spoken sentences to changes on the split.

Each model does what it's good at. Prism sorts and checks, because it answers with a
probability. Sarvam-105B picks out names and numbers, one kind of thing at a time.

    route    Prism     Is this about who had what, money, the printed bill, or names?
    extract  105B      One small job for each of those that came up.
    confirm  Prism     Did they really say the naan cost Rs 180, or mention a tip of Rs 50?
    judge    Prism     Did Rahul really have the naan? Is it the right share of them?
    repair   both      Try an even share, then 105B again on just the items in doubt. Still in
                       doubt? Ask the person.
"""

import re
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field, replace
from fractions import Fraction
from itertools import combinations

from server.sarvam.chat import ask_json
from server.sarvam.decide import decide
from server.splits.changes import Changes
from server.splits.confirm import amount_paid, confirm, who_left
from server.splits.draft import ME, Draft, Item, Person
from server.splits.hearing import Reply
from server.splits.prompts import BILL, MONEY, WHO, Job, Turn, conversation
from server.splits.replies import LANGUAGES

_TOPICS = {
    "who": "Does speaker_said tell us who ate, drank, ordered or shared something?",
    "names": "Does speaker_said correct someone's name, or say that someone wasn't there or was there too?",
    "money": "Does speaker_said mention a discount, coupon, offer, cashback, tip or extra charge?",
    "paid": "Does speaker_said state the final amount that was actually paid, as a number?",
    "bill": "Does the speaker say the bill has a mistake in it, like a wrong price, a wrong count, or a dish "
    "missing or not ordered? Telling who had what is not a mistake in the bill.",
    "one_word_two_items": "Is it unclear which item on the bill the speaker means, because the word they use "
    "fits two or more of the items?",
    "rest": "Does the speaker say who had all the other items on the bill, like 'baaki sab', 'uske alawa sab "
    "kuch' or 'everything else'? What's left of just one dish doesn't count.",
    "whole": "Does the speaker talk about the whole bill at once, like 'split it all equally', 'sab kuch "
    "barabar' or 'everything was mine', without naming dishes?",
    "refers_back": "Does speaker_said point back to something said earlier with a word like he, she, they, "
    "usne, unhone, that, same or wahi, instead of naming it?",
    "who_is_meant": "Would someone who only hears speaker_said, and knows the people and the bill, be left "
    "wondering who or which dish a word like he, she, they, usne, unhone, that or wahi means?",
    "undo": "Does the speaker want the last change taken back, like 'undo that' or 'pehle jaisa kar do', "
    "without saying what it should be instead?",
    "waiter_would_ask": "Would a careful waiter have to ask the speaker which dish or drink they mean?",
}

# Where Prism's answers separate, measured with tests/live/sentences.py
LIKELY = 0.5
VERY_LIKELY = 0.85
UNLIKELY = 0.2
VERY_UNLIKELY = 0.15


@dataclass
class Understood:
    changes: Changes
    language: str
    question: str
    """From the model, in the speaker's own language. Often empty."""
    undo: bool = False
    """They want the last change taken back, and nothing else."""


def understand(draft: Draft, turn: Turn, language: str) -> Understood:
    changes = Changes(draft)
    topic, spoken = _route(draft, replace(turn, earlier=""))
    # "Remove the discount" also sounds like taking something back, but it's about money
    if topic["undo"] >= 0.7 and max(topic["money"], topic["paid"], topic["bill"]) < LIKELY:
        return Understood(changes, spoken or language, "", undo=True)
    # Only when it's needed, because Sarvam-105B gets numbers wrong with more to read. "I had two and
    # those two had one each" points back too, but only within the sentence.
    if (topic["refers_back"] + topic["who_is_meant"]) / 2 < 0.57:
        turn = replace(turn, earlier="")
    if topic["bill"] >= UNLIKELY:
        changes.add_bill(_extract(BILL, draft, turn))
        confirm(changes.draft, draft, turn)
    base = changes.draft.model_copy(deep=True)

    with ThreadPoolExecutor(1) as pool:
        money = None
        if max(topic["money"], topic["paid"]) >= LIKELY:
            money = pool.submit(_extract, MONEY, base, turn)
        question = ""
        # "Split it all equally" doesn't sound like eating. But with money it can be about the tip
        about_who = ("who", "names", "rest") if money else ("who", "names", "rest", "whole")
        if max(topic[about] for about in about_who) >= LIKELY:
            question = _note_who(changes, base, topic, turn, spoken or language)
            question = _without_ids(question, base)
        if money:
            _note_money(changes, money.result(), topic, turn)
    return Understood(changes, spoken or language, question)


def _note_who(changes: Changes, base: Draft, topic: dict[str, float], turn: Turn, language: str) -> str:
    """Returns a question for the speaker, if there is one."""
    unclear = topic["one_word_two_items"] >= 0.3 or topic["waiter_would_ask"] >= 0.85
    rest, whole = topic["rest"] >= 0.7, topic["whole"] >= 0.7
    ask_in = _ASK_IN.format(LANGUAGES[language])
    could_be = _fits_several(base, turn.said) if unclear else {}
    hints = [_REST] * rest
    if unclear:
        fits = [_FITS.format(word, _list(base, items)) for word, items in could_be.items()]
        hints += [_MAYBE_UNCLEAR, *fits, ask_in, *_said_in_full(base, turn.said)]
    who = _extract(WHO, base, turn, " ".join(hints))
    question = who.text("question")
    if unclear and question:
        # It tends to ask and guess at once, so have it drop the guess
        who = _extract(WHO, base, turn, _ASKING.format(question))

    if topic["names"] < UNLIKELY:
        who.reply.pop("rename", None)
    who.reply["left"] = who_left(base, who.names("left"), turn)
    if rest:
        heard = who.names("everything_left")
        who.reply["everything_left"] = []
        named = _named_items(base, turn)
        changes.add_who(who, named=named, keep_others=True)
        # Named but not given to anyone is what we're asking about, not part of the rest
        unsure = {item.id for item in changes.draft.items if item.id in named and not item.had}
        people = _who_had_the_rest(changes.draft, changes.seat_all(heard), turn)
        changes.sweep(people, besides=unsure)
        changes.swept |= {item.id for item in changes.draft.items if item.id not in named}
    else:
        if max(topic["rest"], topic["whole"]) < VERY_UNLIKELY:
            who.reply.pop("everything_left", None)
        # "The coke was hers too" can get read as an answer about every dish we just asked about
        named = _named_items(base, turn) if turn.earlier else set()
        changes.add_who(who, named=named or None)
        if named:
            changes.swept |= {item.id for item in changes.draft.items if item.id not in named}

    # Someone who left took no part in what was noted before either
    before = Changes(base)
    for name in who.names("left"):
        before.leave(name)
    question = _check(changes, before.draft, turn, question, whole)
    if not question and topic["one_word_two_items"] >= VERY_LIKELY:
        was = {item.id: item.had for item in base.items}
        same = {item.id for item in changes.draft.items if item.had == was.get(item.id)}
        for items in could_be.values():
            if items <= same:
                changes.ask(f"Which one do you mean: {_list(base, items)}?")
    return question


def _note_money(changes: Changes, money: Reply, topic: dict[str, float], turn: Turn) -> None:
    before = changes.draft.model_copy(deep=True)
    for part in ("money", "paid"):
        if topic[part] < UNLIKELY:
            money.reply.pop(part, None)
    changes.add_money(money)
    confirm(changes.draft, before, turn)
    missed = topic["paid"] >= VERY_LIKELY and changes.draft.paid == before.paid
    # "The coke was 2, and it was 120 total" is the price of the coke
    if missed and topic["bill"] < LIKELY and (paid := amount_paid(turn)):
        changes.add_money(Reply({"paid": paid}))


_MAYBE_UNCLEAR = "A word they used may fit more than one item. If so, ask which one they mean."
_FITS = '"{}" fits these: {}. If you ask, name all of them.'
_ASK_IN = "Ask it in {}."
_REST = (
    "If they gave people everything else on the bill, that's everything_left, with no had for those items. "
    "Don't ask which items are left."
)
_ASKING = "You're asking them this, so leave what it's about out of had, and repeat it as question: {}"


def _without_ids(question: str, draft: Draft) -> str:
    """It sometimes writes the ids it was given: "the Lime Soda (i6)", or just "i6"."""
    names = {item.id: item.name for item in draft.items}
    question = re.sub(r"\s*\([ix]\d+\)", "", question)
    return re.sub(r"\bi\d+\b", lambda found: names.get(found[0], found[0]), question)


def _route(draft: Draft, turn: Turn) -> tuple[dict[str, float], str | None]:
    """What it's about, and the language when that's clear. A single name or "haan" isn't."""
    state = {
        "bill": [item.name for item in draft.items],
        "people": [person.name for person in draft.people],
    } | turn.state()
    question = "Which language is speaker_said in? Ignore names of people and dishes."
    topic, language = decide(state, _TOPICS, (question, LANGUAGES))
    return topic, language[0] if language and language[1] >= 0.6 else None


def _extract(job: Job, draft: Draft, turn: Turn, hint: str = "") -> Reply:
    # An entry is about 40 tokens, so this leaves room for more than one on every line
    limit = 800 + 60 * len(draft.items)
    return Reply(ask_json(conversation(job, draft, turn, hint), max_tokens=limit))


# --- Checking who had what


def _named_items(draft: Draft, turn: Turn) -> set[str]:
    """For when 105B tends to go through other items as well, like "the rest was mine"."""
    state = {
        "bill": [f"{item.name}, quantity {item.quantity}" for item in draft.items],
    } | replace(turn, earlier="").state()
    chance, _ = decide(state, {item.id: _IS_NAMED.format(item.name) for item in draft.items})
    said = _words(turn.said)
    return {item.id for item in draft.items if chance[item.id] > VERY_UNLIKELY or _words(item.name) & said}


_IS_NAMED = "Does the speaker name the {}, in any language or by a shorter name?"


def _said_in_full(draft: Draft, said: str) -> list[str]:
    """Hints for names used just as they're printed, like "masala dosa" next to "Ghee Podi Masala Dosa"."""

    def plain(text: str) -> str:
        return " " + " ".join(re.findall(r"\w+", text.casefold())) + " "

    names = {item.id: plain(item.name) for item in draft.items}
    heard = {item: name for item, name in names.items() if name.strip() and name in plain(said)}
    return [
        f'They said "{name.strip()}" in full, and that is {item}.'
        for item, name in heard.items()
        if [*names.values()].count(name) == 1
        and not any(name != longer and name in longer for longer in heard.values())
    ]


def _fits_several(draft: Draft, said: str) -> dict[str, set[str]]:
    """Words they used that are in the names of two to five items: "coffee" on a bill with a few."""
    fits = {word: {item.id for item in draft.items if word in _words(item.name)} for word in _words(said)}
    return {word: items for word, items in fits.items() if 2 <= len(items) <= 5}


def _words(text: str) -> set[str]:
    return {word for word in re.findall(r"\w+", text.casefold()) if len(word) > 2}


def _who_had_the_rest(draft: Draft, heard: list[str], turn: Turn) -> list[str]:
    """Scores each group it could be, and takes the likeliest. `heard` is 105B's answer."""
    groups = _groups([person.id for person in draft.people], heard)
    names = {person.id: _named(person) for person in draft.people}
    state = {
        "bill": [item.name for item in draft.items],
        "people": ["Me (the speaker)" if person.id == ME else person.name for person in draft.people],
    } | turn.state()
    question = "Going by what the speaker said, is this who had everything else on the bill: {}?"
    chance, _ = decide(
        state,
        {
            str(n): question.format(" and ".join(names[who] for who in group))
            for n, group in enumerate(groups)
        },
    )
    # "All of us" and "the other three" can score the same, so near the top 105B's answer counts
    likeliest = max(
        range(len(groups)), key=lambda n: chance[str(n)] + (0.1 if set(groups[n]) == set(heard) else 0)
    )
    return list(groups[likeliest]) if chance[str(likeliest)] >= LIKELY else []


def _groups(people: list[str], heard: list[str]) -> list[tuple[str, ...]]:
    """Every group for up to five people. For more, the ones people tend to say."""
    if len(people) <= 5:
        return [group for size in range(1, len(people) + 1) for group in combinations(people, size)]
    all_but_one = [tuple(other for other in people if other != who) for who in people]
    groups = [*((who,) for who in people), *all_but_one, tuple(people), tuple(heard)]
    return [group for group in dict.fromkeys(groups) if group]


def _named(person: Person) -> str:
    return "the speaker" if person.id == ME else person.name


def _check(changes: Changes, before: Draft, turn: Turn, question: str, whole: bool) -> str:
    """Puts right what 105B and Prism disagree on. Returns the question to ask, if there is one.

    `whole` is for "split it all equally", which is about every dish without mentioning any.
    """
    doubts = _judge(changes, before, turn)
    if not whole:
        _put_back(changes.draft, before, doubts.not_mentioned)
    was = {item.id: item.had for item in before.items}
    first = {item.id: item.had for item in changes.draft.items}
    # Shares that look wrong are most often even ones, between everyone Prism thinks had some
    noted = {i for i in doubts.items if first[i] != was.get(i, {})}
    if noted:
        for item in changes.draft.items:
            if item.id in noted and doubts.had_some[item.id]:
                item.had = _evenly(item, doubts.had_some[item.id])
        doubts.items -= noted - _judge(changes, before, turn, only=noted).items
        for item in changes.draft.items:
            if item.id in doubts.items:
                item.had = first[item.id]
    if not doubts.items or question:
        # With a question open, an item left out is what we're asking about
        return question

    _put_back(changes.draft, before, doubts.items)
    hint = f"Listen again for these: {_list(before, doubts.items)}."
    if doubts.miscounted:
        hint += (
            f" They didn't share these equally: {_list(before, doubts.miscounted)}. "
            "Write a had entry for each number they said, with the people it was said about."
        )
    again = _extract(WHO, changes.draft, turn, hint)
    changes.add_who(again, only=doubts.items)

    doubts = _judge(changes, before, turn, only=doubts.items)
    # Two separate readings that agree outweigh the judge, except on numbers, where it's rarely wrong
    still = {
        item.id
        for item in changes.draft.items
        if item.id in doubts.miscounted or (item.id in doubts.items and item.had != first[item.id])
    }
    _put_back(changes.draft, before, still)
    for item in changes.draft.items:
        if item.id in still:
            what = "it" if item.quantity == 1 else "how many"
            changes.ask(f"I'm not sure about the {item.name}. Who had {what}?")
    return again.text("question")


def _list(draft: Draft, items: set[str]) -> str:
    return ", ".join(item.name for item in draft.items if item.id in items)


@dataclass
class Doubts:
    items: set[str] = field(default_factory=set)
    not_mentioned: set[str] = field(default_factory=set)
    miscounted: set[str] = field(default_factory=set)
    """Those in `items` whose numbers don't match what was said."""
    had_some: dict[str, list[str]] = field(default_factory=dict)
    """For those in `items`, everyone Prism thinks had some."""


def _judge(changes: Changes, before: Draft, turn: Turn, only: set[str] | None = None) -> Doubts:
    draft = changes.draft
    items = [
        item for item in draft.items if item.id not in changes.swept and (only is None or item.id in only)
    ]
    if not items:
        return Doubts()
    was = {item.id: item.had for item in before.items}
    state = {
        "bill": [f"{item.name}, quantity {item.quantity}" for item in draft.items],
        "people": ["Me (the speaker)" if person.id == ME else person.name for person in draft.people],
        "noted_before": {item.name: _counts(before, item.had) for item in before.items if item.had}
        or "nothing",
    } | turn.state()
    questions = {}
    for item in items:
        questions[item.id] = f"Does speaker_said tell us who had the {item.name}, or change it?"
        for person in draft.people:
            questions[f"{item.id} {person.id}"] = (
                f"After what the speaker said, did {_named(person)} have some of the {item.name}?"
            )
        if item.had == was.get(item.id, {}) and not _words(item.name) & _words(turn.said):
            questions[f"{item.id} named"] = _IS_NAMED.format(item.name)
        questions |= _about_shares(draft, item, was.get(item.id, {}))
    chance, _ = decide(state, questions)
    return find_doubts(draft, before, chance)


def _about_shares(draft: Draft, item: Item, had_before: dict[str, Fraction]) -> dict[str, str]:
    if not item.had or item.had == had_before:
        return {}
    question = "{}, is this how the " + f"{item.quantity} {item.name} were divided: " + "{}?"
    shares = _counts(draft, item.had)
    if item.quantity > 1 or not had_before:
        return {f"{item.id} count": question.format("Going by what the speaker said", shares)}
    evenly = _evenly(item, [*item.had])
    if item.had == evenly:
        return {}
    # They joined or left a plate that was shared already, and nobody says a number for that.
    # Prism is unsure of any answer then, but it does like the right one better.
    source = "Going by noted_before and what the speaker added"
    return {
        f"{item.id} uneven": question.format(source, shares),
        f"{item.id} even": question.format(source, _counts(draft, evenly)),
    }


def _evenly(item: Item, people: list[str]) -> dict[str, Fraction]:
    return {who: Fraction(item.quantity, len(people)) for who in people}


def _counts(draft: Draft, had: dict[str, Fraction]) -> str:
    """ "the speaker 2, Rahul 1 1/2" """
    parts = []
    for person in draft.people:
        if units := had.get(person.id):
            whole, part = divmod(units, 1)
            parts.append(
                " ".join([_named(person), *([str(whole)] if whole else []), *([str(part)] if part else [])])
            )
    return ", ".join(parts)


def find_doubts(draft: Draft, before: Draft, chance: dict[str, float]) -> Doubts:
    """Items where the split and Prism disagree. `chance` has "i1" for an item that was mentioned,
    "i1 named" for one that was mentioned by name, "i1 p2" for a person who had it, and what
    `_about_shares` asked."""
    was = {item.id: item.had for item in before.items}
    doubts = Doubts()
    for item in draft.items:
        if item.id not in chance:
            continue
        had_before = was.get(item.id, {})
        # Without its name, "they had one each" can sound like it's about any dish
        named = chance.get(f"{item.id} named", 1) > VERY_UNLIKELY
        if item.had != had_before and chance[item.id] < VERY_UNLIKELY:
            doubts.not_mentioned.add(item.id)
            continue
        count = chance.get(f"{item.id} count", 1)
        if count < 0.3:
            doubts.miscounted.add(item.id)
        prefers_even = chance.get(f"{item.id} even", 0) > chance.get(f"{item.id} uneven", 1)
        if count < 0.3 or prefers_even or (item.had != had_before and sum(item.had.values()) > item.quantity):
            doubts.items.add(item.id)
        for person in draft.people:
            likely = chance[f"{item.id} {person.id}"]
            more = item.had.get(person.id, 0) > had_before.get(person.id, 0)
            invented = more and likely < VERY_UNLIKELY
            missed = (
                named and person.id not in item.had and chance[item.id] >= LIKELY and likely > VERY_LIKELY
            )
            if invented or missed:
                doubts.items.add(item.id)
        if item.id in doubts.items:
            likely_ones = [who.id for who in draft.people if chance[f"{item.id} {who.id}"] >= LIKELY]
            doubts.had_some[item.id] = likely_ones
    return doubts


def _put_back(draft: Draft, before: Draft, items: set[str]) -> None:
    was = {item.id: item.had for item in before.items}
    here = {person.id for person in draft.people}
    for item in draft.items:
        if item.id in items:
            item.had = {who: units for who, units in was.get(item.id, {}).items() if who in here}
