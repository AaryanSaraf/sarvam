"""Instant Split over HTTP: scan a bill, check it, then talk it through."""

import io
import logging
import uuid
from collections.abc import AsyncIterator
from typing import Annotated, Literal

from fastapi import (
    APIRouter,
    BackgroundTasks,
    HTTPException,
    Response,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, StringConstraints
from pypdf import PdfReader
from sqlalchemy import select
from sqlalchemy.orm import Session

from server.db import Db, engine
from server.guests import COOKIE, CurrentUser, find_user
from server.models import Split, User
from server.sarvam import SarvamProblem
from server.sarvam.bills import read_bill
from server.sarvam.dictation import SAMPLE_RATE, dictate
from server.sarvam.speech import speak
from server.splits import replies
from server.splits.draft import ME, Draft
from server.splits.prompts import Turn
from server.splits.reading import to_draft
from server.splits.sums import Sums, follow_lines, work_out
from server.splits.understand import understand

log = logging.getLogger("paisay")
router = APIRouter(prefix="/api/splits")

MOST_BYTES = 10_000_000
MOST_PAGES = 5  # Document AI charges by the page and would read up to 500
MOST_UNDO = 20
LONGEST_TALK = 180 * SAMPLE_RATE * 2  # three minutes of 16-bit sound
BYTES_PER_SECOND = SAMPLE_RATE * 2

NO_ITEMS = "No items were found in that. Try a clearer photo, or add them by hand."
CUT_OFF = "Reading was cut off. Scan the bill again, or add the items by hand."
CHANGED = "This split changed somewhere else. Here's the latest."

# Bills being read right now. After a restart, any other split still marked as reading was cut off.
reading: set[uuid.UUID] = set()

Stage = Literal["reading", "check", "split"]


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

    @property
    def asked(self) -> replies.Asked:
        return replies.Asked(self.asked_about_paying, self.asked_who_paid, self.asked_too_much)

    def has_asked(self, question: replies.Next) -> None:
        """They've heard this and answered, so what's only asked once isn't asked again."""
        self.asked_about_paying |= question.topic == "paid"
        self.asked_who_paid |= question.topic == "payer"
        if question.too_much:
            self.asked_too_much = [*self.asked_too_much, question.too_much]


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


def view(split: Split) -> View:
    draft, talk = Draft.model_validate(split.draft), Talk.model_validate(split.talk.get("last", {}))
    sums = work_out(draft)
    return View(
        id=split.id,
        version=split.version,
        stage=split.stage,
        problem=split.talk.get("problem"),
        draft=draft,
        sums=sums,
        talk=talk,
        next=replies.what_next(draft, sums, [], talk.asked),
        can_undo=bool(split.undo),
    )


def find(db: Session, user: User, split_id: uuid.UUID, lock: bool = False) -> Split:
    query = select(Split).where(Split.id == split_id, Split.user_id == user.id)
    split = db.scalar(query.with_for_update() if lock else query)
    if not split:
        raise HTTPException(404, "There's no split here.")
    return split


def change(split: Split, draft: Draft, talk: Talk) -> None:
    """Saves a new draft and keeps the old one for undo."""
    if draft != Draft.model_validate(split.draft):
        kept = draft.model_dump(mode="json")
        Draft.model_validate(kept)  # one that can't be read back would lock them out of the split
        split.undo = [*split.undo, split.draft][-MOST_UNDO:]
        split.draft = kept
    split.talk = {"last": talk.model_dump()}
    split.version += 1


# --- Starting


@router.post("", status_code=201)
def start(user: CurrentUser, db: Db, after: BackgroundTasks, bill: UploadFile | None = None) -> View:
    """With a photo or PDF, reads it in the background. Without one, starts an empty bill."""
    split = Split(user_id=user.id, stage="check", draft=Draft().model_dump(mode="json"), undo=[], talk={})
    if bill:
        file = bill.file.read(MOST_BYTES + 1)
        if len(file) > MOST_BYTES:
            raise HTTPException(413, "That file is over 10 MB. Use a smaller one.")
        kind = _kind(file)
        if not kind:
            raise HTTPException(415, "Use a JPG, PNG or PDF of the bill.")
        if kind == "application/pdf" and (pages := _pages(file)) > MOST_PAGES:
            raise HTTPException(413, f"That PDF has {pages} pages. Use one with {MOST_PAGES} or fewer.")
        split.stage = "reading"
    db.add(split)
    db.commit()
    if bill:
        reading.add(split.id)
        after.add_task(_read, split.id, file, kind)
    return view(split)


def _kind(file: bytes) -> str | None:
    """From the first bytes, because the name and type a browser sends can be wrong."""
    for start_bytes, kind in (
        (b"\xff\xd8\xff", "image/jpeg"),
        (b"\x89PNG", "image/png"),
        (b"%PDF", "application/pdf"),
    ):
        if file.startswith(start_bytes):
            return kind
    return None


def _pages(pdf: bytes) -> int:
    try:
        return len(PdfReader(io.BytesIO(pdf)).pages)
    except Exception as error:  # a damaged PDF can fail in many ways
        raise HTTPException(415, "That PDF can't be opened. It may be damaged or need a password.") from error


def _read(split_id: uuid.UUID, file: bytes, kind: str) -> None:
    draft, problem = Draft(), None
    try:
        draft = to_draft(read_bill(file, kind))
        if not draft.items:
            problem = NO_ITEMS
    except SarvamProblem as error:
        problem = str(error)
    except Exception:
        log.exception("Reading a bill failed")
        problem = "Something went wrong reading that. Try again, or add the items by hand."
    try:
        with Session(engine) as db:
            split = db.get(Split, split_id, with_for_update=True)
            if split:
                split.stage, split.version = stage_after_reading(draft), split.version + 1
                split.draft, split.talk = draft.model_dump(mode="json"), {"problem": problem}
                db.commit()
    finally:
        reading.discard(split_id)


def stage_after_reading(draft: Draft) -> Stage:
    """Lines that add up to the printed total were read right, so there's nothing to check."""
    adds_up = draft.items and draft.total is not None and work_out(draft).lines_total == draft.total
    return "split" if adds_up else "check"


class Earlier(BaseModel):
    id: uuid.UUID
    created_at: str
    place: str
    total: int
    people: list[str]


@router.get("")
def earlier(user: CurrentUser, db: Db) -> list[Earlier]:
    query = select(Split).where(Split.user_id == user.id, Split.stage != "reading")
    found = []
    for split in db.scalars(query.order_by(Split.created_at.desc()).limit(20)):
        draft = Draft.model_validate(split.draft)
        if draft.items:
            found.append(
                Earlier(
                    id=split.id,
                    created_at=split.created_at.isoformat(),
                    place=draft.place,
                    total=work_out(draft).total,
                    people=[person.name for person in draft.people if person.id != ME],
                )
            )
    return found


@router.get("/{split_id}")
def show(split_id: uuid.UUID, user: CurrentUser, db: Db) -> View:
    split = find(db, user, split_id)
    if split.stage == "reading" and split.id not in reading:
        db.refresh(split)  # it may have finished between the two checks
        if split.stage == "reading":
            split.stage, split.talk = "check", {"problem": CUT_OFF}
            split.version += 1
            db.commit()
    return view(split)


# --- Changing it by hand


class Edit(BaseModel):
    version: int
    draft: Draft
    stage: Literal["check", "split"]


@router.put("/{split_id}")
def edit(split_id: uuid.UUID, body: Edit, user: CurrentUser, db: Db) -> View:
    split = find(db, user, split_id, lock=True)
    if split.version != body.version or split.stage == "reading":
        raise HTTPException(409, CHANGED)
    last = Talk.model_validate(split.talk.get("last", {}))
    follow_lines(Draft.model_validate(split.draft), body.draft)
    # What we said last may not be true any more
    asked = last.model_dump(include={"language", "asked_about_paying", "asked_who_paid", "asked_too_much"})
    change(split, body.draft, Talk(**asked))
    if split.stage != body.stage:
        split.stage, split.undo = body.stage, []  # undo stays on the screen they're looking at
    db.commit()
    return view(split)


@router.post("/{split_id}/undo")
def undo(split_id: uuid.UUID, user: CurrentUser, db: Db) -> View:
    split = find(db, user, split_id, lock=True)
    if split.undo:
        last = Talk.model_validate(split.talk.get("last", {}))
        _step_back(split, Talk(language=last.language))
        db.commit()
    return view(split)


def _step_back(split: Split, talk: Talk) -> None:
    split.draft, split.undo = split.undo[-1], split.undo[:-1]
    split.talk = {"last": talk.model_dump()}
    split.version += 1


# --- Talking it through


class Said(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


@router.post("/{split_id}/say")
def say(split_id: uuid.UUID, body: Said, user: CurrentUser, db: Db) -> View:
    """Spoken words arrive here as text too, so talking and typing are the same thing."""
    split = find(db, user, split_id)
    if split.stage != "split":
        raise HTTPException(409, "Check the bill first.")
    version, before = split.version, Draft.model_validate(split.draft)
    older = Draft.model_validate(split.undo[-1]) if split.undo else None
    last = Talk.model_validate(split.talk.get("last", {}))
    if last.reply:
        question = replies.Next(last.topic or "unclear", last.reply)
    else:  # after a change by hand, it's on the screen instead
        question = replies.what_next(before, work_out(before), [], last.asked)
    was_about_paying = question.topic in ("paid", "payer")
    db.commit()  # gives the connection back while the models think

    heard = understand(before, Turn(question.text, body.text, last.heard), last.language)
    undoing = heard.undo and older is not None
    draft = older if undoing else heard.changes.draft
    changed = _changed(before, draft)
    talk = last.model_copy(update={"heard": body.text, "language": heard.language, "changed": changed})
    talk.has_asked(question)
    coming = replies.what_next(draft, work_out(draft), heard.changes.problems, talk.asked)
    if heard.question:
        talk.topic, talk.reply = "unclear", heard.question
    else:
        text = coming.text
        if heard.undo:
            done = "That's undone." if undoing else "There's nothing to undo."
            text = f"{done} {text}"
        elif not changed and not heard.changes.problems and not was_about_paying:
            text = f"I didn't hear anything about the bill in that. {text}"
        talk.topic, talk.reply = coming.topic, replies.in_their_language(text, heard.language)
        if coming.too_much:
            talk.asked_too_much = [*talk.asked_too_much, coming.too_much]

    split = find(db, user, split_id, lock=True)
    db.refresh(split)
    if split.version != version:
        raise HTTPException(409, "The split changed while I was listening. Say that again.")
    if undoing:
        _step_back(split, talk)
    else:
        change(split, draft, talk)
    db.commit()
    return view(split)


def _changed(before: Draft, after: Draft) -> list[str]:
    was = {part.id: part for part in (*before.people, *before.items, *before.extras)}
    now = [part.id for part in (*after.people, *after.items, *after.extras) if was.get(part.id) != part]
    now += ["paidgap"] if before.paid != after.paid else []
    return now + (["payer"] if before.paid_by != after.paid_by else [])


@router.get("/{split_id}/reply.mp3")
def reply_aloud(split_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """The last reply, spoken. Only our own words, so this can't be used to say anything else."""
    talk = Talk.model_validate(find(db, user, split_id).talk.get("last", {}))
    db.commit()
    if not talk.reply:
        raise HTTPException(404, "There's nothing to say yet.")
    return Response(
        speak(talk.reply, talk.language), media_type="audio/mpeg", headers={"Cache-Control": "no-store"}
    )


@router.websocket("/{split_id}/listen")
async def listen(socket: WebSocket, split_id: uuid.UUID) -> None:
    """Sound in as 16-bit mono at 16 kHz, then "done". Words out as JSON."""
    names = await run_in_threadpool(_names_on, socket.cookies.get(COOKIE), split_id)
    if names is None:
        await socket.close(4404)
        return
    await socket.accept()
    try:
        async for words in dictate(_sound(socket), names):
            await socket.send_json({"part": words.part, "text": words.text, "final": words.final})
        await socket.send_json({"done": True})
        await socket.close()
    except SarvamProblem as problem:
        await socket.send_json({"problem": str(problem)})
        await socket.close()
    except (WebSocketDisconnect, RuntimeError):
        pass  # they closed the page


def _names_on(cookie: str | None, split_id: uuid.UUID) -> list[str] | None:
    with Session(engine) as db:
        user = find_user(db, cookie)
        split = user and db.scalar(select(Split).where(Split.id == split_id, Split.user_id == user.id))
        if not split:
            return None
        draft = Draft.model_validate(split.draft)
    return [item.name for item in draft.items] + [person.name for person in draft.people if person.id != ME]


async def _sound(socket: WebSocket) -> AsyncIterator[bytes]:
    sent = 0
    while sent < LONGEST_TALK:
        message = await socket.receive()
        chunk = message.get("bytes")
        if message["type"] == "websocket.disconnect" or chunk is None:
            return
        if len(chunk) % 2 or len(chunk) > BYTES_PER_SECOND:
            return
        sent += len(chunk)
        yield chunk
