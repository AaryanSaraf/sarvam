from fractions import Fraction

import pytest

from server.splits.changes import Changes, paise
from server.splits.draft import Draft, Extra, Item, Person
from server.splits.hearing import Reply

HALF, THIRD = Fraction(1, 2), Fraction(1, 3)


def table(**had):
    return Draft(
        people=[Person(id="me", name="Me"), Person(id="p2", name="Rahul"), Person(id="p3", name="Priya")],
        items=[
            Item(id="i1", name="Paneer", amount=300_00, quantity=1, had=had.get("i1", {})),
            Item(id="i2", name="Naan", amount=200_00, quantity=4, had=had.get("i2", {})),
        ],
        total=500_00,
    )


def who(draft, **reply):
    changes = Changes(draft)
    changes.add_who(Reply(reply))
    return changes


def had(changes, item_id):
    names = {person.id: person.name for person in changes.draft.people}
    item = next(item for item in changes.draft.items if item.id == item_id)
    return {names[person]: units for person, units in item.had.items()}


@pytest.mark.parametrize(
    "entries,want",
    [
        ([{"people": ["everyone"], "units": "all"}], {"Me": THIRD, "Rahul": THIRD, "Priya": THIRD}),
        (
            [{"people": ["Rahul", "Me"], "units": "all", "ratio": ["2", "1"]}],
            {"Rahul": 2 * THIRD, "Me": THIRD},
        ),
        (
            [{"people": ["Rahul"], "units": "60%"}, {"people": ["Me"], "units": "rest"}],
            {"Rahul": Fraction(3, 5), "Me": Fraction(2, 5)},
        ),
        (
            [{"people": ["Rahul", "Me"], "units": "40%", "ratio": ["60%", "40%"]}],
            {"Rahul": Fraction(3, 5), "Me": Fraction(2, 5)},
        ),
        ([{"people": ["Rahul", "Me"], "units": "1/2"}], {"Rahul": HALF, "Me": HALF}),
        # Two bowls each of one bowl isn't possible, so numbers on a single item are portions
        (
            [{"people": ["Rahul"], "units": 2}, {"people": ["Me"], "units": 1}],
            {"Rahul": 2 * THIRD, "Me": THIRD},
        ),
        ([{"people": ["rahul "], "units": ""}], {"Rahul": Fraction(1)}),
    ],
)
def test_sharing_one_plate(entries, want):
    assert had(who(table(), had=[{"item": "i1", **entry} for entry in entries]), "i1") == want


@pytest.mark.parametrize(
    "entries,want",
    [
        # "Two for Rahul, one each for us" gets noted as a ratio, with or without the 2
        ([{"people": ["Rahul", "Me", "Priya"], "units": "2", "ratio": [2, 1, 1]}], [2, 1, 1]),
        ([{"people": ["Rahul", "Me", "Priya"], "units": "all", "ratio": [2, 1, 1]}], [2, 1, 1]),
        # "Mostly Rahul, like three quarters, and I had the rest"
        ([{"people": ["Rahul"], "units": "3/4"}, {"people": ["Me"], "units": "1/4"}], [3, 1]),
        # Half a naan is just that
        ([{"people": ["Rahul"], "units": "1/2"}], [HALF]),
    ],
)
def test_sharing_four_of_something(entries, want):
    found = had(who(table(), had=[{"item": "i2", **entry} for entry in entries]), "i2")
    assert found == dict(zip(("Rahul", "Me", "Priya"), want, strict=False))


def test_counts_leave_other_people_alone():
    changes = who(table(i2={"p2": 2, "me": 1}), had=[{"item": "i2", "people": ["Rahul"], "units": "3"}])
    assert had(changes, "i2") == {"Rahul": 3, "Me": 1}


def test_all_replaces_who_had_it():
    changes = who(table(i1={"p2": 1}), had=[{"item": "i1", "people": ["Priya"], "units": "all"}])
    assert had(changes, "i1") == {"Priya": 1}


def test_each_gives_everyone_their_own():
    changes = who(table(), had=[{"item": "i2", "people": ["Me", "Rahul"], "units": "2", "each": True}])
    assert had(changes, "i2") == {"Me": 2, "Rahul": 2}


