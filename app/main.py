"""Kisne Khaya? One table, one bill, everyone says what they ate."""

import asyncio
import json
import os
import re
import secrets
import sqlite3
import time
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import sarvam, split

HERE = Path(__file__).parent
MAX_PEOPLE, MAX_ITEMS = 30, 100
MAX_BILL_BYTES, MAX_AUDIO_BYTES = 10_000_000, 2_000_000

app = FastAPI(title="Kisne Khaya?")
db = sqlite3.connect(os.environ.get("DATABASE", "tables.db"), check_same_thread=False)
db.execute("CREATE TABLE IF NOT EXISTS tables (id TEXT PRIMARY KEY, body TEXT NOT NULL)")
reading: set[asyncio.Task] = set()  # keeps background bill reads alive


# --- storage: handlers load, change and save without awaiting in between, so
# --- requests in this single process can't overwrite each other.

def load(table_id: str) -> dict:
    row = db.execute("SELECT body FROM tables WHERE id = ?", (table_id,)).fetchone()
    if not row:
        raise HTTPException(404, "This table doesn't exist.")
    return json.loads(row[0])


def save(table: dict) -> dict:
    table["version"] += 1
    with db:
        db.execute(
            "INSERT INTO tables VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET body = excluded.body",
            (table["id"], json.dumps(table, ensure_ascii=False)),
        )
    return view(table)


def view(table: dict) -> dict:
    return {**table, "split": split.compute(table), "warning": split.bill_warning(table)}


# --- cleaning up input

def clean_name(name) -> str:
    return " ".join(str(name).split())[:24]


def seat(table: dict, name) -> str | None:
    """The member with this name, added if they're new."""
    name = clean_name(name)
    if not name:
        return None
    known = next((m for m in table["members"] if m.casefold() == name.casefold()), None)
    if known:
        return known
    if len(table["members"]) >= MAX_PEOPLE:
        return None
    table["members"].append(name)
    return name


def paise(value) -> int:
    try:
        amount = float(re.sub(r"[^\d.\-]", "", str(value)))
    except ValueError:
        return 0
    return round(amount * 100) if abs(amount) < 10_000_000 else 0


def fill_bill(table: dict, bill: dict):
    """Put what Document AI read onto the table."""
    table["place"] = " ".join(str(bill.get("restaurant") or "").split())[:60]
    for line in (bill.get("items") or [])[:MAX_ITEMS]:
        name, amount = " ".join(str(line.get("name") or "").split())[:80], paise(line.get("amount"))
        if not name or amount <= 0:
            continue
        try:
            qty = float(line.get("quantity") or 1)
        except (TypeError, ValueError):
            qty = 1
        qty = int(qty) if qty == int(qty) and 1 <= qty <= 99 else 1  # "0.5 kg" is one thing to share
        table["items"].append({"id": f"i{len(table['items'])}", "name": name, "qty": qty, "amount": amount})
    table["charges"] = [
        {"name": str(c.get("name") or "Charge")[:40], "amount": paise(c.get("amount"))}
        for c in (bill.get("charges") or [])[:20]
        if paise(c.get("amount"))
    ]
    table["subtotal"] = paise(bill.get("subtotal")) or None
    computed = sum(i["amount"] for i in table["items"]) + sum(c["amount"] for c in table["charges"])
    table["printed_total"] = table["paid"] = paise(bill.get("total")) or max(computed, 0)


SAMPLE = {
    "restaurant": "Sharma Family Dhaba",
    "items": [
        {"name": "Paneer Tikka", "quantity": 1, "amount": 340},
        {"name": "Chicken Dum Biryani", "quantity": 1, "amount": 380},
        {"name": "Dal Makhani", "quantity": 1, "amount": 290},
        {"name": "Butter Naan", "quantity": 4, "amount": 240},
        {"name": "Coke", "quantity": 3, "amount": 180},
        {"name": "Gulab Jamun", "quantity": 2, "amount": 160},
    ],
    "subtotal": 1590,
    "charges": [{"name": "CGST 2.5%", "amount": 39.75}, {"name": "SGST 2.5%", "amount": 39.75}, {"name": "Round off", "amount": 0.5}],
    "total": 1670,
}


async def read_into(table_id: str, image: bytes, content_type: str):
    try:
        bill, error = await sarvam.read_bill(image, content_type), None
    except sarvam.SarvamProblem as e:
        bill, error = {}, str(e)
    table = load(table_id)
    fill_bill(table, bill)
    if not table["items"] and not error:
        error = "No dishes found in that photo. Try a clearer one, or add them by hand."
    table["status"], table["error"] = "ready", error
    save(table)


