"""Approval gate: plain code, not an LLM, decides whether an offered slot can be accepted.

The caller agent must call `propose_booking` for every concrete offer. This module
returns one of:
  accept     - fits the day, time and budget, and auto-accept is on -> book it
  ask_user   - needs the user's OK (another day, over budget after asking for cheaper,
               payment in advance, or auto-accept off)
  decline    - right day but outside the user's time window -> ask for another slot
  ask_price  - the user set a budget and the fee isn't known yet -> ask the fee first
  explore    - over budget -> ask for a cheaper option before bothering the user
  clarify    - the offer wasn't specific enough to check
"""
from __future__ import annotations

import re
from datetime import date, time


def parse_time(value: str | None) -> time | None:
    if not value:
        return None
    match = re.fullmatch(r"\s*(\d{1,2})(?::(\d{2}))?\s*", str(value))
    if not match:
        return None
    hour, minute = int(match.group(1)), int(match.group(2) or 0)
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        return None
    return time(hour, minute)


def parse_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(str(value).strip()[:10])
    except ValueError:
        return None


def fmt_time(t: time | None) -> str:
    if t is None:
        return "?"
    hour12 = t.hour % 12 or 12
    suffix = "AM" if t.hour < 12 else "PM"
    return f"{hour12}:{t.minute:02d} {suffix}"


def fmt_date(value: str | None) -> str:
    d = parse_date(value)
    return f"{d.strftime('%a')} {d.day} {d.strftime('%b')}" if d else (value or "?")


def parse_amount(value) -> int | None:
    """'3,500', 'Rs 3500', '3.5k', '3 hazar' -> rupees as an int."""
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return int(value) if value > 0 else None
    match = re.search(r"(\d[\d,]*(?:\.\d+)?)\s*(k|hazar|hazaar|thousand)?", str(value).lower())
    if not match:
        return None
    number = float(match.group(1).replace(",", ""))
    if match.group(2) and number < 1000:
        number *= 1000
    return int(number) if number > 0 else None


def fmt_rs(amount: int | None) -> str:
    return f"Rs {amount:,}" if amount is not None else "?"


def slot_key(date_value, time_value) -> tuple[str, str] | None:
    d, t = parse_date(date_value), parse_time(time_value)
    return (d.isoformat(), t.strftime("%H:%M")) if d and t else None


def describe_window(request: dict) -> str:
    earliest, latest = parse_time(request.get("earliest")), parse_time(request.get("latest"))
    if earliest and latest:
        return f"between {fmt_time(earliest)} and {fmt_time(latest)}"
    if earliest:
        return f"after {fmt_time(earliest)}"
    if latest:
        return f"before {fmt_time(latest)}"
    return "any time"


def decide(request: dict, proposal: dict, check_price: bool = True) -> dict:
    wanted_date = parse_date(request.get("date"))
    earliest, latest = parse_time(request.get("earliest")), parse_time(request.get("latest"))
    offered_date = parse_date(proposal.get("date")) or wanted_date
    offered_time = parse_time(proposal.get("time"))

    if offered_time is None:
        return {"verdict": "clarify", "reason": "No exact time in the offer.", "say": "Ask for the exact time (hour and minutes)."}

    window = describe_window(request)
    when = f"{fmt_date(offered_date.isoformat() if offered_date else None)} at {fmt_time(offered_time)}"
    other_day = bool(wanted_date and offered_date != wanted_date)
    outside = bool((earliest and offered_time < earliest) or (latest and offered_time > latest))
    budget = parse_amount(request.get("max_price")) if check_price else None
    price = parse_amount(proposal.get("price"))

    if outside and not other_day:
        return {
            "verdict": "decline",
            "reason": f"{fmt_time(offered_time)} is outside the requested time ({window}).",
            "say": f"Politely say that time doesn't work and ask for a slot {window}.",
        }
    if budget is not None and price is None:
        return {"verdict": "ask_price", "reason": f"The user's budget is {fmt_rs(budget)}; the fee isn't known yet."}
    over_budget = budget is not None and price is not None and price > budget
    if over_budget and not proposal.get("cheaper_option_checked"):
        return {
            "verdict": "explore",
            "reason": f"The fee ({fmt_rs(price)}) is above the budget ({fmt_rs(budget)}). Asking for a cheaper option first.",
        }

    concerns = []
    if other_day:
        concerns.append(f"you asked for {fmt_date(wanted_date.isoformat())}")
        if outside:
            concerns.append(f"the time isn't {window}")
    if over_budget:
        concerns.append(f"the fee is {fmt_rs(price)} (your limit is {fmt_rs(budget)})")
    if proposal.get("prepayment_required"):
        concerns.append("they want payment in advance")
    if concerns:
        return {
            "verdict": "ask_user",
            "reason": "Needs the user's OK: " + "; ".join(concerns) + ".",
            "question": f"They offered {when}, but {_join(concerns)}. Book it?",
        }
    fits = f"{fmt_time(offered_time)} fits the requested time ({window})" + (f" and the fee ({fmt_rs(price)}) is within budget" if budget is not None else "")
    if request.get("auto_accept", True):
        return {"verdict": "accept", "reason": fits + "."}
    return {
        "verdict": "ask_user",
        "reason": fits + "; the user approves every offer.",
        "question": f"They offered {when}. It fits what you asked for. Book it?",
    }


def _join(items: list[str]) -> str:
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]
