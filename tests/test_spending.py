"""The day's limit on Sarvam. Nothing here gets as far as calling it."""

from datetime import date, timedelta

import pytest
from sqlalchemy.orm import Session

from server.db import engine
from server.models import Spending
from server.sarvam import USED_UP, spending


@pytest.fixture
def used_up(monkeypatch):
    monkeypatch.setenv("DAILY_LIMIT_RUPEES", "2")
    spending.add(1.5 * spending.RUPEE)
    spending.add(0.5 * spending.RUPEE)


def test_it_stops_at_the_limit_and_not_before(monkeypatch):
    monkeypatch.setenv("DAILY_LIMIT_RUPEES", "2")
    assert not spending.is_used_up()
    spending.add(2 * spending.RUPEE - 1)
    assert not spending.is_used_up()
    spending.add(1)
    assert spending.is_used_up()


def test_every_day_starts_again(used_up, monkeypatch):
    monkeypatch.setattr(spending, "today", lambda: date.today() + timedelta(days=2))
    assert not spending.is_used_up()
    spending.add(1)
    with Session(engine) as db:
        assert sorted(row.amount for row in db.query(Spending)) == [1, 2 * spending.RUPEE]


def test_talking_says_why_it_stopped(client, used_up):
    answer = client.post("/api/home/say", json={"text": "auto 120, with Rahul"})
    assert (answer.status_code, answer.json()["detail"]) == (502, USED_UP)


def test_the_microphone_says_why_it_stopped(client, used_up):
    client.get("/api/home")
    with client.websocket_connect("/api/home/listen") as socket:
        assert socket.receive_json() == {"problem": USED_UP}


def test_a_bill_can_still_be_split_by_hand(client, used_up):
    photo = {"bill": ("bill.jpg", b"\xff\xd8\xff")}
    made = client.post("/api/splits", files=photo).json()
    split = client.get(f"/api/splits/{made['id']}").json()
    assert (split["stage"], split["problem"]) == ("check", USED_UP)
    draft = split["draft"] | {
        "people": [*split["draft"]["people"], {"id": "n1", "name": "Rahul"}],
        "items": [{"id": "i1", "name": "Tea", "quantity": 1, "amount": 50_00, "had": {"n1": "1"}}],
        "paid_by": "me",
    }
    body = {"version": split["version"], "draft": draft, "stage": "split"}
    split = client.put(f"/api/splits/{split['id']}", json=body).json()
    saved = client.post(f"/api/splits/{split['id']}/save", json={"version": split["version"]})
    assert saved.status_code == 200
