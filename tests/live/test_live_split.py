"""The whole of Instant Split against the real Sarvam: scan, speak, listen, understand, answer.

Nothing is stood in for. A run costs about Rs 6.
"""

import asyncio
import base64
import io
import time
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

from server import sarvam
from server.sarvam.bills import read_bill
from server.sarvam.dictation import dictate
from server.sarvam.speech import VOICES
from server.splits.reading import to_draft
from server.splits.replies import LANGUAGES, in_their_language, rupees
from server.splits.sums import work_out

BILLS = Path(__file__).parent / "bills"
NOTE = (
    "हम तीन लोग थे, मैं, राहुल और प्रिया। Paneer tikka सबने share किया। Biryani राहुल की थी। "
    "Dal makhani मेरी थी। और Swiggy से दस percent off मिला था।"
)


def scan(name: str):
    return to_draft(read_bill((BILLS / name).read_bytes(), "image/jpeg"))


def test_bills_are_read_to_the_paisa():
    with ThreadPoolExecutor(2) as pool:
        discount, inclusive = pool.map(scan, ["discount.jpg", "inclusive.jpg"])
    assert [(item.quantity, item.amount) for item in discount.items] == [
        (2, 240_00),
        (3, 135_00),
        (1, 110_00),
        (1, 187_50),
    ]
    assert work_out(discount).lines_total == discount.total == 667_00
    # Its GST is printed but already in the prices
    assert (inclusive.extras, work_out(inclusive).lines_total, inclusive.total) == ([], 1500_00, 1500_00)


def spoken(text: str) -> bytes:
    """Someone saying it, as the 16 kHz sound a browser would send."""
    reply = sarvam.client().text_to_speech.convert(
        text=text,
        language_code="hi-IN",
        model="bulbul:v4-flash",
        speaker=VOICES["hi-IN"],
        speech_sample_rate=16000,
        output_audio_codec="wav",
    )
    with wave.open(io.BytesIO(base64.b64decode(reply.audios[0]))) as sound:
        return sound.readframes(sound.getnframes())


def dictated(client, path: str, sound: bytes) -> tuple[str, int]:
    parts, partials = {}, 0
    with client.websocket_connect(f"{path}/listen") as socket:
        for start in range(0, len(sound), 6400):
            socket.send_bytes(sound[start : start + 6400])
            time.sleep(0.15)
        socket.send_text("done")
        while "done" not in (message := socket.receive_json()):
            assert "problem" not in message, message
            parts[message["part"]] = message["text"]
            partials += not message["final"]
    return " ".join(parts.values()), partials


def test_a_bill_is_scanned_and_split_by_voice(client):
    with ThreadPoolExecutor(1) as pool:
        note = pool.submit(spoken, NOTE)
        made = client.post("/api/splits", files={"bill": (BILLS / "dinner.jpg").read_bytes()}).json()
        sound = note.result()
    path = f"/api/splits/{made['id']}"
    split = client.get(path).json()
    assert (split["problem"], split["draft"]["place"]) == (None, "SPICE COURTYARD")
    assert split["sums"]["lines_total"] == split["draft"]["total"] == 1764_00
    assert split["stage"] == "split", "it adds up, so there's nothing to check"

    heard, partials = dictated(client, path, sound)
    assert partials > 3, "words should show up while they're being said"

    split = say(client, path, heard)
    assert had(split) == {
        "Paneer Tikka": {"Me": "1/3", "Rahul": "1/3", "Priya": "1/3"},
        "Chkn Dum Biryani HF": {"Rahul": "1"},
        "Dal Makhani": {"Me": "1"},
    }
    assert split["sums"]["total"] == 1587_60
    assert (split["talk"]["language"], split["talk"]["topic"]) == ("hi-IN", "left")
    assert split["talk"]["reply"].isascii() is False, "the reply should be in Hindi"
    voice = client.get(f"{path}/reply.mp3")
    assert voice.headers["content-type"] == "audio/mpeg" and len(voice.content) > 10_000

    after = say(client, path, "baaki sab teeno ne barabar baanta")
    assert (after["sums"]["unassigned"], after["talk"]["topic"]) == (0, "payer")
    shares = {person["id"]: person["amount"] for person in after["sums"]["people"]}
    assert sum(shares.values()) == 1587_60

    done = say(client, path, "maine diya")
    assert (done["draft"]["paid_by"], done["talk"]["topic"]) == ("me", "done")
    assert done["talk"]["changed"] == ["payer"]
    assert rupees(1587_60 - shares["me"]) in done["talk"]["reply"], done["talk"]["reply"]

    client.post(f"{path}/undo")
    before = client.post(f"{path}/undo").json()
    assert before["draft"] == split["draft"] and before["talk"]["reply"] == ""


