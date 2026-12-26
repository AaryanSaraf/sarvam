import random
from fractions import Fraction

import pytest

from server.splits.draft import Draft, Extra, Item, Person
from server.splits.sums import BILL_GAP, PAID_GAP, follow_lines, work_out


def people(*names):
    return [Person(id=name, name=name) for name in names]


def owed(draft):
    return {person.id: person.amount for person in work_out(draft).people}


def item(amount, had, quantity=1, number=1):
    return Item(id=f"i{number}", name="Thing", quantity=quantity, amount=amount, had=had)


def extra(kind, number=1, **fields):
    return Extra(id=f"x{number}", kind=kind, name=kind, **fields)


def test_a_shared_plate_adds_up_to_the_paisa():
    draft = Draft(people=people("a", "b", "c"), items=[item(100_00, dict.fromkeys("abc", Fraction(1, 3)))])
    assert sorted(owed(draft).values()) == [33_33, 33_33, 33_34]


def test_what_nobody_took_stays_unassigned():
    sums = work_out(Draft(people=people("a"), items=[item(240_00, {"a": 1}, quantity=4)]))
    assert (sums.people[0].amount, sums.unassigned, sums.items[0].left) == (60_00, 180_00, 3)


def test_too_many_given_out_is_flagged_and_still_adds_up():
    sums = work_out(Draft(people=people("a", "b"), items=[item(200_00, {"a": 3, "b": 2}, quantity=4)]))
    assert sums.items[0].over == 1
    assert sum(person.amount for person in sums.people) == 200_00


def test_tax_follows_what_each_person_had():
    draft = Draft(
        people=people("a", "b"),
        items=[item(300_00, {"a": 1}), item(100_00, {"b": 1}, number=2)],
        extras=[extra("charge", amount=20_00, printed=True)],
        total=420_00,
    )
    assert owed(draft) == {"a": 315_00, "b": 105_00}


def test_a_percentage_is_of_the_whole_bill_and_stops_at_its_limit():
    draft = Draft(
        people=people("a"),
        items=[item(900_00, {"a": 1})],
        extras=[
            extra("charge", amount=100_00, printed=True),
            extra("discount", 2, percent=30, up_to=150_00),
        ],
    )
    assert work_out(draft).total == 850_00
    draft.extras[1].up_to = None
    assert work_out(draft).total == 700_00


def test_cashback_for_one_person_is_only_theirs():
    draft = Draft(
        people=people("a", "b"),
        items=[item(200_00, {"a": Fraction(1, 2), "b": Fraction(1, 2)})],
        extras=[extra("cashback", amount=50_00, people=["a"])],
    )
    assert owed(draft) == {"a": 50_00, "b": 100_00}


def test_money_off_for_someone_waits_until_they_have_enough():
    """ "60 back, only mine" can be said before what I had."""
    mine = extra("cashback", amount=60_00, people=["a"])
    draft = Draft(people=people("a", "b"), items=[item(200_00, {"b": 1}, quantity=2)], extras=[mine])
    sums = work_out(draft)
    assert (owed(draft), sums.unassigned) == ({"a": 0, "b": 100_00}, 40_00)
    assert sums.extras[0].too_much_for == []


def test_money_off_can_be_everything_someone_had_to_pay():
    """A third of Rs 100 is Rs 33.34 for one of them."""
    draft = Draft(people=people("a", "b", "c"), items=[item(100_00, dict.fromkeys("abc", Fraction(1, 3)))])
    unlucky = next(who for who, amount in owed(draft).items() if amount == 33_34)
    draft.extras = [extra("discount", amount=33_34, people=[unlucky])]
    assert owed(draft)[unlucky] == 0
    assert work_out(draft).extras[0].too_much_for == []


def test_an_equal_tip_ignores_what_each_person_had():
    draft = Draft(
        people=people("a", "b"),
        items=[item(300_00, {"a": 1})],
        extras=[extra("tip", amount=60_00, equally=True)],
    )
    assert owed(draft) == {"a": 330_00, "b": 30_00}


def test_paid_settles_discounts_but_cashback_and_tips_come_after():
    draft = Draft(
        people=people("a"),
        items=[item(1000_00, {"a": 1})],
        extras=[
            extra("discount", percent=10),
            extra("cashback", 2, amount=50_00),
            extra("tip", 3, amount=20_00),
        ],
        paid=800_00,
    )
    sums = work_out(draft)
    assert sums.total == 770_00
    assert {line.id: line.amount for line in sums.extras}[PAID_GAP] == -100_00


