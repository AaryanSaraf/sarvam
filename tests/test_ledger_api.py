"""Saving splits, and what everyone owes afterwards. No Sarvam here: tests/live covers talking.

The trip and the flat are the ones on the design canvas, so Home has to come to its numbers.
"""

import re
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

from server import main


def ok(answer, status=200):
    assert answer.status_code == status, answer.text
    return answer.json() if answer.content else None


def told(client, what, amount, paid_by="me", people=(), group=None, day="2026-12-12", save=True):
    """An expense without a bill, shared equally. `people` are names, and the guest is always in it."""
    made = ok(client.post("/api/splits", params={"group": group} if group else {}), 201)
    draft = made["draft"]
    draft["people"] += [{"id": f"n{n}", "name": name} for n, name in enumerate(people)]
    ids = {person["name"]: person["id"] for person in draft["people"]} | {"me": "me"}
    had = {person["id"]: f"1/{len(draft['people'])}" for person in draft["people"]}
    item = {"id": "i1", "name": what, "quantity": 1, "amount": amount, "had": had}
    draft |= {"no_bill": True, "items": [item], "paid_by": ids[paid_by], "day": day}
    split = ok(put(client, made, draft))
    return (
        ok(client.post(f"/api/splits/{split['id']}/save", json={"version": split["version"]}))
        if save
        else split
    )


def put(client, split, draft, stage="split"):
    body = {"version": split["version"], "draft": draft, "stage": stage}
    return client.put(f"/api/splits/{split['id']}", json=body)


@pytest.fixture
def goa(client):
    group = ok(client.post("/api/groups", json={"name": "Goa trip", "new": ["Rahul", "Priya", "Karan"]}), 201)
    for what, amount, paid_by in (
        ("Villa in Anjuna", 4800_00, "me"),
        ("Beach shack", 1520_00, "Priya"),
        ("Scooters", 1600_00, "me"),
        ("Petrol", 1120_00, "Karan"),
        ("Fish thali", 960_00, "me"),
    ):
        told(client, what, amount, paid_by, group=group["id"])
    return group


@pytest.fixture
def flat(client):
    group = ok(client.post("/api/groups", json={"name": "Flat 402", "new": ["Tara"]}), 201)
    told(client, "Wifi bill", 300_00, "Tara", group=group["id"])
    return group


def owes(client):
    return {row["name"]: row["balance"] for row in ok(client.get("/api/home"))["friends"]}


def test_home_comes_to_what_the_design_shows(client, goa, flat):
    home = ok(client.get("/api/home"))
    assert (home["to_come"], home["to_give"]) == (4860_00, 150_00)
    assert [(row["name"], row["about"], row["balance"]) for row in home["friends"]] == [
        ("Rahul", "Goa trip", 2500_00),
        ("Karan", "Goa trip", 1380_00),
        ("Priya", "Goa trip", 980_00),
        ("Tara", "Flat 402, Wifi bill", -150_00),
    ]
    assert [(row["name"], row["cover"], row["people"], row["balance"]) for row in home["groups"]] == [
        ("Flat 402", "blue", 2, -150_00),
        ("Goa trip", "red", 4, 4860_00),
    ]


def test_a_group_lists_its_expenses_and_settles_in_few_payments(client, goa):
    page = ok(client.get(f"/api/groups/{goa['id']}"))
    names = {member["id"]: member["name"] for member in page["members"]} | {"me": "me"}
    assert {one["what"]: (one["payer"], one["mine"]) for one in page["expenses"]} == {
        "Villa in Anjuna": ("You", 3600_00),
        "Beach shack": ("Priya", -380_00),
        "Scooters": ("You", 1200_00),
        "Petrol": ("Karan", -280_00),
        "Fish thali": ("You", 720_00),
    }
    assert [(names[one["by"]], names[one["to"]], one["amount"]) for one in page["transfers"]] == [
        ("Rahul", "me", 2500_00),
        ("Karan", "me", 1380_00),
        ("Priya", "me", 980_00),
    ]


def test_home_lists_the_latest_expenses(client, goa):
    told(client, "Cab", 300_00, people=["Rahul"], day="2026-12-20")
    latest, *others = ok(client.get("/api/home"))["recent"]
    assert (latest["what"], latest["group"], latest["mine"]) == ("Cab", None, 150_00)
    assert {(one["group"]) for one in others} == {"Goa trip"} and len(others) == 5


