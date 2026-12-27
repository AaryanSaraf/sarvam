"""Home, friends, groups and paying back, over HTTP."""

import uuid

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from server.db import Db
from server.guests import CurrentUser
from server.ledger import book as ledger
from server.ledger import people
from server.ledger.answers import Answer, about_friend
from server.ledger.book import Book, ExpenseRow, FriendView, GroupPage
from server.ledger.groups import GroupEdit, PersonName, find_friend, find_group, make_group, members, remove
from server.ledger.pay import UPI_ID, new_link
from server.ledger.paybacks import owed_between, parts, pay, take_back
from server.ledger.saving import join
from server.models import Expense, Friend, Group, GroupMember, Split, User
from server.splits.draft import ME, MOST_MONEY, Draft, Face
from server.splits.replies import in_their_language, rupees
from server.splits.sums import work_out

router = APIRouter(prefix="/api")

MOST_RECENT = 12
NO_UPI_ID = "Add your UPI ID first, so they know where to pay."


class Me(BaseModel):
    name: PersonName | None = None
    face: Face | None = None
    upi_id: str | None = None


class Unfinished(BaseModel):
    """The last split that wasn't saved, to go back to."""

    split: uuid.UUID
    what: str
    amount: int


class HomeView(ledger.Home):
    me: Me
    unfinished: Unfinished | None
    recent: list[ExpenseRow]


@router.get("/home")
def home(user: CurrentUser, db: Db) -> HomeView:
    me = Me.model_construct(name=user.name, face=user.face, upi_id=user.upi_id)
    book = Book(db, user)
    recent = book.expense_rows()[:MOST_RECENT]
    return HomeView(**dict(book.home()), me=me, unfinished=_unfinished(db, user), recent=recent)


def _unfinished(db: Session, user: User) -> Unfinished | None:
    latest = select(Split).where(Split.user_id == user.id, Split.stage != "reading")
    split = db.scalar(latest.order_by(Split.created_at.desc()).limit(1))
    if not split or db.scalar(select(exists().where(Expense.split_id == split.id))):
        return None
    draft = Draft.model_validate(split.draft)
    if not draft.items:
        return None
    what = draft.items[0].name if draft.no_bill else draft.place or "Your bill"
    return Unfinished(split=split.id, what=what, amount=work_out(draft).total)


@router.put("/me")
def change_me(body: Me, user: CurrentUser, db: Db) -> Me:
    if body.upi_id is not None:
        body.upi_id = body.upi_id.strip() or None
        if body.upi_id and not UPI_ID.fullmatch(body.upi_id):
            raise HTTPException(422, "That doesn't look like a UPI ID. It's like name@bank.")
    user.name, user.face, user.upi_id = body.name, body.face, body.upi_id
    db.commit()
    return body


# --- Friends


class FriendEdit(BaseModel):
    name: PersonName
    face: Face | None = None


@router.get("/friends/{friend_id}")
def show_friend(friend_id: uuid.UUID, user: CurrentUser, db: Db) -> Answer:
    book = Book(db, user)
    if str(friend_id) not in book.friends:
        raise HTTPException(404, "There's no friend here.")
    return about_friend(book, str(friend_id))


@router.post("/friends", status_code=201)
def add_friend(body: FriendEdit, user: CurrentUser, db: Db) -> FriendView:
    friends = people.friends_of(db, user.id)
    _is_free(body.name, friends)
    friend = Friend(user_id=user.id, name=body.name, face=body.face, colour=people.free_colour(friends))
    db.add(friend)
    db.commit()
    return Book(db, user).friend(str(friend.id))


def _is_free(name: str, friends: list[Friend]) -> None:
    if any(name.casefold() in (one.name.casefold(), shown.casefold()) for one, shown in _called(friends)):
        raise HTTPException(409, f"You already have a friend called {name}.")


def _called(friends: list[Friend]) -> list[tuple[Friend, str]]:
    names = people.shown(friends)
    return [(one, names[one.id]) for one in friends]


@router.put("/friends/{friend_id}")
def change_friend(friend_id: uuid.UUID, body: FriendEdit, user: CurrentUser, db: Db) -> FriendView:
    friend = find_friend(db, user, friend_id)
    _is_free(body.name, [one for one in people.friends_of(db, user.id) if one.id != friend.id])
    friend.name, friend.face = body.name, body.face
    db.commit()
    return Book(db, user).friend(str(friend_id))


# --- Groups


