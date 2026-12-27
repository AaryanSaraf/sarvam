"""Friends: whoever a guest has split with, known by name.

Someone new stays only a name on a split until it's saved. Then they become a friend, with the
colour they already had on screen.
"""

import re
import unicodedata
import uuid
from collections import Counter
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from server.models import Friend, User
from server.splits.draft import ME, Draft, Face, Person

COLOURS = range(2, 9)  # 1 is the guest's own


def friends_of(db: Session, user_id: uuid.UUID) -> list[Friend]:
    return list(db.scalars(select(Friend).where(Friend.user_id == user_id).order_by(Friend.created_at)))


@dataclass(frozen=True)
class Someone:
    """A person on the guest's screens: a friend of theirs, or someone they only share an expense with."""

    id: uuid.UUID
    name: str
    called: str
    """What the guest calls them. The same as their name until they're connected and chose another."""
    colour: int
    face: Face | None
    on_paisay: bool
    mine: bool
    """In the guest's own list. The others can be seen and paid back, not changed."""
    row: uuid.UUID | None
    """The friend this is in the tables, theirs or somebody else's, to note a payment to."""


def shown(friends: Iterable[Friend]) -> dict[uuid.UUID, str]:
    """What each friend goes by on screen: the username they chose, once they're connected. If that's
    another friend's name already, it stays what the guest calls them."""
    chosen = {one.id: (one.account.name if one.account else None) or one.name for one in friends}
    count = Counter(_clean(name) for name in chosen.values())
    return {one.id: chosen[one.id] if count[_clean(chosen[one.id])] == 1 else one.name for one in friends}


def someone(friend: Friend, name: str, mine: bool = True) -> Someone:
    face = friend.face or (friend.account.face if friend.account else None)
    there = friend.account_id is not None
    return Someone(friend.id, name, friend.name, friend.colour, face, there, mine, friend.id)


def find(friends: Sequence[Friend], name: str) -> Friend | None:
    """By their whole name, or their first name when only one friend has it."""
    same = with_name(friends, name)
    return same[0] if len(same) == 1 else None


def with_name(friends: Sequence[Friend], name: str) -> list[Friend]:
    """Who has this name: the one with exactly that, or everyone with it as a first name. Both what the
    guest calls them and the username they chose will do."""
    name, names = _clean(name), shown(friends)
    known = [(friend, {_clean(friend.name), _clean(names[friend.id])}) for friend in friends]
    whole = [friend for friend, called in known if name in called]
    return whole[:1] or [friend for friend, called in known if name in {one.split()[0] for one in called}]


def sounding_like(friends: Iterable[Friend], name: str) -> list[Friend]:
    """Friends who could be meant by a name that isn't quite theirs: "Raul" for Rahul, or the two people
    called Rahul when only the first name was said."""
    return [friend for friend in friends if sound_alike(friend.name, name)]


def recognise(draft: Draft, friends: Sequence[Friend], as_called: bool = False) -> None:
    """Marks which people on a split are friends, and gives everyone a colour that stays theirs.

    `as_called` is for the models: with the names the guest says, not the usernames on screen."""
    here = {friend.id: friend for friend in friends}
    names = {friend.id: friend.name for friend in friends} if as_called else shown(friends)
    others = [person for person in draft.people if person.id != ME]
    taken = {person.friend for person in others if person.friend in here}
    for person in others:
        friend = here.get(person.friend) if person.friend else None
        if not friend:
            friend = find([one for one in friends if one.id not in taken], person.name)
        person.friend = friend.id if friend else None
        if friend:
            taken.add(friend.id)
            person.name, person.colour = names[friend.id], friend.colour
            person.face = someone(friend, person.name).face
    for person in draft.people:
        if person.id == ME:
            person.friend, person.colour = None, 1
        elif not person.colour or person.colour == 1:
            person.colour = free_colour(friends, others)


def as_called(draft: Draft, friends: Sequence[Friend]) -> Draft:
    """For PaiSay's replies: with the names the guest says, which sound better than usernames."""
    draft = draft.model_copy(deep=True)
    recognise(draft, friends, as_called=True)
    return draft


def show_my_face(draft: Draft, user: User) -> None:
    """The guest's portrait is kept with them and not on the split, so changing it changes it everywhere."""
    for person in draft.people:
        if person.id == ME:
            person.face = user.face


def free_colour(friends: Iterable[Friend], here: Iterable[Person] = ()) -> int:
    """One that nobody in front of us has, and then the one that the fewest friends have."""
    on_screen = Counter(person.colour for person in here)
    in_all = Counter(friend.colour for friend in friends)
    return min(COLOURS, key=lambda colour: (on_screen[colour], in_all[colour], colour))


def become_friends(db: Session, user_id: uuid.UUID, draft: Draft) -> None:
    """Makes a friend of everyone on the split who isn't one yet."""
    recognise(draft, friends_of(db, user_id))
    for person in draft.people:
        if person.id != ME and not person.friend:
            friend = Friend(user_id=user_id, name=person.name, colour=person.colour, face=person.face)
            db.add(friend)
            db.flush()
            person.friend = friend.id


def _clean(name: str) -> str:
    return " ".join(name.split()).casefold()


# Spellings of the same sound, as Indian names are written in Latin letters
_SAME = [
    ("ph", "f"), ("h", ""), ("ck", "k"), ("ee", "i"), ("oo", "u"), ("ou", "u"), ("ai", "e"), ("ei", "e"),
    ("au", "o"), ("w", "v"), ("z", "j"), ("q", "k"), ("x", "ks"), ("y", "i"),
]  # fmt: skip


def _sound(name: str) -> str:
    letters = unicodedata.normalize("NFKD", name.casefold())
    letters = re.sub(r"[^a-z]", "", letters)
    for one, other in _SAME:
        letters = letters.replace(one, other)
    return re.sub(r"(.)\1+", r"\1", letters)


def sound_alike(one: str, other: str) -> bool:
    """The same first name, give or take one vowel."""
    (first, *rest), (second, *more) = _clean(one).split(), _clean(other).split()
    a, b = _sound(first), _sound(second)
    if not a or not b:  # not in Latin letters
        return first == second
    if rest and more and _sound(" ".join(rest)) != _sound(" ".join(more)):
        return False  # Rahul Sharma isn't Rahul Verma
    if a == b:
        return True
    without_vowels = [re.sub(r"[aeiou]", "", sound) for sound in (a, b)]
    return min(len(a), len(b)) >= 3 and without_vowels[0] == without_vowels[1] and _one_apart(a, b)


def _one_apart(a: str, b: str) -> bool:
    if len(a) > len(b):
        a, b = b, a
    if len(b) - len(a) > 1:
        return False
    start = next((n for n, (x, y) in enumerate(zip(a, b, strict=False)) if x != y), len(a))
    return a[start + 1 :] == b[start + 1 :] if len(a) == len(b) else a[start:] == b[start + 1 :]
