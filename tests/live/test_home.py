"""Home's mic against the real Sarvam: expenses told without a bill, questions, paying back and groups."""

import time
from concurrent.futures import ThreadPoolExecutor

import pytest

from tests.live import expenses, home
from tests.test_ledger_api import flat, goa, ok, owes, told  # noqa: F401  (the trip and the flat on the canvas)
from tests.test_sharing_api import connect, someone


def scored(cases: list, work, every: float) -> list:
    """Runs them side by side, no faster than Sarvam allows."""
    with ThreadPoolExecutor(8) as pool:
        running = []
        for case in cases:
            running.append(pool.submit(work, case))
            time.sleep(every)
        return [one.result() for one in running]


def test_nine_in_ten_told_expenses_come_out_right():
    results = scored(expenses.CASES, expenses.wrong, 1.05)
    missed = [(case[0], faults) for case, (faults, _) in zip(expenses.CASES, results, strict=True) if faults]
    for said, faults in missed:
        print(f"{said[:90]}\n    " + "\n    ".join(faults))
    print(f"Understood {len(results) - len(missed)} of {len(results)} told expenses")
    assert len(missed) <= len(results) // 10


def test_homes_mic_knows_what_it_is_told():
    cases = [(name, work, case) for name, (work, some) in home.ALL.items() for case in some]
    results = scored(cases, lambda one: one[1](*one[2]), 0.45)
    missed = 0
    for (name, _, case), got in zip(cases, results, strict=True):
        if got != case[1]:
            missed += 1
            print(f"{name}: {case[0][:80]}\n    {got}, not {case[1]}")
    print(f"Understood {len(cases) - missed} of {len(cases)} sentences on Home")
    assert missed <= len(cases) // 20


def say(client, text, group=None):
    return ok(client.post("/api/home/say", json={"text": text} | ({"group": group} if group else {})))


def shares(split):
    names = {person["id"]: person["name"] for person in split["draft"]["people"]}
    return {names[one["id"]]: one["amount"] for one in split["sums"]["people"]}


def test_the_cab_on_the_canvas_is_told_put_right_and_saved(client, goa):  # noqa: F811
    was = owes(client)
    heard = say(client, "நேத்து ராத்திரி cab-க்கு நான் 630 ரூபாய் குடுத்தேன், Rahul-உம் Priya-வும் கூட வந்தாங்க")
    split = heard["split"]
    assert (heard["kind"], shares(split)) == ("split", {"Me": 210_00, "Rahul": 210_00, "Priya": 210_00})
    assert (split["draft"]["items"][0]["name"], split["draft"]["category"]) == ("Cab", "travel")
    assert "₹210" in heard["reply"] and split["talk"]["language"] == "ta-IN"
    assert ok(client.get(f"/api/splits/{split['id']}"))["saved"] == "no" and owes(client) == was

    path = f"/api/splits/{split['id']}"
    ahead = ok(client.post(f"{path}/preview", json={"text": "இல்ல, Karan-உம் இருந்தான்"}))
    fixed = ok(client.post(f"{path}/say", json={"text": "இல்ல, Karan-உம் இருந்தான்"}))
    assert set(shares(fixed).values()) == {157_50} and len(shares(fixed)) == 4
    assert ahead["draft"] == fixed["draft"], "what's kept is what was shown while they spoke"

    saved = ok(client.post(f"{path}/say", json={"text": "ஆமா"}))
    assert (saved["saved"], saved["talk"]["topic"]) == ("yes", "saved")
    assert owes(client)["Karan"] == was["Karan"] + 157_50
    assert say(client, "undo that")["kind"] == "undone"
    assert owes(client) == was


def test_settling_everything_goes_by_who_owes(client, goa):  # noqa: F811
    was = owes(client)
    assert was["Priya"] > 0
    heard = say(client, "I settled everything with Priya")
    assert (heard["kind"], heard["payback"]["amount"], heard["payback"]["to"]) == (
        "payback",
        was["Priya"],
        None,
    )
    assert say(client, "yes")["kind"] == "saved" and owes(client).get("Priya", 0) == 0


def test_a_saved_bill_says_when_it_heard_nothing_new(client):
    split = say(client, "auto 90, maine diye, Rahul ke saath")["split"]
    path = f"/api/splits/{split['id']}"
    ok(client.post(f"{path}/save", json={"version": split["version"]}))
    after = ok(client.post(f"{path}/say", json={"text": "I like this place"}))
    assert (after["saved"], after["talk"]["changed"]) == ("yes", [])
    assert after["talk"]["reply"] and "save" not in after["talk"]["reply"]


