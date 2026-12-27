"""Home's conversation. The mic there takes anything: money that was spent, a question, someone paying
back, or a new group.

An expense goes on as a split, which has its own conversation. A payback or a new group waits here until
the person says yes, because nothing is saved before that. A saved one can be undone by saying so.
"""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Response, WebSocket
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from server.db import Db, engine
from server.guests import COOKIE, CurrentUser, find_user
from server.ledger import people
from server.ledger.answers import Answer, about_everyone, about_friend, about_group, spent
from server.ledger.book import Book, FriendView, GroupView, around
from server.ledger.groups import GroupEdit, make_group, next_cover, remove
from server.ledger.hearing import (
    Asked,
    NewGroup,
    Payback,
    hear_group,
    hear_payback,
    understand_question,
    what_is_it,
)
from server.ledger.paybacks import owed_between, parts, pay, take_back
from server.ledger.saving import undo_save
from server.listening import aloud, listen
from server.models import Group, Split, User
from server.splits import talk as splits
from server.splits.confirm import answer_to_offer
from server.splits.draft import ME, Draft
from server.splits.prompts import Turn
from server.splits.replies import in_their_language, listed, rupees
from server.splits.routes import Said

router = APIRouter(prefix="/api/home")


class PaybackWaiting(BaseModel):
    kind: Literal["payback"] = "payback"
    by: str | None = None
    to: str | None = None
    amount: int | None = None
    everything: bool = False
    group: str | None = None


class GroupWaiting(BaseModel):
    kind: Literal["group"] = "group"
    name: str = ""
    people: list[str] = []


class RemindWaiting(BaseModel):
    kind: Literal["remind"] = "remind"
    friend: str
    group: str | None = None


class UnclearWaiting(BaseModel):
    """What they said before we asked what it was."""

    kind: Literal["unclear"] = "unclear"


Waiting = Annotated[
    PaybackWaiting | GroupWaiting | RemindWaiting | UnclearWaiting, Field(discriminator="kind")
]


class Saved(BaseModel):
    kind: Literal["payment", "group", "split"]
    id: uuid.UUID


class HomeTalk(BaseModel):
    """Kept on the guest between one sentence and the next."""

    heard: str = ""
    reply: str = ""
    language: str = "en-IN"
    waiting: Waiting | None = None
    saved: Saved | None = None
    """The last thing saved from Home, for "undo that"."""


# --- What the app gets back


class PaybackCard(BaseModel):
    by: FriendView | None
    to: FriendView | None
    """No friend is the guest."""
    amount: int
    left: int
    """What's still owed between the two after this. Below zero when it turns round."""
    group: GroupView | None


class NewPerson(BaseModel):
    name: str
    friend: FriendView | None
    colour: int


class GroupCard(BaseModel):
    name: str
    cover: Literal["red", "blue", "green"]
    people: list[NewPerson]


class Remind(BaseModel):
    friend: uuid.UUID
    group: uuid.UUID | None


class HomeReply(BaseModel):
    kind: Literal["split", "answer", "payback", "group", "remind", "saved", "undone", "dropped", "unclear"]
    heard: str = ""
    reply: str
    asks: bool = False
    """It ends in a question, so the microphone opens again."""
    split: splits.View | None = None
    """An expense, to go on with as a split."""
    answer: Answer | None = None
    payback: PaybackCard | None = None
    group: GroupCard | None = None
    remind: Remind | None = None
    saved: Saved | None = None


UNCLEAR = "I didn't get that. Tell me what you spent, who paid you back, or ask who owes what."


