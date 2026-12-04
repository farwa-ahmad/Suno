"""Turns a stored call into the app's CallRecord shape (history list and outcome screen)."""
from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

from .script import to_urdu_script
from .agents import policy
from .config import get_settings

BADGES = {
    "booked": ("Booked", "success", "check_circle"),
    "handled": ("Handled", "success", "check_circle"),
    "message_taken": ("Message taken", "success", "chat"),
    "not_booked": ("Not booked", "warning", "event_busy"),
    "refused": ("Refused AI", "warning", "block"),
    "hostile": ("Ended", "error", "report"),
    "scam_suspected": ("Scam warning", "error", "gpp_maybe"),
    "wrong_number": ("Wrong number", "neutral", "phone_disabled"),
    "busy": ("Busy", "error", "phone_missed"),
    "no-answer": ("No answer", "error", "phone_missed"),
    "failed": ("Failed", "error", "error"),
    "canceled": ("Cancelled", "neutral", "call_end"),
    "ended_early": ("Ended early", "neutral", "call_end"),
    "other": ("Call ended", "neutral", "call_end"),
}
TITLES = {
    "handled": "Call handled",
    "message_taken": "Message taken",
    "not_booked": "No booking made",
    "refused": "They didn't want to talk to an AI",
    "hostile": "Call ended early",
    "scam_suspected": "Possible scam: nothing was shared",
    "wrong_number": "Wrong number",
    "busy": "The line was busy",
    "no-answer": "Nobody answered",
    "failed": "The call couldn't be placed",
    "canceled": "Call cancelled",
    "ended_early": "Call ended early",
}


def _pretty(number: str | None) -> str:
    digits = (number or "").strip()
    if digits.startswith("+92") and len(digits) == 13:
        return f"+92 {digits[3:6]} {digits[6:]}"
    return digits


def _when(iso: str | None) -> str:
    if not iso:
        return ""
    try:
        tz = ZoneInfo(get_settings().timezone)
        moment = datetime.fromisoformat(iso).astimezone(tz)
    except (ValueError, KeyError):
        return ""
    days = (datetime.now(tz).date() - moment.date()).days
    clock = moment.strftime("%I:%M %p").lstrip("0")
    if days == 0:
        return f"Today, {clock}"
    if days == 1:
        return f"Yesterday, {clock}"
    return moment.strftime("%d %b").lstrip("0") + f", {clock}"


def contact_name(call: dict) -> str:
    request = call.get("request") or {}
    return (
        request.get("contact_name") or request.get("business_name") or request.get("who")
        or _pretty(request.get("to") or request.get("from")) or "Unknown caller"
    )


def to_record(call: dict, events: list[dict] | None = None) -> dict:
    request, outcome = call.get("request") or {}, call.get("outcome") or {}
    verification = call.get("verification") or {}
    mode, status = call.get("mode"), call.get("status")
    name = contact_name(call)
    key = outcome.get("outcome") or (status if status in BADGES else "other")
    if key == "booked" and verification.get("verified") is False:
        badge = ("Check booking", "warning", "warning")
    else:
        badge = BADGES.get(key, BADGES["other"])
    live = status not in {"ended", "completed", "failed", "busy", "no-answer", "canceled"} and not outcome
    if live:
        badge = ("Live now", "secondary", "call")

    commitments = []
    date_iso = verification.get("booking_date") or (outcome.get("booking") or {}).get("date")
    time_hm = verification.get("booking_time") or (outcome.get("booking") or {}).get("time")
    if date_iso and time_hm and (verification.get("booking_confirmed") or key == "booked"):
        place = f" · {request.get('business_name')}" if request.get("business_name") else ""
        commitments.append({"icon": "event_available", "text": f"{policy.fmt_date(date_iso)} at {policy.fmt_time(policy.parse_time(time_hm))}{place}"})
    if outcome.get("follow_up"):
        commitments.append({"icon": "task_alt", "text": outcome["follow_up"]})

    summary = verification.get("summary_en") or outcome.get("summary_en") or ""
    issues = [i for i in (verification.get("issues") or []) if i]
    follow_up = "; ".join(issues) if issues else (outcome.get("follow_up") or "Nothing else to do.")
    if key == "booked" and commitments:
        title = f"Booked: {commitments[0]['text']}"
    else:
        title = TITLES.get(key) or (f"Call with {name}" if not live else f"Live call with {name}")

    duration = int(call.get("duration_s") or 0)
    return {
        "id": call["id"],
        "contactName": name,
        "contactNumber": _pretty(request.get("to") or request.get("from")),
        "direction": "incoming" if mode == "incoming" else "outgoing",
        "mode": "assisted" if (mode == "assist" or call.get("taken_over")) else "ai",
        "timestampLabel": _when(call.get("created_at")),
        "duration": f"{duration // 60:02d}:{duration % 60:02d}",
        "badgeText": badge[0],
        "badgeVariant": badge[1],
        "badgeIcon": badge[2],
        "shortSummary": (summary.split(". ")[0][:90] if summary else title),
        "outcomeTitle": title,
        "outcomeSummary": summary or "The call ended.",
        "commitments": commitments,
        "followUpNote": follow_up,
        "transcript": _transcript(call, events, name),
        "calendarAdded": False,
        "real": True,
        "hasBooking": bool(date_iso and time_hm),
    }


def _transcript(call: dict, events: list[dict] | None, name: str) -> list[dict]:
    labels = {"caller": (name, "surface"), "agent": ("Suno AI", "primary"), "user": ("You", "secondary")}
    if events:
        captions = {e.get("turn_id"): e for e in events if e.get("type") == "caption"}
        lines = []
        for event in events:
            if event.get("type") != "transcript" or not event.get("final"):
                continue
            label, tone = labels.get(event.get("role"), ("", "surface"))
            caption = captions.get(event.get("turn_id")) or {}
            # Each line as it was spoken (Urdu in Urdu script), not translated into English.
            text = caption.get("original") or to_urdu_script(event.get("text", ""))
            lines.append({"speakerLabel": label, "tone": tone, "text": text, "textRoman": caption.get("roman") or ""})
        if lines:
            return lines
    return [
        {"speakerLabel": labels.get(line.get("role"), ("", "surface"))[0], "tone": labels.get(line.get("role"), ("", "surface"))[1], "text": to_urdu_script(line.get("text", ""))}
        for line in (call.get("transcript") or [])
    ]