# --- pages and API

@app.exception_handler(sarvam.SarvamProblem)
async def show_problem(_: Request, problem: sarvam.SarvamProblem):
    return JSONResponse({"detail": str(problem)}, status_code=502)


@app.get("/")
@app.get("/t/{table_id}")
async def page(table_id: str = ""):
    return FileResponse(HERE / "static" / "index.html")


@app.get("/api/config")
async def config():
    return {"live": bool(sarvam.api_key())}


@app.post("/api/tables")
async def open_table(host: str = Form(), bill: UploadFile | None = File(None)):
    table = {
        "id": secrets.token_urlsafe(9), "version": 0, "created": int(time.time()), "status": "ready", "error": None,
        "place": "", "members": [], "items": [], "claims": [], "charges": [],
        "subtotal": None, "printed_total": 0, "paid": 0, "payer": None, "upi": "",
    }
    table["payer"] = seat(table, host)
    if not table["payer"]:
        raise HTTPException(422, "Tell us your name first.")
    if not bill:
        fill_bill(table, SAMPLE)
        table["paid"] = 116900  # 30% off through an app, which the printed bill doesn't show
        return save(table)
    if bill.content_type not in ("image/jpeg", "image/png", "application/pdf"):
        raise HTTPException(415, "Use a JPG, PNG or PDF of the bill.")
    image = await bill.read(MAX_BILL_BYTES + 1)
    if len(image) > MAX_BILL_BYTES:
        raise HTTPException(413, "That file is over 10 MB. Use a smaller one.")
    sarvam.client()  # fail now, not in the background, if there's no key
    table["status"] = "reading"
    state = save(table)
    task = asyncio.create_task(read_into(table["id"], image, bill.content_type))
    reading.add(task)
    task.add_done_callback(reading.discard)
    return state


@app.get("/api/tables/{table_id}")
async def get_table(table_id: str, v: int = -1):
    table = load(table_id)
    return Response(status_code=204) if table["version"] == v else view(table)


class Member(BaseModel):
    name: str


@app.post("/api/tables/{table_id}/members")
async def join(table_id: str, body: Member):
    table = load(table_id)
    name = seat(table, body.name)
    if not name:
        raise HTTPException(422, "That name can't be added.")
    return {"name": name, "table": save(table)}


@app.delete("/api/tables/{table_id}/members/{name}")
async def leave(table_id: str, name: str):
    table = load(table_id)
    if name == table["payer"]:
        raise HTTPException(409, "The person who paid can't be removed.")
    if name in table["members"]:
        table["members"].remove(name)
        for item in table["items"]:
            split.release(table, item["id"], [name])
    return save(table)


class BillItem(BaseModel):
    id: str = ""
    name: str = Field(min_length=1, max_length=80)
    qty: int = Field(ge=1, le=99)
    amount: int = Field(gt=0, le=10**9)


class Bill(BaseModel):
    items: list[BillItem] = Field(max_length=MAX_ITEMS)
    paid: int = Field(ge=0, le=10**9)
    payer: str
    upi: str = Field(default="", max_length=80)


@app.put("/api/tables/{table_id}/bill")
async def edit_bill(table_id: str, body: Bill):
    table = load(table_id)
    if body.payer not in table["members"]:
        raise HTTPException(422, "Pick who paid.")
    upi = body.upi.strip()
    if upi and not re.fullmatch(r"[\w.\-]{2,60}@[A-Za-z][\w.\-]{1,20}", upi, re.ASCII):
        raise HTTPException(422, "That UPI ID doesn't look right. It should be like name@bank.")
    old = {i["id"]: i for i in table["items"]}
    items = []
    for line in body.items:
        item = line.model_dump()
        if item["id"] not in old or any(i["id"] == item["id"] for i in items):
            item["id"] = "i" + secrets.token_hex(4)
        items.append(item)
    table["items"] = items
    kept = {i["id"] for i in items}
    table["claims"] = [c for c in table["claims"] if c["item"] in kept]
    table.update(paid=body.paid, payer=body.payer, upi=upi, error=None)
    return save(table)


class Tap(BaseModel):
    action: str = Field(pattern="^(claim|release|share_all)$")
    item: str
    people: list[str] = Field(default=[], max_length=MAX_PEOPLE)
    units: float | None = None
    shared: bool = False


