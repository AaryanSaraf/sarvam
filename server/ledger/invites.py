"""Connecting a friend to their own account, so an expense shows up for both of them.

Names never do that by themselves, because two people can share one. It takes a link: whoever opens
it says which name is them. Everything already saved with that friend is theirs to see from then on,
however old it is, because it was always saved under the same friend.
"""

import secrets
import uuid
from html import escape

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from server.db import Db
from server.guests import CurrentUser
from server.ledger import people
from server.ledger.book import Book
from server.ledger.groups import find_friend, find_group
from server.ledger.pay import HEADERS, web_page
from server.models import Friend, Group, GroupMember, Invite, User
from server.splits.draft import Face
from server.splits.replies import in_their_language, rupees

router = APIRouter()

NO_NAME = "Choose a username first, so they know who it's from."
GONE = "This invite doesn't work any more. Ask for a new one."


class InviteFor(BaseModel):
    """One of the two."""

    friend: uuid.UUID | None = None
    group: uuid.UUID | None = None


class InviteLink(BaseModel):
    url: str
    message: str
    """To send with it, in the language they last spoke."""


@router.post("/api/invites", status_code=201)
def make_invite(body: InviteFor, request: Request, user: CurrentUser, db: Db) -> InviteLink:
    if (body.friend is None) == (body.group is None):
        raise HTTPException(422, "Invite a friend or a group.")
    if not user.name:
        raise HTTPException(409, NO_NAME)
    friend = find_friend(db, user, body.friend) if body.friend else None
    group = find_group(db, user, body.group) if body.group else None
    if friend and friend.account_id:
        raise HTTPException(409, f"{friend.name} is on PaiSay already.")
    if group and not any(one.account_id is None for one in _names(db, group_id=group.id)):
        raise HTTPException(409, f"Everyone in {group.name} is on PaiSay already.")
    same = select(Invite).where(
        Invite.user_id == user.id, Invite.friend_id == body.friend, Invite.group_id == body.group
    )
    invite = db.scalar(same.limit(1))
    if not invite:
        token = secrets.token_urlsafe(16)
        invite = Invite(token=token, user_id=user.id, friend_id=body.friend, group_id=body.group)
        db.add(invite)
    url = str(request.url_for("invite_page", token=invite.token))
    language = user.talk.get("language", "en-IN")
    db.commit()
    # Nothing about "I" in it, because many languages would then have to say if that's a man or a woman
    text = f"Hi {friend.name}, our shared expenses are" if friend else f"Hi all, {group.name}'s expenses are"
    text = in_their_language(f"{text} on PaiSay. Join here:", language)
    return InviteLink(url=url, message=f"{text} {url}")


class NameOnInvite(BaseModel):
    id: uuid.UUID
    name: str
    colour: int
    face: Face | None
    taken: bool


class Mine(BaseModel):
    id: uuid.UUID
    name: str
    colour: int
    face: Face | None


class InviteView(BaseModel):
    by: str
    face: Face | None
    group: str | None
    names: list[NameOnInvite]
    could_be: list[Mine]
    """Friends of whoever opened it who may be the one who sent it. They say which, if any."""


@router.get("/api/invites/{token}")
def show_invite(token: str, user: CurrentUser, db: Db) -> InviteView:
    invite, maker = _open(db, user, token)
    mine = [one for one in people.friends_of(db, user.id) if one.account_id is None]
    alike = people.sounding_like(mine, maker.name or "")
    group = db.get(Group, invite.group_id) if invite.group_id else None
    names = _names(db, invite.friend_id, invite.group_id)
    return InviteView(
        by=maker.name or "Someone",
        face=maker.face,
        group=group.name if group else None,
        names=[
            NameOnInvite(
                id=one.id, name=one.name, colour=one.colour, face=one.face, taken=one.account_id is not None
            )
            for one in names
        ],
        could_be=[Mine.model_validate(one, from_attributes=True) for one in alike],
    )


class Taking(BaseModel):
    friend: uuid.UUID
    """The name on the invite that's them."""
    maker: uuid.UUID | None = None
    """Who sent it, in their own list, if they had them there already."""


class Taken(BaseModel):
    friend: uuid.UUID
    """Who sent it, in the list of whoever took the name."""
    group: uuid.UUID | None
    """The group it was for."""