@router.post("/groups", status_code=201)
def add_group(body: GroupEdit, user: CurrentUser, db: Db) -> GroupPage:
    group = make_group(db, user, body)
    db.commit()
    return Book(db, user).group_page(str(group.id))


@router.get("/groups/{group_id}")
def show_group(group_id: uuid.UUID, user: CurrentUser, db: Db) -> GroupPage:
    book = Book(db, user)
    if str(group_id) not in book.groups:
        raise HTTPException(404, "There's no group here.")
    return book.group_page(str(group_id))


@router.put("/groups/{group_id}")
def change_group(group_id: uuid.UUID, body: GroupEdit, user: CurrentUser, db: Db) -> GroupPage:
    group = find_group(db, user, group_id)
    same = select(Group).where(Group.user_id == user.id, Group.id != group.id)
    if any(other.name.casefold() == body.name.casefold() for other in db.scalars(same)):
        raise HTTPException(409, f"You already have a group called {body.name}.")
    group.name, group.cover = body.name, body.cover or group.cover
    wanted, before = members(db, user, body), Book(db, user)
    in_use = {one for row in before.group_page(str(group_id)).expenses for one in _in_expense(db, row.split)}
    for friend in {uuid.UUID(one) for one in before.members[str(group_id)]} - wanted:
        if friend in in_use:
            name = before.friends[str(friend)].name
            raise HTTPException(409, f"{name} is part of an expense in {group.name}, so they have to stay.")
        db.delete(db.get(GroupMember, (group.id, friend)))
    join(db, group.id, wanted)
    db.commit()
    return Book(db, user).group_page(str(group_id))


def _in_expense(db: Session, split_id: uuid.UUID) -> set[uuid.UUID]:
    expense = db.scalar(select(Expense).where(Expense.split_id == split_id))
    return {share.friend_id for share in expense.shares} | {expense.paid_by}


@router.delete("/groups/{group_id}", status_code=204)
def remove_group(group_id: uuid.UUID, user: CurrentUser, db: Db) -> None:
    remove(db, find_group(db, user, group_id))
    db.commit()


# --- Paying back


class Paying(BaseModel):
    by: str
    to: str
    """A friend's id, or "me"."""
    amount: int = Field(gt=0, le=MOST_MONEY)
    group: uuid.UUID | None = None


class Paid(BaseModel):
    batch: uuid.UUID


@router.post("/payments", status_code=201)
def add_payment(body: Paying, user: CurrentUser, db: Db) -> Paid:
    book = Book(db, user)
    for one in (body.by, body.to):
        if one != ME and one not in book.friends:
            raise HTTPException(404, "There's no friend here.")
    if body.group and str(body.group) not in book.groups:
        raise HTTPException(404, "There's no group here.")
    if body.by == body.to:
        raise HTTPException(422, "Nobody can pay themselves back.")
    where = str(body.group) if body.group else "all"
    batch = pay(db, user, book, parts(book, body.by, body.to, body.amount, where))
    db.commit()
    return Paid(batch=batch)


@router.delete("/payments/{batch}", status_code=204)
def undo_payment(batch: uuid.UUID, user: CurrentUser, db: Db) -> None:
    if not take_back(db, user, batch):
        raise HTTPException(404, "There's no payment here.")
    db.commit()


class LinkFor(BaseModel):
    friend: uuid.UUID
    group: uuid.UUID | None = None
    """Only what's owed in this group. Without one, all of it."""


class Link(BaseModel):
    url: str
    message: str
    """To send with it, in the language they last spoke."""


@router.post("/links", status_code=201)
def make_link(body: LinkFor, request: Request, user: CurrentUser, db: Db) -> Link:
    friend = find_friend(db, user, body.friend)
    if not user.upi_id or not user.name:
        raise HTTPException(409, NO_UPI_ID)
    book, group = Book(db, user), None
    if body.group:
        if str(body.group) not in book.groups:
            raise HTTPException(404, "There's no group here.")
        group = book.groups[str(body.group)]
    amount = owed_between(book, str(friend.id), ME, str(group.id) if group else "all")
    if amount <= 0:
        raise HTTPException(
            409, f"{friend.name} doesn't owe you anything{f' in {group.name}' if group else ''}."
        )
    link = new_link(db, user, friend, amount)
    url = str(request.url_for("page", token=link.token))
    language, about = user.talk.get("language", "en-IN"), f" for {group.name}" if group else ""
    db.commit()
    text = in_their_language(
        f"Hi {friend.name}, {rupees(amount)} is left to pay{about}. You can pay here:", language
    )
    return Link(url=url, message=f"{text} {url}")
