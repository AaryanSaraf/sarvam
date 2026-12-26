from fractions import Fraction

import pytest

from server.splits.changes import Changes, paise
from server.splits.draft import Draft, Extra, Item, Person
from server.splits.hearing import Reply
from server.splits.sums import work_out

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
        ([{"people": ["Rahul"], "share": "3/4"}, {"people": ["Me"], "units": "rest"}], [3, 1]),
        ([{"people": ["Rahul", "Me"], "share": "1/2", "each": True}], [2, 2]),
        # Half a naan is just that
        ([{"people": ["Rahul"], "units": "1/2"}], [HALF]),
    ],
)
def test_sharing_four_of_something(entries, want):
    found = had(who(table(), had=[{"item": "i2", **entry} for entry in entries]), "i2")
    assert found == dict(zip(("Rahul", "Me", "Priya"), want, strict=False))


@pytest.mark.parametrize(("each", "expected"), [(False, 1), (True, HALF)])
def test_one_each_and_one_between_them_can_be_swapped(each, expected):
    """Sarvam-105B mixes them up, so when Prism doubts one of them we try the other."""
    changes = Changes(table())
    entry = {"item": "i2", "people": ["Me", "Rahul"], "units": "1", "each": each}
    changes.add_who(Reply({"had": [entry]}), swap_each=True)
    assert had(changes, "i2") == {"Me": expected, "Rahul": expected}


@pytest.mark.parametrize(
    ("item", "number", "question"),
    [
        ("i2", {"units": "1"}, "Did you and Rahul have 1 Naan each, or 1 between you?"),
        ("i1", {"pieces": "2"}, "Did you and Rahul have 2 pieces of the Paneer each, or 2 between you?"),
    ],
)
def test_it_asks_whether_that_was_each_or_between_them(item, number, question):
    reply = Reply({"had": [{"item": item, "people": ["Me", "Rahul"]} | number]})
    changes, other = Changes(table()), Changes(table())
    changes.add_who(reply)
    other.add_who(reply, swap_each=True)
    changes.ask_each(reply, other.draft, {item})
    assert changes.problems == [question]


def test_what_is_the_same_either_way_is_kept():
    """ "Rahul and Priya split one naan, I had two" """
    mine = {"item": "i2", "people": ["Me"], "units": "2"}
    reply = Reply({"had": [mine, {"item": "i2", "people": ["Rahul", "Priya"], "units": "1"}]})
    changes, other = Changes(table()), Changes(table())
    changes.add_who(reply)
    other.add_who(reply, swap_each=True)
    changes.ask_each(reply, other.draft, {"i2"})
    assert had(changes, "i2") == {"Me": 2}
    assert changes.problems == ["Did Rahul and Priya have 1 Naan each, or 1 between them?"]


def test_sharing_one_of_four_leaves_three():
    """ "Rahul and I shared one" is about one naan, not all of them."""
    changes = who(table(), had=[{"item": "i2", "people": ["Rahul", "Me"], "units": "1"}])
    assert had(changes, "i2") == {"Rahul": HALF, "Me": HALF}
    assert work_out(changes.draft).items[1].left == 3


def test_pieces_of_a_plate_add_up_from_one_sentence_to_the_next():
    """ "I had 2 pieces", then "Rahul had 4"."""
    first = who(table(), had=[{"item": "i1", "people": ["Me"], "pieces": "2"}])
    saved = Draft.model_validate(first.draft.model_dump(mode="json"))
    second = who(saved, had=[{"item": "i1", "people": ["Rahul"], "units": "4"}])
    assert had(second, "i1") == {"Me": THIRD, "Rahul": 2 * THIRD}


@pytest.mark.parametrize(
    "before,entries,question",
    [
        (
            {},
            [{"people": ["Me"], "pieces": "2"}, {"people": ["Rahul"], "units": "rest"}],
            "How many pieces of the Paneer did Rahul have?",
        ),
        (
            {"me": THIRD, "p2": THIRD, "p3": THIRD},
            [{"people": ["Me"], "pieces": "2"}],
            "How many pieces of the Paneer did Rahul and Priya have?",
        ),
    ],
)
def test_pieces_that_do_not_say_how_many_there_were_ask(before, entries, question):
    changes = who(table(i1=before), had=[{"item": "i1", **entry} for entry in entries])
    assert changes.problems == [question]


