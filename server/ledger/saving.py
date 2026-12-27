"""A split becomes an expense when the person says so, and only then does it count.

The expense keeps the split as it was saved, and the one before that. So the same split can be
corrected and saved again, and any save can be undone.
"""

import uuid
from typing import Literal

from sqlalchemy import exists, or_, select
from sqlalchemy.orm import Session

from server.ledger.days import in_india
from server.ledger.people import become_friends
from server.models import (
    Expense,
    ExpenseShare,
    Friend,
    GroupMember,
    Invite,
    Payment,
    PaymentLink,
    Split,
    User,
)
from server.splits.draft import ME, Draft
from server.splits.sums import work_out


def not_yet(draft: Draft) -> str | None:
    """Why this can't be saved, for the person to put right. None when it can be."""
    sums = work_out(draft)
    if not sums.total:
        return "There's no amount yet. How much was it?"
    if sums.unassigned or any(item.left or item.over for item in sums.items):
        return "Some of it isn't anyone's yet. Who had what's left?"
    if draft.paid_by is None:
        return "Who paid? Say it, or pick them."
    if not any(person.amount for person in sums.people if person.id != draft.paid_by):
        return "Nobody owes anybody for this one, so there's nothing to save."
    return None


def expense_of(db: Session, split: Split) -> Expense | None:
    return db.scalar(select(Expense).where(Expense.split_id == split.id))


def how_saved(db: Session, split: Split, draft: Draft) -> Literal["no", "changed", "yes"]:
    expense = expense_of(db, split)
    if not expense:
        return "no"
    return "yes" if _what_counts(draft) == _what_counts(Draft.model_validate(expense.draft)) else "changed"


def _what_counts(draft: Draft) -> Draft:
    """Without how people look and what they're called, which change on a friend and not on a split."""
    looks = {"name": "Someone", "face": None, "colour": None}
    return draft.model_copy(update={"people": [one.model_copy(update=looks) for one in draft.people]})


def save(db: Session, user: User, split: Split) -> None:
    """Puts it in the ledger, or puts right what's there. The caller has checked `not_yet`."""
    db.execute(select(User).where(User.id == user.id).with_for_update())  # one save at a time
    draft = Draft.model_validate(split.draft)
    become_friends(db, user.id, draft)
    split.draft = draft.model_dump(mode="json")
    expense = expense_of(db, split)
    if expense:
        expense.before = expense.draft
    else:
        expense = Expense(user_id=user.id, split_id=split.id, before=None)
        db.add(expense)
    _write(db, expense, split, draft)


def undo_save(db: Session, user: User, split: Split) -> None:
    """Back to how it was before the last save. After the first, the split is still there to save again."""
    db.execute(select(User).where(User.id == user.id).with_for_update())
    expense = expense_of(db, split)
    if not expense:
        return
    friends = {share.friend_id for share in expense.shares} | {expense.paid_by}
    if expense.before is None:
        db.delete(expense)
    else:
        split.draft = expense.before
        _write(db, expense, split, Draft.model_validate(expense.before))
        expense.before = None
    # What was said last was about how it was, and so was undo
    split.talk = {"last": {"language": split.talk.get("last", {}).get("language", "en-IN")}}
    split.undo, split.version = [], split.version + 1
    if (user.talk.get("saved") or {}).get("id") == str(split.id):
        user.talk = user.talk | {"saved": None}  # so "undo that" on Home doesn't undo it twice
    db.flush()
    _forget_unused(db, user, friends - {None})


def _write(db: Session, expense: Expense, split: Split, draft: Draft) -> None:
    friends = {person.id: person.friend for person in draft.people}  # none for the guest, who is ME
    expense.what = draft.items[0].name if draft.no_bill else draft.place or "Bill"
    expense.category = draft.category
    expense.day = draft.day or in_india(split.created_at)
    expense.group_id = draft.group
    expense.paid_by = friends[draft.paid_by]
    expense.draft = draft.model_dump(mode="json")
    shares = {person.id: person.amount for person in work_out(draft).people if person.amount}
    expense.shares = [ExpenseShare(friend_id=friends[who], amount=amount) for who, amount in shares.items()]
    if draft.group:
        there = {friends[who] for who in (*shares, draft.paid_by) if who != ME}
        join(db, draft.group, there)


def join(db: Session, group_id: uuid.UUID, friends: set[uuid.UUID]) -> None:
    """Anyone in a group's expense is in the group."""
    already = set(db.scalars(select(GroupMember.friend_id).where(GroupMember.group_id == group_id)))
    db.add_all(GroupMember(group_id=group_id, friend_id=friend) for friend in friends - already)


def _forget_unused(db: Session, user: User, friends: set[uuid.UUID]) -> None:
    """Undoing the save that made a friend takes them out of the list again."""
    for friend in db.scalars(select(Friend).where(Friend.user_id == user.id, Friend.id.in_(friends))):
        used = db.scalar(
            select(
                or_(
                    exists().where(ExpenseShare.friend_id == friend.id),
                    exists().where(Expense.paid_by == friend.id),
                    exists().where(or_(Payment.paid_by == friend.id, Payment.paid_to == friend.id)),
                    exists().where(GroupMember.friend_id == friend.id),
                    exists().where(PaymentLink.friend_id == friend.id),
                    exists().where(Invite.friend_id == friend.id),
                )
            )
        )
        if not used and not friend.account_id:
            db.delete(friend)