@app.post("/api/tables/{table_id}/claims")
async def tap(table_id: str, body: Tap):
    table = load(table_id)
    if not split.find_item(table, body.item):
        raise HTTPException(404, "That item was just removed from the bill.")
    people = [p for p in body.people if p in table["members"]]
    if body.action == "claim":
        split.claim(table, body.item, people, body.units, body.shared)
    elif body.action == "release":
        split.release(table, body.item, people)
    else:
        split.share_all(table, body.item)
    return save(table)


def apply_match(table: dict, match: dict) -> list[str]:
    """Put matched claims on the table and say what changed."""
    changes = []
    # Releases first, so "not mine, Priya's" frees the item before Priya takes it.
    for m in sorted(match.get("claims") or [], key=lambda m: m.get("action") != "release"):
        item = split.find_item(table, m.get("item_id"))
        if not item:
            continue
        if m.get("action") == "release":
            people = [p for p in table["members"] if p.casefold() in {clean_name(n).casefold() for n in m["people"]}]
            split.release(table, item["id"], people)
            if people:
                changes.append(f"{' + '.join(people)} didn't have {item['name']}")
            continue
        people = [p for p in (seat(table, n) for n in m["people"]) if p]
        if not people:
            continue
        units = split.to_units(m.get("units") or None)
        split.claim(table, item["id"], people, units, bool(m.get("shared")))
        count = f"{float(units):g} × " if units and item["qty"] > 1 else ""
        verb = "shared" if m.get("shared") or len(people) > 1 else "had"
        changes.append(f"{' + '.join(people)} {verb} {count}{item['name']}")
    return changes


@app.post("/api/tables/{table_id}/say")
async def say(table_id: str, person: str = Form(), text: str = Form(""), audio: UploadFile | None = File(None)):
    table = load(table_id)
    if person not in table["members"]:
        raise HTTPException(422, "Pick your name first.")
    if not table["items"]:
        raise HTTPException(409, "There's nothing on the bill yet.")
    if audio:
        sound = await audio.read(MAX_AUDIO_BYTES + 1)
        if len(sound) > MAX_AUDIO_BYTES:
            raise HTTPException(413, "Keep it under 30 seconds.")
        heard = await sarvam.transcribe(sound, table["members"] + [i["name"] for i in table["items"]])
    else:
        heard = text.strip()[:1000]
    if not heard:
        raise HTTPException(422, "Didn't catch that. Try again, a little closer to the mic.")

    lines = [
        {"id": i["id"], "name": i["name"], "quantity": i["qty"],
         "still_free": float(max(i["qty"] - split.claimed_units(table, i["id"]), 0)),
         "had_by": [c["people"] for c in split.claims_on(table, i["id"])]}
        for i in table["items"]
    ]
    match = await sarvam.match_claims(person, table["members"], lines, heard)

    table = load(table_id)  # someone else may have claimed while Sarvam was thinking
    changes = apply_match(table, match)
    return {
        "heard": heard, "changes": changes,
        "missing": [str(n)[:60] for n in match.get("not_on_bill") or []][:5],
        "question": str(match.get("question") or "")[:200],
        "table": save(table) if changes else view(table),
    }


def callout_facts(table: dict) -> dict:
    result = split.compute(table)
    names = {i["id"]: i["name"] for i in table["items"]}
    eaters = sorted(result["people"], key=result["people"].get, reverse=True)
    return {
        "unclaimed": [{"item": names[i["id"]], "count": i["left"]} for i in result["items"] if i["left"]],
        "clashes": [
            {"item": names[i["id"]], "claimed_by": [p for c in split.claims_on(table, i["id"]) for p in c["people"]]}
            for i in result["items"] if i["over"]
        ],
        "settled": result["settled"],
        "biggest_eater": eaters[0] if result["settled"] else None,
    }


@app.post("/api/tables/{table_id}/callout")
async def callout(table_id: str, language: str = Form("hi-IN")):
    if language not in sarvam.LANGUAGES:
        raise HTTPException(422, "That language isn't supported.")
    table = load(table_id)
    if not table["items"]:
        raise HTTPException(409, "There's nothing on the bill yet.")
    try:
        text = await sarvam.write_callout(callout_facts(table), language)
    except Exception as e:
        raise sarvam.explain(e) from e
    return {"text": text, "audio": await sarvam.speak(text, language)}


app.mount("/static", StaticFiles(directory=HERE / "static"), name="static")
