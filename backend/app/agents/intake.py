"""Intake agent: turns 'Kal shaam 5 ke baad appointment chahiye' into a structured request.

Uses Gemini when available, with a small rule-based fallback so the app still works
offline and in rehearsal mode. The result is always shown back to the user to confirm.
"""
from __future__ import annotations

import logging
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from ..config import get_settings
from .genai_client import generate_json

log = logging.getLogger("suno.intake")

SCHEMA = {
    "type": "object",
    "properties": {
        "service": {"type": ["string", "null"], "description": "What the appointment is for, short English, e.g. 'haircut', 'doctor check-up'."},
        "date": {"type": "string", "description": "YYYY-MM-DD"},
        "date_label": {"type": "string", "description": "Short label like 'Sat 5 Dec'"},
        "earliest": {"type": ["string", "null"], "description": "24h HH:MM or null"},
        "latest": {"type": ["string", "null"], "description": "24h HH:MM or null"},
        "notes": {"type": ["string", "null"]},
        "max_price": {"type": ["integer", "null"], "description": "Most they will pay, in rupees, or null"},
        "explanation": {"type": "string", "description": "One short sentence: how you read the request."},
    },
    "required": ["date", "date_label", "earliest", "latest", "explanation"],
}

SYSTEM = """You read short appointment requests typed by a deaf person in Pakistan, in Roman Urdu, Urdu script or English, and turn them into structured data.
Rules:
- 'kal' can mean yesterday or tomorrow; for a request for something in the future it means tomorrow. 'parson' = the day after tomorrow. 'aaj' = today.
- Periods if no exact time: subah/morning 09:00-12:00, dopahar/afternoon 12:00-16:00, shaam/evening 16:00-20:00, raat/night 19:00-22:00.
- 'X ke baad' / 'after X' sets earliest; 'X se pehle' / 'before X' sets latest. 'saarhe X' = X:30, 'sawa X' = X:15, 'paune X' = (X-1):45.
- Times said with shaam/raat, or small numbers like 5 or 6 without a period, are PM. Output 24-hour HH:MM.
- Leave latest null if the person gave no upper limit. Never invent a service if none is mentioned.
- '3000 tak', 'budget 3000', 'zyada se zyada 3000' or '3 hazar se zyada nahi' set max_price (rupees). Leave it null if no amount is given; never confuse a price with a time.
"""

WEEKDAYS = {
    0: ("monday", "peer", "pir"),
    1: ("tuesday", "mangal"),
    2: ("wednesday", "budh"),
    3: ("thursday", "jumeraat", "jumerat"),
    4: ("friday", "juma", "jumma", "jummah"),
    5: ("saturday", "hafta", "hafte", "sanichar"),
    6: ("sunday", "itwar", "itwaar", "itwaar"),
}
PERIODS = {
    "morning": ("09:00", "12:00", ("subah", "subha", "morning")),
    "afternoon": ("12:00", "16:00", ("dopahar", "dopehar", "dupahar", "afternoon")),
    "evening": ("16:00", "20:00", ("shaam", "sham", "evening")),
    "night": ("19:00", "22:00", ("raat", "rat", "night")),
}
SERVICES = {
    "haircut": ("haircut", "hair cut", "baal", "salon", "parlour", "parlor"),
    "doctor check-up": ("doctor", "dr ", "checkup", "check-up", "clinic"),
    "dentist": ("dentist", "daant", "dant"),
    "lab test": ("lab", "blood test", "test"),
    "tailor": ("tailor", "darzi", "silai"),
}


def _now() -> datetime:
    return datetime.now(ZoneInfo(get_settings().timezone))


def _label(d: date) -> str:
    return d.strftime("%a %-d %b")


def _to_24h(hour: int, minute: int, period: str | None) -> tuple[int, int]:
    if hour < 12 and (period in {"evening", "night"} or (period is None and 1 <= hour <= 7)):
        hour += 12
    if period == "afternoon" and hour < 12 and hour <= 6:
        hour += 12
    return hour % 24, minute


BUDGET_PATTERNS = [
    # "budget 3000", "max Rs 2,500", "zyada se zyada 3 hazar"
    re.compile(r"\b(?:budget|max(?:imum)?|zyada se zyada|ziada se ziada)\b\D{0,12}?(\d[\d,]*(?:\.\d+)?)\s*(k|hazar|hazaar|thousand)?"),
    # "3000 tak", "Rs 3,000 se zyada nahi", "3 hazar rupay tak"
    re.compile(
        r"(?:\brs\.?\s*|\bpkr\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k|hazar|hazaar|thousand)?\s*(?:rs\.?|rupay|rupees|rupaye|pkr)?\s*"
        r"(?:tak|se zyada nahi|se ziada nahi|max)\b"
    ),
]


