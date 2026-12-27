"""Expenses told without a bill, and what each one should lead to."""

import time
import uuid
from datetime import date
from fractions import Fraction

from server.sarvam import SarvamProblem
from server.splits.draft import ME, Draft, Item, Person
from server.splits.prompts import Turn
from server.splits.replies import Asked, what_next
from server.splits.sums import work_out
from server.splits.telling import Around, tell

START = "What was it?"
GOA, FLAT = uuid.UUID(int=1), uuid.UUID(int=2)
AROUND = Around(
    friends=("Rahul", "Priya", "Karan", "Tara"),
    groups=((GOA, "Goa trip", ("Rahul", "Priya", "Karan")), (FLAT, "Flat 402", ("Tara",))),
    today=date(2026, 12, 27),  # a Sunday
)


def cab(people="Rahul Priya", amount=630_00, paid_by=ME, day=None) -> Draft:
    everyone = [Person(id=ME, name="Me")] + [
        Person(id=f"p{n}", name=p) for n, p in enumerate(people.split(), 2)
    ]
    ids = {person.name: person.id for person in everyone} | {ME: ME}
    had = (
        {person.id: Fraction(1, len(everyone)) for person in everyone}
        if len(everyone) > 1
        else {ME: Fraction(1)}
    )
    item = Item(id="i1", name="Cab", quantity=1, amount=amount, had=had)
    return Draft(
        no_bill=True, people=everyone, items=[item], paid_by=ids.get(paid_by), day=day, category="travel"
    )


