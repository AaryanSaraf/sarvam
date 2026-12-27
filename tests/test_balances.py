"""Who owes whom. The first example is the one on the design canvas, so its screens and this agree."""

import random

from server.ledger.balances import Paid, Reason, Spent, Transfer, nets, settle, why, with_me

FOUR = ("me", "rahul", "priya", "karan")


def spent(id, paid_by, total, people=FOUR, group="goa"):
    return Spent(id, group, paid_by, dict.fromkeys(people, total // len(people)))


GOA = [
    spent("villa", "me", 4800_00),
    spent("shack", "priya", 1520_00),
    spent("scooters", "me", 1600_00),
    spent("petrol", "karan", 1120_00),
    spent("thali", "me", 960_00),
]


def test_a_trip_settles_the_way_the_design_shows_it():
    assert nets(GOA, []) == {"me": 4860_00, "rahul": -2500_00, "priya": -980_00, "karan": -1380_00}
    assert settle(nets(GOA, [])) == [
        Transfer("rahul", "me", 2500_00),
        Transfer("karan", "me", 1380_00),
        Transfer("priya", "me", 980_00),
    ]
    assert with_me(GOA, []) == {
        "rahul": {"goa": 2500_00},
        "karan": {"goa": 1380_00},
        "priya": {"goa": 980_00},
    }


def test_what_someone_owes_is_explained_by_their_share_of_each_expense():
    reasons = why("rahul", "me", "goa", GOA, [])
    assert {reason.id: reason.amount for reason in reasons} == {
        "villa": 1200_00,
        "shack": 380_00,
        "scooters": 400_00,
        "petrol": 280_00,
        "thali": 240_00,
    }
    # Karan paid for the petrol, so that counts for him
    assert Reason("expense", "petrol", 280_00 - 1120_00) in why("karan", "me", "goa", GOA, [])


def test_paying_back_part_leaves_the_rest_and_paying_it_all_clears_it():
    part = [Paid("p", "goa", "rahul", "me", 1000_00)]
    assert with_me(GOA, part)["rahul"] == {"goa": 1500_00}
    assert Reason("payment", "p", -1000_00) in why("rahul", "me", "goa", GOA, part)
    assert "rahul" not in with_me(GOA, [Paid("p", "goa", "rahul", "me", 2500_00)])


def test_outside_a_group_it_is_only_between_the_two_it_happened_to():
    dinner = [
        Spent("dinner", None, "priya", {"me": 300_00, "rahul": 200_00, "priya": 100_00}),
        Spent("cab", None, "me", {"me": 60_00, "rahul": 60_00}),
    ]
    assert with_me(dinner, []) == {"priya": {None: -300_00}, "rahul": {None: 60_00}}
    assert why("rahul", "me", None, dinner, []) == [Reason("expense", "cab", 60_00)]
    assert why("me", "priya", None, dinner, []) == [Reason("expense", "dinner", 300_00)]


def test_groups_are_kept_apart():
    flat = [Spent("wifi", "flat", "tara", {"me": 150_00, "tara": 150_00})]
    both = with_me(GOA + flat, [])
    assert both["tara"] == {"flat": -150_00} and both["rahul"] == {"goa": 2500_00}


def test_two_debts_that_match_are_cleared_together():
    assert settle({"a": 500, "b": 300, "c": -300, "d": -500}) == [
        Transfer("d", "a", 500),
        Transfer("c", "b", 300),
    ]


def test_everything_adds_up_whatever_happened():
    chance = random.Random(7)
    people = ["me", *"abcdef"]
    for _ in range(300):
        group = chance.choice([None, "g"])
        here = chance.sample(people, chance.randint(2, len(people)))
        bills = [
            Spent(f"e{n}", group, chance.choice(here), {who: chance.randint(0, 999_99) for who in here})
            for n in range(chance.randint(1, 8))
        ]
        back = [
            Paid(f"p{n}", group, *chance.sample(here, 2), chance.randint(1, 500_00))
            for n in range(chance.randint(0, 4))
        ]
        net = nets(bills, back)
        assert sum(net.values()) == 0
        transfers = settle(net)
        assert len(transfers) < max(len([who for who in net if net[who]]), 1)
        left = dict(net)
        for one in transfers:
            assert one.amount > 0
            left[one.by] += one.amount
            left[one.to] -= one.amount
        assert not any(left.values())

        owes = with_me(bills, back)
        if group:
            # What the guest gets from everyone is what they're owed in all
            assert sum(sum(by.values()) for by in owes.values()) == net.get("me", 0)
        for friend, by in owes.items():
            amount = by.get(group, 0)
            who, whom = (friend, "me") if amount >= 0 else ("me", friend)
            assert sum(reason.amount for reason in why(who, whom, group, bills, back)) == abs(amount)
