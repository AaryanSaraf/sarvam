"""What people say to Home's mic, and what each one should come to."""

import uuid
from datetime import date
from types import SimpleNamespace

from server.ledger.hearing import (
    Asked,
    NewGroup,
    Payback,
    hear_group,
    hear_payback,
    understand_question,
    what_is_it,
)
from server.splits.confirm import answer_to_offer
from server.splits.draft import ME
from server.splits.prompts import Turn
from server.splits.telling import Around

GOA, FLAT = uuid.UUID(int=1), uuid.UUID(int=2)
FRIENDS = ("Rahul", "Priya", "Karan", "Tara")
AROUND = Around(
    friends=FRIENDS,
    groups=((GOA, "Goa trip", ("Rahul", "Priya", "Karan")), (FLAT, "Flat 402", ("Tara",))),
    today=date(2026, 12, 27),
)
# The names in a ledger, which is all that hearing needs from one. Friends' names stand in for their ids
LEDGER = SimpleNamespace(
    friends={name: SimpleNamespace(name=name, called=name) for name in FRIENDS},
    groups={"Goa": SimpleNamespace(name="Goa trip"), "Flat": SimpleNamespace(name="Flat 402")},
)

PAID_ALL = "Rahul paid you ₹2,500, and that clears everything. Shall I save it?"
MAKE_IT = "Diwali party, with Rahul and Tara. Shall I make it?"
RAHUL_PAID = Payback("Rahul", ME, 2500_00)
DIWALI = NewGroup("Diwali party", ["Rahul", "Tara"])

# said, what it is, and what was asked and noted before
KINDS = [
    ("auto के 120, Rahul के साथ", "expense"),
    ("Rahul ने पूरे पैसे दे दिए", "payback"),
    ("Goa में Rahul का कितना बाकी है?", "question"),
    ("new group, Diwali party, Rahul और Tara", "group"),
    ("undo kar do", "undo"),
    ("what's the weather like today", "other"),
    ("Priya ko maine 500 wapas kar diye", "payback"),
    ("Karan paid me back 1380", "payback"),
    ("mujhe kisko kitna dena hai", "question"),
    ("how much did we spend on food in Goa", "question"),
    ("எனக்கு யார் யார் காசு தரணும்?", "question"),
    ("ராகுல் 500 ரூபாய் திருப்பி குடுத்துட்டான்", "payback"),
    ("ప్రియ నాకు ఎంత ఇవ్వాలి?", "question"),
    ("Rahul paid 500 for petrol", "expense"),
    ("নতুন একটা গ্রুপ বানাও, Office lunch, Rahul আর Karan", "group"),
    ("आज petrol डलवाया 500 का", "expense"),
    ("movie tickets 900", "expense"),
    ("Goa trip ka hisaab batao", "question"),
    ("I've cleared all my dues with Tara", "payback"),
    ("मैंने Tara को wifi के 150 दे दिए", "payback"),
    ("गोव्यात एकूण किती खर्च झाला?", "question"),
    ("நேத்து ராத்திரி cab-க்கு நான் 630 ரூபாய் குடுத்தேன், Rahul-உம் Priya-வும் கூட வந்தாங்க", "expense"),
    ("create a group for the Coorg trip", "group"),
    ("Raul and I had lunch for 500, I paid", "expense"),
    ("dinner 1200, Rahul ne diya", "expense"),
    ("maine Rahul ko 200 udhaar diye", "payback"),
    # Between friends, for something: still not a new expense
    ("maine Priya ko movie ke 350 de diye", "payback"),
    ("gave Rahul 200 for the cab", "payback"),
    ("ராகுலுக்கு cab காசு 200 குடுத்துட்டேன்", "payback"),
    ("Rahul ne mujhe hotel ke 2250 de diye", "payback"),
    ("maine Tara ke liye 150 ka recharge kiya", "expense"),
    ("Priya ko lunch karaya 400 ka", "expense"),
    ("Karan ko birthday gift 900 ka", "expense"),
    ("tell me a joke", "other"),
    ("वापस पहले जैसा कर दो", "undo"),
    # Not used to choose the questions or the limits, to see that those hold for other sentences too
    ("chai samosa 80 rupaye, Karan aur main", "expense"),
    ("Tara ne sabzi laayi 220 ki", "expense"),
    ("मैंने hotel का advance 3000 दिया था", "expense"),
    ("we took a bus to Panjim, 45 each", "expense"),
    ("ஹோட்டல் ரூம் 2800, Priya குடுத்தா, நாங்க நாலு பேர்", "expense"),
    ("బిర్యానీ 720 అయింది, నేను కట్టాను", "expense"),
    ("আমি আর রাহুল কফি খেয়েছি, 260 টাকা, ও দিয়েছে", "expense"),
    ("काल जेवणाचे 940 मी दिले, Priya सोबत", "expense"),
    ("Netflix 649, split with Tara", "expense"),
    ("gym membership ke 6000 diye maine, Karan ka bhi tha", "expense"),
    ("ಊಟಕ್ಕೆ 560 ಆಯ್ತು, ನಾನು ಕೊಟ್ಟೆ", "expense"),
    ("Priya settled up with me", "payback"),
    ("Karan ne 700 gpay kar diye mujhe", "payback"),
    ("मैंने Rahul का उधार चुका दिया", "payback"),
    ("ப்ரியா எனக்கு 400 குடுத்துட்டா", "payback"),
    ("తారాకి 150 ఇచ్చేశాను", "payback"),
    ("Rahul transferred 1500 to me yesterday", "payback"),
    ("राहुलने माझे पैसे परत केले", "payback"),
    ("Karan se kitna lena hai", "question"),
    ("total kharcha batao Goa ka", "question"),
    ("what do I owe Tara", "question"),
    ("ராகுல் எவ்வளவு தரணும்?", "question"),
    ("కరణ్ నాకు ఎంత బాకీ?", "question"),
    ("আমার মোট কত পাওনা?", "question"),
    ("sabse zyada paise kiske baaki hain", "question"),
    ("make a new group for the Manali trip with Karan", "group"),
    ("एक नया ग्रुप बनाओ, Badminton, मैं, Karan और Tara", "group"),
    ("no no, take that back", "undo"),
    ("play some music", "other"),
    ("good morning", "other"),
    ("nahi, 2000 diye the", "same", PAID_ALL, RAHUL_PAID),
    ("Priya ka kitna baaki hai?", "question", PAID_ALL, RAHUL_PAID),
    ("maine cab ke 300 diye, Priya ke saath", "expense", PAID_ALL, RAHUL_PAID),
    ("Karan ko bhi daalo", "same", MAKE_IT, DIWALI),
    ("naam Diwali 2026 rakho", "same", MAKE_IT, DIWALI),
]