def test_two_pieces_are_not_the_whole_plate():
    changes = who(table(), had=[{"item": "i1", "people": ["Me"], "pieces": "2"}])
    assert had(changes, "i1") == {} and not changes.problems


def test_a_few_pieces_of_several_plates_are_not_whole_plates():
    """Two plates of momos: "I had 2 pieces", then "Rahul had 6"."""
    draft = table()
    draft.items[0].quantity = 2
    changes = who(draft, had=[{"item": "i1", "people": ["Me"], "pieces": "2"}])
    assert had(changes, "i1") == {} and changes.draft.items[0].pieces == {"me": 2}
    changes.add_who(Reply({"had": [{"item": "i1", "people": ["Rahul"], "units": "6"}]}))
    assert had(changes, "i1") == {"Me": HALF, "Rahul": Fraction(3, 2)}


@pytest.mark.parametrize("before", [{"p2": Fraction(1)}, {"p2": HALF, "p3": HALF}])
def test_having_one_too_joins_whoever_had_it(before):
    """One coke: "Rahul had one", then "I had one too"."""
    changes = who(table(i1=before), had=[{"item": "i1", "people": ["Me"], "units": "1"}])
    each = Fraction(1, len(before) + 1)
    assert had(changes, "i1") == {"Rahul": each, "Me": each} | ({"Priya": each} if "p3" in before else {})


def test_nobody_had_it_takes_off_the_pieces_too():
    changes = who(table(), had=[{"item": "i1", "people": ["Me"], "pieces": "2"}])
    changes.add_who(Reply({"not_had": [{"item": "i1"}]}))
    assert changes.draft.items[0].pieces == {}


def test_a_new_share_of_a_shared_plate_is_exact_and_the_others_split_the_rest():
    """All three shared it, then "I had half"."""
    shared = table(i1={"me": THIRD, "p2": THIRD, "p3": THIRD})
    changes = who(shared, had=[{"item": "i1", "people": ["Me"], "share": "1/2"}])
    assert had(changes, "i1") == {"Me": HALF, "Rahul": Fraction(1, 4), "Priya": Fraction(1, 4)}


def test_a_new_share_of_a_plate_counted_in_pieces_leaves_the_rest_to_the_others():
    """ "I had 2 pieces", "Rahul had 4", then "I had half"."""
    changes = who(
        table(),
        had=[
            {"item": "i1", "people": ["Me"], "pieces": "2"},
            {"item": "i1", "people": ["Rahul"], "pieces": "4"},
        ],
    )
    changes.add_who(Reply({"had": [{"item": "i1", "people": ["Me"], "share": "1/2"}]}))
    assert had(changes, "i1") == {"Me": HALF, "Rahul": HALF} and changes.problems == []


@pytest.mark.parametrize("share", ["100%", "1"])
def test_all_of_a_plate_counted_in_pieces_is_not_one_piece(share):
    changes = who(table(), had=[{"item": "i1", "people": ["Me", "Rahul"], "pieces": "3", "each": True}])
    changes.add_who(Reply({"had": [{"item": "i1", "people": ["Rahul"], "share": share}]}))
    assert had(changes, "i1") == {"Rahul": 1} and changes.problems == []


def test_a_share_repeated_from_the_notes_is_not_a_new_number():
    """What Sarvam-105B wrote for "Priya only had a quarter", with a third each noted."""
    shared = table(i1={"me": THIRD, "p2": THIRD, "p3": THIRD})
    again = {"item": "i1", "people": ["Me", "Rahul", "Priya"], "share": "1/3"}
    changes = who(shared, had=[again, {"item": "i1", "people": ["Priya"], "share": "1/4"}])
    assert had(changes, "i1") == {"Priya": Fraction(1, 4), "Me": Fraction(3, 8), "Rahul": Fraction(3, 8)}


