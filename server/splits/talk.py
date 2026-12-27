"""A split's conversation: what was said, what that changed, and what to say back.

Talking and typing are the same thing here, because spoken words arrive as text too.
"""

import copy
import threading
import uuid
from collections import OrderedDict
from collections.abc import Callable, Sequence
from concurrent.futures import Future
from dataclasses import dataclass
from datetime import date
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from server.days import in_india
from server.ledger import people, saving
from server.ledger.book import GroupView, around
from server.models import Friend, Group, Split, User
from server.sarvam.decide import decide_several
from server.splits import replies
from server.splits.changes import Changes
from server.splits.confirm import answer_to_offer
from server.splits.draft import ME, Draft
from server.splits.prompts import Turn
from server.splits.sums import Sums, work_out
from server.splits.telling import tell
from server.splits.understand import Understood, understand

MOST_UNDO = 20
CHANGED = "This split changed somewhere else. Here's the latest."

Stage = Literal["reading", "check", "split"]


class Same(BaseModel):
    """Someone new whose name sounds like a friend's, while we ask whether that's who they mean."""

    person: str
    friends: list[uuid.UUID]


class Talk(BaseModel):
    """The last thing said about the split."""

    heard: str = ""
    reply: str = ""
    language: str = "en-IN"
    topic: replies.Topic | None = None
    changed: list[str] = []
    """Ids of the items, people and extras that the reply is about."""
    asked_about_paying: bool = False
    asked_who_paid: bool = False
    asked_too_much: list[str] = []
    """Money off that was more than someone's share, and that we've asked about."""
    same: Same | None = None
    asked_who_is: list[str] = []
    """New names we've asked about, because that's only asked once."""

    @property
    def asked(self) -> replies.Asked:
        return replies.Asked(self.asked_about_paying, self.asked_who_paid, self.asked_too_much)

    def has_asked(self, question: replies.Next) -> None:
        """They've heard this and answered, so what's only asked once isn't asked again."""
        self.asked_about_paying |= question.topic == "paid"
        self.asked_who_paid |= question.topic == "payer"
        if question.too_much:
            self.asked_too_much = [*self.asked_too_much, question.too_much]

    def after_an_edit(self) -> "Talk":
        """What we said last may not be true any more, but what was asked still was."""
        kept = {"language", "asked_about_paying", "asked_who_paid", "asked_too_much", "asked_who_is"}
        return Talk(**self.model_dump(include=kept))


class View(BaseModel):
    id: uuid.UUID
    version: int
    stage: Stage
    problem: str | None
    draft: Draft
    sums: Sums
    talk: Talk
    next: replies.Next
    """What we'd ask next, in English. For when the reply is out of date after a change by hand."""
    can_undo: bool
    day: date
    group: GroupView | None
    saved: Literal["no", "changed", "yes"]
    """ "changed" when it's different from what was saved, and that still counts."""
    by: str | None = None
    """The friend who added it, when it wasn't the guest. Then only that friend can change it."""
    knows: dict[str, Literal["new", "friend", "connected"]] = {}
    """How well the guest knows everyone else on it. Someone new becomes a friend when it's saved."""


def view(db: Session, split: Split) -> View:
    draft, talk = Draft.model_validate(split.draft), last_of(split)
    friends = people.friends_of(db, split.user_id)
    people.recognise(draft, friends)
    there = {friend.id: "connected" if friend.account_id else "friend" for friend in friends}
    people.show_my_face(draft, db.get(User, split.user_id))
    sums = work_out(draft)
    group = db.get(Group, draft.group) if draft.group else None
    return View(
        id=split.id,
        version=split.version,
        stage=split.stage,
        problem=split.talk.get("problem"),
        draft=draft,
        sums=sums,
        talk=talk,
        next=replies.what_next(people.as_called(draft, friends), sums, [], talk.asked),
        can_undo=bool(split.undo),
        day=draft.day or in_india(split.created_at),
        group=group and GroupView.model_validate(group, from_attributes=True),
        saved=saving.how_saved(db, split, draft),
        knows={one.id: there.get(one.friend, "new") for one in draft.people if one.id != ME},
    )


def last_of(split: Split) -> Talk:
    return Talk.model_validate(split.talk.get("last", {}))