SAVE = "₹210 each. Shall I save it?"
REMIND = "Rahul owes you ₹2,500 for Goa trip. Shall I remind Rahul?"
ANSWERS = [
    ("haan", "yes", SAVE), ("yes save it", "yes", SAVE), ("ஆமா", "yes", SAVE), ("சேமிச்சிடு", "yes", SAVE),
    ("kar do", "yes", SAVE), ("హా, సేవ్ చెయ్యి", "yes", SAVE), ("ok", "yes", SAVE), ("theek hai", "yes", SAVE),
    ("হ্যাঁ", "yes", SAVE), ("हो", "yes", SAVE), ("ಹೌದು", "yes", SAVE), ("nahi", "no", SAVE),
    ("पहले जैसा कर दो", "more", SAVE), ("undo that", "more", SAVE), ("ముందు లాగే చెయ్యి", "more", SAVE), ("আগের মতো করে দাও", "more", SAVE),
    ("no wait", "no", SAVE), ("abhi nahi", "no", SAVE), ("नको", "no", SAVE), ("save mat karo", "no", SAVE),
    ("mat karo", "no", SAVE), ("मत करो", "no", SAVE), ("forget it", "no", SAVE), ("don't save it", "no", SAVE),
    ("cancel", "no", SAVE), ("scrap that", "no", SAVE), ("मागचं परत कर", "more", SAVE), ("take that back", "more", SAVE),
    ("வேண்டாம்", "no", SAVE), ("இல்ல, Karan-உம் இருந்தான்", "more", SAVE), ("haan but Karan bhi tha", "more", SAVE),
    ("nahi, 650 the", "more", SAVE), ("it was yesterday", "more", SAVE), ("haan bhej do", "yes", REMIND),
    ("rehne do", "no", REMIND), ("Tara ka kitna hai?", "more", REMIND), ("haan ji bana do", "yes", MAKE_IT),
    ("Priya ko bhi add karo", "more", MAKE_IT), ("nahi 2000 diye the", "more", PAID_ALL),
]  # fmt: skip

QUESTIONS = [
    ("Goa में Rahul का कितना बाकी है?", Asked("owed", friend="Rahul", group="Goa")),
    ("How much does Priya owe me?", Asked("owed", friend="Priya")),
    ("mujhe kul kitna milna hai", Asked("owed")),
    ("who owes me the most?", Asked("owed")),
    ("Flat ka kitna dena hai mujhe", Asked("owed", group="Flat")),
    ("Tara ko kitna dena hai", Asked("owed", friend="Tara")),
    ("ప్రియ నాకు ఎంత ఇవ్వాలి?", Asked("owed", friend="Priya")),
    ("எனக்கு மொத்தம் எவ்வளவு வரணும்?", Asked("owed")),
    ("Has Karan paid?", Asked("owed", friend="Karan")),
    ("am I settled with Tara?", Asked("owed", friend="Tara")),
    ("मला किती मिळणार आहे?", Asked("owed")),
    ("Goa trip ka hisaab batao", Asked("owed", group="Goa")),
    ("Sameer ka kitna baaki hai?", Asked("owed", unknown=True)),
    ("How much did we spend on food in Goa?", Asked("spent", group="Goa", category="food")),
    ("petrol pe kitna kharcha hua", Asked("spent", category="fuel")),
    ("গোয়া ট্রিপে মোট কত খরচ হয়েছে?", Asked("spent", group="Goa")),
    ("गोव्यात राहण्याचा खर्च किती झाला?", Asked("spent", group="Goa", category="stay")),
    ("கோவா-ல எவ்வளவு செலவாச்சு?", Asked("spent", group="Goa")),
    ("what's my share of the Goa trip?", Asked("spent", mine=True, group="Goa")),
    ("maine Goa mein kitna kharch kiya", Asked("spent", mine=True, group="Goa")),
    ("how much have I spent in total", Asked("spent", mine=True)),
    ("எனக்கு எவ்வளவு செலவாச்சு?", Asked("spent", mine=True)),
    ("How much did Rahul spend in Goa?", Asked("spent", friend="Rahul", group="Goa")),
    ("Priya ka share kitna tha Goa mein", Asked("spent", friend="Priya", group="Goa")),
]