def test_a_friend_shows_what_their_number_is_made_of(client, goa):
    rahul = ok(client.get("/api/home"))["friends"][0]
    page = ok(client.get(f"/api/friends/{rahul['id']}"))
    assert (page["title"], page["amount"], page["way"]) == ("Rahul owes you", 2500_00, "in")
    assert page["note"] == "Rahul’s share of 5 expenses"
    assert sum(line["amount"] for line in page["lines"]) == 2500_00


def test_what_the_guest_owes_adds_up_too(client, flat):
    tara = ok(client.get("/api/home"))["friends"][0]
    page = ok(client.get(f"/api/friends/{tara['id']}"))
    assert (page["title"], page["amount"], page["way"]) == ("You owe Tara", 150_00, "owed")
    assert [(line["what"], line["amount"]) for line in page["lines"]] == [("Wifi bill", 150_00)]


def test_saving_changes_home_to_the_paisa_and_undo_puts_it_back(client):
    saved = told(client, "Cab", 100_00, people=["Rahul", "Priya"])
    assert saved["saved"] == "yes"
    assert owes(client) == {"Rahul": 33_33, "Priya": 33_33}
    ok(client.post(f"/api/splits/{saved['id']}/unsave"))
    # The two it brought in are gone as well, but the split is still there to save again
    assert owes(client) == {}
    back = ok(client.get(f"/api/splits/{saved['id']}"))
    assert (back["saved"], len(back["draft"]["people"])) == ("no", 3)
    ok(client.post(f"/api/splits/{saved['id']}/save", json={"version": back["version"]}))
    assert owes(client) == {"Rahul": 33_33, "Priya": 33_33}


def test_a_save_that_was_undone_cannot_be_undone_again_on_home(client):
    saved = told(client, "Cab", 630_00, people=["Rahul", "Priya"])
    ok(client.post(f"/api/splits/{saved['id']}/unsave"))
    assert ok(client.post("/api/home/undo"))["kind"] == "unclear"


def test_a_correction_counts_once_it_is_saved(client):
    saved = told(client, "Cab", 300_00, people=["Rahul", "Priya"])
    draft = saved["draft"]
    draft["items"][0]["amount"] = 330_00
    changed = ok(put(client, saved, draft))
    assert (changed["saved"], owes(client)["Rahul"]) == ("changed", 100_00)
    again = ok(client.post(f"/api/splits/{saved['id']}/save", json={"version": changed["version"]}))
    assert (again["saved"], owes(client)["Rahul"]) == ("yes", 110_00)
    undone = ok(client.post(f"/api/splits/{saved['id']}/unsave"))
    assert (undone["saved"], undone["sums"]["total"], owes(client)["Rahul"]) == ("yes", 300_00, 100_00)


@pytest.mark.parametrize(
    "change,reason",
    [
        ({"paid_by": None}, "Who paid"),
        (
            {"items": [{"id": "i1", "name": "Cab", "quantity": 1, "amount": 90_00, "had": {"me": "1/2"}}]},
            "left",
        ),
        ({"items": []}, "no amount"),
        (
            {"items": [{"id": "i1", "name": "Cab", "quantity": 1, "amount": 90_00, "had": {"me": "1"}}]},
            "Nobody",
        ),
    ],
)
def test_nothing_is_saved_until_it_can_be(client, change, reason):
    split = told(client, "Cab", 90_00, people=["Rahul"], save=False)
    split = ok(put(client, split, split["draft"] | change))
    answer = client.post(f"/api/splits/{split['id']}/save", json={"version": split["version"]})
    assert answer.status_code == 409 and reason in answer.json()["detail"]
    assert owes(client) == {}


def test_friends_are_known_by_name_and_keep_their_colour(client):
    first = told(client, "Cab", 90_00, people=["Rahul", "Priya"])
    colours = {person["name"]: person["colour"] for person in first["draft"]["people"]}
    assert colours["Me"] == 1 and len(set(colours.values())) == 3
    again = told(client, "Tea", 40_00, people=["Karan", "rahul "], save=False)
    rahul = again["draft"]["people"][2]
    assert (rahul["name"], rahul["colour"]) == ("Rahul", colours["Rahul"])
    assert rahul["friend"] == first["draft"]["people"][1]["friend"]
    assert again["draft"]["people"][1]["friend"] is None


def test_renaming_someone_on_a_split_makes_them_someone_else(client):
    split = told(client, "Cab", 90_00, people=["Rahul"])
    split["draft"]["people"][1]["name"] = "Rohit"
    changed = ok(put(client, split, split["draft"]))
    assert changed["draft"]["people"][1]["friend"] is None
    ok(client.post(f"/api/splits/{split['id']}/save", json={"version": changed["version"]}))
    assert owes(client) == {"Rohit": 45_00, "Rahul": 0}


