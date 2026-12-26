"""How well real sentences turn into the right split. Models vary a little, so it's a score."""

import time
from concurrent.futures import ThreadPoolExecutor

from tests.live.sentences import CASES, wrong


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
