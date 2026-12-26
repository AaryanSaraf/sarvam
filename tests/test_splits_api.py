"""Storing, editing and guarding splits. No Sarvam here: tests/live covers scanning and talking."""

import io
import uuid

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from sqlalchemy.orm import Session
from starlette.websockets import WebSocketDisconnect

from server import main
from server.db import engine
from server.models import Split
from server.splits import routes
from server.splits.draft import Draft

ITEMS = [
    {"id": "i1", "name": "Dosa", "quantity": 2, "amount": 200_00, "had": {}},
    {"id": "i2", "name": "Tea", "quantity": 1, "amount": 50_00, "had": {}},
]


def pdf(pages: int) -> bytes:
    writer, file = PdfWriter(), io.BytesIO()
    for _ in range(pages):
        writer.add_blank_page(200, 200)
    writer.write(file)
    return file.getvalue()


@pytest.fixture
def split(client):
    """A bill typed in by hand and checked."""
    made = client.post("/api/splits").json()
    made["draft"] |= {"place": "Cafe", "items": ITEMS}
    return put(client, made).json()


def put(client, split, **changes):
    body = {"version": split["version"], "draft": split["draft"], "stage": "split"} | changes
    return client.put(f"/api/splits/{split['id']}", json=body)


def test_a_bill_can_be_typed_in(split):
    assert (split["stage"], split["sums"]["total"], split["next"]["text"]) == (
        "split",
        250_00,
        "Who was there, and who had what?",
    )


def test_reading_cut_off_by_a_restart_says_so(client, split):
    with Session(engine) as db:
        db.get(Split, uuid.UUID(split["id"])).stage = "reading"
        db.commit()
    now = client.get(f"/api/splits/{split['id']}").json()
    assert (now["stage"], now["problem"]) == ("check", routes.CUT_OFF)


@pytest.mark.parametrize(
    "file,status",
    [
        (b"GIF89a", 415),
        (b"", 415),
        (b"\xff\xd8\xff" + b"0" * routes.MOST_BYTES, 413),
        (b"%PDF-1.7 damaged", 415),
        (pdf(pages=routes.MOST_PAGES + 1), 413),
    ],
)
def test_files_that_are_not_a_bill_are_refused(client, file, status):
    assert client.post("/api/splits", files={"bill": ("b.jpg", file)}).status_code == status


def test_a_split_is_only_its_owners(client, split):
    stranger = TestClient(main.app)
    path = f"/api/splits/{split['id']}"
    assert stranger.get("/api/splits").json() == []
    for answer in (
        stranger.get(path),
        put(stranger, split),
        stranger.post(f"{path}/say", json={"text": "hi"}),
        stranger.post(f"{path}/undo"),
        stranger.get(f"{path}/reply.mp3"),
    ):
        assert answer.status_code == 404
    with pytest.raises(WebSocketDisconnect), stranger.websocket_connect(f"{path}/listen"):
        pass


def test_edits_can_be_undone_one_at_a_time(client, split):
    first = split["draft"]
    split["draft"] = first | {"paid": 200_00}
    second = put(client, split).json()
    assert (second["sums"]["total"], second["can_undo"]) == (200_00, True)
    back = client.post(f"/api/splits/{split['id']}/undo").json()
    assert back["draft"] == first


def test_undo_does_not_go_back_past_checking_the_bill(client):
    made = client.post("/api/splits").json()
    made["draft"]["items"] = ITEMS
    checked = put(client, made, stage="check").json()
    assert checked["can_undo"]
    assert not put(client, checked).json()["can_undo"]


def test_an_old_page_cannot_overwrite_a_newer_split(client, split):
    assert put(client, split).status_code == 200
    assert put(client, split).status_code == 409


@pytest.mark.parametrize("had", [{"nobody": "1"}, {"me": "-1"}, {"me": "0"}, {"me": "lots"}])
def test_edits_have_to_make_sense(client, split, had):
    split["draft"]["items"][0]["had"] = had
    answer = put(client, split)
    assert answer.status_code == 422 and isinstance(answer.json()["detail"], str)


def test_taking_someone_out_by_hand_takes_their_pieces_too(client, split):
    split["draft"]["people"].append({"id": "p2", "name": "Rahul"})
    split["draft"]["items"][1] |= {"had": {"me": "1/3", "p2": "2/3"}, "pieces": {"me": "2", "p2": "4"}}
    split = put(client, split).json()
    # The app takes them off the list and out of `had`, and sends the rest back as it was
    del split["draft"]["people"][1]
    split["draft"]["items"][1]["had"] = {"me": "1"}
    after = put(client, split).json()
    assert after["draft"]["items"][1]["pieces"] == {"me": "2"}


def test_only_someone_at_the_table_can_have_paid(client, split):
    split["draft"]["paid_by"] = "p2"
    assert put(client, split).status_code == 422
    split["draft"]["people"].append({"id": "p2", "name": "Rahul", "face": "beard"})
    draft = put(client, split).json()["draft"]
    assert (draft["paid_by"], draft["people"][1]["face"]) == ("p2", "beard")


@pytest.mark.parametrize("total,stage", [(250_00, "split"), (260_00, "check"), (None, "check")])
def test_a_bill_is_only_checked_when_it_does_not_add_up(total, stage):
    assert routes.stage_after_reading(Draft(items=ITEMS, total=total)) == stage


def test_a_bill_without_dishes_has_to_be_filled_in():
    assert routes.stage_after_reading(Draft(total=0)) == "check"


def test_what_we_would_ask_next_follows_an_edit(client, split):
    split["draft"]["items"][0]["had"] = {"me": "2"}
    after = put(client, split).json()
    assert (after["next"]["text"], after["next"]["about"]) == ("Who had the Tea?", ["i2"])
    assert after["talk"]["reply"] == ""


def test_talking_waits_for_the_bill_to_be_checked(client):
    made = client.post("/api/splits").json()
    assert client.post(f"/api/splits/{made['id']}/say", json={"text": "hi"}).status_code == 409


def test_there_is_nothing_to_hear_before_we_have_answered(client, split):
    assert client.get(f"/api/splits/{split['id']}/reply.mp3").status_code == 404


def test_earlier_splits_are_listed(client, split):
    client.post("/api/splits")  # an empty one isn't worth listing
    (one,) = client.get("/api/splits").json()
    assert (one["place"], one["total"], one["people"]) == ("Cafe", 250_00, [])
