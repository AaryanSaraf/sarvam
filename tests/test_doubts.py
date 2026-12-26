"""When to question what was heard, and how to take it back. Plain code, so no model is needed."""

from fractions import Fraction

from server.splits.confirm import differences, take_back
from server.splits.draft import Draft, Extra, Item, Person
from server.splits.understand import _groups, _said_in_full, _without_ids, find_doubts


def table(**had):
    return Draft(
        people=[Person(id="me", name="Me"), Person(id="p2", name="Rahul")],
        items=[Item(id="i1", name="Paneer", quantity=1, amount=300_00, had=had)],
    )


def doubts(now, before, mentioned, me, rahul):
    found = find_doubts(now, before, {"i1": mentioned, "i1 me": me, "i1 p2": rahul})
    return found.items, found.not_mentioned


def test_agreeing_is_fine():
    assert doubts(table(p2=1), table(), mentioned=0.9, me=0.05, rahul=0.95) == (set(), set())


def test_a_change_to_a_dish_nobody_mentioned():
    assert doubts(table(p2=1), table(), mentioned=0.05, me=0.5, rahul=0.5) == (set(), {"i1"})


def test_given_to_someone_who_did_not_have_it():
    assert doubts(table(p2=1), table(), mentioned=0.9, me=0.5, rahul=0.05) == ({"i1"}, set())


def test_someone_was_missed():
    assert doubts(table(p2=1), table(), mentioned=0.9, me=0.95, rahul=0.95) == ({"i1"}, set())


def test_a_dish_nobody_named_was_not_missed():
    """ "I had two naan, they had one each" isn't about the paneer, however likely it sounds."""
    chance = {"i1": 0.88, "i1 named": 0.04, "i1 me": 0.68, "i1 p2": 0.95}
    assert find_doubts(table(), table(), chance).items == set()


def test_someone_noted_earlier_was_given_more():
    assert doubts(table(p2=3), table(p2=1), mentioned=0.9, me=0.05, rahul=0.05) == ({"i1"}, set())


def test_what_was_noted_earlier_is_not_questioned():
    assert doubts(table(p2=1), table(p2=1), mentioned=0.1, me=0.95, rahul=0.05) == (set(), set())


def corrected() -> tuple[Draft, Draft]:
    before = table()
    before.items.append(Item(id="i2", name="Naan", quantity=4, amount=200_00))
    before.total = 500_00
    after = before.model_copy(deep=True)
    after.items = [
        Item(id="i2", name="Naan", quantity=2, amount=100_00, had={"me": 1}),
        Item(id="i3", name="Papad", quantity=1, amount=40_00),
    ]
    after.extras = [Extra(id="x1", kind="tip", name="Tip", amount=30_00)]
    after.paid, after.total = 700_00, 140_00
    return before, after


def test_every_change_gets_a_question():
    before, after = corrected()
    questions = differences(before, after)
    assert {part: len(asked) for part, asked in questions.items()} == {
        "i1": 1,
        "i2": 2,
        "i3": 1,
        "x1": 1,
        "paid": 1,
    }
    assert differences(before, before) == {}


def test_taking_everything_back_leaves_only_who_had_what():
    before, after = corrected()
    take_back(after, before, {"i1", "i2", "i3", "x1", "paid"})
    before.items[1].had = {"me": 1}
    assert after == before


def test_taking_one_part_back_keeps_the_rest_and_the_total_in_step():
    before, after = corrected()
    take_back(after, before, {"i1", "i3"})
    assert [(item.name, item.quantity) for item in after.items] == [("Paneer", 1), ("Naan", 2)]
    assert (after.total, after.paid) == (400_00, 700_00)


def naan(had: dict[str, int], count: float):
    before = Draft(
        people=[Person(id="me", name="Me"), Person(id="p2", name="Rahul")],
        items=[Item(id="i1", name="Naan", quantity=4, amount=200_00)],
    )
    now = before.model_copy(deep=True)
    now.items[0].had = had
    return find_doubts(now, before, {"i1": 0.97, "i1 me": 0.97, "i1 p2": 0.97, "i1 count": count})


def test_numbers_that_do_not_match_what_was_said_are_doubted():
    assert not naan({"me": 3, "p2": 1}, 0.9).items
    wrong = naan({"me": 2, "p2": 2}, 0.09)
    assert wrong.items == wrong.miscounted == {"i1"}
    assert wrong.had_some == {"i1": ["me", "p2"]}


def test_more_than_the_bill_has_is_doubted():
    assert naan({"me": 3, "p2": 2}, 0.97).items == {"i1"}


def test_questions_never_show_our_ids():
    asked = _without_ids("Is it the Paneer (i1), or i1 again? (x1)", table())
    assert asked == "Is it the Paneer, or Paneer again?"


def test_who_could_have_had_the_rest():
    assert _groups(["me", "p2"], []) == [("me",), ("p2",), ("me", "p2")]
    many = [f"p{n}" for n in range(30)]
    groups = _groups(many, ["p3", "p4"])
    assert len(groups) == 62
    assert ("p3", "p4") in groups and tuple(many) in groups


def test_joining_a_shared_plate_is_even_when_that_fits_better():
    before = Draft(
        people=[Person(id="me", name="Me"), Person(id="p2", name="Rahul"), Person(id="p3", name="Amit")],
        items=[Item(id="i1", name="Paneer", quantity=1, amount=300_00, had={"me": "1/2", "p2": "1/2"})],
    )
    now = before.model_copy(deep=True)
    now.items[0].had = {"me": Fraction(1, 4), "p2": Fraction(1, 4), "p3": Fraction(1, 2)}
    everyone = {"i1": 0.7, "i1 me": 0.9, "i1 p2": 0.96, "i1 p3": 0.8}
    assert find_doubts(now, before, everyone | {"i1 even": 0.2, "i1 uneven": 0.18}).items == {"i1"}
    assert not find_doubts(now, before, everyone | {"i1 even": 0.1, "i1 uneven": 0.9}).items


def test_a_name_said_as_printed_is_not_unclear():
    names = ["Masala Dosa", "Ghee Podi Masala Dosa", "Ghee Podi Dosa", "Coke", "Coke"]
    draft = Draft(
        items=[Item(id=f"i{n}", name=name, quantity=1, amount=1) for n, name in enumerate(names, 1)]
    )

    def found(said):
        return [hint.split()[-1] for hint in _said_in_full(draft, said)]

    assert found("the ghee podi dosa, not the masala one") == ["i3."]
    assert found("Ghee podi masala dosa was mine") == ["i2."]
    assert found("a masala dosa for me") == ["i1."]
    # Two lines called the same thing, and half a name, are still unclear
    assert found("a coke and a dosa") == []
