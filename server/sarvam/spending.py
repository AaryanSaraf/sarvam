"""What Sarvam has cost today, across everyone, so one shared link can't use up the credit.

Counted in millionths of a rupee, because one question to Prism costs less than a paisa. That's also
what one token costs in, when the price is rupees for a million of them.
"""

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from server.config import daily_limit
from server.days import today
from server.db import engine
from server.models import Spending

RUPEE = 1_000_000

# Pay as you go prices, from PLAN.md
BILL_PAGE = RUPEE
DICTATE_SECOND = RUPEE // 2 / 60
CHAT_TOKEN_IN, CHAT_TOKEN_OUT = 10, 25
PRISM_TOKEN = 4
SPOKEN_LETTER = 2 * RUPEE // 1000


def is_used_up() -> bool:
    with Session(engine) as db:
        spent = db.scalar(select(Spending.amount).where(Spending.day == today()))
    return (spent or 0) >= daily_limit() * RUPEE


def add(cost: float) -> None:
    """Counted once a call has worked, so the last ones can go a little over."""
    row = insert(Spending).values(day=today(), amount=round(cost))
    more = {"amount": Spending.amount + row.excluded.amount}
    with Session(engine) as db:
        db.execute(row.on_conflict_do_update(index_elements=[Spending.day], set_=more))
        db.commit()