def test_joining_a_plate_that_was_already_shared_out():
    halves = {"item": "i1", "people": ["Me", "Rahul"], "units": "1/2", "each": True}
    changes = who(table(), had=[halves, {"item": "i1", "people": ["Priya"], "units": "all"}])
    assert had(changes, "i1") == {"Me": THIRD, "Rahul": THIRD, "Priya": THIRD}
    assert not changes.problems


def test_everything_left_fills_the_gaps_and_nothing_else():
    changes = who(table(i1={"p2": 1}, i2={"p2": 1}), everything_left=["Me", "Priya"])
    assert had(changes, "i1") == {"Rahul": 1}
    assert had(changes, "i2") == {"Rahul": 1, "Me": Fraction(3, 2), "Priya": Fraction(3, 2)}


@pytest.mark.parametrize("units", ["ek", "one and a half", "-1", "1/0"])
def test_an_amount_that_makes_no_sense_asks(units):
    changes = who(table(i2={"me": 2}), had=[{"item": "i2", "people": ["Rahul"], "units": units}])
    assert had(changes, "i2") == {"Me": 2}
    assert changes.problems == ["How much of the Naan did Rahul have?"]


def test_having_none_takes_someone_off():
    changes = who(table(i2={"me": 2, "p2": 1}), had=[{"item": "i2", "people": ["Rahul"], "units": "0"}])
    assert had(changes, "i2") == {"Me": 2} and not changes.problems


def test_names_that_are_not_names_are_left_out():
    changes = who(table(), people=[None, {"name": "Neha"}, " ", "Asha"])
    assert [person.name for person in changes.draft.people] == ["Me", "Rahul", "Priya", "Asha"]
    assert changes.problems


def test_redoing_one_item_does_not_redo_the_names():
    changes = who(table(), rename=[{"from": "Rahul", "to": "Rohit"}])
    again = {
        "rename": [{"from": "Rahul", "to": "Rohit"}],
        "had": [{"item": "i1", "people": ["Rohit"], "units": "all"}],
    }
    changes.add_who(Reply(again), only={"i1"})
    assert had(changes, "i1") == {"Rohit": 1} and not changes.problems


def test_new_people_get_a_seat_once():
    changes = who(table(), people=["Amit", "rahul"], had=[{"item": "i1", "people": ["amit"], "units": "all"}])
    assert [person.name for person in changes.draft.people] == ["Me", "Rahul", "Priya", "Amit"]
    assert had(changes, "i1") == {"Amit": 1}


def test_an_item_can_be_called_by_its_name():
    assert had(who(table(), had=[{"item": "NAAN", "people": ["Me"], "units": "1"}]), "i2") == {"Me": 1}


def test_what_does_not_fit_becomes_a_question():
    changes = who(table(), had=[{"item": "i9", "people": ["Me"]}, {"item": "i1"}])
    assert changes.draft == table()
    assert len(changes.problems) == 2


def test_someone_who_was_not_there_takes_only_their_own_cashback():
    draft = table(i1={"p2": HALF, "p3": HALF})
    draft.extras = [
        Extra(id="x1", kind="cashback", name="Card", amount=10_00, people=["p2"]),
        Extra(id="x2", kind="discount", name="Offer", percent=10, people=["p2", "p3"]),
    ]
    changes = who(draft, left=["Rahul"])
    assert had(changes, "i1") == {"Priya": 1}
    assert [(extra.id, extra.people) for extra in changes.draft.extras] == [("x2", ["p3"])]


def test_only_a_shared_plate_grows_when_someone_did_not_have_it():
    before = table(i1={"me": THIRD, "p2": THIRD, "p3": THIRD}, i2={"me": 2, "p2": 2})
    changes = who(before, not_had=[{"item": "i1", "people": ["Me"]}, {"item": "i2", "people": ["Me"]}])
    assert had(changes, "i1") == {"Rahul": HALF, "Priya": HALF}
    assert had(changes, "i2") == {"Rahul": 2}


def test_renaming_to_a_name_that_is_taken_asks():
    changes = who(table(), rename=[{"from": "Rahul", "to": "Priya"}])
    assert changes.draft == table() and changes.problems


def money(draft, **reply):
    changes = Changes(draft)
    changes.add_money(Reply(reply))
    return changes