class Conversation:
    """One sentence on Home, from the words to the reply."""

    def __init__(self, db: Session, user: User, where: uuid.UUID | None = None):
        self.db, self.user = db, user
        self.talk = HomeTalk.model_validate(user.talk)
        self.book = Book(db, user)
        self.around = around(db, user)
        self.where = str(where) if where and str(where) in self.book.groups else None
        """The group on screen, which is what they mean unless they say otherwise."""
        db.commit()  # gives the connection back while the models think

    def hear(self, text: str) -> HomeReply:
        last, turn = self.talk, Turn(self.talk.reply, text)
        waiting = last.waiting
        if isinstance(waiting, UnclearWaiting):
            turn = Turn(last.reply, f"{last.heard}. {text}")
        elif waiting:
            answer = answer_to_offer(turn)
            if answer == "yes" and self._is_ready(waiting):
                return self.confirm(text)
            if answer == "no":
                return self._drop_it(text)
        heard = what_is_it(turn, self.around, last.language, self._noted(waiting))
        self.talk.language, self.talk.heard = heard.language, turn.said
        doing = waiting.kind if heard.doing == "same" else heard.doing
        if doing == "expense":
            return self._expense(turn.said)
        if doing == "question":
            return self._answer(understand_question(turn, self.book), text)
        if doing == "payback":
            noted = waiting if isinstance(waiting, PaybackWaiting) else PaybackWaiting(group=self.where)
            return self._payback(turn, noted, text)
        if doing == "group":
            noted = waiting if isinstance(waiting, GroupWaiting) else GroupWaiting()
            return self._new_group(turn, noted, text)
        if doing == "undo":
            # "Cancel" is about what's on screen, and never about what was saved before that
            is_offered = waiting and not isinstance(waiting, UnclearWaiting)
            return self._drop_it(text) if is_offered else self.undo(text)
        self.talk.waiting = UnclearWaiting()
        return self._reply("unclear", UNCLEAR, text, asks=True)

    def _expense(self, text: str) -> HomeReply:
        """It becomes a split of its own, which asks for whatever is missing."""
        # Only its owner can add to a group, so in a friend's group this goes in none
        group = self.where if self.where and self.book.is_mine(self.where) else None
        draft = Draft(no_bill=True, group=group)
        last = {"last": splits.Talk(language=self.talk.language).model_dump(mode="json")}
        made = draft.model_dump(mode="json")
        split = Split(user_id=self.user.id, stage="split", draft=made, undo=[], talk=last)
        self.db.add(split)
        self.db.commit()
        splits.hear(self.db, self.user, split, text)
        shown = splits.view(self.db, split)
        self.talk.waiting = None
        self.talk.heard, self.talk.reply, self.talk.language = text, shown.talk.reply, shown.talk.language
        self._keep()
        return HomeReply(kind="split", heard=text, reply=shown.talk.reply, asks=True, split=shown)

    def _noted(self, waiting: Waiting | None) -> str:
        """What's waiting for a yes, in words the models understand."""
        if isinstance(waiting, PaybackWaiting):
            return Payback(waiting.by, waiting.to, waiting.amount, waiting.everything).in_words(self.book)
        return NewGroup(waiting.name, waiting.people).in_words() if isinstance(waiting, GroupWaiting) else ""

    # --- Questions

    def _answer(self, asked: Asked, text: str) -> HomeReply:
        self.talk.waiting = None
        book, group = self.book, asked.group or self.where
        if asked.unknown:
            names = [friend.called for friend in book.friends.values()]
            who = f" You have {listed(names[:4])}." if names else ""
            return self._reply("unclear", f"I don't know who that is.{who}", text)
        if asked.about != "owed":
            answer = spent(book, group, asked.category, ME if asked.mine else asked.friend)
            return self._reply("answer", f"{_spoken(answer)}: {rupees(answer.amount)}.", text, answer=answer)
        if asked.friend:
            # A group they're not in together says nothing about the two of them
            here = group if group and (asked.group or book.balance(asked.friend, group)) else None
            return self._about_friend(asked.friend, here, text)
        answer = about_group(book, group) if group else about_everyone(book)
        return self._reply("answer", self._in_words(answer), text, answer=answer)

    def _about_friend(self, friend: str, group: str | None, text: str) -> HomeReply:
        answer = about_friend(self.book, friend, group or "all")
        where = f" for {answer.group.name}" if answer.group else ""
        amount = "" if answer.way == "even" else f" {rupees(answer.amount)}"
        reply = f"{_spoken(answer)}{amount}{where}."
        if answer.can_remind:
            self.talk.waiting = RemindWaiting(friend=friend, group=group)
            reply += f" Shall I remind {answer.friend.called}?"
        return self._reply("answer", reply, text, asks=answer.can_remind, answer=answer)

    def _in_words(self, answer: Answer) -> str:
        if answer.group:
            tail = "" if answer.way == "even" else f" {rupees(answer.amount)}"
            return f"{answer.title}{':' if tail else ''}{tail}."
        home = self.book.home()
        coming = [row for row in home.friends if row.balance > 0]
        parts = [f"{rupees(home.to_come)} is coming to you"] if home.to_come else []
        parts += [f"you owe {rupees(home.to_give)}"] if home.to_give else []
        if not parts:
            return "Nobody owes anybody anything."
        text = " and ".join(parts)
        most = (
            f" Most of it is from {coming[0].called}, {rupees(coming[0].balance)}." if len(coming) > 1 else ""
        )
        return f"{text[0].upper()}{text[1:]}.{most}"

    # --- Paying back

    def _payback(self, turn: Turn, noted: PaybackWaiting, text: str) -> HomeReply:
        before = Payback(noted.by, noted.to, noted.amount, noted.everything, noted.group)
        found = hear_payback(turn, self.book, self.around, before)
        owed = 0 if found.problem else owed_between(self.book, found.by, found.to, found.group or "all")
        if found.either_way and owed < 0:
            found.by, found.to, owed = found.to, found.by, -owed
        waiting = PaybackWaiting(
            by=found.by, to=found.to, amount=found.amount, everything=found.everything, group=found.group
        )
        self.talk.waiting = waiting
        if found.problem:
            return self._reply("unclear", found.problem, text, asks=True)
        by, to = self._name(found.by), "you" if found.to == ME else self._name(found.to)
        if found.everything and owed <= 0:
            self.talk.waiting = None
            verb = "don't" if found.by == ME else "doesn't"
            where = f" for {self.book.groups[found.group].name}" if found.group else ""
            return self._reply("unclear", f"{by} {verb} owe {to} anything{where}.", text)
        if found.everything:
            waiting.amount = owed
        if not waiting.amount:
            much = f", all {rupees(owed)} or a part of it" if owed > 0 else ""
            return self._reply(
                "unclear", f"How much did {by if by != 'You' else 'you'} give {to}{much}?", text, asks=True
            )
        card = self.payback_card(waiting)
        after = (
            "and that clears everything"
            if card.left == 0
            else f"so {rupees(card.left)} is left"
            if card.left > 0
            else f"which is {rupees(-card.left)} more than was owed"
        )
        reply = f"{by} paid {to} {rupees(waiting.amount)}, {after}. Shall I save it?"
        return self._reply("payback", reply, text, asks=True, payback=card)

    def payback_card(self, waiting: PaybackWaiting) -> PaybackCard:
        def view(who: str) -> FriendView | None:
            return None if who == ME else self.book.friend(who)

        owed = owed_between(self.book, waiting.by, waiting.to, waiting.group or "all")
        group = self.book.group(waiting.group) if waiting.group else None
        return PaybackCard(
            by=view(waiting.by),
            to=view(waiting.to),
            amount=waiting.amount,
            left=owed - waiting.amount,
            group=group,
        )

    def _name(self, who: str) -> str:
        return "You" if who == ME else self.book.friends[who].called

    # --- A new group

    def _new_group(self, turn: Turn, noted: GroupWaiting, text: str) -> HomeReply:
        found = hear_group(turn, self.around, NewGroup(noted.name, noted.people))
        self.talk.waiting = GroupWaiting(name=found.name, people=found.people)
        if not found.name:
            return self._reply("unclear", "What should the group be called?", text, asks=True)
        if any(name.casefold() == found.name.casefold() for _, name, _ in self.around.groups):
            self.talk.waiting = None
            return self._reply("unclear", f"You already have a group called {found.name}.", text)
        if not found.people:
            return self._reply("unclear", f"Who's in {found.name}?", text, asks=True)
        reply = f"{found.name}, with {listed(found.people)}. Shall I make it?"
        return self._reply("group", reply, text, asks=True, group=self.group_card(self.talk.waiting))

    def group_card(self, waiting: GroupWaiting) -> GroupCard:
        friends, shown = people.friends_of(self.db, self.user.id), []
        for name in waiting.people:
            friend = people.find(friends, name)
            colour = friend.colour if friend else people.free_colour(friends, shown)
            view = friend and self.book.friend(str(friend.id))
            shown.append(NewPerson(name=view.name if view else name, friend=view, colour=colour))
        return GroupCard(name=waiting.name, cover=next_cover(self.book.groups.values()), people=shown)

    # --- Yes, no and undo

    def _is_ready(self, waiting: Waiting) -> bool:
        if isinstance(waiting, PaybackWaiting):
            return bool(waiting.by and waiting.to and waiting.amount)
        return not isinstance(waiting, GroupWaiting) or bool(waiting.name and waiting.people)

    def confirm(self, text: str = "") -> HomeReply:
        """Saves what's waiting. By saying yes, or with the button."""
        waiting = self.talk.waiting
        self._lock()
        # Tapping Save twice, or tapping it while saying yes, saves once
        still = HomeTalk.model_validate(self.user.talk).waiting == waiting
        ready = waiting and not isinstance(waiting, UnclearWaiting) and self._is_ready(waiting)
        if not ready or not still:
            self.db.rollback()
            raise HTTPException(409, "There's nothing waiting to be saved.")
        self.talk.waiting = None
        if isinstance(waiting, RemindWaiting):
            remind = Remind(friend=waiting.friend, group=waiting.group)
            return self._reply("remind", "OK.", text, remind=remind)
        if isinstance(waiting, PaybackWaiting):
            book = Book(self.db, self.user)
            paid = parts(book, waiting.by, waiting.to, waiting.amount, waiting.group or "all")
            self.talk.saved = Saved(kind="payment", id=pay(self.db, self.user, book, paid))
        else:
            group = make_group(self.db, self.user, GroupEdit(name=waiting.name, new=waiting.people))
            self.talk.saved = Saved(kind="group", id=group.id)
        return self._reply("saved", "Saved.", text, saved=self.talk.saved)

    def undo(self, text: str = "") -> HomeReply:
        saved, self.talk.saved, self.talk.waiting = self.talk.saved, None, None
        if not saved or not self._take_back(saved):
            return self._reply("unclear", "There's nothing to undo.", text)
        return self._reply("undone", "That's undone.", text, saved=saved)

    def _drop_it(self, text: str) -> HomeReply:
        self.talk.waiting = None
        return self._reply("dropped", "OK, I've left that.", text)

    def _take_back(self, saved: Saved) -> bool:
        """False when it's gone already."""
        self._lock()
        if saved.kind == "payment":
            return take_back(self.db, self.user, saved.id)
        kind = Group if saved.kind == "group" else Split
        found = self.db.scalar(select(kind).where(kind.id == saved.id, kind.user_id == self.user.id))
        if found and saved.kind == "group":
            remove(self.db, found)
        elif found:
            undo_save(self.db, self.user, found)
        return bool(found)

    def drop(self) -> None:
        self.talk.waiting = None
        self._keep()

    # --- Keeping track

    def _reply(self, kind: str, reply: str, text: str, asks: bool = False, **shown) -> HomeReply:
        self.talk.heard = self.talk.heard if isinstance(self.talk.waiting, UnclearWaiting) else text
        self.talk.reply = in_their_language(reply, self.talk.language)
        self._keep()
        return HomeReply(kind=kind, heard=text, reply=self.talk.reply, asks=asks, **shown)

    def _keep(self) -> None:
        self.user.talk = self.talk.model_dump(mode="json")
        self.db.commit()

    def _lock(self) -> None:
        """And reads what's been said since, if anything."""
        self.db.refresh(self.user, with_for_update=True)


