"""Guest ledgers: the first visit makes one, a cookie brings you back to it."""

import hashlib
import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from server.db import Db
from server.models import Expense, Payment, User

COOKIE = "ledger"
ONE_YEAR = 365 * 24 * 60 * 60

router = APIRouter(prefix="/api")


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def find_user(db: Session, token: str | None) -> User | None:
    return db.scalar(select(User).where(User.token_hash == hash_token(token))) if token else None


def current_user(request: Request, response: Response, db: Db) -> User:
    user = find_user(db, request.cookies.get(COOKIE))
    if user:
        return user

    token = secrets.token_urlsafe(32)
    user = User(token_hash=hash_token(token))
    db.add(user)
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=ONE_YEAR,
        httponly=True,
        samesite="lax",
        secure=request.url.scheme == "https",
    )
    return user


CurrentUser = Annotated[User, Depends(current_user)]


@router.delete("/me", status_code=204)
def delete_me(user: CurrentUser, db: Db, response: Response) -> None:
    """Everything they have here goes with them. Friends they were connected to keep what they added
    themselves, under the name they'd given."""
    # These first, because a friend can't go while something still counts them
    for kind in (Expense, Payment):
        db.execute(delete(kind).where(kind.user_id == user.id))
    db.delete(user)
    db.commit()
    response.delete_cookie(COOKIE)


@router.get("/me")
def me(user: CurrentUser) -> dict:
    return {"id": str(user.id), "created_at": user.created_at.isoformat()}