PAYBACKS = [
    ("Rahul ने पूरे पैसे दे दिए", Payback("Rahul", ME, None, True)),
    ("Karan paid me back 1380", Payback("Karan", ME, 1380_00)),
    ("maine Tara ko 150 de diye", Payback(ME, "Tara", 150_00)),
    ("मैंने Tara को wifi के 150 दे दिए", Payback(ME, "Tara", 150_00)),
    ("Priya ne Karan ko 200 diye Goa ke", Payback("Priya", "Karan", 200_00, group="Goa")),
    ("ராகுல் 500 ரூபாய் திருப்பி குடுத்துட்டான்", Payback("Rahul", ME, 500_00)),
    ("Rahul ne 1000 diye, baaki baad mein dega", Payback("Rahul", ME, 1000_00)),
    ("ప్రియ 500 తిరిగి ఇచ్చింది", Payback("Priya", ME, 500_00)),
    ("मी Tara ला 150 रुपये परत दिले", Payback(ME, "Tara", 150_00)),
    ("Karan ne Goa ke saare paise de diye", Payback("Karan", ME, None, True, "Goa")),
    ("I gave Tara the wifi money, 150", Payback(ME, "Tara", 150_00)),
    ("Priya se paise mil gaye", Payback("Priya", ME, None, True)),  # it says how much that is, and asks
    ("nahi, 2000 diye the", Payback("Rahul", ME, 2000_00), PAID_ALL, RAHUL_PAID),
    ("I settled everything with Priya", Payback(ME, "Priya", None, True, either_way=True)),
    ("poore", Payback("Rahul", ME, None, True), "How much did Rahul give you, all ₹2,500 or a part of it?", Payback("Rahul", ME)),
    ("1200", Payback("Rahul", ME, 1200_00), "How much did Rahul give you, all ₹2,500 or a part of it?", Payback("Rahul", ME)),
]  # fmt: skip

GROUPS = [
    ("new group, Diwali party, Rahul और Tara", NewGroup("Diwali party", ["Rahul", "Tara"])),
    ("make a group called Office lunch with Priya and Karan", NewGroup("Office lunch", ["Priya", "Karan"])),
    ("ஒரு புது group, Pondicherry trip, Rahul, Priya, Karan", NewGroup("Pondicherry trip", ["Rahul", "Priya", "Karan"])),
    ("naya group banao Shimla trip ke liye", NewGroup("Shimla trip")),
    ("Rahul, Priya aur Sameer", NewGroup("Shimla trip", ["Rahul", "Priya", "Sameer"]), "Who's in Shimla trip?", NewGroup("Shimla trip")),
    ("Karan ko bhi daalo", NewGroup("Diwali party", ["Rahul", "Tara", "Karan"]), MAKE_IT, DIWALI),
    ("Tara nahi, Priya", NewGroup("Diwali party", ["Rahul", "Priya"]), MAKE_IT, DIWALI),
    ("naam Diwali 2026 rakho", NewGroup("Diwali 2026", ["Rahul", "Tara"]), MAKE_IT, DIWALI),
]  # fmt: skip


def kind(said, _, asked="", noted=None):
    words = noted.in_words(LEDGER) if isinstance(noted, Payback) else noted.in_words() if noted else ""
    return what_is_it(Turn(asked, said), AROUND, "en-IN", words).doing


def answer(said, _, asked):
    return answer_to_offer(Turn(asked, said))


def question(said, _):
    return understand_question(Turn("", said), LEDGER)


def payback(said, _, asked="", noted=None):
    return hear_payback(Turn(asked, said), LEDGER, AROUND, noted or Payback())


def group(said, _, asked="", noted=None):
    found = hear_group(Turn(asked, said), AROUND, noted or NewGroup())
    return NewGroup(found.name, sorted(found.people))


ALL = {
    "kinds": (kind, KINDS),
    "answers": (answer, ANSWERS),
    "questions": (question, QUESTIONS),
    "paybacks": (payback, PAYBACKS),
    "groups": (group, [(said, NewGroup(want.name, sorted(want.people)), *rest) for said, want, *rest in GROUPS]),
}  # fmt: skip
