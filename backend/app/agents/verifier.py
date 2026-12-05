"""Verifier agent: after the call, re-reads the whole transcript and checks what was agreed.

The caller agent *claims* an outcome via finish_call; the verifier independently reads
the transcript, extracts what the other side actually agreed to, and cross-checks it
against the user's request with the same deterministic policy. Only then does the app
show 'Booked ✓'.
"""
from __future__ import annotations

import logging
import re

from ..config import get_settings
from . import policy
from .genai_client import generate_json

log = logging.getLogger("suno.verifier")

SCHEMA = {
    "type": "object",
    "properties": {
        "summary_en": {"type": "string", "description": "2-3 short sentences for the deaf user, plain English."},
        "summary_ur": {"type": "string", "description": "The same summary in simple Urdu (Urdu script)."},
        "action_items": {"type": "array", "items": {"type": "string"}, "description": "Things the user should do next, if any."},
        "booking_confirmed": {"type": ["boolean", "null"], "description": "For bookings: did the other side clearly confirm a slot? null if not a booking."},
        "booking_date": {"type": ["string", "null"], "description": "YYYY-MM-DD the other side confirmed, or null"},
        "booking_time": {"type": ["string", "null"], "description": "24h HH:MM the other side confirmed, or null"},
        "name_on_booking": {"type": ["string", "null"]},
        "issues": {"type": "array", "items": {"type": "string"}, "description": "Anything unclear, contradictory or not agreed."},
    },
    "required": ["summary_en", "summary_ur", "action_items", "booking_confirmed", "issues"],
}

SYSTEM = """You check phone calls that an AI assistant made for a deaf person in Pakistan.
Read the transcript (caller = the other person, agent = the AI assistant, user = messages the deaf person typed).
Rely ONLY on what the other person actually said. If the agent claimed something the other person never confirmed, put it in issues.
The deaf person chose what the agent may disclose about them (listed below). If the agent said anything they did not allow, put it in issues.
Saying what the call is about (the task, service, doctor, appointment or order the user asked for) is always allowed: never list it as a disclosure.
Write summaries a deaf reader understands at a glance: short sentences, concrete times and names."""

# Words that would reveal the user's hearing (Roman Urdu, English, Urdu script, Devanagari).
HEARING_WORDS = re.compile(
    r"\b(deaf|hard of hearing|hearing (?:loss|impaired)|behr[aie]|bahr[aie]|sun nahi|sun nahin|sun nahi sakt\w*|"
    r"sunne mein mushkil|sunnay mein mushkil|sunai nahi)\b|بہر|سماعت|سن نہیں|سننے میں|बहर|सुन नहीं",
    re.IGNORECASE,
)


# What each privacy switch means, so the verifier doesn't mistake "reason" for the reason for the call.
PRIVACY_MEANING = {
    "name": "the user's name",
    "hearing": "that the user is deaf or hard of hearing",
    "reason": "that the user's hearing is the reason an assistant is calling",
    "authorized": "that the assistant is allowed to act for the user",
    "personal": "the personal details the user selected (address, age, CNIC and so on)",
}


def disclosure_rules(privacy: dict | None) -> tuple[str, str]:
    """What the agent may and may not say about the user, in plain words."""
    flags = {k: bool(v) for k, v in (privacy or {}).items() if k in PRIVACY_MEANING}
    allowed = "; ".join(PRIVACY_MEANING[k] for k, v in flags.items() if v) or "nothing about the user"
    refused = "; ".join(PRIVACY_MEANING[k] for k, v in flags.items() if not v) or "no limits"
    return allowed, refused


def _transcript_text(transcript: list[dict]) -> str:
    return "\n".join(f"{line['role']}: {line['text']}" for line in transcript) or "(no transcript)"


def privacy_issues(privacy: dict | None, transcript: list[dict]) -> list[str]:
    """Rule check: did the assistant mention the user's hearing when they didn't allow it?"""
    if not privacy or privacy.get("hearing"):
        return []
    said = " ".join(line["text"] for line in transcript if line["role"] == "agent")
    if HEARING_WORDS.search(said):
        return ["Your assistant mentioned your hearing, which you didn't allow."]
    return []


def _cross_check(mode: str, request: dict, result: dict, approved: list[dict] | None = None, privacy: dict | None = None, transcript: list[dict] | None = None) -> dict:
    """Deterministic checks on top of the model's reading."""
    issues = list(result.get("issues") or [])
    verified = None
    if mode == "booking":
        confirmed = bool(result.get("booking_confirmed"))
        slot = {"date": result.get("booking_date"), "time": result.get("booking_time")}
        decision = policy.decide({**request, "auto_accept": True}, slot, check_price=False)
        approved_keys = {policy.slot_key(a.get("date"), a.get("time")) for a in (approved or [])}
        approved_by_user = policy.slot_key(slot["date"], slot["time"]) in approved_keys
        fits = decision["verdict"] == "accept" or approved_by_user
        if confirmed and not fits:
            issues.append(f"The confirmed slot doesn't match the request: {decision['reason']}")
        verified = confirmed and fits
    for issue in privacy_issues(privacy, transcript or []):
        if issue not in issues:
            issues.append(issue)
    return {**result, "issues": issues, "verified": verified}


def _fallback(session_mode: str, request: dict, outcome: dict | None, transcript: list[dict]) -> dict:  # noqa: ARG001
    """Used in rehearsal mode or when Gemini is unavailable: trust-but-check the agent's claim."""
    outcome = outcome or {}
    booking = outcome.get("booking") or {}
    caller_text = " ".join(line["text"].lower() for line in transcript if line["role"] == "caller")
    confirmed = bool(booking) and outcome.get("outcome") == "booked" and bool(caller_text)
    return {
        "summary_en": outcome.get("summary_en") or "The call ended.",
        "summary_ur": outcome.get("summary_ur") or "کال ختم ہو گئی۔",
        "action_items": [],
        "booking_confirmed": confirmed if session_mode == "booking" else None,
        "booking_date": booking.get("date"),
        "booking_time": booking.get("time"),
        "name_on_booking": booking.get("name"),
        "issues": [] if transcript else ["No transcript was captured."],
        "source": "rules",
    }


async def verify(
    mode: str,
    request: dict,
    outcome: dict | None,
    transcript: list[dict],
    privacy: dict | None = None,
    approved: list[dict] | None = None,
) -> dict:
    settings = get_settings()
    checks = {"approved": approved, "privacy": privacy, "transcript": transcript}
    if settings.gemini_ready and not settings.simulate_calls and transcript:
        allowed, refused = disclosure_rules(privacy)
        prompt = (
            f"Call type: {mode}\n"
            f"What the deaf user asked for: {request}\n"
            f"The agent MAY say: {allowed}\n"
            f"The agent may NOT say: {refused}\n"
            f"Slots the user approved during the call: {approved or 'none'}\n"
            f"What the agent claims happened: {outcome}\n\n"
            f"Transcript:\n{_transcript_text(transcript)}"
        )
        try:
            result = await generate_json(settings.verifier_model, SYSTEM, prompt, SCHEMA)
            result["source"] = "gemini"
            return _cross_check(mode, request, result, **checks)
        except Exception:  # noqa: BLE001
            log.exception("Gemini verification failed, using rules")
    return _cross_check(mode, request, _fallback(mode, request, outcome, transcript), **checks)