def say(client, path: str, text: str) -> dict:
    answer = client.post(f"{path}/say", json={"text": text})
    assert answer.status_code == 200, answer.text
    return answer.json()


def had(split: dict) -> dict:
    names = {person["id"]: person["name"] for person in split["draft"]["people"]}
    return {
        item["name"]: {names[who]: units for who, units in item["had"].items()}
        for item in split["draft"]["items"]
        if item["had"]
    }


def test_paying_is_asked_about_once_and_off_topic_words_change_nothing(client):
    split = client.post("/api/splits").json()
    path = f"/api/splits/{split['id']}"
    split["draft"]["items"] = [{"id": "i1", "name": "Filter Coffee", "quantity": 1, "amount": 80_00}]
    client.put(path, json={"version": split["version"], "draft": split["draft"], "stage": "split"})

    same = say(client, path, "what's the weather like today")
    assert same["draft"] == split["draft"] | {"items": same["draft"]["items"]} and had(same) == {}
    assert same["talk"]["reply"].startswith("I didn't hear anything about the bill")
    assert say(client, path, "that was mine")["talk"]["topic"] == "paid"
    done = say(client, path, "yes, I paid in full")
    assert (done["talk"]["topic"], done["talk"]["reply"]) == ("done", "That's everything. You ₹80.")


def test_yes_answers_a_question_that_was_only_on_screen(client):
    split = client.post("/api/splits").json()
    path = f"/api/splits/{split['id']}"
    split["draft"]["items"] = [
        {"id": "i1", "name": "Filter Coffee", "quantity": 1, "amount": 80_00, "had": {"me": "1"}}
    ]
    client.put(path, json={"version": split["version"], "draft": split["draft"], "stage": "split"})
    assert say(client, path, "haan, poora diya")["talk"]["topic"] == "done"


def by_hand(client, *items: tuple[str, int, int]) -> str:
    """The path of a split with these items typed in: name, quantity and amount."""
    split = client.post("/api/splits").json()
    path = f"/api/splits/{split['id']}"
    split["draft"]["items"] = [
        {"id": f"i{n}", "name": name, "quantity": quantity, "amount": amount}
        for n, (name, quantity, amount) in enumerate(items, 1)
    ]
    client.put(path, json={"version": split["version"], "draft": split["draft"], "stage": "split"})
    return path


def test_a_whole_conversation(client):
    """Changing their mind, pointing back, and undoing out loud, the way people really go through a bill."""
    path = by_hand(
        client, ("Biryani", 1, 380_00), ("Dal", 1, 290_00), ("Naan", 4, 240_00), ("Coke", 3, 180_00)
    )
    say(client, path, "It was me, Rahul and Priya. Rahul had the biryani.")
    split = say(client, path, "he had the dal too")
    assert had(split) == {"Biryani": {"Rahul": "1"}, "Dal": {"Rahul": "1"}}

    split = say(client, path, "no wait, undo that")
    assert had(split) == {"Biryani": {"Rahul": "1"}}
    assert split["talk"]["reply"].startswith("That's undone.")

    split = say(client, path, "dal Priya ki thi. naan maine do khaye, un dono ne ek ek")
    # Prism often can't tell one each from one between them, and then it asks
    if split["talk"]["topic"] == "unclear":
        assert had(split)["Naan"] == {"Me": "2"}
        split = say(client, path, "ek ek")
    assert had(split)["Naan"] == {"Me": "2", "Rahul": "1", "Priya": "1"}
    split = say(client, path, "baaki sab teeno mein barabar, aur 90 ka discount mila tha")
    assert had(split) == {
        "Biryani": {"Rahul": "1"},
        "Dal": {"Priya": "1"},
        "Naan": {"Me": "2", "Rahul": "1", "Priya": "1"},
        "Coke": {"Me": "1", "Rahul": "1", "Priya": "1"},
    }
    assert (split["sums"]["total"], split["sums"]["unassigned"]) == (1000_00, 0)


