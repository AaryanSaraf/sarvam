"""Whether somebody new on a split could be a friend already. It's only ever a hint: the name stays as it
was said until the person taps the friend."""

from collections.abc import Sequence

from server.ledger.people import shown, sounding_like
from server.models import Friend
from server.sarvam.decide import decide

MOST = 3  # to choose from

# On 111 pairs of names on 2026-12-27, 45 of the 53 that are the same person get a hint at this chance, and
# so do 5 of the 58 that aren't. tests/live/names.py has the 36 that weren't used to choose the question
LIKELY = 0.5
_SAME = (
    "Is name_said likely to be another way of saying the name {}: a nickname, a short form, with a title "
    "like bhai or didi, or in another script? Two different names that only look or sound a little alike "
    "don't count."
)


def could_be(friends: Sequence[Friend], name: str) -> list[Friend]:
    """The likeliest first. Code finds other spellings, and Prism the nicknames and other scripts."""
    if not friends or (alike := sounding_like(friends, name)):
        return alike[:MOST] if friends else []
    names = shown(friends)
    questions = {str(friend.id): _SAME.format(friend.name) for friend in friends}
    questions |= {
        f"{friend.id} chosen": _SAME.format(names[friend.id])
        for friend in friends
        if names[friend.id] != friend.name
    }
    chance, _ = decide({"name_said": name}, questions)
    best = {one: max(chance[str(one.id)], chance.get(f"{one.id} chosen", 0)) for one in friends}
    return sorted((one for one in friends if best[one] >= LIKELY), key=lambda one: -best[one])[:MOST]
