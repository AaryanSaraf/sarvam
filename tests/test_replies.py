from fractions import Fraction

import pytest

from server.splits import replies
from server.splits.draft import Draft, Extra, Item, Person
from server.splits.sums import work_out


def table(naan=None, dal=None, **fields):
    return Draft(
        people=[Person(id="me", name="Me"), Person(id="p2", name="Rahul")],
        items=[
            Item(id="i1", name="Naan", quantity=4, amount=200_00, had=naan or {}),
            Item(id="i2", name="Dal", quantity=1, amount=100_00, had=dal or {}),
        ],
        **fields,
    )


FULL = {"naan": {"me": 4}, "dal": {"p2": 1}}


def said(draft, problems=(), **asked):
    return replies.what_next(draft, work_out(draft), list(problems), replies.Asked(**asked))


def test_it_starts_by_asking_who_was_there():
    assert said(table()) == replies.START


def test_it_asks_about_what_is_left():
    assert said(table(naan={"me": 4})) == replies.Next("left", "Who had the Dal?", about=("i2",))
    assert said(table(dal={"me": 1})).text == "Who had the 4 Naan?"
    assert (
        said(table(naan={"me": 3}, dal={"me": "1/2"})).text
        == "Who had the other Naan and the rest of the Dal?"
    )


@pytest.mark.parametrize(
    "dishes,text,about",
    [
        (5, "Who had the Dish 2, the Dish 3, the Dish 4 and the Dish 5?", 4),
        (6, "Who had the Dish 2, the Dish 3, the Dish 4 and 2 more things?", 3),
    ],
)
def test_a_long_list_is_cut_short(dishes, text, about):
    items = [Item(id=f"i{n}", name=f"Dish {n}", quantity=1, amount=10_00) for n in range(1, dishes + 1)]
    items[0].had = {"me": 1}
    asks = said(Draft(items=items))
    assert (asks.text, len(asks.about)) == (text, about)


def test_it_asks_who_had_the_other_pieces_on_their_own():
    """Asked about the 4 naan as well, "Rahul had 4" could be either."""
    draft = table()
    draft.items[1].pieces = {"me": 2}
    assert said(draft).text == "Who had the other pieces of the Dal?"


def test_too_many_comes_before_what_is_left():
    too_many = said(table(naan={"me": 5}))
    assert (too_many.topic, too_many.about) == ("over", ("i1",))


def test_it_asks_who_paid_and_how_much_together():
    assert said(table(**FULL)).text == (
        "Who paid, and was it the full ₹300, or was there a discount, tip or cashback?"
    )
    # They only answered half of it
    assert said(table(**FULL), about_paying=True).text == "Who paid the ₹300?"
    assert said(table(**FULL, paid_by="p2")).text == (
        "Was it the full ₹300, or was there a discount, tip or cashback?"
    )
    tip = [Extra(id="x1", kind="tip", name="Tip", amount=30_00)]
    assert said(table(**FULL, extras=tip)).text == "Who paid the ₹330?"


def test_nobody_has_to_know_who_paid():
    done = said(table(**FULL), about_paying=True, who_paid=True)
    assert done == replies.Next("done", "That's everything. Rahul ₹100 and you ₹200.")


@pytest.mark.parametrize(
    "payer,dal,text",
    [
        ("me", "p2", "That's everything. You paid, so ₹100 comes back to you. Shall I save it?"),
        ("p2", "p2", "That's everything. Rahul paid, so you owe Rahul ₹200. Shall I save it?"),
        # Nothing comes back when it was all yours, so there's nothing to save either
        ("me", "me", "That's everything. Rahul ₹0 and you ₹300."),
    ],
)
def test_the_last_line_says_what_paying_means_for_you(payer, dal, text):
    draft = table(naan={"me": 4}, dal={dal: 1}, paid_by=payer)
    assert said(draft, about_paying=True).text == text


def test_eating_alone_is_not_asked_who_paid():
    alone = Draft(items=[Item(id="i1", name="Tea", quantity=1, amount=20_00, had={"me": 1})])
    assert said(alone).text == "Did you pay the full ₹20, or was there a discount, tip or cashback?"
    assert said(alone, about_paying=True).text == "That's everything. You ₹20."


def test_a_discount_that_is_more_than_someones_share_asks():
    """Rs 150 off, only for me, when I had Rs 100 worth."""
    mine = Extra(id="x1", kind="discount", name="Discount", amount=150_00, people=["me"])
    draft = table(naan={"me": 2, "p2": 2}, dal={"p2": 1}, extras=[mine])
    assert said(draft).text == (
        "The ₹150 discount is more than you had to pay. How much was it, and who was it for?"
    )
    assert [person.amount for person in work_out(draft).people] == [0, 200_00]


def test_money_off_that_is_too_much_is_asked_about_once():
    """They confirm it, or can't say. It stays capped, and the last line says so."""
    mine = Extra(id="x1", kind="cashback", name="Card", amount=150_00, people=["me"])
    draft = table(naan={"me": 2, "p2": 2}, dal={"p2": 1}, extras=[mine])
    first = said(draft)
    again = said(draft, too_much=[first.too_much], who_paid=True)
    assert again.topic == "done"
    assert again.text == (
        "That's everything. Rahul ₹200 and you ₹0. The ₹150 cashback is more than you had to pay, "
        "so only ₹100 of it counts."
    )
    # Changing the amount is a new thing to ask about
    draft.extras[0].amount = 120_00
    assert said(draft, too_much=[first.too_much]).topic == "over"


def test_problems_come_first():
    assert said(table(), ["How much was the tip?"]).text == "How much was the tip?"


@pytest.mark.parametrize(
    "paise,text",
    [
        (0, "₹0"),
        (99900, "₹999"),
        (123450, "₹1,234.50"),
        (15612500, "₹1,56,125"),
        (-5005, "-₹50.05"),
        (1234567800, "₹1,23,45,678"),
    ],
)
def test_amounts(paise, text):
    assert replies.rupees(paise) == text


def told(amount=630_00, people=("Rahul", "Priya"), had=None, **fields):
    """ "Cab, 630, me, Rahul and Priya": an expense without a bill."""
    everyone = [Person(id="me", name="Me"), *(Person(id=f"p{n}", name=p) for n, p in enumerate(people, 2))]
    had = had or {person.id: Fraction(1, len(everyone)) for person in everyone}
    cab = Item(id="i1", name="Cab", quantity=1, amount=amount, had=had)
    return Draft(no_bill=True, people=everyone, items=[cab], **fields)


@pytest.mark.parametrize(
    "draft,topic,text",
    [
        (Draft(no_bill=True), "amount", "How much was it?"),
        (told(amount=0), "amount", "How much was the Cab?"),
        (told(people=()), "people", "Who was it with?"),
        (told(), "payer", "Who paid the ₹630?"),
        (told(paid_by="me"), "done", "₹210 each. Shall I save it?"),
        # Three don't go into 100, and one of them pays the paisa that's left
        (told(amount=100_00, paid_by="me"), "done", "₹33.33 each. Shall I save it?"),
        (
            told(had={"p2": "1/2", "me": "1/4", "p3": "1/4"}, paid_by="me"),
            "done",
            "Rahul ₹315, Priya ₹157.50 and you ₹157.50. Shall I save it?",
        ),
        (told(had={"me": 1}, paid_by="me"), "done", "You ₹630."),
    ],
)
def test_an_expense_without_a_bill_asks_for_what_is_missing(draft, topic, text):
    assert (said(draft).topic, said(draft).text) == (topic, text)
