"""Practice calls: Gemini plays the other person, so the app's demo scenarios work without a phone line.

These are the three endpoints the React app already used in AI Studio (`/api/call/turn`,
`/api/call/translate`, `/api/call/outcome`), moved here so they run on Vertex AI with the rest of
the backend. Without Gemini credentials they answer from a short script, so the UI still works.
Real calls never come through here.
"""
from __future__ import annotations

import json
import logging
import time
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from .agents.genai_client import generate_json
from .auth import current_user
from .config import get_settings

log = logging.getLogger("suno.practice")
router = APIRouter()
_recent: dict[str, list[float]] = {}


def _rate_limit(uid: str) -> None:
    now, limit = time.monotonic(), get_settings().practice_per_minute
    stamps = [t for t in _recent.get(uid, []) if now - t < 60]
    if len(stamps) >= limit:
        raise HTTPException(status_code=429, detail="Too many practice turns. Wait a minute.")
    _recent[uid] = stamps + [now]


class TurnRequest(BaseModel):
    contactName: str | None = Field(default=None, max_length=80)
    contactNumber: str | None = Field(default=None, max_length=40)
    mode: str | None = Field(default="ai", max_length=20)
    language: str | None = Field(default=None, max_length=20)
    taskPrompt: str | None = Field(default=None, max_length=800)
    memoryContext: list[str] = Field(default_factory=list, max_length=12)
    guardrails: dict[str, Any] = Field(default_factory=dict)
    transcript: list[dict[str, Any]] = Field(default_factory=list, max_length=200)
    userAction: str | None = Field(default=None, max_length=800)


class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class OutcomeRequest(BaseModel):
    contactName: str | None = Field(default=None, max_length=80)
    duration: str | None = Field(default=None, max_length=20)
    mode: str | None = Field(default=None, max_length=20)
    transcript: list[dict[str, Any]] = Field(default_factory=list, max_length=200)


TURN_SYSTEM = """You are the practice-call engine for Suno, a phone-call assistant for deaf and hard-of-hearing people in Pakistan.
You play the OTHER PERSON on the line (hospital receptionist, courier rider, utility agent, plumber, family member in Pakistan) and, in AI mode, also write what Suno's AI says aloud for the user.
Rules:
1. Always give a natural English caption (callerMessageEn) and the same in natural Pakistani Urdu script (callerMessageUr).
2. In mode "ai", also give aiSpokenReply: what Suno says politely on the user's behalf (it says it is an AI assistant, and follows the guardrails).
3. When the other person needs something only the user can decide or provide (a fee above the limit, delivery instructions, a reading or a date, a personal detail like an address or CNIC), set needsInteraction to true and design interactionCard for that moment:
   - variant "choice": 2-4 options (label, optional meta like a time or price, and summary = what choosing it means).
   - variant "multi_choice_input": options the user can tick plus a typed instruction.
   - variant "numeric_datetime": a number plus a date and time.
   - variant "memory_disclosure": asking to share one saved detail.
   - variant "approval": approve or refuse one offer; fill approvalDetails.
4. Keep every message short and realistic for a phone caption screen.
5. Set needsInteraction only when rule 3 applies: never for a greeting, small talk or anything Suno can answer itself.
   A card must be complete: a title, and its options (2-4 for "choice") or its details."""

TURN_SCHEMA = {
    "type": "object",
    "properties": {
        "speakerLabel": {"type": "string"},
        "callerMessageEn": {"type": "string"},
        "callerMessageUr": {"type": "string"},
        "aiSpokenReply": {"type": "string"},
        "needsInteraction": {"type": "boolean"},
        "callCompleted": {"type": "boolean"},
        "interactionCard": {
            "type": "object",
            "properties": {
                "variant": {"type": "string", "enum": ["choice", "multi_choice_input", "numeric_datetime", "memory_disclosure", "approval"]},
                "badgeText": {"type": "string"},
                "title": {"type": "string"},
                "description": {"type": "string"},
                "isUrduRtl": {"type": "boolean"},
                "options": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {"label": {"type": "string"}, "meta": {"type": "string"}, "summary": {"type": "string"}},
                        "required": ["label", "summary"],
                    },
                },
                "approvalDetails": {
                    "type": "object",
                    "properties": {
                        "subject": {"type": "string"},
                        "dateTime": {"type": "string"},
                        "location": {"type": "string"},
                        "amountLabel": {"type": "string"},
                        "amountValue": {"type": "string"},
                    },
                },
            },
        },
    },
    "required": ["speakerLabel", "callerMessageEn", "callerMessageUr", "needsInteraction", "callCompleted"],
}

OUTCOME_SYSTEM = (
    "Summarize this finished phone call for the deaf user of Suno. Extract the confirmed commitments, "
    "any follow-up the user still needs to do, and a clear status. Use only what the transcript says."
)
OUTCOME_SCHEMA = {
    "type": "object",
    "properties": {
        "badgeText": {"type": "string", "description": "e.g. Goal completed, Follow-up needed, Call ended"},
        "outcomeTitle": {"type": "string"},
        "summary": {"type": "string"},
        "commitments": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "icon": {"type": "string", "description": "Material Symbols name: event_available, payments, local_shipping, check_circle"},
                    "text": {"type": "string"},
                },
                "required": ["icon", "text"],
            },
        },
        "followUpNote": {"type": "string"},
    },
    "required": ["badgeText", "outcomeTitle", "summary", "commitments", "followUpNote"],
}