def test_a_friend_can_be_given_a_name_and_a_portrait(client):
    saved = told(client, "Cab", 90_00, people=["Rahul", "Priya"])
    rahul = saved["draft"]["people"][1]["friend"]
    path = f"/api/friends/{rahul}"
    assert client.put(path, json={"name": "priya", "face": None}).status_code == 409
    ok(client.put(path, json={"name": "Rahul Sharma", "face": "beard"}))
    now = ok(client.get(f"/api/splits/{saved['id']}"))
    assert (now["draft"]["people"][1]["name"], now["draft"]["people"][1]["face"]) == ("Rahul Sharma", "beard")
    assert now["saved"] == "yes"


def test_the_guests_portrait_is_the_same_on_every_split(client):
    ok(client.put("/api/me", json={"name": "Asha", "face": "bun"}))
    first, second = (told(client, what, 90_00, people=["Rahul"], save=False) for what in ("Tea", "Auto"))
    assert first["draft"]["people"][0]["face"] == "bun"
    first["draft"]["people"][0]["face"] = "long"
    ok(put(client, first, first["draft"]))
    assert ok(client.get("/api/home"))["me"]["face"] == "long"
    assert ok(client.get(f"/api/splits/{second['id']}"))["draft"]["people"][0]["face"] == "long"


def test_starting_in_a_group_seats_everyone_in_it(client, goa):
    split = ok(client.post("/api/splits", params={"group": goa["id"]}), 201)
    assert [person["name"] for person in split["draft"]["people"]] == ["Me", "Rahul", "Priya", "Karan"]
    assert split["group"]["name"] == "Goa trip"


def test_someone_new_in_a_groups_expense_joins_the_group(client, goa):
    told(client, "Lunch", 500_00, people=["Tara"], group=goa["id"])
    assert ok(client.get(f"/api/groups/{goa['id']}"))["people"] == 5


def test_a_group_can_change_but_not_lose_someone_with_expenses(client, goa):
    path, ids = f"/api/groups/{goa['id']}", [member["id"] for member in goa["members"]]
    assert client.put(path, json={"name": "Goa", "friends": ids[:2]}).status_code == 409
    changed = ok(client.put(path, json={"name": "Goa", "cover": "green", "friends": ids, "new": ["Tara"]}))
    assert (changed["name"], changed["cover"], changed["people"]) == ("Goa", "green", 5)
    assert ok(client.put(path, json={"name": "Goa", "friends": ids}))["people"] == 4
    assert client.delete(path).status_code == 409
    assert client.post("/api/groups", json={"name": "goa"}).status_code == 409


def test_paying_back_clears_and_undo_brings_it_back(client, goa, flat):
    rahul = ok(client.get("/api/home"))["friends"][0]["id"]
    paid = ok(client.post("/api/payments", json={"by": rahul, "to": "me", "amount": 1000_00}), 201)
    assert owes(client)["Rahul"] == 1500_00
    page = ok(client.get(f"/api/friends/{rahul}"))
    assert page["note"] == "What it’s made of"
    assert sum(line["amount"] for line in page["lines"]) == 1500_00
    ok(client.post("/api/payments", json={"by": rahul, "to": "me", "amount": 1500_00}), 201)
    assert owes(client)["Rahul"] == 0
    assert ok(client.get(f"/api/friends/{rahul}"))["title"] == "You and Rahul are settled"
    ok(client.delete(f"/api/payments/{paid['batch']}"), 204)
    assert owes(client)["Rahul"] == 1000_00


def test_one_payment_can_clear_two_groups_at_once(client, goa):
    """Rahul owes 2,500 for Goa and is owed 150 for a cab. Paying 2,350 settles both."""
    told(client, "Cab", 300_00, "Rahul", people=["Rahul"])
    rahul = ok(client.get("/api/home"))["friends"][0]
    assert (rahul["balance"], rahul["about"]) == (2350_00, "Goa trip and Cab")
    ok(client.post("/api/payments", json={"by": rahul["id"], "to": "me", "amount": 2350_00}), 201)
    assert owes(client)["Rahul"] == 0
    transfers = ok(client.get(f"/api/groups/{goa['id']}"))["transfers"]
    assert rahul["id"] not in [one["by"] for one in transfers]


def test_paying_too_much_turns_the_debt_round(client):
    saved = told(client, "Cab", 100_00, people=["Rahul"])
    rahul = saved["draft"]["people"][1]["friend"]
    ok(client.post("/api/payments", json={"by": rahul, "to": "me", "amount": 80_00}), 201)
    assert owes(client)["Rahul"] == -30_00