def test_a_discount_with_a_limit():
    (extra,) = money(table(), money=[{"kind": "discount", "percent": "30%", "up_to": "150"}]).draft.extras
    assert (extra.percent, extra.up_to, extra.name, extra.printed) == (30, 150_00, "Discount", False)


def test_saying_a_discount_twice_does_not_double_it():
    again = {"kind": "discount", "amount": "100"}
    draft = money(table(), money=[again]).draft
    assert len(money(draft, money=[again]).draft.extras) == 1


def test_changing_and_removing_by_id():
    draft = money(table(), money=[{"kind": "cashback", "amount": "50", "people": ["Rahul"]}]).draft
    changed = money(draft, money=[{"id": "x1", "amount": "80"}]).draft
    assert (changed.extras[0].amount, changed.extras[0].people) == (80_00, ["p2"])
    assert money(draft, money=[{"id": "x1", "remove": True}]).draft.extras == []


def test_removing_a_printed_charge_lowers_the_total():
    draft = table()
    draft.extras, draft.total = (
        [Extra(id="x1", kind="charge", name="Service", amount=50_00, printed=True)],
        550_00,
    )
    after = money(draft, money=[{"id": "x1", "remove": True}]).draft
    assert (after.extras, after.total) == ([], 500_00)


@pytest.mark.parametrize(
    "bad",
    [
        {"kind": "tip"},
        {"kind": "tip", "amount": "some"},
        {"amount": "5"},
        {"kind": "discount", "percent": "300"},
    ],
)
def test_money_without_a_usable_size_asks(bad):
    changes = money(table(), money=[bad])
    assert changes.draft.extras == [] and changes.problems


@pytest.mark.parametrize("said,kept", [("450", 450_00), ("4", None), ("90000", None), ("lots", None)])
def test_an_unlikely_amount_paid_asks(said, kept):
    changes = money(table(), paid=said)
    assert changes.draft.paid == kept
    assert bool(changes.problems) == (kept is None)


def test_correcting_the_bill_moves_its_total():
    changes = Changes(table())
    changes.add_bill(
        Reply(
            {
                "bill": [
                    {"item": "i2", "quantity": "2", "amount": "100"},
                    {"item": "new", "name": "Water", "amount": "20"},
                    {"item": "i1", "remove": True},
                ]
            }
        )
    )
    assert [(item.name, item.quantity, item.amount) for item in changes.draft.items] == [
        ("Naan", 2, 100_00),
        ("Water", 1, 20_00),
    ]
    assert changes.draft.total == 120_00


def test_a_dish_taken_off_the_bill_is_not_asked_about():
    changes = Changes(table())
    changes.add_bill(Reply({"bill": [{"item": "i2", "remove": True}]}))
    changes.add_who(Reply({"not_had": [{"item": "naan"}], "had": [{"item": "i2", "people": ["Me"]}]}))
    assert [item.name for item in changes.draft.items] == ["Paneer"]
    assert changes.problems == []


def test_an_item_in_question_is_not_part_of_the_rest():
    changes = Changes(table())
    changes.sweep(["me"], besides={"i1"})
    assert had(changes, "i1") == {}
    assert had(changes, "i2") == {"Me": 4}


def test_the_rest_was_mine_only_changes_items_that_were_named():
    changes = Changes(table(i1={"p2": 1}, i2={"p2": 1}))
    every_item_again = [
        {"item": "i1", "people": ["Me"], "units": "all"},
        {"item": "i2", "people": ["Rahul"], "units": 2},
    ]
    changes.add_who(
        Reply({"had": every_item_again, "everything_left": ["Me"]}), named={"i2"}, keep_others=True
    )
    assert had(changes, "i1") == {"Rahul": 1}
    assert had(changes, "i2") == {"Rahul": 2, "Me": 2}


@pytest.mark.parametrize(
    "said,want",
    [
        ("1,169.50", 116950),
        ("Rs. 40", 4000),
        ("₹1,00,000", 10000000),
        ("12/-", 1200),
        ("", None),
        ("ten", None),
        ("NaN", None),
        ("1e999", None),
    ],
)
def test_reading_amounts(said, want):
    assert paise(said) == want
