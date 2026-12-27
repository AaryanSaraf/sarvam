"""Replies in ten languages. The amount and who owes whom have to come through."""

from concurrent.futures import ThreadPoolExecutor

import pytest

from server.splits.replies import _OWING, _OWING_LIKE_THIS, _is_swapped, in_their_language

LINES = (
    "Rahul owes you ₹410. Shall I remind Rahul?",
    "You owe Asha ₹430.",
    "Rahul paid you ₹100, so ₹310 is left. Shall I save it?",
)


def test_a_line_that_swaps_who_owes_is_caught():
    other_way = "Karan owes you ₹90. You owe Priya ₹350."
    with ThreadPoolExecutor(3) as pool:
        right = list(pool.map(lambda said: _is_swapped(_OWING, said), _OWING_LIKE_THIS.values()))
        wrong = list(pool.map(lambda said: _is_swapped(other_way, said), _OWING_LIKE_THIS.values()))
    assert (right, wrong) == ([False] * 10, [True] * 10)


@pytest.mark.parametrize("line", LINES)
def test_money_is_talked_about_in_their_language(line):
    with ThreadPoolExecutor(3) as pool:
        said = {to: pool.submit(in_their_language, line, to) for to in _OWING_LIKE_THIS}
    # It's left in English when the amount or the direction came out wrong
    assert [to for to, reply in said.items() if reply.result() == line] == []