def _spoken(answer: Answer) -> str:
    """The title, with the name the guest says and not the username on screen."""
    if not answer.friend:
        return answer.title
    return answer.title.replace(answer.friend.name, answer.friend.called)


# --- Over HTTP


class SaidOnHome(Said):
    group: uuid.UUID | None = None
    """The group that's on screen, if one is."""


@router.post("/say")
def say(body: SaidOnHome, user: CurrentUser, db: Db) -> HomeReply:
    return Conversation(db, user, body.group).hear(body.text)


@router.post("/confirm")
def confirm(user: CurrentUser, db: Db) -> HomeReply:
    return Conversation(db, user).confirm()


@router.post("/undo")
def undo(user: CurrentUser, db: Db) -> HomeReply:
    return Conversation(db, user).undo()


@router.post("/drop", status_code=204)
def drop(user: CurrentUser, db: Db) -> None:
    """They closed the card without saving it."""
    Conversation(db, user).drop()


@router.get("/reply.mp3")
def reply_aloud(user: CurrentUser, db: Db) -> Response:
    last = HomeTalk.model_validate(user.talk)
    db.commit()
    return aloud(last.reply, last.language)


@router.websocket("/listen")
async def listen_on_home(socket: WebSocket) -> None:
    await listen(socket, await run_in_threadpool(_names, socket.cookies.get(COOKIE)))


def _names(cookie: str | None) -> list[str] | None:
    with Session(engine) as db:
        user = find_user(db, cookie)
        if not user:
            return None
        here = around(db, user)
        return [*here.friends, *(name for _, name, _ in here.groups)]