TRANSLATE_SCHEMA = {
    "type": "object",
    "properties": {"english": {"type": "string"}, "urdu": {"type": "string"}},
    "required": ["english", "urdu"],
}


def _live() -> bool:
    settings = get_settings()
    return settings.gemini_ready and not settings.simulate_calls


def _drop_incomplete_card(turn: dict) -> dict:
    """Shows a card only when it is complete; otherwise the practice call simply carries on."""
    card = turn.get("interactionCard") or {}
    variant = card.get("variant")
    options = [o for o in (card.get("options") or []) if isinstance(o, dict) and str(o.get("label") or "").strip()]
    complete = bool(str(card.get("title") or "").strip()) and (
        (variant == "choice" and len(options) >= 2)
        or (variant == "multi_choice_input" and len(options) >= 1)
        or (variant == "approval" and bool(card.get("approvalDetails")))
        or variant in ("numeric_datetime", "memory_disclosure")
    )
    if not complete:
        turn["needsInteraction"] = False
        turn.pop("interactionCard", None)
    return turn


@router.post("/api/call/turn")
async def practice_turn(body: TurnRequest, uid: str = Depends(current_user)) -> dict:
    _rate_limit(uid)
    if not _live():
        return _scripted_turn(body)
    prompt = json.dumps(
        {
            "contactName": body.contactName or "Caller",
            "contactNumber": body.contactNumber or "",
            "mode": body.mode or "ai",
            "preferredLanguage": body.language or "Urdu + Eng",
            "taskPrompt": body.taskPrompt or "",
            "memoryContext": body.memoryContext,
            "guardrails": body.guardrails,
            "recentTranscript": body.transcript[-8:],
            "latestUserAction": body.userAction or "Call connected. Generate the opening or next realistic turn.",
        },
        ensure_ascii=False,
    )
    try:
        return _drop_incomplete_card(await generate_json(get_settings().text_model, TURN_SYSTEM, prompt, TURN_SCHEMA))
    except Exception as exc:  # noqa: BLE001
        log.exception("practice turn failed")
        raise HTTPException(status_code=502, detail="The practice caller didn't answer. Tap Retry.") from exc


@router.post("/api/call/translate")
async def practice_translate(body: TranslateRequest, uid: str = Depends(current_user)) -> dict:
    _rate_limit(uid)
    if not _live():
        return {"english": body.text, "urdu": body.text}
    prompt = f'Translate between English and Urdu naturally for a spoken phone reply. Input: "{body.text}"'
    try:
        return await generate_json(get_settings().text_model, "You translate short phone replies.", prompt, TRANSLATE_SCHEMA)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail="Couldn't translate that reply.") from exc


@router.post("/api/call/outcome")
async def practice_outcome(body: OutcomeRequest, uid: str = Depends(current_user)) -> dict:
    _rate_limit(uid)
    if not _live():
        decisions = [str(t.get("speaker") or "") for t in body.transcript if str(t.get("speaker") or "").startswith(("Approved", "Chose"))]
        return {
            "badgeText": "Call ended",
            "outcomeTitle": f"Practice call with {body.contactName or 'caller'}",
            "summary": f"Practice call in {'AI' if body.mode == 'ai' else 'assisted'} mode, {body.duration or ''} long.",
            "commitments": [{"icon": "check_circle", "text": d} for d in decisions[:3]],
            "followUpNote": "This was a practice call. Nothing was booked.",
        }
    try:
        return await generate_json(
            get_settings().text_model,
            OUTCOME_SYSTEM,
            json.dumps(body.model_dump(), ensure_ascii=False),
            OUTCOME_SCHEMA,
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail="Couldn't summarise the practice call.") from exc


def _scripted_turn(body: TurnRequest) -> dict:
    """Offline fallback: a believable short exchange, so the screens work without Gemini."""
    lines = [
        ("Ji, assalam-o-alaikum. Kaise madad kar sakta hoon?", "جی، السلام علیکم۔ کیسے مدد کر سکتا ہوں؟", "Hello, how can I help you?"),
        ("Theek hai, main check kar ke batata hoon.", "ٹھیک ہے، میں چیک کر کے بتاتا ہوں۔", "Okay, let me check and tell you."),
        ("Ji, ho gaya. Aur kuch?", "جی، ہو گیا۔ اور کچھ؟", "Done. Anything else?"),
    ]
    turn = min(sum(1 for t in body.transcript if "·" in str(t.get("speaker") or "")) // 2, len(lines) - 1)
    _roman, urdu, english = lines[turn]
    return {
        "speakerLabel": body.contactName or "Caller",
        "callerMessageEn": english,
        "callerMessageUr": urdu,
        "aiSpokenReply": "Ji, shukriya. Main un ko bata deti hoon." if (body.mode or "ai") == "ai" else "",
        "needsInteraction": False,
        "callCompleted": turn == len(lines) - 1,
    }