def test_someone_who_was_not_there_leaves_no_gaps(client):
    split = client.post("/api/splits").json()
    path = f"/api/splits/{split['id']}"
    split["draft"]["people"] += [{"id": "p2", "name": "Rahul"}, {"id": "p3", "name": "Priya"}]
    split["draft"]["items"] = [
        {"id": "i1", "name": "Dosa", "quantity": 1, "amount": 90_00, "had": {"me": "1/2", "p2": "1/2"}},
        {"id": "i2", "name": "Vada", "quantity": 1, "amount": 60_00, "had": {"p3": "1"}},
    ]
    client.put(path, json={"version": split["version"], "draft": split["draft"], "stage": "split"})
    after = say(client, path, "Rahul aaya hi nahi tha")
    assert had(after) == {"Dosa": {"Me": "1"}, "Vada": {"Priya": "1"}}


def test_a_very_long_dish_name_does_not_stop_dictation(client):
    names = ["Paneer Tikka", "x" * 80, "Rahul"]

    async def heard():
        sound = await asyncio.to_thread(spoken, "राहुल ने दो पनीर टिक्का खाए।")

        async def chunks():
            for start in range(0, len(sound), 6400):
                yield sound[start : start + 6400]
                await asyncio.sleep(0.1)

        return " ".join([words.text async for words in dictate(chunks(), names) if words.final])

    text = asyncio.run(heard())
    assert "Rahul" in text and "2" in text, text


def test_replies_keep_their_numbers_in_every_language():
    line = "That's everything. Rahul ₹540.50, Priya ₹320 and you ₹310."
    with ThreadPoolExecutor(3) as pool:
        said = dict(
            zip(LANGUAGES, pool.map(lambda code: in_their_language(line, code), LANGUAGES), strict=True)
        )
    same = [code for code, text in said.items() if text == line and code != "en-IN"]
    assert len(same) <= 1, f"not translated: {same}"
    assert all("540.50" in text and "310" in text for text in said.values())


@pytest.mark.parametrize(
    "key,why", [("sk_not_a_real_key", "didn't accept the API key"), ("", "need a Sarvam key")]
)
def test_a_bad_key_is_explained_everywhere(client, monkeypatch, key, why):
    monkeypatch.setenv("SARVAM_API_KEY", key)
    made = client.post("/api/splits", files={"bill": (BILLS / "dinner.jpg").read_bytes()}).json()
    path = f"/api/splits/{made['id']}"
    split = client.get(path).json()
    assert split["stage"] == "check" and why in split["problem"]

    split["draft"]["items"] = [{"id": "i1", "name": "Tea", "quantity": 1, "amount": 10_00}]
    client.put(path, json={"version": split["version"], "draft": split["draft"], "stage": "split"})
    answer = client.post(f"{path}/say", json={"text": "the tea was mine"})
    assert answer.status_code == 502 and why in answer.json()["detail"]
    with client.websocket_connect(f"{path}/listen") as socket:
        assert why in socket.receive_json()["problem"]


def test_money_off_that_is_too_much_is_only_asked_about_once(client):
    path = by_hand(client, ("Dal", 1, 100_00), ("Biryani", 1, 300_00))
    say(client, path, "Rahul had the biryani and I had the dal")
    split = say(client, path, "I got 150 cashback on my card, only for me")
    assert split["talk"]["topic"] == "over"
    split = say(client, path, "yes, it was 150, only for me")
    assert split["talk"]["topic"] == "payer", split["talk"]["reply"]
    split = say(client, path, "no idea")
    assert split["talk"]["topic"] == "done", split["talk"]["reply"]
    assert "₹100" in split["talk"]["reply"]
    assert sorted(one["amount"] for one in split["sums"]["people"]) == [0, 300_00]