# said, the expense before, what was asked, and what should be true after. `parts` is what everyone's
# share comes to in rupees, `day` is in December, and `asks` is what's asked next.
CASES = [
    # The one on the design canvas
    ("நேத்து ராத்திரி cab-க்கு நான் 630 ரூபாய் குடுத்தேன், Rahul-உம் Priya-வும் கூட வந்தாங்க", None, START, {"parts": {"Me": 210, "Rahul": 210, "Priya": 210}, "paid_by": "Me", "day": 26, "asks": "done"}),
    ("auto के 120, Rahul के साथ", None, START, {"parts": {"Me": 60, "Rahul": 60}, "asks": "payer"}),
    ("kal movie ke liye maine 900 diye, Rahul, Priya aur Karan ke saath", None, START, {"parts": {"Me": 225, "Rahul": 225, "Priya": 225, "Karan": 225}, "paid_by": "Me", "day": 26, "kind": "fun"}),
    ("राहुल ने कल खाने के 1500 दिए, हम तीन थे, मैं, राहुल और तारा", None, START, {"parts": {"Me": 500, "Rahul": 500, "Tara": 500}, "paid_by": "Rahul", "day": 26, "kind": "food"}),
    ("Priya paid 2400 for groceries, split it between me, her and Tara", None, START, {"parts": {"Me": 800, "Priya": 800, "Tara": 800}, "paid_by": "Priya", "kind": "groceries"}),
    ("నిన్న పెట్రోల్‌కి నేను 900 ఇచ్చాను, రాహుల్, కరణ్ నాతో ఉన్నారు", None, START, {"parts": {"Me": 300, "Rahul": 300, "Karan": 300}, "paid_by": "Me", "day": 26, "kind": "fuel"}),
    ("ఆటోకి 150 అయ్యింది, ప్రియ ఇచ్చింది, మేమిద్దరమే", None, START, {"parts": {"Me": 75, "Priya": 75}, "paid_by": "Priya"}),
    ("গতকাল সিনেমার টিকিট 1200 টাকা, আমি দিয়েছি, রাহুল আর প্রিয়া ছিল", None, START, {"parts": {"Me": 400, "Rahul": 400, "Priya": 400}, "paid_by": "Me", "day": 26}),
    ("Tara বাজার করেছে 640 টাকার, আমার সাথে ভাগ হবে", None, START, {"parts": {"Me": 320, "Tara": 320}, "paid_by": "Tara"}),
    ("काल हॉटेलचं बिल 2100 झालं, मी भरलं, राहुल आणि करण होते", None, START, {"parts": {"Me": 700, "Rahul": 700, "Karan": 700}, "paid_by": "Me", "day": 26}),
    ("प्रियाने टॅक्सीचे 360 दिले, मी आणि ती होतो", None, START, {"parts": {"Me": 180, "Priya": 180}, "paid_by": "Priya"}),
    ("Goa trip ke liye scooter 1600 ka, maine pay kiya", None, START, {"parts": {"Me": 400, "Rahul": 400, "Priya": 400, "Karan": 400}, "paid_by": "Me", "group": GOA, "kind": "bike"}),
    ("Karan paid 1120 for petrol in Goa", None, START, {"parts": {"Me": 280, "Rahul": 280, "Priya": 280, "Karan": 280}, "paid_by": "Karan", "group": GOA, "kind": "fuel"}),
    ("फ्लैट का बिजली बिल 1840 आया, तारा ने भरा", None, START, {"parts": {"Me": 920, "Tara": 920}, "paid_by": "Tara", "group": FLAT, "kind": "bills"}),
    ("Dinner 1000 ka tha, usme Rahul ke 400 aur baaki mera. Maine pay kiya", None, START, {"parts": {"Me": 600, "Rahul": 400}, "paid_by": "Me"}),
    ("Concert tickets were 350 each, me, Rahul and Priya, I paid", None, START, {"parts": {"Me": 350, "Rahul": 350, "Priya": 350}, "paid_by": "Me"}),
    ("मैंने Karan के लिए 1500 की jacket ली, पूरे पैसे उसके हैं", None, START, {"parts": {"Karan": 1500}, "kind": "shopping"}),
    ("Chai ke 90, main, Rahul aur Sameer, maine diye", None, START, {"parts": {"Me": 30, "Rahul": 30, "Sameer": 30}, "paid_by": "Me"}),
    ("On 12 December I paid 4800 for the villa, it's for the Goa trip", None, START, {"parts": {"Me": 1200, "Rahul": 1200, "Priya": 1200, "Karan": 1200}, "paid_by": "Me", "day": 12, "group": GOA, "kind": "stay"}),
    ("Rahul சாப்பாட்டுக்கு 840 குடுத்தான், நாங்க ரெண்டு பேர்தான்", None, START, {"parts": {"Me": 420, "Rahul": 420}, "paid_by": "Rahul"}),
    ("Priya ke saath auto liya tha", None, START, {"asks": "amount"}),
    ("maine 300 ka cake liya", None, START, {"paid_by": "Me", "asks": "people"}),
    ("Gift 2000 ka tha, 60 percent mera, 40 percent Priya ka, maine pay kiya", None, START, {"parts": {"Me": 1200, "Priya": 800}, "paid_by": "Me"}),
    ("Cab 900 ki, Karan ka hissa double hai, Rahul bhi tha, maine diye", None, START, {"parts": {"Me": 225, "Karan": 450, "Rahul": 225}, "paid_by": "Me"}),
    ("शुक्रवार को पेट्रोल डलवाया 700 का, Karan ने दिए, मैं और Karan थे", None, START, {"parts": {"Me": 350, "Karan": 350}, "paid_by": "Karan", "day": 25}),
    ("Rahul and I had coffee for 480, he paid", None, START, {"parts": {"Me": 240, "Rahul": 240}, "paid_by": "Rahul"}),
    # What's said after that
    ("இல்ல, Karan-உம் இருந்தான்", cab(), "₹210 each. Shall I save it?", {"parts": {"Me": 157.5, "Rahul": 157.5, "Priya": 157.5, "Karan": 157.5}, "paid_by": "Me", "asks": "done"}),
    ("maine", cab("Rahul", 120_00, None), "Who paid the ₹120?", {"parts": {"Me": 60, "Rahul": 60}, "paid_by": "Me", "asks": "done"}),
    ("Priya ne", cab(paid_by=None), "Who paid the ₹630?", {"parts": {"Me": 210, "Rahul": 210, "Priya": 210}, "paid_by": "Priya"}),
    ("350", cab("Rahul", 0), "How much was the Cab?", {"parts": {"Me": 175, "Rahul": 175}}),
    ("Rahul aur Tara", cab("", 600_00), "Who was it with?", {"parts": {"Me": 200, "Rahul": 200, "Tara": 200}}),
    ("nahi, 360 the, 630 nahi", cab(), "₹210 each. Shall I save it?", {"parts": {"Me": 120, "Rahul": 120, "Priya": 120}, "paid_by": "Me"}),
    ("Priya nahi thi", cab(), "₹210 each. Shall I save it?", {"parts": {"Me": 315, "Rahul": 315}, "paid_by": "Me"}),
    ("it was yesterday", cab(), "₹210 each. Shall I save it?", {"parts": {"Me": 210, "Rahul": 210, "Priya": 210}, "day": 26, "paid_by": "Me"}),
    ("ye Goa trip ka hai", cab(), "₹210 each. Shall I save it?", {"parts": {"Me": 210, "Rahul": 210, "Priya": 210}, "group": GOA}),
    ("Rahul ne diye the, maine nahi", cab(), "₹210 each. Shall I save it?", {"parts": {"Me": 210, "Rahul": 210, "Priya": 210}, "paid_by": "Rahul"}),
    ("Rahul ka hissa 300 karo", cab(), "₹210 each. Shall I save it?", {"parts": {"Me": 165, "Rahul": 300, "Priya": 165}, "paid_by": "Me"}),
]  # fmt: skip


def wrong(case) -> tuple[list[str], float]:
    """What came out differently, and how long it took."""
    said, before, asked, want = case
    start = time.monotonic()
    try:
        heard = tell(before or Draft(no_bill=True), Turn(asked, said), "en-IN", AROUND)
    except SarvamProblem as problem:
        return [str(problem)], time.monotonic() - start
    took, draft = time.monotonic() - start, heard.changes.draft
    sums, names = work_out(draft), {person.id: person.name for person in draft.people} | {None: None}
    coming = what_next(draft, sums, heard.changes.problems, Asked())
    got = {
        "parts": {names[one.id]: one.amount / 100 for one in sums.people if one.amount},
        "paid_by": names[draft.paid_by],
        "day": draft.day.day if draft.day else None,
        "group": draft.group,
        "kind": draft.category,
        "asks": coming.topic,
    }
    faults = [f"{key}: {got[key]}, not {value}" for key, value in want.items() if got[key] != value]
    # Whatever isn't in `want` has to be left alone, apart from what kind of thing it was
    for key in ("day", "group"):
        if key not in want and got[key] is not None:
            faults.append(f"{key}: {got[key]}, and nobody said that")
    if coming.topic == "unclear" and want.get("asks") != "unclear":
        faults.append(f"asked: {coming.text}")
    return faults, took