def _find_budget(t: str) -> tuple[int | None, str]:
    """Returns (rupees, text with the amount removed so it isn't read as a time)."""
    for pattern in BUDGET_PATTERNS:
        for match in pattern.finditer(t):
            amount = float(match.group(1).replace(",", ""))
            unit = match.group(2)
            if unit and amount < 1000:
                amount *= 1000
            has_money_word = bool(unit) or bool(re.search(r"rs|pkr|rupay|rupees|rupaye|budget|max", match.group(0)))
            if amount >= 100 or has_money_word:
                if amount < 100:  # "budget 3" is too small to be rupees
                    continue
                return int(amount), t[: match.start()] + " " + t[match.end() :]
    return None, t


def heuristic_parse(text: str, now: datetime | None = None) -> dict:
    now = now or _now()
    t = f" {text.lower()} "
    notes: list[str] = []
    max_price, t = _find_budget(t)

    day = now.date()
    if re.search(r"\b(parson|day after tomorrow)\b", t):
        day, notes = now.date() + timedelta(days=2), ["'parson' read as the day after tomorrow"]
    elif re.search(r"\b(kal|tomorrow)\b", t):
        day, notes = now.date() + timedelta(days=1), ["'kal' read as tomorrow"]
    elif re.search(r"\b(aaj|today)\b", t):
        notes = ["'aaj' read as today"]
    else:
        for weekday, names in WEEKDAYS.items():
            if any(re.search(rf"\b{name}\b", t) for name in names):
                delta = (weekday - now.weekday()) % 7 or 7
                day = now.date() + timedelta(days=delta)
                notes = [f"read as next {names[0].title()}"]
                break

    period = next((key for key, (_, _, words) in PERIODS.items() if any(re.search(rf"\b{w}\b", t) for w in words)), None)
    earliest = latest = None
    if period:
        earliest, latest = PERIODS[period][0], PERIODS[period][1]

    time_match = re.search(r"\b(saarhe|sarhe|sadhe|sawa|paune|pone)?\s*(\d{1,2})(?::(\d{2}))?\s*(baje|bje|pm|am)?\b", t)
    if time_match:
        prefix, hour, minute = time_match.group(1), int(time_match.group(2)), int(time_match.group(3) or 0)
        if prefix in {"saarhe", "sarhe", "sadhe"}:
            minute = 30
        elif prefix == "sawa":
            minute = 15
        elif prefix in {"paune", "pone"}:
            hour, minute = hour - 1, 45
        if time_match.group(4) == "pm" and hour < 12:
            hour += 12
        h24, m = _to_24h(hour, minute, None if time_match.group(4) in {"am", "pm"} else period)
        stamp = f"{h24:02d}:{m:02d}"
        after = t[time_match.end() : time_match.end() + 12]
        if re.search(r"\b(ke baad|k baad|after)\b", after) or re.search(r"after\s*$", t[: time_match.start()]):
            earliest, latest = stamp, None
            notes.append(f"'{time_match.group(0).strip()} ke baad' read as after {stamp}")
        elif re.search(r"\b(se pehle|se pehlay|before|tak)\b", after) or re.search(r"before\s*$", t[: time_match.start()]):
            latest = stamp
            earliest = earliest if earliest and earliest < stamp else None
            notes.append(f"read as before {stamp}")
        else:
            end = f"{min(h24 + 1, 23):02d}:{m:02d}"
            earliest, latest = stamp, end
            notes.append(f"read as around {stamp}")

    service = next((name for name, words in SERVICES.items() if any(w in t for w in words)), None)
    if max_price:
        notes.append(f"budget read as Rs {max_price:,}")
    return {
        "service": service,
        "date": day.isoformat(),
        "date_label": _label(day),
        "earliest": earliest,
        "latest": latest,
        "notes": None,
        "max_price": max_price,
        "explanation": "; ".join(notes) or "No day mentioned, so today.",
        "source": "rules",
    }


async def parse_request(text: str) -> dict:
    now = _now()
    settings = get_settings()
    if settings.gemini_ready and not settings.simulate_calls:
        prompt = (
            f"Now: {now.strftime('%A %Y-%m-%d %H:%M')} ({settings.timezone}).\n"
            f"Request: {text}\n"
            "Return the structured request."
        )
        try:
            result = await generate_json(settings.text_model, SYSTEM, prompt, SCHEMA)
            result["source"] = "gemini"
            return result
        except Exception:  # noqa: BLE001
            log.exception("Gemini intake failed, using rules")
    return heuristic_parse(text, now)