@router.post("/api/invites/{token}")
def take_name(token: str, body: Taking, user: CurrentUser, db: Db) -> Taken:
    _, maker = _open(db, user, token)
    if not user.name:
        raise HTTPException(409, "Choose a username first, so they know it's you.")
    # Both, always in the same order, so two people taking names at once can't cross
    both = select(User).where(User.id.in_((user.id, maker.id))).order_by(User.id)
    list(db.scalars(both.with_for_update()))
    invite, _ = _open(db, user, token)
    names = {one.id: one for one in _names(db, invite.friend_id, invite.group_id)}
    me = names.get(body.friend)
    if not me:
        raise HTTPException(404, "That name isn't on this invite.")
    if me.account_id:
        raise HTTPException(409, f"{me.name} is taken already.")
    mine = people.friends_of(db, user.id)
    if body.maker:
        them = next((one for one in mine if one.id == body.maker and one.account_id is None), None)
        if not them:
            raise HTTPException(404, "There's no friend here.")
    else:
        name = _free_name(mine, maker.name or "Someone")
        them = Friend(user_id=user.id, name=name, colour=people.free_colour(mine))
        db.add(them)
    me.account_id, them.account_id = user.id, maker.id
    db.commit()
    return Taken(friend=them.id, group=invite.group_id)


def _open(db: Session, user: User, token: str) -> tuple[Invite, User]:
    invite = db.scalar(select(Invite).where(Invite.token == token).execution_options(populate_existing=True))
    if not invite:
        raise HTTPException(404, GONE)
    if invite.user_id == user.id:
        raise HTTPException(409, "This is your own invite. Send it to your friend.")
    already = select(Friend).where(Friend.user_id == invite.user_id, Friend.account_id == user.id)
    maker = db.get(User, invite.user_id)
    if db.scalar(already):
        raise HTTPException(409, f"You and {maker.name or 'your friend'} are connected already.")
    return invite, maker


def _names(
    db: Session, friend_id: uuid.UUID | None = None, group_id: uuid.UUID | None = None
) -> list[Friend]:
    if friend_id:
        found = select(Friend).where(Friend.id == friend_id)
    else:
        found = select(Friend).join(GroupMember).where(GroupMember.group_id == group_id)
    return list(db.scalars(found.order_by(Friend.created_at).execution_options(populate_existing=True)))


def _free_name(friends: list[Friend], name: str) -> str:
    """Theirs, or with a number when another friend already has it."""
    taken, wanted, number = {one.name.casefold() for one in friends}, name, 2
    while wanted.casefold() in taken:
        wanted, number = f"{name[:26]} {number}", number + 1
    return wanted


@router.delete("/api/friends/{friend_id}/account", status_code=204)
def disconnect(friend_id: uuid.UUID, user: CurrentUser, db: Db) -> None:
    """For when the wrong person took a name. Either of the two can. Each keeps what they added."""
    friend = find_friend(db, user, friend_id)
    if not friend.account_id:
        raise HTTPException(409, f"{friend.name} isn't connected.")
    back = db.scalar(select(Friend).where(Friend.user_id == friend.account_id, Friend.account_id == user.id))
    friend.account_id = None
    rows = [friend]
    if back:
        back.account_id = None
        rows.append(back)
    for row in rows:  # so an old link doesn't let them straight back in
        groups = select(GroupMember.group_id).where(GroupMember.friend_id == row.id)
        for invite in db.scalars(
            select(Invite).where(or_(Invite.friend_id == row.id, Invite.group_id.in_(groups)))
        ):
            db.delete(invite)
    db.commit()


# --- What the link opens in a browser


@router.get("/i/{token}", include_in_schema=False)
def invite_page(token: str, db: Db) -> HTMLResponse:
    invite = db.get(Invite, token)
    if not invite:
        body = "<h1>This invite doesn't work any more</h1><p>Ask your friend to send a new one.</p>"
        return HTMLResponse(web_page("PaiSay", body), 404, HEADERS)
    maker = db.get(User, invite.user_id)
    by = escape(maker.name or "Your friend")
    if invite.group_id:
        group = escape(db.get(Group, invite.group_id).name)
        title, about = f"Join {group} on PaiSay", f"<p>{by} is keeping this group's expenses there.</p>"
    else:
        title, owed = f"{by} splits with you on PaiSay", Book(db, maker).balance(str(invite.friend_id))
        about = f"<p>{'You owe' if owed > 0 else 'They owe you'}</p><p class=amount>{rupees(abs(owed))}</p>"
        about = about if owed else "<p>You're all settled up.</p>"
    body = f"""<h1>{title}</h1>
{about}
<a class=button href="/join/{escape(token)}">Join on this website</a>
<a class="button quiet phone" href="paisay://invite/{escape(token)}">Open the Android app</a>
<p class=small>You'll see every expense {by} has added with you in it, the older ones too.</p>
<p class=small>The website and the app keep separate accounts for now, so pick the one you'll use.</p>"""
    return HTMLResponse(web_page(title, body), headers=HEADERS)
