"""How well real sentences turn into the right split. Models vary a little, so it's a score."""

import time
from concurrent.futures import ThreadPoolExecutor
from fractions import Fraction

from server.splits.draft import Draft, Item, Person
from server.splits.prompts import Turn
from server.splits.understand import understand
from tests.live.sentences import CASES, START, wrong


def test_two_pieces_of_momos_are_not_two_plates():
    draft = Draft(
        people=[Person(id="me", name="Me"), Person(id="p2", name="Rahul")],
        items=[
            Item(id="i1", name="Veg Steam Momos", quantity=2, amount=240_00),
            Item(id="i2", name="Butter Naan", quantity=4, amount=200_00),
        ],
    )
    rest = understand(
        draft, Turn(START, "I had one piece of momos and the rest was Rahul's"), "en-IN"
    ).changes
    assert rest.problems == ["How many pieces of the Veg Steam Momos did Rahul have?"]
    for said in ("I had two pieces of the momos", "Rahul had six pieces of the momos"):
        draft = understand(draft, Turn(START, said), "en-IN").changes.draft
    assert draft.items[0].had == {"me": Fraction(1, 2), "p2": Fraction(3, 2)}


def test_nine_in_ten_sentences_are_understood():
    with ThreadPoolExecutor(8) as pool:
        running = []
        for case in CASES:
            running.append(pool.submit(wrong, case))
            # Sarvam-105B allows 60 calls a minute on pay as you go, and a sentence takes one to three
            time.sleep(1.3)
        results = [one.result() for one in running]
    times = sorted(took for _, took in results)
    print(f"\nHalf within {times[len(times) // 2]:.1f}s, slowest {times[-1]:.1f}s")
    missed = 0
    for (said, *_), (faults, _) in zip(CASES, results, strict=True):
        if faults:
            missed += 1
            said = said if isinstance(said, str) else ". ".join(said)
            print(f"{said[:90]}\n    " + "\n    ".join(faults))
    print(f"Understood {len(CASES) - missed} of {len(CASES)} sentences")
    assert missed <= len(CASES) // 10, f"{missed} of {len(CASES)} went wrong"
