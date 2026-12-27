"""Whether a new name gets the hint that it could be a friend, against the real Prism."""

import uuid
from concurrent.futures import ThreadPoolExecutor

from server.ledger.alike import could_be
from server.models import Friend
from tests.live.names import SAME, SOMEONE_ELSE


def _hinted(pair):
    said, name = pair
    return bool(could_be([Friend(id=uuid.uuid4(), name=name, colour=2)], said))


def test_a_nickname_gets_a_hint_and_another_name_does_not():
    with ThreadPoolExecutor(8) as pool:
        same, others = list(pool.map(_hinted, SAME)), list(pool.map(_hinted, SOMEONE_ELSE))
    missed = [pair for pair, hint in zip(SAME, same, strict=True) if not hint]
    wrong = [pair for pair, hint in zip(SOMEONE_ELSE, others, strict=True) if hint]
    print(f"\nNames: {len(SAME) - len(missed)} of {len(SAME)} hinted, missed {missed}")
    print(f"{len(wrong)} of {len(SOMEONE_ELSE)} hinted for nothing: {wrong}")
    assert len(missed) <= len(SAME) // 3 and len(wrong) <= len(SOMEONE_ELSE) // 5