def test_a_share_said_again_still_counts():
    """ "I had half and Rahul had a quarter" leaves a quarter, even if half each was noted."""
    entries = [
        {"item": "i1", "people": ["Me"], "share": "1/2"},
        {"item": "i1", "people": ["Rahul"], "share": "1/4"},
    ]
    changes = who(table(i1={"me": HALF, "p2": HALF}), had=entries)
    assert had(changes, "i1") == {"Me": HALF, "Rahul": Fraction(1, 4)}


def test_shares_that_add_up_to_more_than_a_plate_stay_as_said():
    """What to do about it is a question. See test_too_many_comes_before_what_is_left."""
    both = [
        {"item": "i1", "people": ["Rahul"], "share": "60%"},
        {"item": "i1", "people": ["Me"], "share": "1/2"},
    ]
    changes = who(table(), had=both)
    assert had(changes, "i1") == {"Rahul": Fraction(3, 5), "Me": HALF}
    assert work_out(changes.draft).items[0].over == Fraction(1, 10)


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


def test_a_question_goes_once_the_item_is_heard_again():
    mine = {"item": "i1", "people": ["Me"], "pieces": "2"}
    changes = who(table(), had=[mine, {"item": "i1", "people": ["Rahul"], "units": "rest"}])
    assert changes.problems == ["How many pieces of the Paneer did Rahul have?"]
    changes.add_who(Reply({"had": [mine, {"item": "i1", "people": ["Rahul"], "pieces": "4"}]}), only={"i1"})
    assert had(changes, "i1") == {"Me": THIRD, "Rahul": 2 * THIRD} and changes.problems == []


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


def paid_by(draft, *names):
    changes = Changes(draft)
    changes.add_payer(Reply({"paid_by": list(names)}))
    return changes


@pytest.mark.parametrize("name,payer", [("Me", "me"), ("rahul", "p2")])
def test_who_paid_is_kept(name, payer):
    assert paid_by(table(), name).draft.paid_by == payer


def test_someone_who_paid_without_eating_gets_a_seat():
    draft = paid_by(table(), "Tara").draft
    assert (draft.people[-1].name, draft.paid_by) == ("Tara", "p4")


@pytest.mark.parametrize("names", [("Me", "Rahul"), ("everyone",)])
def test_two_people_paying_asks_for_one(names):
    changes = paid_by(table(), *names)
    assert changes.draft == table()
    assert changes.problems == ["I can only note one person who paid. Who should that be?"]


def test_someone_who_was_not_there_did_not_pay():
    draft = table()
    draft.paid_by = "p2"
    assert who(draft, left=["Rahul"]).draft.paid_by is None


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


def test_an_offer_of_no_size_is_covered_by_what_was_paid():
    offer = {"kind": "discount", "name": "Zomato"}
    changes = money(table(), money=[offer], paid="400")
    assert (changes.draft.paid, changes.draft.extras, changes.problems) == (400_00, [], [])
    assert money(table(), money=[offer]).problems == ["How much was the discount?"]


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


def test_a_bill_correction_about_a_discount_is_left_to_the_money_job():
    """What Sarvam-105B wrote for "actually there was no discount", which both jobs hear."""
    draft = money(table(), money=[{"kind": "discount", "amount": "100"}]).draft
    changes = Changes(draft)
    changes.add_bill(Reply({"bill": [{"item": "x1", "remove": True}]}))
    assert changes.draft == draft and changes.problems == []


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


def test_the_rest_was_someone_elses_leaves_the_pieces_that_were_counted():
    """ "I had 2 pieces", then "everything else was Rahul's"."""
    changes = who(table(), had=[{"item": "i1", "people": ["Me"], "pieces": "2"}])
    changes.sweep(["p2"])
    assert had(changes, "i1") == {} and changes.draft.items[0].pieces == {"me": 2}
    assert had(changes, "i2") == {"Rahul": 4}
    assert changes.problems == ["How many pieces of the Paneer did Rahul have?"]


def test_the_rest_of_the_pieces_can_be_theirs_too():
    """ "I had 2 pieces", "the rest was mine too"."""
    changes = who(table(), had=[{"item": "i1", "people": ["Me"], "pieces": "2"}])
    changes.sweep(["me"])
    assert had(changes, "i1") == {"Me": 1} and changes.problems == []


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
