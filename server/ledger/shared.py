"""An expense a friend added, from the side of someone else who's in it. It can be seen and not changed."""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from server.ledger import people
from server.ledger.book import Book
from server.models import Expense, Split, User
from server.splits.draft import ME, Draft, new_id
from server.splits.replies import Next
from server.splits.sums import work_out
from server.splits.talk import Talk, View


def view(db: Session, user: User, split_id: uuid.UUID) -> View | None:
    """None when it's the guest's own, or nothing they're part of."""
    expense = db.scalar(select(Expense).where(Expense.split_id == split_id, Expense.user_id != user.id))
    if not expense:
        return None
    book = Book(db, user)
    if str(expense.id) not in book.expenses:
        return None
    # As it was saved: what its owner is still changing isn't in anyone's balance yet
    draft = _from_their_side(Draft.model_validate(expense.draft), book, expense.user_id)
    return View(
        id=split_id,
        version=db.get(Split, split_id).version,
        stage="split",
        problem=None,
        draft=draft,
        sums=work_out(draft),
        talk=Talk(),
        next=Next("done", ""),
        can_undo=False,
        day=expense.day,
        group=book.group(str(expense.group_id)) if expense.group_id else None,
        saved="yes",
        by=book.friends[book.who(expense.user_id, None)].name,
    )


def _from_their_side(draft: Draft, book: Book, owner: uuid.UUID) -> Draft:
    """The same split, with whoever is looking as "me". The people stay in order, so the odd paise do too."""
    who = {person.id: book.who(owner, person.friend) for person in draft.people}
    mine = next(id_ for id_, one in who.items() if one == ME)
    swap = {mine: ME, ME: new_id("p", draft.people)}

    def turned(ids: dict) -> dict:
        return {swap.get(id_, id_): value for id_, value in ids.items()}

    seen = []
    for person in draft.people:
        one = book.friends.get(who[person.id])
        person.id = swap.get(person.id, person.id)
        if person.id == ME:
            person.name, person.face, person.colour, person.friend = "Me", None, 1, None
            continue
        person.name, person.face = one.name, one.face
        person.friend = one.id if one.mine else None
        taken = one.colour == 1 or one.colour in {other.colour for other in seen}
        person.colour = people.free_colour((), seen) if taken else one.colour
        seen.append(person)
    for item in draft.items:
        item.had, item.pieces, item.fixed = turned(item.had), turned(item.pieces), turned(item.fixed)
    for extra in draft.extras:
        extra.people = [swap.get(id_, id_) for id_ in extra.people]
    draft.paid_by = swap.get(draft.paid_by, draft.paid_by)
    return draft
