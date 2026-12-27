"""Instant Split over HTTP: scan a bill, check it, then talk it through."""

import io
import logging
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Response, UploadFile, WebSocket
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, StringConstraints
from pypdf import PdfReader
from sqlalchemy import select
from sqlalchemy.orm import Session

from server.db import Db, engine
from server.guests import COOKIE, CurrentUser, find_user
from server.ledger import people, saving, shared
from server.ledger.alike import could_be
from server.ledger.book import Book, FriendView
from server.ledger.groups import find_group
from server.listening import aloud, listen
from server.models import Friend, GroupMember, Split, User
from server.sarvam import SarvamProblem
from server.sarvam.bills import read_bill
from server.splits import sample, talk
from server.splits.draft import ME, Draft, Person, new_id
from server.splits.reading import to_draft
from server.splits.sums import follow_lines, work_out
from server.splits.talk import CHANGED, Stage, Talk, View, change, find, keep, last_of, step_back, view
from server.splits.telling import follow_parts

log = logging.getLogger("paisay")
router = APIRouter(prefix="/api/splits")

MOST_BYTES = 10_000_000
MOST_PAGES = 5  # Document AI charges by the page and would read up to 500

NO_ITEMS = "No items were found in that. Try a clearer photo, or add them by hand."
CUT_OFF = "Reading was cut off. Scan the bill again, or add the items by hand."

# Bills being read right now. After a restart, any other split still marked as reading was cut off.
reading: set[uuid.UUID] = set()


# --- Starting


@router.post("", status_code=201)
def start(
    user: CurrentUser,
    db: Db,
    after: BackgroundTasks,
    bill: UploadFile | None = None,
    group: uuid.UUID | None = None,
) -> View:
    """With a photo or PDF, reads it in the background. Without one, starts an empty bill. For a group,
    everyone in it is at the table from the start."""
    draft = seat_group(db, user, Draft(), group) if group else Draft()
    split = Split(user_id=user.id, stage="check", draft=draft.model_dump(mode="json"), undo=[], talk={})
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
    return view(db, split)


@router.post("/sample", status_code=201)
def start_sample(user: CurrentUser, db: Db) -> View:
    """A bill to try it on, for someone who has none with them."""
    split = Split(user_id=user.id, stage="split", draft=sample.BILL.model_dump(mode="json"), undo=[], talk={})
    db.add(split)
    db.commit()
    return view(db, split)


def seat_group(db: Session, user: User, draft: Draft, group_id: uuid.UUID) -> Draft:
    find_group(db, user, group_id)
    members = select(Friend).join(GroupMember).where(GroupMember.group_id == group_id)
    seated = {person.friend for person in draft.people}
    for friend in db.scalars(members.order_by(Friend.created_at)):
        if friend.id not in seated:
            person = Person(id=new_id("p", draft.people), name=friend.name, friend=friend.id)
            draft.people.append(person)
    draft.group = group_id
    people.recognise(draft, people.friends_of(db, user.id))
    return draft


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
                started = Draft.model_validate(split.draft)
                draft.people, draft.group, draft.category = started.people, started.group, "food"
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
    if theirs := shared.view(db, user, split_id):
        return theirs
    split = find(db, user, split_id)
    if split.stage == "reading" and split.id not in reading:
        db.refresh(split)  # it may have finished between the two checks
        if split.stage == "reading":
            split.stage, split.talk = "check", {"problem": CUT_OFF}
            split.version += 1
            db.commit()
    return view(db, split)


@router.delete("/{split_id}", status_code=204)
def throw_away(split_id: uuid.UUID, user: CurrentUser, db: Db) -> None:
    """If it was saved, its expense goes too."""
    db.delete(find(db, user, split_id, lock=True))
    db.commit()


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
    before, friends = Draft.model_validate(split.draft), people.friends_of(db, user.id)
    people.recognise(before, friends)
    follow_lines(before, body.draft)
    follow_parts(before, body.draft)
    if body.draft.group and body.draft.group != before.group:
        find_group(db, user, body.draft.group)
    was, here = {person.id: person for person in before.people}, {friend.id: friend for friend in friends}
    for person in body.draft.people:
        if person.id == ME:
            user.face, person.face = person.face, None
            continue
        old = was.get(person.id)
        if not old or person.name != old.name:
            person.friend = None  # it's someone else now
        elif person.friend in here and person.face != old.face:
            here[person.friend].face = person.face  # a friend looks the same on every split
    people.recognise(body.draft, friends)
    change(split, before, body.draft, last_of(split).after_an_edit())
    if split.stage != body.stage:
        split.stage, split.undo = body.stage, []  # undo stays on the screen they're looking at
    db.commit()
    return view(db, split)


