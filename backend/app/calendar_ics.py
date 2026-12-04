"""A one-event .ics file so the user can add a confirmed booking to their calendar."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo


def _escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", "\\n")


def booking_ics(call_id: str, title: str, date_iso: str, time_hm: str, tz: str, details: str = "", minutes: int = 60) -> str:
    start_local = datetime.fromisoformat(f"{date_iso}T{time_hm}").replace(tzinfo=ZoneInfo(tz))
    start = start_local.astimezone(timezone.utc)
    end = start + timedelta(minutes=minutes)
    stamp = datetime.now(timezone.utc)
    fmt = "%Y%m%dT%H%M%SZ"
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Suno//EN",
        "BEGIN:VEVENT",
        f"UID:{call_id}@suno",
        f"DTSTAMP:{stamp.strftime(fmt)}",
        f"DTSTART:{start.strftime(fmt)}",
        f"DTEND:{end.strftime(fmt)}",
        f"SUMMARY:{_escape(title)}",
        f"DESCRIPTION:{_escape(details)}",
        "BEGIN:VALARM",
        "TRIGGER:-PT1H",
        "ACTION:DISPLAY",
        f"DESCRIPTION:{_escape(title)}",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "\r\n".join(lines) + "\r\n"
