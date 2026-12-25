import os
import tempfile

os.environ["DATABASE"] = os.path.join(tempfile.mkdtemp(), "test.db")

import pytest
from fastapi.testclient import TestClient

from app import main, sarvam


@pytest.fixture
def api():
    with TestClient(main.app) as c:
        yield c


@pytest.fixture
def table(api):
    return api.post("/api/tables", data={"host": "Asha"}).json()


def item(table, name):
    return next(i["id"] for i in table["items"] if name in i["name"])


def test_sample_bill_has_the_missing_discount(table):
    assert table["printed_total"] == 167000 and table["paid"] == 116900
    assert table["warning"] is None
    assert table["split"]["unclaimed"] == 116900


def test_photo_is_read_in_the_background(api, monkeypatch):
    async def read(image, kind):
        return {"restaurant": "Cafe", "items": [{"name": "Dosa", "quantity": 2, "amount": "₹1,240.50"},
                {"name": "Free papad", "quantity": 1, "amount": 0}, {"name": "Mithai", "quantity": 0.5, "amount": 200}],
                "charges": None, "subtotal": None, "total": None}

    monkeypatch.setattr(sarvam, "client", lambda: None)
    monkeypatch.setattr(sarvam, "read_bill", read)
    t = api.post("/api/tables", data={"host": "Asha"}, files={"bill": ("b.jpg", b"x", "image/jpeg")}).json()
    t = api.get(f"/api/tables/{t['id']}").json()
    assert t["status"] == "ready"
    assert [(i["name"], i["qty"], i["amount"]) for i in t["items"]] == [("Dosa", 2, 124050), ("Mithai", 1, 20000)]
    assert t["paid"] == 144050


def test_unreadable_photo_leaves_an_editable_table(api, monkeypatch):
    async def read(image, kind):
        raise sarvam.SarvamProblem("blurry")

    monkeypatch.setattr(sarvam, "client", lambda: None)
    monkeypatch.setattr(sarvam, "read_bill", read)
    t = api.post("/api/tables", data={"host": "Asha"}, files={"bill": ("b.jpg", b"x", "image/jpeg")}).json()
    t = api.get(f"/api/tables/{t['id']}").json()
    assert (t["status"], t["error"], t["items"]) == ("ready", "blurry", [])


def test_voice_claim_is_heard_matched_and_applied(api, table, monkeypatch):
    seen = {}

    async def hear(audio, hints):
        seen["hints"] = hints
        return "biryani meri, naan do mere, paneer Bilal ke saath share kiya"

    async def match(speaker, members, items, said):
        return {"claims": [
            {"action": "claim", "item_id": item(table, "Biryani"), "people": ["asha"], "units": 0, "shared": False},
            {"action": "claim", "item_id": item(table, "Naan"), "people": ["Asha"], "units": 2, "shared": False},
            {"action": "claim", "item_id": item(table, "Paneer"), "people": ["Asha", "Bilal"], "units": 0, "shared": True},
            {"action": "claim", "item_id": "made-up", "people": ["Asha"], "units": 0, "shared": False},
        ], "not_on_bill": ["raita"], "question": ""}

    monkeypatch.setattr(sarvam, "transcribe", hear)
    monkeypatch.setattr(sarvam, "match_claims", match)
    r = api.post(f"/api/tables/{table['id']}/say", data={"person": "Asha"}, files={"audio": ("a.wav", b"x", "audio/wav")}).json()
    assert "Butter Naan" in seen["hints"] and "Asha" in seen["hints"]
    assert r["changes"] == ["Asha had Chicken Dum Biryani", "Asha had 2 × Butter Naan", "Asha + Bilal shared Paneer Tikka"]
    assert r["missing"] == ["raita"]
    assert r["table"]["members"] == ["Asha", "Bilal"]
    people = r["table"]["split"]["people"]
    assert people["Asha"] > people["Bilal"] > 0


def test_correction_moves_an_item(api, table, monkeypatch):
    url, coke = f"/api/tables/{table['id']}", item(table, "Biryani")
    api.post(url + "/members", json={"name": "Priya"})
    api.post(url + "/claims", json={"action": "claim", "item": coke, "people": ["Asha"]})

    async def match(*_):
        return {"claims": [
            {"action": "claim", "item_id": coke, "people": ["Priya"], "units": 0, "shared": False},
            {"action": "release", "item_id": coke, "people": ["Asha"], "units": 0, "shared": False},
        ], "not_on_bill": [], "question": ""}

    monkeypatch.setattr(sarvam, "match_claims", match)
    r = api.post(url + "/say", data={"person": "Asha", "text": "nahi, Priya ki thi"}).json()
    assert [c["people"] for c in r["table"]["claims"]] == [["Priya"]]


def test_editing_the_bill_keeps_claims_and_checks_upi(api, table):
    url, naan = f"/api/tables/{table['id']}", item(table, "Naan")
    api.post(url + "/claims", json={"action": "claim", "item": naan, "people": ["Asha"], "units": 2})
    bill = {"items": [{"id": naan, "name": "Garlic Naan", "qty": 4, "amount": 28000}], "paid": 20000, "payer": "Asha", "upi": "nope"}
    assert api.put(url + "/bill", json=bill).status_code == 422
    bill["upi"] = "asha@okbank"
    t = api.put(url + "/bill", json=bill).json()
    assert t["split"]["people"]["Asha"] == 10000 and t["split"]["unclaimed"] == 10000


def test_no_key_is_explained(api, table, monkeypatch):
    monkeypatch.setattr(sarvam, "api_key", lambda: "")
    r = api.post(f"/api/tables/{table['id']}/say", data={"person": "Asha", "text": "naan"})
    assert r.status_code == 502 and "SARVAM_API_KEY" in r.json()["detail"]
    r = api.post("/api/tables", data={"host": "Asha"}, files={"bill": ("b.jpg", b"x", "image/jpeg")})
    assert r.status_code == 502


def test_polling_and_removal(api, table):
    url = f"/api/tables/{table['id']}"
    assert api.get(url, params={"v": table["version"]}).status_code == 204
    api.post(url + "/members", json={"name": "Bilal"})
    api.post(url + "/claims", json={"action": "claim", "item": item(table, "Dal"), "people": ["Asha", "Bilal"]})
    t = api.delete(url + "/members/Bilal").json()
    assert t["members"] == ["Asha"] and t["claims"][0]["people"] == ["Asha"]
    assert api.delete(url + "/members/Asha").status_code == 409
    assert api.get("/api/tables/nope").status_code == 404
