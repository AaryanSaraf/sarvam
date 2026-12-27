"""Days, the way people say them. Everyone using PaiSay is in India, so that's whose today it is."""

import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

INDIA = ZoneInfo("Asia/Kolkata")
_WEEKDAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
_MONTHS = ("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")
_AGO = {"today": 0, "tonight": 0, "yesterday": 1, "last night": 1, "day before yesterday": 2}
_AGO |= dict.fromkeys(("this morning", "this afternoon", "this evening"), 0)


def today() -> date:
    return datetime.now(INDIA).date()


def in_india(moment: datetime) -> date:
    return moment.astimezone(INDIA).date()


def day_said(said: str, now: date) -> date | None:
    """ "yesterday", "3 days ago", "friday" or "12 Dec", as the latest day it can be that isn't still to
    come. None when it isn't clear, so that becomes a question."""
    said = " ".join(re.sub(r"[^\w ]", " ", said).casefold().split())
    if said not in _AGO:
        said = re.sub(r"^(last|on|the) | (morning|afternoon|evening|night)$", "", said)
    if said in _AGO:
        return now - timedelta(days=_AGO[said])
    if ago := re.fullmatch(r"(\d{1,3}) days? (ago|before)", said):
        return now - timedelta(days=int(ago[1]))
    if said[:3] in _WEEKDAYS and said.isalpha():
        back = (now.weekday() - _WEEKDAYS.index(said[:3])) % 7
        return now - timedelta(days=back or 7)  # they'd have said "today"
    return _date_said(said, now)


def _date_said(said: str, now: date) -> date | None:
    number = r"(\d{1,2})(?:st|nd|rd|th)?"
    if iso := re.fullmatch(r"(\d{4}) (\d{1,2}) (\d{1,2})", said):
        year, month, day = map(int, iso.groups())
    elif found := re.fullmatch(rf"{number}(?: of)? ([a-z]{{3,9}})(?: (\d{{4}}))?", said):
        day, month, year = int(found[1]), _month(found[2]), int(found[3] or 0)
    elif found := re.fullmatch(rf"([a-z]{{3,9}}) {number}(?: (\d{{4}}))?", said):
        day, month, year = int(found[2]), _month(found[1]), int(found[3] or 0)
    else:
        return None
    for guess in [year] if year else [now.year, now.year - 1]:
        try:
            if (when := date(guess, month, day)) <= now:
                return when
        except ValueError:
            continue
    return None


def _month(said: str) -> int:
    return _MONTHS.index(said[:3]) + 1 if said[:3] in _MONTHS else 0