def test_a_payment_link_shows_one_amount_and_says_when_it_is_paid(client, goa):
    rahul = ok(client.get("/api/home"))["friends"][0]["id"]
    body = {"friend": rahul, "group": goa["id"]}
    assert client.post("/api/links", json=body).status_code == 409  # nowhere to pay yet
    assert client.put("/api/me", json={"name": "Asha", "upi_id": "asha"}).status_code == 422
    ok(client.put("/api/me", json={"name": "Asha <b>", "upi_id": "asha.k@okbank"}))
    link = ok(client.post("/api/links", json=body), 201)
    assert link["message"] == (
        f"Hi Rahul, ₹2,500 is left to pay for Goa trip. You can pay here: {link['url']}"
    )
    stranger = TestClient(main.app)
    page = stranger.get(urlsplit(link["url"]).path)
    assert page.status_code == 200 and "₹2,500" in page.text and "Goa" not in page.text
    assert "<b>" not in page.text and page.headers["referrer-policy"] == "no-referrer"
    upi = re.search(r'href="(upi://[^"]+)"', page.text)[1].replace("&amp;", "&")
    about = {name: values[0] for name, values in parse_qs(urlsplit(upi).query).items()}
    assert about == {"pa": "asha.k@okbank", "pn": "Asha <b>", "am": "2500.00", "cu": "INR", "tn": "PaiSay"}

    ok(client.post("/api/payments", json={"by": rahul, "to": "me", "amount": 2500_00}), 201)
    assert "Paid" in stranger.get(urlsplit(link["url"]).path).text
    assert client.post("/api/links", json=body).status_code == 409  # nothing left to ask for
    assert stranger.get("/pay/nothing-here").status_code == 404


def test_an_unsaved_split_waits_on_home_until_it_is_thrown_away(client):
    split = told(client, "Cab", 90_00, people=["Rahul"], save=False)
    assert ok(client.get("/api/home"))["unfinished"] == {"split": split["id"], "what": "Cab", "amount": 90_00}
    ok(client.delete(f"/api/splits/{split['id']}"), 204)
    assert ok(client.get("/api/home"))["unfinished"] is None


def test_throwing_away_a_saved_split_takes_its_expense_out(client):
    saved = told(client, "Cab", 90_00, people=["Rahul"])
    ok(client.delete(f"/api/splits/{saved['id']}"), 204)
    assert owes(client) == {"Rahul": 0}


def test_the_sample_bill_adds_up_and_is_ready_to_talk_about(client):
    bill = ok(client.post("/api/splits/sample"), 201)
    assert (bill["stage"], bill["sums"]["total"], bill["sums"]["lines_total"]) == ("split", 1680_00, 1680_00)
    assert bill["next"]["topic"] == "start"


def test_a_ledger_is_only_its_owners(client, goa):
    rahul = ok(client.get("/api/home"))["friends"][0]["id"]
    saved = told(client, "Cab", 90_00, people=["Rahul"])
    paid = ok(client.post("/api/payments", json={"by": rahul, "to": "me", "amount": 100}), 201)
    stranger = TestClient(main.app)
    assert ok(stranger.get("/api/home"))["friends"] == []
    for answer in (
        stranger.get(f"/api/friends/{rahul}"),
        stranger.put(f"/api/friends/{rahul}", json={"name": "X", "face": None}),
        stranger.get(f"/api/groups/{goa['id']}"),
        stranger.put(f"/api/groups/{goa['id']}", json={"name": "X"}),
        stranger.delete(f"/api/groups/{goa['id']}"),
        stranger.post("/api/groups", json={"name": "X", "friends": [rahul]}),
        stranger.post("/api/splits", params={"group": goa["id"]}),
        stranger.post(f"/api/splits/{saved['id']}/save", json={"version": saved["version"]}),
        stranger.post(f"/api/splits/{saved['id']}/unsave"),
        stranger.delete(f"/api/splits/{saved['id']}"),
        stranger.post("/api/payments", json={"by": rahul, "to": "me", "amount": 100}),
        stranger.delete(f"/api/payments/{paid['batch']}"),
        stranger.post("/api/links", json={"friend": rahul}),
    ):
        assert answer.status_code == 404
    # Someone else's friend or group in a split of their own
    mine = told(stranger, "Tea", 20_00, people=["Asha"], save=False)
    mine["draft"]["people"][1]["friend"] = rahul
    assert ok(put(stranger, mine, mine["draft"]))["draft"]["people"][1]["friend"] is None
    mine["draft"]["group"] = goa["id"]
    assert put(stranger, mine | {"version": mine["version"] + 1}, mine["draft"]).status_code == 404