def find(db: Session, user: User, split_id: uuid.UUID, lock: bool = False) -> Split:
    query = select(Split).where(Split.id == split_id, Split.user_id == user.id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    split = db.scalar(query)
    if not split:
        raise HTTPException(404, "There's no split here.")
    return split


def change(split: Split, before: Draft, draft: Draft, talk: Talk) -> None:
    """Puts a new draft on the split and keeps the old one for undo."""
    if draft != before:
        kept = draft.model_dump(mode="json")
        Draft.model_validate(kept)  # one that can't be read back would lock them out of the split
        split.undo = [*split.undo, split.draft][-MOST_UNDO:]
        split.draft = kept
    split.talk = {"last": talk.model_dump(mode="json")}
    split.version += 1


def step_back(split: Split, talk: Talk) -> None:
    split.draft, split.undo = split.undo[-1], split.undo[:-1]
    split.talk = {"last": talk.model_dump(mode="json")}
    split.version += 1


def keep(db: Session, user: User, split: Split, talk: Talk) -> None:
    """Puts everyone's share in the ledger. The caller has checked `not_yet`."""
    saving.save(db, user, split)
    split.talk = {"last": talk.model_dump(mode="json")}
    split.version += 1
    user.talk = user.talk | {"saved": {"kind": "split", "id": str(split.id)}}  # for "undo that" on Home


# --- One sentence


@dataclass
class _Moment:
    """The split as it was when they spoke."""

    split: uuid.UUID
    version: int
    before: Draft
    older: Draft | None
    """What undo goes back to."""
    last: Talk
    question: replies.Next
    friends: Sequence[Friend]
    can_save: bool
    """The last thing asked was whether to save it."""
    is_saved: bool
    """Just as it is now, so there's nothing to offer."""

    def understood(self, db: Session, user: User, text: str) -> Understood:
        before, turn = self.before.model_copy(deep=True), Turn(self.question.text, text, self.last.heard)
        people.recognise(before, self.friends, as_called=True)
        if before.no_bill:
            here = around(db, user)
            db.commit()
            return _once(
                (self.split, self.version, text), lambda: tell(before, turn, self.last.language, here)
            )
        return _once((self.split, self.version, text), lambda: understand(before, turn, self.last.language))


def _moment(db: Session, user: User, split: Split) -> _Moment:
    if split.stage != "split":
        raise HTTPException(409, "Check the bill first.")
    friends, last = people.friends_of(db, user.id), last_of(split)
    before = Draft.model_validate(split.draft)
    older = Draft.model_validate(split.undo[-1]) if split.undo else None
    for draft in filter(None, (before, older)):
        people.recognise(draft, friends)
    if last.reply:
        question = replies.Next(last.topic or "unclear", last.reply)
    else:  # after a change by hand, it's on the screen instead
        question = replies.what_next(people.as_called(before, friends), work_out(before), [], last.asked)
    can_save = question.topic == "done" and saving.not_yet(before) is None
    is_saved = saving.how_saved(db, split, before) == "yes"
    moment = _Moment(split.id, split.version, before, older, last, question, friends, can_save, is_saved)
    db.commit()  # gives the connection back while the models think
    return moment


def hear(db: Session, user: User, split: Split, text: str) -> None:
    """Puts what they said on the split, or saves it when they say yes to that."""
    now = _moment(db, user, split)
    last, before = now.last, now.before
    if now.can_save:
        answer = answer_to_offer(Turn(now.question.text, text))
        if answer != "more":
            said = replies.SAVED if answer == "yes" else replies.WHAT_ELSE
            spoken = replies.in_their_language(said.text, last.language)
            talk = last.model_copy(
                update={"heard": text, "reply": spoken, "topic": said.topic, "changed": []}
            )
            split = _unchanged(db, user, now)
            if answer == "yes":
                keep(db, user, split, talk)
            else:
                change(split, before, before, talk)
            db.commit()
            return

    heard = _who_they_mean(now, text) if last.same else None
    answered = heard is not None or now.question.topic in ("paid", "payer")
    heard = heard or now.understood(db, user, text)
    undoing = heard.undo and now.older is not None
    draft = now.older if undoing else heard.changes.draft
    people.recognise(draft, now.friends)
    changed = _changed(before, draft)
    update = {"heard": text, "language": heard.language, "changed": changed, "same": None}
    talk = last.model_copy(update=update)
    talk.has_asked(now.question)
    spoken_of = people.as_called(draft, now.friends)
    coming = replies.what_next(spoken_of, work_out(draft), heard.changes.problems, talk.asked)
    alike = None if heard.question or heard.undo else _two_friends_have_it(draft, now.friends, talk)
    if heard.question:
        talk.topic, talk.reply = "unclear", heard.question
    elif alike:
        name, friends = alike
        talk.topic, talk.asked_who_is = "same", [*talk.asked_who_is, name.name]
        talk.same = Same(person=name.id, friends=[friend.id for friend in friends])
        question = replies.who_is(name.name, [friend.name for friend in friends])
        talk.reply = replies.in_their_language(question, heard.language)
    else:
        text = coming.text
        if heard.undo:
            done = "That's undone." if undoing else "There's nothing to undo."
            text = f"{done} {text}"
        elif not changed and not heard.changes.problems and not answered:
            about = "anything new" if draft.no_bill else "anything about the bill"
            text = f"I didn't hear {about} in that." + ("" if now.is_saved else f" {text}")
        talk.topic, talk.reply = coming.topic, replies.in_their_language(text, heard.language)
        if coming.too_much:
            talk.asked_too_much = [*talk.asked_too_much, coming.too_much]

    split = _unchanged(db, user, now)
    if undoing:
        step_back(split, talk)
    else:
        change(split, before, draft, talk)
    db.commit()


def _unchanged(db: Session, user: User, now: _Moment) -> Split:
    """The split again, locked, as long as nothing else changed it meanwhile."""
    split = find(db, user, now.split, lock=True)
    if split.version != now.version:
        raise HTTPException(409, "The split changed while I was listening. Say that again.")
    return split


def _changed(before: Draft, after: Draft) -> list[str]:
    was = {part.id: part for part in (*before.people, *before.items, *before.extras)}
    now = [part.id for part in (*after.people, *after.items, *after.extras) if was.get(part.id) != part]
    now += ["paidgap"] if before.paid != after.paid else []
    now += ["day"] if before.day != after.day else []
    now += ["group"] if before.group != after.group else []
    return now + (["payer"] if before.paid_by != after.paid_by else [])


# --- What they've said so far


class Preview(BaseModel):
    draft: Draft
    sums: Sums
    changed: list[str]


def preview(db: Session, user: User, split: Split, text: str) -> Preview:
    """The split as it would be if they stopped here. Nothing is kept."""
    now = _moment(db, user, split)
    draft = now.before
    if not now.last.same:
        heard = now.understood(db, user, text)
        draft = now.before if heard.undo else heard.changes.draft
        people.recognise(draft, now.friends)
    changed = _changed(now.before, draft)
    draft = draft.model_copy(deep=True)  # the one that was worked out may be used again
    people.show_my_face(draft, user)
    return Preview(draft=draft, sums=work_out(draft), changed=changed)


# Sentences being worked out, or worked out just now. The last preview is of everything they said, so
# finishing shows what was already on screen, without waiting for it again.
_worked_out: OrderedDict[tuple, Future[Understood]] = OrderedDict()
_lock = threading.Lock()


def _once(sentence: tuple, work: Callable[[], Understood]) -> Understood:
    with _lock:
        found = _worked_out.get(sentence)
        first = found is None
        if first:
            found = _worked_out[sentence] = Future()
            while len(_worked_out) > 200:
                _worked_out.popitem(last=False)
    if first:
        try:
            found.set_result(work())
        except BaseException as error:
            with _lock:
                _worked_out.pop(sentence, None)
            found.set_exception(error)
    return copy.deepcopy(found.result())  # because whoever gets it may change it


# --- Is that someone we know?


def _two_friends_have_it(draft: Draft, friends: Sequence[Friend], talk: Talk):
    """The first new name that several friends share, with those friends. A name that's only close to a
    friend's isn't asked about: it stays as it was said, and the app shows a hint."""
    seated = {person.friend for person in draft.people}
    for person in draft.people:
        if person.id == ME or person.friend or person.name in talk.asked_who_is:
            continue
        same = [friend for friend in people.with_name(friends, person.name) if friend.id not in seated]
        if len(same) > 1:
            return person, same[:3]
    return None


def _who_they_mean(now: _Moment, text: str) -> Understood | None:
    """The answer to "Is Raul your friend Rahul?". None when they said something else."""
    changes, same = Changes(now.before), now.last.same
    person = next((one for one in changes.draft.people if one.id == same.person), None)
    could_be = {str(friend.id): friend for friend in now.friends if friend.id in same.friends}
    if not person or not could_be:
        return None
    options = {id_: f"Their friend {friend.name}" for id_, friend in could_be.items()}
    options |= {"new": "Someone new, not a friend from before", "other": "It can't be told from this"}
    question = (f"Who does the speaker mean by {person.name}, going by their answer?", options)
    state = Turn(now.question.text, text).state()
    _, picked = decide_several(state, {}, {"who": question})
    who, sure = picked["who"]
    if who == "other" or sure < 0.5:
        return None
    if friend := could_be.get(who):
        person.name, person.friend = friend.name, friend.id
    return Understood(changes, now.last.language, "")
