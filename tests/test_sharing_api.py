"""One expense, seen by everyone it's shared with. No Sarvam here."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import exists, select

from server.db import engine
from server.main import app
from server.models import Base
from tests.test_ledger_api import goa, ok, put, told  # noqa: F401


def someone(name):
    client = TestClient(app)
    ok(client.put("/api/me", json={"name": name}))
    return client


@pytest.fixture
def me(client):
    ok(client.put("/api/me", json={"name": "Aaryan"}))
    return client


@pytest.fixture
def rahul():
    return someone("rahul_23")


def rows(client):
    return {row["name"]: row for row in ok(client.get("/api/home"))["friends"]}


def balances(client):
    return {name: row["balance"] for name, row in rows(client).items()}


def invite(client, **what):
    link = ok(client.post("/api/invites", json=what), 201)
    return link["url"].rsplit("/", 1)[1]


def connect(maker, name, taker, maker_is=None, **what):
    token = invite(maker, **(what or {"friend": rows(maker)[name]["id"]}))
    names = {one["name"]: one["id"] for one in ok(taker.get(f"/api/invites/{token}"))["names"]}
    ok(taker.post(f"/api/invites/{token}", json={"friend": names[name], "maker": maker_is}))
    return token


def test_a_friend_who_joins_later_sees_what_was_there_before(me, rahul):
    old = told(me, "Cab", 630_00, people=["Rahul", "Priya"], day="2026-08-01")
    assert balances(rahul) == {}
    connect(me, "Rahul", rahul)
    assert balances(rahul) == {"Aaryan": -210_00}
    new = told(me, "Tea", 100_00, people=["Rahul"])
    assert balances(rahul) == {"Aaryan": -260_00}
    lines = ok(rahul.get(f"/api/friends/{rows(rahul)['Aaryan']['id']}"))["lines"]
    assert [(line["what"], line["split"]) for line in lines] == [("Tea", new["id"]), ("Cab", old["id"])]


def test_both_go_by_the_name_they_chose(me, rahul):
    told(me, "Cab", 600_00, people=["Rahul"])
    assert not rows(me)["Rahul"]["on_paisay"]
    connect(me, "Rahul", rahul)
    row = rows(me)["rahul_23"]
    assert (row["called"], row["on_paisay"], row["mine"]) == ("Rahul", True, True)
    assert rows(rahul)["Aaryan"]["on_paisay"]
    # What they were called still finds them
    again = told(me, "Tea", 100_00, people=["Rahul"])
    assert again["draft"]["people"][1]["name"] == "rahul_23"
    assert list(balances(me)) == ["rahul_23"]


def test_a_correction_shows_on_both(me, rahul):
    split = told(me, "Cab", 600_00, people=["Rahul"])
    connect(me, "Rahul", rahul)
    split = ok(me.get(f"/api/splits/{split['id']}"))
    split["draft"]["items"][0]["amount"] = 800_00
    changed = ok(put(me, split, split["draft"]))
    assert balances(rahul) == {"Aaryan": -300_00}  # not until it's saved
    assert ok(rahul.get(f"/api/splits/{split['id']}"))["sums"]["total"] == 600_00
    ok(me.post(f"/api/splits/{split['id']}/save", json={"version": changed["version"]}))
    assert balances(rahul) == {"Aaryan": -400_00}


def test_an_expense_opens_from_their_side_and_only_its_owner_changes_it(me, rahul):
    split = told(me, "Cab", 100_00, paid_by="Priya", people=["Rahul", "Priya"])
    connect(me, "Rahul", rahul)
    url = f"/api/splits/{split['id']}"
    seen = ok(rahul.get(url))
    names = {person["id"]: person["name"] for person in seen["draft"]["people"]}
    assert (seen["by"], sorted(names.values()), names["me"]) == ("Aaryan", ["Aaryan", "Me", "Priya"], "Me")
    assert names[seen["draft"]["paid_by"]] == "Priya"
    theirs = {names[person["id"]]: person["amount"] for person in seen["sums"]["people"]}
    ours = {one["id"]: one["name"] for one in split["draft"]["people"]}
    amounts = {ours[person["id"]]: person["amount"] for person in split["sums"]["people"]}
    assert (theirs["Me"], theirs["Aaryan"], theirs["Priya"]) == (
        amounts["Rahul"],
        amounts["Me"],
        amounts["Priya"],
    )
    assert balances(rahul) == {"Priya": -theirs["Me"], "Aaryan": 0}
    assert put(rahul, seen, seen["draft"]).status_code == 404
    for answer in (
        rahul.delete(url),
        rahul.post(f"{url}/undo"),
        rahul.post(f"{url}/unsave"),
        rahul.post(f"{url}/save", json={"version": 1}),
        rahul.post(f"{url}/say", json={"text": "hi"}),
    ):
        assert answer.status_code == 404


def test_strangers_and_friends_who_are_not_in_it_see_nothing(me, rahul):
    cab = told(me, "Cab", 600_00, people=["Rahul"])
    dinner = told(me, "Dinner", 900_00, people=["Priya"])
    stranger = someone("Rahul")  # the same name isn't enough
    assert balances(stranger) == {}
    assert stranger.get(f"/api/splits/{cab['id']}").status_code == 404
    connect(me, "Rahul", rahul)
    assert rahul.get(f"/api/splits/{dinner['id']}").status_code == 404
    assert rahul.get(f"/api/friends/{rows(me)['Priya']['id']}").status_code == 404
    assert balances(rahul) == {"Aaryan": -300_00}
    assert stranger.get(f"/api/friends/{rows(me)['rahul_23']['id']}").status_code == 404


def test_a_name_is_taken_once(me, rahul):
    told(me, "Cab", 600_00, people=["Rahul", "Priya"])
    token = connect(me, "Rahul", rahul)
    other = someone("Someone else")
    seen = ok(other.get(f"/api/invites/{token}"))
    assert [(one["name"], one["taken"]) for one in seen["names"]] == [("Rahul", True)]
    taken = other.post(f"/api/invites/{token}", json={"friend": seen["names"][0]["id"]})
    assert taken.status_code == 409 and balances(other) == {}
    # Nor a name the invite isn't for, one's own invite, or a second name for the same person
    priya = rows(me)["Priya"]["id"]
    assert other.post(f"/api/invites/{token}", json={"friend": priya}).status_code == 404
    assert me.get(f"/api/invites/{token}").status_code == 409
    second = invite(me, friend=priya)
    assert rahul.post(f"/api/invites/{second}", json={"friend": priya}).status_code == 409
    assert other.get("/api/invites/nothing").status_code == 404


def test_joining_says_what_to_open_next(me, goa, rahul):  # noqa: F811
    token = invite(me, group=goa["id"])
    names = {one["name"]: one["id"] for one in ok(rahul.get(f"/api/invites/{token}"))["names"]}
    joined = ok(rahul.post(f"/api/invites/{token}", json={"friend": names["Rahul"]}))
    assert joined == {"friend": rows(rahul)["Aaryan"]["id"], "group": goa["id"]}
    assert ok(rahul.get(f"/api/groups/{joined['group']}"))["by"] == "Aaryan"
    karan = someone("karan.k")
    alone = ok(
        karan.post(f"/api/invites/{invite(me, friend=names['Karan'])}", json={"friend": names["Karan"]})
    )
    assert alone["group"] is None


def test_a_username_comes_first(me, client):
    told(me, "Cab", 600_00, people=["Rahul"])
    token, friend = invite(me, friend=rows(me)["Rahul"]["id"]), rows(me)["Rahul"]["id"]
    nameless = TestClient(app)
    assert nameless.post(f"/api/invites/{token}", json={"friend": friend}).status_code == 409


def test_disconnecting_hides_it_again_and_ends_the_link(me, rahul):
    cab = told(me, "Cab", 600_00, people=["Rahul"])
    token = connect(me, "Rahul", rahul)
    told(rahul, "Tea", 100_00, people=["Aaryan"])
    assert balances(me) == {"rahul_23": 250_00} and balances(rahul) == {"Aaryan": -250_00}
    ok(me.delete(f"/api/friends/{rows(me)['rahul_23']['id']}/account"), 204)
    assert balances(me) == {"Rahul": 300_00} and balances(rahul) == {"Aaryan": 50_00}
    assert rahul.get(f"/api/splits/{cab['id']}").status_code == 404
    assert rahul.get(f"/api/invites/{token}").status_code == 404
    connect(me, "Rahul", rahul, maker_is=rows(rahul)["Aaryan"]["id"])
    assert balances(me) == {"rahul_23": 250_00} and balances(rahul) == {"Aaryan": -250_00}


def test_whoever_was_in_my_list_already_can_be_the_one_who_invited_me(me, rahul):
    told(me, "Cab", 600_00, people=["Rahul"])
    told(rahul, "Tea", 100_00, people=["Aryan"])
    token = invite(me, friend=rows(me)["Rahul"]["id"])
    could_be = ok(rahul.get(f"/api/invites/{token}"))["could_be"]
    assert [one["name"] for one in could_be] == ["Aryan"]
    connect(me, "Rahul", rahul, maker_is=could_be[0]["id"])
    assert balances(rahul) == {"Aaryan": -250_00} and balances(me) == {"rahul_23": 250_00}


def test_paying_back_counts_for_both(me, rahul):
    told(me, "Cab", 600_00, people=["Rahul"])
    connect(me, "Rahul", rahul)
    paying = {"by": "me", "to": rows(rahul)["Aaryan"]["id"], "amount": 100_00}
    batch = ok(rahul.post("/api/payments", json=paying), 201)["batch"]
    assert balances(me) == {"rahul_23": 200_00} and balances(rahul) == {"Aaryan": -200_00}
    line = ok(me.get(f"/api/friends/{rows(me)['rahul_23']['id']}"))["lines"][0]
    assert (line["kind"], line["what"]) == ("payment", "rahul_23 paid")
    assert me.delete(f"/api/payments/{batch}").status_code == 404  # only whoever noted it
    ok(rahul.delete(f"/api/payments/{batch}"), 204)
    assert balances(me) == {"rahul_23": 300_00}


def test_someone_who_paid_can_be_paid_back_without_being_a_friend(me, rahul):
    told(me, "Cab", 900_00, paid_by="Priya", people=["Rahul", "Priya"])
    connect(me, "Rahul", rahul)
    priya = rows(rahul)["Priya"]
    assert (priya["mine"], priya["balance"]) == (False, -300_00)
    ok(rahul.post("/api/payments", json={"by": "me", "to": priya["id"], "amount": 300_00}), 201)
    assert "Priya" not in balances(rahul)
    assert balances(me)["Priya"] == -300_00


@pytest.mark.parametrize("who", ["Rahul", "Priya", "Karan"])
def test_a_group_comes_to_the_same_from_every_side(me, goa, who):  # noqa: F811
    told(me, "Ferry", 101_01, "Karan", group=goa["id"])
    before = {row["name"]: row["balance"] for row in ok(me.get("/api/home"))["friends"]}
    friend = someone(f"{who}_x")
    connect(me, who, friend, group=goa["id"])
    mine, theirs = (ok(one.get(f"/api/groups/{goa['id']}")) for one in (me, friend))
    assert (theirs["by"], mine["by"], len(theirs["members"])) == ("Aaryan", None, 3)
    assert {name.removesuffix("_x"): owed for name, owed in balances(me).items()} == before
    assert balances(friend)["Aaryan"] == -before[who]
    # What's behind the number adds up to it, from things they're part of
    page = ok(friend.get(f"/api/friends/{rows(friend)['Aaryan']['id']}"))
    assert page["way"] == "owed" and page["title"] == "You owe Aaryan"
    assert sum(line["amount"] for line in page["lines"]) == page["amount"] == before[who]
    ids = {member["name"]: member["id"] for member in mine["members"]}
    in_ours = [one for one in mine["transfers"] if ids[f"{who}_x"] in (one["by"], one["to"])]
    assert sorted(one["amount"] for one in in_ours) == sorted(one["amount"] for one in theirs["transfers"])
    assert friend.put(f"/api/groups/{goa['id']}", json={"name": "Mine now"}).status_code == 404
    assert friend.delete(f"/api/groups/{goa['id']}").status_code == 404


def test_in_a_group_the_expenses_of_others_count_and_stay_hidden(me, goa, rahul):  # noqa: F811
    split = told(me, "Gift", 500_00, paid_by="Priya", group=goa["id"], save=False)
    out = {person["id"]: person["name"] for person in split["draft"]["people"]}
    split["draft"]["items"][0]["had"] = {id_: "1/3" for id_, name in out.items() if name != "Rahul"}
    split = ok(put(me, split, split["draft"]))
    ok(me.post(f"/api/splits/{split['id']}/save", json={"version": split["version"]}))
    connect(me, "Rahul", rahul, group=goa["id"])
    page = ok(rahul.get(f"/api/groups/{goa['id']}"))
    assert "Gift" not in [one["what"] for one in page["expenses"]] and len(page["expenses"]) == 5
    assert rahul.get(f"/api/splits/{split['id']}").status_code == 404
    assert page["balance"] == sum(rows(rahul)[name]["balance"] for name in rows(rahul)) == -2500_00
    everyone = [one for name in balances(rahul) for one in [rows(rahul)[name]["id"]]]
    for one in everyone:
        lines = ok(rahul.get(f"/api/friends/{one}"))["lines"]
        assert "Gift" not in [line["what"] for line in lines]


def test_two_friends_of_mine_know_each_other_only_through_the_group(me, goa, rahul):  # noqa: F811
    karan = someone("karan.k")
    connect(me, "Rahul", rahul, group=goa["id"])
    token = invite(me, group=goa["id"])
    names = {one["name"]: one for one in ok(karan.get(f"/api/invites/{token}"))["names"]}
    assert names["Rahul"]["taken"] and not names["Karan"]["taken"]
    ok(karan.post(f"/api/invites/{token}", json={"friend": names["Karan"]["id"]}))
    before = ok(me.get(f"/api/groups/{goa['id']}"))["transfers"]
    assert sum(one["amount"] for one in before) == 4860_00
    owed = rows(rahul)["Aaryan"]["balance"]
    paying = {"by": "me", "to": rows(rahul)["Aaryan"]["id"], "amount": -owed, "group": goa["id"]}
    ok(rahul.post("/api/payments", json=paying), 201)
    assert balances(rahul).get("Aaryan") == 0 and balances(me)["rahul_23"] == 0
    assert balances(karan)["Aaryan"] == -balances(me)["karan.k"] == -1380_00
    assert ok(karan.get(f"/api/groups/{goa['id']}"))["payments"] == []


def test_adding_a_friend(me, rahul):
    priya = ok(me.post("/api/friends", json={"name": "Priya"}), 201)
    assert (priya["mine"], priya["on_paisay"]) == (True, False)
    assert me.post("/api/friends", json={"name": "priya"}).status_code == 409
    connect(me, "Priya", rahul)
    assert me.post("/api/friends", json={"name": "rahul_23"}).status_code == 409


def test_the_page_an_invite_opens(me):
    told(me, "Cab", 600_00, people=["Rahul", "<b>Priya</b>"])
    token = invite(me, friend=rows(me)["Rahul"]["id"])
    page = me.get(f"/i/{token}")
    assert page.status_code == 200 and "₹200" in page.text
    assert f'href="/join/{token}"' in page.text and f'href="paisay://invite/{token}"' in page.text
    group = ok(me.post("/api/groups", json={"name": "<i>Flat</i>", "new": ["Tara"]}), 201)
    page = me.get(f"/i/{invite(me, group=group['id'])}").text
    assert "<i>Flat" not in page and "&lt;i&gt;Flat" in page and "Tara" not in page
    assert me.get("/i/nothing").status_code == 404


def test_the_summary_says_who_is_new(me, rahul):
    told(me, "Cab", 600_00, people=["Rahul", "Tara"])
    connect(me, "Rahul", rahul)
    split = told(me, "Tea", 90_00, people=["Rahul", "Tara", "Vicky"], save=False)
    names = {person["id"]: person["name"] for person in split["draft"]["people"]}
    knows = {names[id_]: how for id_, how in split["knows"].items()}
    assert knows == {"rahul_23": "connected", "Tara": "friend", "Vicky": "new"}
    split = ok(me.post(f"/api/splits/{split['id']}/save", json={"version": split["version"]}))
    assert "new" not in split["knows"].values()


def test_picking_the_friend_from_the_hint_makes_it_them(me):
    told(me, "Cab", 600_00, people=["Rahul Sharma"])
    split = told(me, "Tea", 90_00, people=["Raul"], save=False)
    split["draft"]["people"][1]["name"] = "Rahul Sharma"
    split = ok(put(me, split, split["draft"]))
    ok(me.post(f"/api/splits/{split['id']}/save", json={"version": split["version"]}))
    assert balances(me) == {"Rahul Sharma": 345_00}


def test_a_friends_group_can_be_reminded_and_paid_in_but_not_added_to(me, goa, rahul):  # noqa: F811
    connect(me, "Rahul", rahul, group=goa["id"])
    assert rahul.post("/api/splits", params={"group": goa["id"]}).status_code == 404
    split = told(rahul, "Tea", 90_00, people=["Aaryan"], save=False)
    split["draft"]["group"] = goa["id"]
    assert put(rahul, split, split["draft"]).status_code == 404
    link = {"friend": rows(rahul)["Aaryan"]["id"], "group": goa["id"]}
    assert rahul.post("/api/links", json=link).status_code == 409  # no UPI ID yet, and nothing owed


def test_deleting_an_account_takes_only_its_own_things(me, rahul):
    told(me, "Cab", 600_00, people=["Rahul"])
    connect(me, "Rahul", rahul)
    told(rahul, "Tea", 90_00, people=["Aaryan"])
    assert balances(me) == {"rahul_23": 255_00}

    assert rahul.delete("/api/me").status_code == 204
    assert balances(me) == {"Rahul": 300_00}
    friend = rows(me)["Rahul"]
    assert not friend["on_paisay"]
    # The same phone starts again with nothing
    home = ok(rahul.get("/api/home"))
    assert (home["me"]["name"], home["friends"], home["unfinished"]) == (None, [], None)


def test_deleting_an_account_leaves_no_rows(me):
    told(me, "Cab", 600_00, people=["Rahul", "Tara"])
    friend = rows(me)["Rahul"]["id"]
    ok(me.post("/api/groups", json={"name": "Goa", "friends": [friend]}), 201)
    ok(me.post("/api/invites", json={"friend": friend}), 201)
    ok(me.post("/api/payments", json={"by": friend, "to": "me", "amount": 50_00}), 201)
    assert me.delete("/api/me").status_code == 204
    with engine.connect() as db:
        tables = Base.metadata.sorted_tables
        left = [table.name for table in tables if db.scalar(select(exists(select(table))))]
    assert left == []
