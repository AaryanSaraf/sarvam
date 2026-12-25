import random

import pytest

from app import split


def make(items, paid=None, members=("Asha", "Bilal", "Chitra")):
    items = [{"id": f"i{n}", "name": name, "qty": q, "amount": a} for n, (name, q, a) in enumerate(items)]
    total = sum(i["amount"] for i in items)
    return {
        "items": items, "claims": [], "members": list(members), "charges": [], "subtotal": None,
        "printed_total": total, "paid": total if paid is None else paid,
    }


def test_discount_is_spread_by_what_people_ate():
    t = make([("Biryani", 1, 40000), ("Paneer", 1, 30000), ("Coke", 1, 10000)], paid=56000)  # 30% off
    split.claim(t, "i0", ["Asha"])
    split.claim(t, "i1", ["Asha", "Bilal", "Chitra"])
    split.claim(t, "i2", ["Bilal"])
    r = split.compute(t)
    assert r["people"] == {"Asha": 35000, "Bilal": 14000, "Chitra": 7000}
    assert r["settled"]


def test_unclaimed_units_are_reported():
    t = make([("Naan", 4, 24000)])
    split.claim(t, "i0", ["Asha"], 2)
    r = split.compute(t)
    assert r["items"][0]["left"] == 2 and r["unclaimed"] == 12000 and not r["settled"]


def test_two_people_claiming_one_dish_clash_then_share():
    t = make([("Biryani", 1, 40000)])
    split.claim(t, "i0", ["Asha"])
    split.claim(t, "i0", ["Bilal"])
    assert split.compute(t)["items"][0]["over"] == 1
    split.share_all(t, "i0")
    r = split.compute(t)
    assert r["settled"] and r["people"]["Asha"] == r["people"]["Bilal"] == 20000


def test_me_too_joins_the_shared_portion():
    t = make([("Paneer", 1, 30000)])
    split.claim(t, "i0", ["Asha"], shared=True)
    split.claim(t, "i0", ["Bilal"], shared=True)
    split.claim(t, "i0", ["Asha"])  # repeating yourself changes nothing
    assert t["claims"] == [{"item": "i0", "units": "1", "people": ["Asha", "Bilal"], "shared": True}]


def test_new_count_replaces_old_and_release_removes():
    t = make([("Naan", 4, 24000)])
    split.claim(t, "i0", ["Asha"], 3)
    split.claim(t, "i0", ["Asha"], 1)
    assert split.claimed_units(t, "i0") == 1
    split.release(t, "i0", ["Asha"])
    assert t["claims"] == []


def test_sharing_takes_what_is_left():
    t = make([("Naan", 4, 24000)])
    split.claim(t, "i0", ["Asha"], 1)
    split.claim(t, "i0", ["Bilal", "Chitra"])
    assert split.compute(t)["people"] == {"Asha": 6000, "Bilal": 9000, "Chitra": 9000}


@pytest.mark.parametrize("bad", ["nan", "inf", "-1", "0", "lots", 10**9])
def test_bad_units_are_ignored(bad):
    assert split.to_units(bad) is None


def test_shares_always_add_up_to_what_was_paid():
    rng = random.Random(7)
    people = ["Asha", "Bilal", "Chitra", "Dev", "Esha"]
    for _ in range(2000):
        t = make(
            [("x", rng.randint(1, 6), rng.randint(1, 99999)) for _ in range(rng.randint(1, 9))],
            paid=rng.randint(0, 500000), members=people,
        )
        for _ in range(rng.randint(0, 25)):
            who = rng.sample(people, rng.randint(1, 5))
            item = rng.choice(t["items"])["id"]
            act = rng.random()
            if act < 0.75:
                split.claim(t, item, who, rng.choice([None, 0.5, 1, 2, 3]), rng.random() < 0.4)
            elif act < 0.9:
                split.release(t, item, who)
            else:
                split.share_all(t, item)
        r = split.compute(t)
        assert sum(r["people"].values()) + r["unclaimed"] == t["paid"]
        assert min(r["people"].values()) >= 0


def test_misread_bill_is_flagged():
    t = make([("Biryani", 1, 40000)])
    assert split.bill_warning(t) is None
    t["printed_total"], t["charges"] = 42000, [{"name": "GST", "amount": 2000}]
    assert split.bill_warning(t) is None
    t["items"][0]["amount"] = 4000
    assert "doesn't match" in split.bill_warning(t)
