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
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field, replace
from fractions import Fraction
from itertools import combinations

from server.sarvam.chat import ask_json
from server.sarvam.decide import decide
from server.splits.changes import Changes
from server.splits.confirm import amount_paid, confirm, is_undo, who_left
from server.splits.draft import ME, Draft, Item, Person
from server.splits.hearing import Reply
from server.splits.prompts import BILL, MONEY, PAYER, WHO, Job, Turn, conversation
from server.splits.replies import LANGUAGES

_TOPICS = {
    "who": "Does speaker_said tell us who ate, drank, ordered or shared something?",
    "names": "Does speaker_said correct someone's name, or say that someone wasn't there or was there too?",
    "money": "Does speaker_said mention a discount, coupon, offer, cashback, tip or extra charge?",
    "money_asked_about": "Is speaker_said about a discount, tip, cashback or extra charge that "
    "speaker_was_asked already mentions having?",
    "paid": "Does speaker_said state the final amount that was actually paid, as a number?",
    "payer": "Does speaker_said say who paid the bill for the table, like 'maine pay kiya' or 'Rahul ne bill "
    "bhara'? It can be someone who isn't in people.",
    "besides_paying": "Apart from who paid and how much, does speaker_said say anything about who had or "
    "shared what, about dishes, or correct how a name is spelled?",
    "bill": "Does the speaker say the bill has a mistake in it, like a wrong price, a wrong count, or a dish "
    "missing or not ordered? Telling who had what is not a mistake in the bill.",
    "one_word_two_items": "Is it unclear which item on the bill the speaker means, because the word they use "
    "fits two or more of the items?",
    "rest": "Does the speaker say who had all the other items on the bill, like 'baaki sab', 'uske alawa sab "
    "kuch' or 'everything else'? What's left of just one dish doesn't count.",
    "whole": "Does the speaker say how the whole bill is shared, like 'split it all equally', 'sab kuch "
    "barabar', 'we shared everything' or 'everything was mine', without naming dishes?",
    "nobody_else": "Does speaker_said say that only certain people had a dish and nobody else did, like "
    "'sirf Tara ne' or 'only I had it'? 'Only one naan' is about how many, not about who.",
    "only_them": "Does speaker_said have a word like only, just, alone, sirf or keval in front of a person, "
    "so that nobody else had that dish?",
    "refers_back": "Does speaker_said point back to something said earlier with a word like he, she, they, "
    "usne, unhone, that, same or wahi, instead of naming it?",
    "who_is_meant": "Would someone who only hears speaker_said, and knows the people and the bill, be left "
    "wondering who or which dish a word like he, she, they, usne, unhone, that or wahi means?",
    "pieces": "Does speaker_said use a word for a piece or a slice, like piece, slice, pees or tukda?",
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
    with ThreadPoolExecutor(1) as pool:
        undo = pool.submit(is_undo, turn.said)
        topic, spoken = _route(draft, replace(turn, earlier=""))
    if undo.result():
        return Understood(changes, spoken or language, "", undo=True)
    # Only when it's needed, because Sarvam-105B gets numbers wrong with more to read. "I had two and
    # those two had one each" points back too, but only within the sentence.
    if (topic["refers_back"] + topic["who_is_meant"]) / 2 < 0.57:
        turn = replace(turn, earlier="")
    # It scores 0.88 or more with such a word, and 0.31 or less without
    turn = replace(turn, in_pieces=topic["pieces"] >= 0.6)
    # Real ones score 0.62 or more
    turn = replace(turn, only_them=(topic["nobody_else"] + topic["only_them"]) / 2 >= 0.6)
    if topic["bill"] >= UNLIKELY:
        changes.add_bill(_extract(BILL, draft, turn))
        confirm(changes.draft, draft, turn)
    base = changes.draft.model_copy(deep=True)

    with ThreadPoolExecutor(2) as pool:
        money = payer = None
        if max(topic["money"], topic["paid"]) >= LIKELY:
            money = start_money(pool, base, turn)
        # It scores 0.8 or more when they do, and 0.11 or less when they don't
        if topic["payer"] >= LIKELY:
            payer = pool.submit(_extract, PAYER, base, turn)
        # "Rahul" after "Who paid?" also sounds like he had something, or like a new name for someone
        # It scores 0.29 or more when they also say who shared, and 0.04 or less when they don't
        only_paying = payer and topic["besides_paying"] < 0.15
        question = ""
        # "Split it all equally" doesn't sound like eating. But with money it can be about the tip
        about_who = ("who", "names", "rest") if money else ("who", "names", "rest", "whole")
        if not only_paying and max(topic[about] for about in about_who) >= LIKELY:
            question = _note_who(changes, base, topic, turn, spoken or language)
            question = _without_ids(question, base)
        if money:
            note_money(changes, money.result(), topic, turn)
        if payer:
            changes.add_payer(payer.result())
    return Understood(changes, spoken or language, question)


def _note_who(changes: Changes, base: Draft, topic: dict[str, float], turn: Turn, language: str) -> str:
    """Returns a question for the speaker, if there is one."""
    unclear = topic["one_word_two_items"] >= 0.3 or topic["waiter_would_ask"] >= 0.85
    rest, whole = topic["rest"] >= 0.7, topic["whole"] >= LIKELY
    ask_in = _ASK_IN.format(LANGUAGES[language])
    could_be = _fits_several(base, turn.said) if unclear else {}
    hints = [_REST] * rest + [_WHOLE] * whole + [_ONLY] * turn.only_them
    if unclear:
        fits = [_FITS.format(word, _list(base, items)) for word, items in could_be.items()]
        hints += [_MAYBE_UNCLEAR, *fits, ask_in, *_said_in_full(base, turn.said)]
    who = _hear_who(base, turn, " ".join(hints))
    question = who.text("question")
    if unclear and question:
        # It tends to ask and guess at once, so have it drop the guess
        who = _hear_who(base, turn, _ASKING.format(question))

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

    if whole and _is_all_shared(changes.draft):
        # Prism heard the whole bill, and 105B gave every dish to the same people. Asked about one dish at
        # a time, Prism would say that nobody mentioned it
        changes.swept |= {item.id for item in changes.draft.items}

    # Someone who left took no part in what was noted before either
    before = Changes(base)
    for name in who.names("left"):
        before.leave(name)
    question = _check(changes, before.draft, turn, who, question, whole, rest)
    if not question and topic["one_word_two_items"] >= VERY_LIKELY:
        was = _splits(base)
        same = {item_id for item_id, had in _splits(changes.draft).items() if had == was.get(item_id)}
        for items in could_be.values():
            if items <= same:
                changes.ask(f"Which one do you mean: {_list(base, items)}?")
    return question


def start_money(pool: ThreadPoolExecutor, draft: Draft, turn: Turn) -> Future[Reply]:
    return pool.submit(_extract, MONEY, draft, turn)


def note_money(changes: Changes, money: Reply, topic: dict[str, float], turn: Turn) -> None:
    before = changes.draft.model_copy(deep=True)
    for part in ("money", "paid"):
        if topic[part] < UNLIKELY:
            money.reply.pop(part, None)
    changes.add_money(money)
    confirm(changes.draft, before, turn)
    missed = topic["paid"] >= VERY_LIKELY and changes.draft.paid == before.paid
    # "The coke was 2, and it was 120 total" is the price of the coke
    if missed and topic["bill"] < LIKELY and (paid := amount_paid(turn, changes.draft)):
        changes.add_money(Reply({"paid": paid}))


_MAYBE_UNCLEAR = "A word they used may fit more than one item. If so, ask which one they mean."
_FITS = '"{}" fits these: {}. If you ask, name all of them.'
_ASK_IN = "Ask it in {}."
_REST = (
    "If they gave people everything else on the bill, that's everything_left, with no had for those items. "
    "Don't ask which items are left."
)
_WHOLE = "They're telling you how the whole bill is shared, so write had for every item on it."
_ONLY = 'When only some people had a dish, that\'s had with just them and units "all", and no not_had for it.'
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
    # "It was for both of us" doesn't mention the discount it's about
    topic["money"] = max(topic["money"], topic["money_asked_about"])
    return topic, language[0] if language and language[1] >= 0.6 else None


def _extract(job: Job, draft: Draft, turn: Turn, hint: str = "") -> Reply:
    # An entry is about 40 tokens, so this leaves room for more than one on every line
    limit = 800 + 60 * len(draft.items)
    return Reply(ask_json(conversation(job, draft, turn, hint), max_tokens=limit))


def _hear_who(draft: Draft, turn: Turn, hint: str) -> Reply:
    """Who had what, with every number under what it counts.

    105B tends to leave out the word "piece". Two pieces of naan are two of the naan on the bill, but
    two pieces of momos aren't two plates.
    """
    reply = _extract(WHO, draft, turn, hint)
    items = {item.id: item for item in draft.items}
    numbered = []
    for had in reply.dicts("had"):
        flagged = had.get("pieces") is True  # with the number under units
        if isinstance(had.get("pieces"), bool):
            del had["pieces"]
        units = str(had.get("units"))
        if (flagged or turn.in_pieces) and units.isdecimal() and not had.get("pieces"):
            had["pieces"] = had.pop("units")
        item = items.get(had.get("item"))
        # On a single plate, only a one could be all of it
        if had.get("pieces") and item and not item.pieces and (item.quantity > 1 or units == "1"):
            numbered.append(had)
    singles = _come_singly({had["item"]: items[had["item"]].name for had in numbered}) if numbered else ()
    for had in numbered:
        if had["item"] in singles:
            had["units"] = had.pop("pieces")
            had.pop("share", None)
    return reply


def _come_singly(names: dict[str, str]) -> set[str]:
    """Which of these dishes aren't a plate of several pieces, or cut into slices.

    Plates scored 0.29 or more on the first question or 0.89 on the second. Naan, roti, coke and the
    like stay below that, apart from a brownie, and then we only ask one question too many.
    """
    chance, _ = decide(
        {"bill": [*names.values()]},
        {f"{item_id} plate": _IS_A_PLATE.format(name) for item_id, name in names.items()}
        | {f"{item_id} slices": _IS_SLICED.format(name) for item_id, name in names.items()},
    )
    return {
        item_id
        for item_id in names
        if chance[f"{item_id} plate"] < 0.3 and chance[f"{item_id} slices"] < 0.85
    }


_IS_A_PLATE = "Is one {} on a restaurant bill a plate that comes with several pieces?"
_IS_SLICED = "Is one {} normally cut into slices that several people can share?"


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


def _check(
    changes: Changes, before: Draft, turn: Turn, who: Reply, question: str, whole: bool, rest: bool
) -> str:
    """Puts right what 105B and Prism disagree on. Returns the question to ask, if there is one.

    `who` is what 105B wrote. `whole` is for "split it all equally", which is about every dish without
    mentioning any, and `rest` for "the rest was mine".
    """
    was = _splits(before)
    changed = {item_id for item_id, had in _splits(changes.draft).items() if had != was[item_id]}
    other = _swap_each(changes, before, who, changed - changes.swept, rest)
    doubts = _judge(changes, before, turn, whole, other=other)
    _put_back(changes.draft, before, doubts.not_mentioned)
    changes.forget(doubts.not_mentioned)
    if doubts.each_or_between:
        changes.ask_each(who, other, doubts.each_or_between)
    uneven = doubts.miscounted
    heard, first = _splits(changes.draft), changes.draft.model_copy(deep=True)
    rejected = [(item_id, heard[item_id]) for item_id in doubts.miscounted]
    # Shares that look wrong are most often even ones, between everyone Prism thinks had some
    # But not when we're already asking how many they had
    tried, uncertain = {}, doubts.items - changes.in_question()
    for item in changes.draft.items:
        is_open = heard[item.id] != was[item.id] or turn.only_them
        if item.id in uncertain and is_open and doubts.had_some[item.id]:
            item.had, item.pieces = _evenly(item, doubts.had_some[item.id]), {}
            if item.split != heard[item.id]:
                tried[item.id] = item.split
    if tried:
        evenly = _judge(changes, before, turn, whole, only={*tried})
        rejected += [(item_id, tried[item_id]) for item_id in evenly.miscounted]
        evened = {*tried} - evenly.items
        changes.forget(evened)
        doubts.items -= evened
        _put_back(changes.draft, first, doubts.items)
        uneven = (uneven | evenly.miscounted) & doubts.items
    if not doubts.items or question:
        # With a question open, an item left out is what we're asking about
        return question

    _put_back(changes.draft, before, doubts.items)
    hint = f"Listen again for these: {_list(before, doubts.items)}."
    if uneven:
        hint += (
            f" They didn't share these equally: {_list(before, uneven)}. "
            "Write a had entry for each number they said, with the people it was said about."
        )
    again = _hear_who(changes.draft, turn, hint)
    changes.add_who(again, only=doubts.items)

    other = _swap_each(changes, before, again, doubts.items, rest=False)
    doubts = _judge(changes, before, turn, whole, only=doubts.items, other=other)
    # Two separate readings that agree outweigh the judge, except on numbers, where it's rarely wrong
    still = {
        item.id
        for item in changes.draft.items
        if item.id in doubts.miscounted
        or (item.id in doubts.items and item.had != heard[item.id][0])
        or (item.id, item.split) in rejected
    }
    if unclear := doubts.each_or_between - still:
        changes.ask_each(again, other, unclear)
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
    each_or_between: set[str] = field(default_factory=set)
    """Where "one each" and "one between them" fit what was said about as well."""
    had_some: dict[str, list[str]] = field(default_factory=dict)
    """For those in `items`, everyone Prism thinks had some."""


def _judge(
    changes: Changes,
    before: Draft,
    turn: Turn,
    whole: bool,
    only: set[str] | None = None,
    other: Draft | None = None,
) -> Doubts:
    """`only` is for items that were in doubt and have been changed since. `other` is from `_swap_each`:
    105B mixes up "one each" and "one between them", so the other one goes in when only that one fits."""
    draft = changes.draft
    items = [
        item for item in draft.items if item.id not in changes.swept and (only is None or item.id in only)
    ]
    if not items:
        return Doubts()
    was = {item.id: item for item in before.items}
    swapped = {item.id: item for item in other.items} if other else {}
    state = {
        "bill": [f"{item.name}, quantity {item.quantity}" for item in draft.items],
        "people": ["Me (the speaker)" if person.id == ME else person.name for person in draft.people],
        "noted_before": {item.name: _counts(before, item) for item in before.items if item.as_said()}
        or "nothing",
    } | turn.state()
    questions = {}
    for item in items:
        questions[item.id] = f"Does speaker_said tell us who had the {item.name}, or change it?"
        for person in draft.people:
            questions[f"{item.id} {person.id}"] = (
                f"After what the speaker said, did {_named(person)} have some of the {item.name}?"
            )
        same = item.had == was[item.id].had
        if (same or only is None) and not _words(item.name) & _words(turn.said):
            questions[f"{item.id} named"] = _IS_NAMED.format(item.name)
        # One that was in doubt is asked about again even when it's back to how it was
        if only is not None or item.split != was[item.id].split:
            questions |= _about_shares(draft, item, was[item.id])
            if item.id in swapped and splits_differ(item, swapped[item.id]):
                about = _about_shares(draft, swapped[item.id], was[item.id])
                questions |= {key.replace("count", "swapped"): about[key] for key in about if "count" in key}
    chance, _ = decide(state, questions)
    for key in [key for key in chance if key.endswith(" shared")]:
        # Two ways of saying the same thing, so agreeing with either is enough
        same = key.removesuffix(" shared")
        chance[same] = max(chance[same], chance.pop(key))
    better = {i for i in swapped if chance.get(f"{i} count", 1) < 0.3 <= chance.get(f"{i} swapped", 0)}
    if other and better:
        _put_back(draft, other, better)
        changes.forget(better)
        chance |= {f"{item_id} count": chance.pop(f"{item_id} swapped") for item_id in better}
    alone = _who_alone(draft, items, chance) if turn.only_them else {}
    doubts = find_doubts(draft, before, chance, whole)
    doubts.items |= alone.keys()
    doubts.had_some |= alone
    return doubts


def _who_alone(draft: Draft, items: list[Item], chance: dict[str, float]) -> dict[str, list[str]]:
    """For "only Tara had it", 105B often leaves the others on it, and Prism knows better who had some.
    This gives who that is, for each dish where it went wrong."""
    wrong = {}
    for item in items:
        likely = _likely(chance, item, draft)
        if item.had == _evenly(item, likely):
            # They had all of it, which Prism doubts when more people were noted before
            chance.pop(f"{item.id} count", None)
        elif item.had.keys() != {*likely} and _is_about(chance, item):
            wrong[item.id] = likely
    return wrong


def _is_about(chance: dict[str, float], item: Item) -> bool:
    return min(chance[item.id], chance.get(f"{item.id} named", 1)) >= LIKELY


def _about_shares(draft: Draft, item: Item, old: Item) -> dict[str, str]:
    if not item.as_said():
        return {}
    noted = old.as_said()
    if item.had == old.had and item.pieces != old.pieces:
        # Nothing to work out from these pieces yet, so they're all there is to check
        item = item.model_copy(update={"had": {}})
    source = "noted_before and what the speaker added" if noted else "what the speaker said"
    question = f"Going by {source}, is this how the {item.quantity} {item.name} were divided: " + "{}?"
    questions = {f"{item.id} count": question.format(_counts(draft, item) + _left_over(item))}
    together = _counts(draft, item, together=True)
    if together != _counts(draft, item):
        questions[f"{item.id} count shared"] = question.format(together + _left_over(item))
    if item.quantity == 1 and noted and not old.pieces:
        # They may have joined or left a plate that was shared already, and nobody says a number for that.
        # Prism is unsure of any answer then, but it does like the right one better.
        questions[f"{item.id} number"] = (
            f"Is there a number, a fraction or a percentage in speaker_said for how much of the {item.name} "
            "someone had?"
        )
        evenly = item.model_copy(update={"had": _evenly(item, [*item.had]), "pieces": {}})
        if evenly != item:
            questions[f"{item.id} even"] = question.format(_counts(draft, evenly))
        elif old.had.keys() < item.had.keys():
            # "I had one too" is half each here, which doesn't sound like one. This scored 0.89 or more for
            # joining, and 0.06 or less for "no, that was mine" and "I had a quarter".
            had_it, joined = (
                " and ".join(_named(who) for who in draft.people if who.id in ids)
                for ids in (old.had, item.had.keys() - old.had.keys())
            )
            questions[f"{item.id} count shared"] = (
                f"Does speaker_said have a word like too, also, as well or bhi, so that {joined} had the "
                f"{item.name} along with {had_it}, with no fraction or percentage?"
            )
    return questions


def _is_all_shared(draft: Draft) -> bool:
    """Whether the same people shared every dish equally."""
    people = [*draft.items[0].had] if draft.items else []
    return bool(people) and all(item.had == _evenly(item, people) and not item.pieces for item in draft.items)


def _evenly(item: Item, people: list[str]) -> dict[str, Fraction]:
    return {who: Fraction(item.quantity, len(people)) for who in people}


def _counts(draft: Draft, item: Item, together: bool = False) -> str:
    """ "the speaker 1 1/2, Rahul 1/2 of one", or "the speaker 2 pieces" if that's what they counted.

    With `together`, sharing some of them is "the speaker and Rahul shared 1 equally". When that's how
    it was said, Prism won't work out what it comes to for each.
    """
    said = item.as_said()
    parts = []
    for person in draft.people:
        if person.id in item.pieces:
            parts.append(f"{_named(person)} {said[person.id]}")
        elif units := item.had.get(person.id):
            same = [one for one in draft.people if item.had.get(one.id) == units]
            total = units * len(same)
            if together and units % 1 and not total % 1 and total < item.quantity:
                if person == same[0]:
                    parts.append(f"{' and '.join(map(_named, same))} shared {total} equally")
                continue
            of_one = " of one" if units < 1 < item.quantity else ""
            parts.append(f"{_named(person)} {_mixed(units)}{of_one}")
    return ", ".join(parts)


def _left_over(item: Item) -> str:
    """Tells "we shared one naan" from "we shared the naan"."""
    left = item.quantity - sum(item.had.values(), Fraction(0))
    if item.pieces or (left <= 0 and item.quantity == 1):
        return ""
    return f", {_mixed(left) if left > 0 else 'none'} left over"


def _mixed(units: Fraction) -> str:
    whole, part = divmod(units, 1)
    return " ".join(str(number) for number in (whole, part) if number)


def find_doubts(draft: Draft, before: Draft, chance: dict[str, float], whole: bool = False) -> Doubts:
    """Items where the split and Prism disagree. `chance` has "i1" for an item that was mentioned,
    "i1 named" for one that was mentioned by name, "i1 p2" for a person who had it, and what
    `_about_shares` asked. With `whole`, items can change without being mentioned."""
    was = {item.id: item for item in before.items}
    doubts = Doubts()
    # Without its name, "they had one each" can sound like it's about any dish
    asked = [item.id for item in draft.items if item.id in chance]
    named = {item_id for item_id in asked if chance.get(f"{item_id} named", 1) > VERY_UNLIKELY}
    for item in draft.items:
        if item.id not in chance:
            continue
        old = was[item.id]
        changed = item.split != old.split
        not_named = named and item.id not in named  # and they did name others
        if changed and not whole and (chance[item.id] < VERY_UNLIKELY or not_named):
            doubts.not_mentioned.add(item.id)
            continue
        count = chance.get(f"{item.id} count", 1)
        if chance.get(f"{item.id} number", 1) >= LIKELY and count < 0.3:
            doubts.miscounted.add(item.id)
        prefers_even = (
            chance.get(f"{item.id} number", 1) < LIKELY and chance.get(f"{item.id} even", 0) > count
        )
        too_many = changed and sum(item.had.values()) > item.quantity
        if item.id in doubts.miscounted or prefers_even or too_many:
            doubts.items.add(item.id)
        for person in draft.people:
            likely = chance[f"{item.id} {person.id}"]
            more = item.had.get(person.id, 0) > old.had.get(person.id, 0) or (
                item.pieces.get(person.id, 0) > old.pieces.get(person.id, 0)
            )
            invented = more and likely < VERY_UNLIKELY
            has_some = person.id in item.had or person.id in item.pieces
            missed = item.id in named and not has_some and chance[item.id] >= LIKELY and likely > VERY_LIKELY
            if invented or missed:
                doubts.items.add(item.id)
        if item.id in doubts.items:
            doubts.had_some[item.id] = _likely(chance, item, draft)
        elif f"{item.id} swapped" in chance and chance[f"{item.id} swapped"] >= count - 0.1:
            doubts.each_or_between.add(item.id)
    return doubts


def _likely(chance: dict[str, float], item: Item, draft: Draft) -> list[str]:
    """Everyone Prism thinks had some of it."""
    return [person.id for person in draft.people if chance[f"{item.id} {person.id}"] >= LIKELY]


def _swap_each(changes: Changes, before: Draft, reply: Reply, items: set[str], rest: bool) -> Draft:
    """The same split, but with "one each" read as "one between them" and the other way round.

    An item stays as it is where that would only raise a question.
    """
    other = Changes(changes.draft)
    _put_back(other.draft, before, items)
    other.add_who(reply, only=items, keep_others=rest, swap_each=True)
    _put_back(other.draft, changes.draft, other.in_question())
    return other.draft


def splits_differ(one: Item, other: Item) -> bool:
    """Without pieces on both, it's only what each had that counts. One plate each, or one between two,
    is half a plate either way."""
    return one.had != other.had or bool(one.pieces and other.pieces and one.pieces != other.pieces)


def _splits(draft: Draft) -> dict[str, tuple[dict, dict]]:
    return {item.id: item.split for item in draft.items}


def _put_back(draft: Draft, before: Draft, items: set[str]) -> None:
    was = {item.id: item for item in before.items}
    here = {person.id for person in draft.people}
    for item in draft.items:
        if item.id in items:
            old = was[item.id]
            item.had = {who: units for who, units in old.had.items() if who in here}
            item.pieces = {who: count for who, count in old.pieces.items() if who in here}