def test_what_is_missing_gets_asked(client):
    heard = say(client, "auto के 120, Rahul के साथ")
    assert heard["split"]["talk"]["topic"] == "payer" and heard["reply"].isascii() is False
    path = f"/api/splits/{heard['split']['id']}"
    done = ok(client.post(f"{path}/say", json={"text": "मैंने"}))
    assert (done["draft"]["paid_by"], done["talk"]["topic"]) == ("me", "done")
    no = ok(client.post(f"{path}/say", json={"text": "nahi"}))
    assert (no["saved"], no["talk"]["topic"]) == ("no", "unclear")
    more = ok(client.post(f"{path}/say", json={"text": "150 the"}))
    assert shares(more) == {"Me": 75_00, "Rahul": 75_00}


def test_a_name_close_to_a_friends_stays_and_gets_a_hint(client):
    told(client, "Tea", 40_00, people=["Rahul", "Abhishek"])
    heard = say(client, "Raul, Abhi and I had lunch for 600, I paid")
    assert heard["split"]["talk"]["topic"] == "done", heard["split"]["talk"]
    split = heard["split"]
    names = {person["id"]: person["name"] for person in split["draft"]["people"]}
    path = f"/api/splits/{split['id']}"
    hints = {
        names[id_]: [one["name"] for one in found] for id_, found in ok(client.get(f"{path}/alike")).items()
    }
    assert hints == {"Raul": ["Rahul"], "Abhi": ["Abhishek"]}
    ok(client.post(f"{path}/say", json={"text": "yes"}))
    assert sorted(owes(client)) == ["Abhi", "Abhishek", "Rahul", "Raul"]


@pytest.mark.parametrize("name", ["Raju", "Sonu", "Karan", "Abhi"])
@pytest.mark.parametrize("said", ["{} aur main, chai 50, maine diye", "{} and I had tea for 50, I paid"])
def test_somebody_new_is_never_lost_or_taken_for_a_friend(client, name, said):
    told(client, "Tea", 40_00, people=["Rahul", "Abhishek", "Priya"])
    heard = say(client, said.format(name))
    assert shares(heard["split"]) == {"Me": 25_00, name: 25_00}


@pytest.mark.parametrize("said,owing", [("Sharma wala", "Rahul Sharma"), ("koi aur hai", "Rahul")])
def test_two_friends_with_one_name_are_asked_about(client, said, owing):
    told(client, "Tea", 60_00, people=["Rahul Sharma", "Rahul Verma"])
    was = owes(client)
    heard = say(client, "Rahul and I had lunch for 500, I paid")
    assert heard["split"]["talk"]["topic"] == "same" and "Verma" in heard["reply"]
    path = f"/api/splits/{heard['split']['id']}"
    answered = ok(client.post(f"{path}/say", json={"text": said}))
    assert answered["talk"]["topic"] == "done", answered["talk"]
    ok(client.post(f"{path}/say", json={"text": "yes"}))
    assert owes(client) == was | {owing: was.get(owing, 0) + 250_00}


def test_a_connected_friend_is_still_who_we_call_them(client):
    ok(client.put("/api/me", json={"name": "Aaryan"}))
    told(client, "Tea", 40_00, people=["Rahul", "Priya"])
    friend = someone("rs_2004")
    connect(client, "Rahul", friend)
    heard = say(client, "cab 600, Rahul aur main, maine diye")
    path = f"/api/splits/{heard['split']['id']}"
    assert shares(heard["split"]) == {"Me": 300_00, "rs_2004": 300_00}
    more = ok(client.post(f"{path}/say", json={"text": "nahi, Rahul ke 400 the"}))
    assert shares(more) == {"Me": 200_00, "rs_2004": 400_00}, more["talk"]
    asked = say(client, "Rahul owes me how much?")
    assert (asked["kind"], asked["answer"]["friend"]["name"]) == ("answer", "rs_2004")


def test_a_question_is_answered_and_a_payback_waits_for_a_yes(client, goa, flat):  # noqa: F811
    asked = say(client, "Goa में Rahul का कितना बाकी है?")
    assert (asked["kind"], asked["answer"]["amount"], asked["asks"]) == ("answer", 2500_00, True)
    assert "₹2,500" in asked["reply"] and len(asked["answer"]["lines"]) == 5
    remind = say(client, "haan")
    assert (remind["kind"], remind["remind"]["friend"]) == ("remind", asked["answer"]["friend"]["id"])

    paid = say(client, "Rahul ने पूरे पैसे दे दिए")
    assert (paid["kind"], paid["payback"]["amount"], paid["payback"]["left"]) == ("payback", 2500_00, 0)
    assert owes(client)["Rahul"] == 2500_00
    less = say(client, "nahi, 2000 diye the")
    assert (less["payback"]["amount"], less["payback"]["left"]) == (2000_00, 500_00)
    assert say(client, "haan")["kind"] == "saved" and owes(client)["Rahul"] == 500_00
    assert client.post("/api/home/confirm").status_code == 409, "it's saved once"
    ok(client.post("/api/home/undo"))
    assert owes(client)["Rahul"] == 2500_00