def test_the_printed_total_wins_over_lines_that_do_not_add_up():
    sums = work_out(Draft(people=people("a"), items=[item(99_00, {"a": 1})], total=100_00))
    assert (sums.lines_total, sums.total) == (99_00, 100_00)
    assert [line.id for line in sums.extras] == [BILL_GAP]


def test_a_discount_cannot_take_off_more_than_there_is():
    draft = Draft(people=people("a"), items=[item(50_00, {"a": 1})], extras=[extra("discount", amount=80_00)])
    assert work_out(draft).total == 0


def test_two_printed_taxes_share_one_base():
    halves = [extra("charge", n, percent=Fraction(5, 2), printed=True) for n in (1, 2)]
    draft = Draft(people=people("a"), items=[item(1000_00, {"a": 1})], extras=halves)
    assert work_out(draft).lines_total == 1050_00


@pytest.mark.parametrize("total,after", [(100_00, 80_00), (120_00, 120_00), (None, None)])
def test_the_printed_total_follows_a_correction_only_if_it_agreed_before(total, after):
    before = Draft(people=people("a"), items=[item(100_00, {})], total=total)
    corrected = before.model_copy(deep=True)
    corrected.items[0].amount = 80_00
    follow_lines(before, corrected)
    assert corrected.total == after


def test_an_empty_split_works():
    assert work_out(Draft(items=[], people=[])).total == 0


@pytest.mark.parametrize("seed", range(40))
def test_every_line_and_every_person_add_up(seed):
    pick = random.Random(seed)
    names = [f"p{n}" for n in range(pick.randint(1, 9))]
    items = []
    for number in range(pick.randint(1, 15)):
        some = pick.sample(names, pick.randint(0, len(names)))
        had = {who: Fraction(pick.randint(1, 7), pick.randint(1, 7)) for who in some}
        items.append(item(pick.randint(0, 99_999), had, pick.randint(1, 5), number))
    extras = [
        extra(kind, number, amount=pick.randint(0, 9_999), equally=pick.random() < 0.3, printed=number == 0)
        for number, kind in enumerate(pick.choices(["charge", "discount", "tip", "cashback"], k=4))
    ]
    draft = Draft(people=people(*names), items=items, extras=extras, paid=pick.choice([None, 50_000]))
    sums = work_out(draft)

    assert sum(person.amount for person in sums.people) + sums.unassigned == sums.total
    for person in sums.people:
        assert sum(line.amount for line in person.lines) == person.amount
    # Nobody is more than a paisa or two away from their exact share of the items
    exact = dict.fromkeys(names, Fraction(0))
    for line in items:
        base = max(Fraction(line.quantity), sum(line.had.values(), Fraction(0)))
        for who, units in line.had.items():
            exact[who] += line.amount * units / base
    given = work_out(Draft(people=people(*names), items=items))
    for person in given.people:
        assert abs(person.amount - exact[person.id]) < 2


def test_nobody_ever_goes_below_zero():
    """Tiny amounts, so that every paisa of rounding shows."""
    for seed in range(600):
        pick = random.Random(seed)
        names = [f"p{n}" for n in range(pick.randint(1, 6))]
        items = []
        for number in range(pick.randint(1, 5)):
            some = pick.sample(names, pick.randint(0, len(names)))
            had = {who: Fraction(pick.randint(1, 5), pick.randint(1, 5)) for who in some}
            items.append(item(pick.randint(0, 300), had, pick.randint(1, 3), number))
        kinds = pick.choices(["charge", "discount", "discount", "tip", "cashback"], k=pick.randint(0, 4))
        extras = [
            extra(
                kind,
                number,
                amount=pick.randint(0, 300),
                equally=pick.random() < 0.3,
                people=pick.sample(names, pick.randint(0, len(names))),
                printed=number == 0,
            )
            for number, kind in enumerate(kinds)
        ]
        paid = pick.choice([None, 0, pick.randint(0, 900)])
        sums = work_out(Draft(people=people(*names), items=items, extras=extras, paid=paid))
        amounts = [person.amount for person in sums.people] + [sums.unassigned]
        assert min(amounts) >= 0, seed
        assert sum(amounts) == sums.total, seed
        if paid is not None and not {"tip", "cashback"} & {*kinds[1:]}:
            assert sums.total == paid, seed
