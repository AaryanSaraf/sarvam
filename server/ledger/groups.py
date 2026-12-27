"""Groups of friends. Each is drawn as a khata, so it has a cover colour."""

import uuid
from collections.abc import Iterable
from typing import Annotated, Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from server.ledger import people
from server.ledger.saving import join
from server.models import Expense, Friend, Group, Payment, User

PersonName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
GroupName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Cover = Literal["red", "blue", "green"]
COVERS: tuple[Cover, ...] = ("red", "blue", "green")
MOST_GROUPS = 100


class GroupEdit(BaseModel):
    name: GroupName
    cover: Cover | None = None
    friends: list[uuid.UUID] = Field(default=[], max_length=50)
    """Everyone in it besides the guest."""
    new: list[PersonName] = Field(default=[], max_length=50)
    """People who aren't friends yet."""


def find_friend(db: Session, user: User, friend_id: uuid.UUID) -> Friend:
    friend = db.scalar(select(Friend).where(Friend.id == friend_id, Friend.user_id == user.id))
    if not friend:
        raise HTTPException(404, "There's no friend here.")
    return friend


def make_group(db: Session, user: User, edit: GroupEdit) -> Group:
    groups = list(db.scalars(select(Group).where(Group.user_id == user.id)))
    if len(groups) >= MOST_GROUPS:
        raise HTTPException(409, f"You can have {MOST_GROUPS} groups at most.")
    if any(group.name.casefold() == edit.name.casefold() for group in groups):
        raise HTTPException(409, f"You already have a group called {edit.name}.")
    group = Group(user_id=user.id, name=edit.name, cover=edit.cover or next_cover(groups))
    db.add(group)
    db.flush()
    join(db, group.id, members(db, user, edit))
    return group


def next_cover(groups: Iterable[Group]) -> Cover:
    """The colour the fewest groups have."""
    groups = list(groups)
    return min(COVERS, key=lambda cover: sum(group.cover == cover for group in groups))


def members(db: Session, user: User, edit: GroupEdit) -> set[uuid.UUID]:
    members = {find_friend(db, user, friend).id for friend in edit.friends}
    for name in edit.new:
        friends = people.friends_of(db, user.id)
        friend = people.find(friends, name)
        if not friend:
            friend = Friend(user_id=user.id, name=name, colour=people.free_colour(friends))
            db.add(friend)
            db.flush()
        members.add(friend.id)
    return members


def find_group(db: Session, user: User, group_id: uuid.UUID) -> Group:
    group = db.scalar(select(Group).where(Group.id == group_id, Group.user_id == user.id))
    if not group:
        raise HTTPException(404, "There's no group here.")
    return group


def remove(db: Session, group: Group) -> None:
    for used in (Expense, Payment):
        if db.scalar(select(exists().where(used.group_id == group.id))):
            raise HTTPException(409, f"{group.name} has expenses in it, so it can't be removed.")
    db.delete(group)