@router.post("/{split_id}/undo")
def undo(split_id: uuid.UUID, user: CurrentUser, db: Db) -> View:
    split = find(db, user, split_id, lock=True)
    if split.undo:
        step_back(split, Talk(language=last_of(split).language))
        db.commit()
    return view(db, split)


@router.get("/{split_id}/alike")
def alike(split_id: uuid.UUID, user: CurrentUser, db: Db) -> dict[str, list[FriendView]]:
    """For the hint "Did you mean Rahul S?": who the new people on it could be, by their id on the split."""
    draft, friends = Draft.model_validate(find(db, user, split_id).draft), people.friends_of(db, user.id)
    people.recognise(draft, friends)
    seated = {person.friend for person in draft.people}
    free = [friend for friend in friends if friend.id not in seated]
    new = {person.id: person.name for person in draft.people if person.id != ME and not person.friend}
    if not free or not new:
        return {}
    known = Book(db, user)
    db.commit()  # gives the connection back while Prism thinks
    with ThreadPoolExecutor(4) as pool:
        found = dict(zip(new, pool.map(lambda name: could_be(free, name), new.values()), strict=True))
    return {id_: [known.friend(str(one.id)) for one in close] for id_, close in found.items() if close}


# --- Keeping it


class Keep(BaseModel):
    version: int


@router.post("/{split_id}/save")
def save(split_id: uuid.UUID, body: Keep, user: CurrentUser, db: Db) -> View:
    """Puts everyone's share in the ledger. Again after a correction, and it's put right there."""
    split = find(db, user, split_id, lock=True)
    if split.version != body.version or split.stage != "split":
        raise HTTPException(409, CHANGED)
    if missing := saving.not_yet(Draft.model_validate(split.draft)):
        raise HTTPException(409, missing)
    keep(db, user, split, Talk(language=last_of(split).language, topic="saved"))
    db.commit()
    return view(db, split)


@router.post("/{split_id}/unsave")
def unsave(split_id: uuid.UUID, user: CurrentUser, db: Db) -> View:
    """Takes back the last save. The split goes back with it."""
    split = find(db, user, split_id, lock=True)
    saving.undo_save(db, user, split)
    db.commit()
    return view(db, split)


# --- Talking it through


class Said(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


@router.post("/{split_id}/say")
def say(split_id: uuid.UUID, body: Said, user: CurrentUser, db: Db) -> View:
    """Spoken words arrive here as text too, so talking and typing are the same thing."""
    split = find(db, user, split_id)
    talk.hear(db, user, split, body.text)
    return view(db, split)


@router.post("/{split_id}/preview")
def preview(split_id: uuid.UUID, body: Said, user: CurrentUser, db: Db) -> talk.Preview:
    """What everything they've said so far comes to, for while they're still talking."""
    return talk.preview(db, user, find(db, user, split_id), body.text)


@router.get("/{split_id}/reply.mp3")
def reply_aloud(split_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """The last reply, spoken. Only our own words, so this can't be used to say anything else."""
    last = last_of(find(db, user, split_id))
    db.commit()
    return aloud(last.reply, last.language)


@router.websocket("/{split_id}/listen")
async def listen_to(socket: WebSocket, split_id: uuid.UUID) -> None:
    await listen(socket, await run_in_threadpool(_names_on, socket.cookies.get(COOKIE), split_id))


def _names_on(cookie: str | None, split_id: uuid.UUID) -> list[str] | None:
    with Session(engine) as db:
        user = find_user(db, cookie)
        split = user and db.scalar(select(Split).where(Split.id == split_id, Split.user_id == user.id))
        if not split:
            return None
        draft = Draft.model_validate(split.draft)
        friends = [friend.name for friend in people.friends_of(db, user.id)]
    here = [person.name for person in draft.people if person.id != ME]
    return [item.name for item in draft.items] + here + friends
