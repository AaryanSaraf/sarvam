"""The shapes Sarvam-105B's replies have to fit. Anything that doesn't fit is left out and noted."""

from typing import TypeVar

from pydantic import BaseModel, Field, ValidationError, field_validator

from server.splits.draft import ExtraKind


class _Said(BaseModel):
    """Numbers can come as numbers or text, and a missing value as null or ""."""

    @field_validator("*", mode="before")
    @classmethod
    def tidy(cls, value):
        if isinstance(value, bool | list | dict):
            return value
        return None if value is None or str(value).strip() == "" else str(value).strip()


class Had(_Said):
    """What some people had of an item. A number comes under the name of what it counts."""

    item: str
    people: list[str]
    units: str | None = "all"
    """What the bill counts: "2" of 4 naan. Or no number: "all" or "rest"."""
    pieces: str | None = None
    """Pieces of a plate, when the bill only counts plates."""
    share: str | None = None
    """Part of the whole line, however many are on it: "1/2" or "60%"."""
    each: bool | None = False
    ratio: list[str | int | float] | None = None


class NotHad(_Said):
    item: str
    people: list[str] | None = None


class Rename(_Said):
    old: str = Field(validation_alias="from")
    new: str = Field(validation_alias="to")


class MoneySaid(_Said):
    id: str | None = None
    kind: ExtraKind | None = None
    name: str | None = None
    amount: str | None = None
    percent: str | None = None
    up_to: str | None = None
    people: list[str] | None = None
    equally: bool | None = None
    remove: bool | None = False


class BillFix(_Said):
    item: str
    name: str | None = None
    quantity: str | None = None
    amount: str | None = None
    remove: bool | None = False


Shape = TypeVar("Shape", bound=BaseModel)


class Reply:
    """Reads lists out of one reply, and remembers if any part didn't fit."""

    def __init__(self, reply: dict):
        self.reply = reply
        self.missed = False

    def parts(self, key: str, shape: type[Shape]) -> list[Shape]:
        found = self.reply.get(key) or []
        kept = []
        for part in found if isinstance(found, list) else [found]:
            try:
                kept.append(shape.model_validate(part))
            except ValidationError:
                self.missed = True
        return kept

    def dicts(self, key: str) -> list[dict]:
        """The parts just as they came, to change before they're read."""
        found = self.reply.get(key) or []
        return [part for part in (found if isinstance(found, list) else [found]) if isinstance(part, dict)]

    def names(self, key: str) -> list[str]:
        found = self.reply.get(key) or []
        found = found if isinstance(found, list) else [found]
        names = [name for name in found if isinstance(name, str) and name.strip()]
        self.missed = self.missed or len(names) < len(found)
        return names

    def text(self, key: str) -> str:
        return " ".join(str(self.reply.get(key) or "").split())[:300]