@pytest.mark.parametrize("said", ["cancel", "mat karo", "undo that", "scrap that", "रहने दो", "வேண்டாம்"])
def test_refusing_an_offer_leaves_what_was_saved_before(client, goa, said):  # noqa: F811
    say(client, "Rahul ne 500 wapas diye")
    assert say(client, "haan")["kind"] == "saved"
    was = owes(client)
    assert say(client, "Karan paid me back 200")["kind"] == "payback"
    assert say(client, said)["kind"] == "dropped"
    assert owes(client) == was
    assert client.post("/api/home/confirm").status_code == 409, "nothing is waiting any more"


def test_a_group_is_made_by_saying_so(client, goa):  # noqa: F811
    asked = say(client, "new group, Diwali party, Rahul और Tara")
    assert (asked["kind"], asked["group"]["name"]) == ("group", "Diwali party")
    assert [(one["name"], bool(one["friend"])) for one in asked["group"]["people"]] == [
        ("Rahul", True),
        ("Tara", False),
    ]
    assert len(ok(client.get("/api/home"))["groups"]) == 1
    assert say(client, "haan")["kind"] == "saved"
    here = ok(client.get("/api/home"))["groups"][0]
    assert (here["name"], here["people"]) == ("Diwali party", 3)
    # And what's told with a group on screen is for that group
    petrol = say(client, "maine petrol ke 900 diye", group=here["id"])["split"]
    assert petrol["group"]["name"] == "Diwali party" and set(shares(petrol).values()) == {300_00}


@pytest.mark.parametrize(
    "said",
    [
        "pehle jaisa kar do",
        "पहले जैसा कर दो",
        "முன்னாடி இருந்த மாதிரி மாத்து",
        "আগের মতো করে দাও",
        "ముందు లాగే చెయ్యి",
        "मागचं परत कर",
        "undo that",
    ],
)
def test_a_told_expense_can_be_taken_back(client, goa, said):  # noqa: F811
    split = say(client, "auto 90, maine diye, Rahul ke saath")["split"]
    path = f"/api/splits/{split['id']}/say"
    changed = ok(client.post(path, json={"text": "नहीं, Karan भी था"}))
    assert set(shares(changed)) == {"Me", "Rahul", "Karan"}
    after = ok(client.post(path, json={"text": said}))
    assert (shares(after), after["saved"]) == (shares(split), "no")


@pytest.mark.parametrize(
    "said", ["இல்ல, Karan-உம் இருந்தான்", "లేదు, Karan కూడా ఉన్నాడు", "no no, Karan was there too"]
)
def test_a_correction_is_not_an_undo(client, goa, said):  # noqa: F811
    split = say(client, "நேத்து cab-க்கு நான் 630 ரூபாய் குடுத்தேன், Rahul-உம் Priya-வும் கூட வந்தாங்க")["split"]
    after = ok(client.post(f"/api/splits/{split['id']}/say", json={"text": said}))
    assert (after["sums"]["total"], set(shares(after))) == (630_00, {"Me", "Rahul", "Priya", "Karan"})
    # Saying it again, to be sure, doesn't take it back
    again = ok(client.post(f"/api/splits/{split['id']}/say", json={"text": said}))
    assert shares(again) == shares(after)


@pytest.mark.parametrize(
    ("said", "there"),
    [
        ("Raul, Abhi and I had lunch for 600, I paid", {"Raul", "Abhi"}),
        ("अभिषेक, राजू और मैं, चाय 60, मैंने दिए", {"Abhishek", "Raju"}),
        ("राजू और राहुल के साथ चाय, 60, मैंने दिए", {"Raju", "Rahul"}),
        ("ಶ್ರೇಯಾ ಮತ್ತು ನಾನು, ಆಟೋ 80, ನಾನು ಕೊಟ್ಟೆ", {"Shreya"}),
    ],
)
def test_only_the_people_named_are_on_it(client, said, there):
    told(client, "Tea", 40_00, people=["Rahul", "Abhishek", "Shreya"])
    assert set(shares(say(client, said)["split"])) == {"Me", *there}
