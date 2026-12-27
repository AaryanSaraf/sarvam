"""What a split is made of. Money is whole paise, and shares of an item are exact fractions."""

import uuid
from datetime import date
from fractions import Fraction
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

MAX_ITEMS = 100
MAX_PEOPLE = 30
MAX_EXTRAS = 20
MOST_MONEY = 10_00_00_000_00  # Rs 10 crore, so sums stay well inside a JavaScript number

# The person doing the talking. They can be renamed, but the id stays.
ME = "me"
# An expense, until they say what it was for
UNNAMED = "Expense"

Id = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]{1,12}$")]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Money = Annotated[int, Field(ge=0, le=MOST_MONEY)]
Units = Annotated[Fraction, Field(gt=0, le=9999)]

ExtraKind = Literal["charge", "discount", "tip", "cashback"]
Face = Literal["crop", "beard", "long", "curls", "bun"]
Category = Literal["food", "groceries", "travel", "bike", "stay", "fuel", "bills", "shopping", "fun", "other"]


class Part(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Person(Part):
    id: Id
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
    face: Face | None = None
    """The portrait picked for them. Never guessed, because a name doesn't say what someone looks like."""
    colour: int | None = Field(default=None, ge=1, le=8)
    """Theirs on every screen. 1 is the speaker's."""
    friend: uuid.UUID | None = None
    """The friend this is, once we know. New people become friends when the split is saved."""


class Item(Part):
    id: Id
    name: Name
    quantity: int = Field(ge=1, le=999)
    amount: Money
    """Total for the line, not for one."""
    had: dict[Id, Units] = {}
    """How many of the bill's units each person had. Sharing one plate between three is 1/3 each."""
    pieces: dict[Id, Units] = {}
    """Pieces of a plate, as they were said. `had` is worked out from them, again with every new count."""
    fixed: dict[Id, Money] = {}
    """What some people's parts come to, when that was said as an amount. Only without a bill. `had` is
    worked out from these too, again when the total changes."""

    @property
    def split(self) -> tuple[dict[str, Fraction], dict[str, Fraction]]:
        """Who had it, to tell whether that changed."""
        return self.had, self.pieces

    @property
    def waits_for_pieces(self) -> bool:
        """Someone counted theirs, and that's no use until we know how many the others had."""
        return bool(self.pieces.keys() - self.had.keys())

    def as_said(self) -> dict[str, str]:
        """For the models, which can match "4 pieces" to what they hear but not the 2/3 it comes to."""
        pieces = {who: f"{count} piece{'s' * (count != 1)}" for who, count in self.pieces.items()}
        return {who: str(units) for who, units in self.had.items()} | pieces


class Extra(Part):
    """Anything that changes the amount besides the items: tax, a discount, a tip, cashback."""

    id: Id
    kind: ExtraKind
    name: Name
    amount: Money | None = None
    percent: Fraction | None = Field(default=None, gt=0, le=100)
    up_to: Money | None = None
    """The most a percentage can come to, as in "30% off up to 150"."""
    equally: bool = False
    """Off: shared in proportion to what each person had."""
    people: list[Id] = []
    """Who it's for. Empty means everyone."""
    printed: bool = False
    """On the bill itself, so already part of its total."""

    @model_validator(mode="after")
    def one_size(self) -> Self:
        if (self.amount is None) == (self.percent is None):
            raise ValueError("Give an amount or a percentage")
        return self


class Draft(Part):
    place: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    people: list[Person] = Field(default=[Person(id=ME, name="Me")], max_length=MAX_PEOPLE)
    items: list[Item] = Field(default=[], max_length=MAX_ITEMS)
    extras: list[Extra] = Field(default=[], max_length=MAX_EXTRAS)
    total: Money | None = None
    """The total printed on the bill."""
    paid: Money | None = None
    """What was handed over in the end, when that isn't the total."""
    paid_by: Id | None = None
    """Who paid the restaurant. None until somebody says."""
    no_bill: bool = False
    """Told instead of scanned: "cab, 630, me and Rahul". It's a bill with one line."""
    category: Category = "other"
    day: date | None = None
    """When it was. None means the day the split was started."""
    group: uuid.UUID | None = None

    @model_validator(mode="after")
    def ids_make_sense(self) -> Self:
        for parts in (self.people, self.items, self.extras):
            if len({part.id for part in parts}) != len(parts):
                raise ValueError("Two things have the same id")
        people = {person.id for person in self.people}
        for named in [*(item.had for item in self.items), *(extra.people for extra in self.extras)]:
            if not people.issuperset(named):
                raise ValueError("Someone in the split isn't in the list of people")
        if self.paid_by and self.paid_by not in people:
            raise ValueError("Whoever paid isn't in the list of people")
        for item in self.items:
            # The app doesn't know about these two, so it leaves in those of someone it takes out
            item.pieces = {who: count for who, count in item.pieces.items() if who in people}
            item.fixed = {who: amount for who, amount in item.fixed.items() if who in people}
        return self


def new_id(prefix: str, taken: list) -> str:
    """The next free id, like i7. Short, because the model reads and repeats them."""
    used = {part.id for part in taken}
    number = len(taken) + 1
    while f"{prefix}{number}" in used:
        number += 1
    return f"{prefix}{number}"
