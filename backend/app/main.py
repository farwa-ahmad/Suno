"""Suno: an Urdu-speaking phone agent for deaf users.

HTTP API + Twilio webhooks + WebSockets + the web app, in one Cloud Run service.
Every API route is scoped to the signed-in user (see auth.py); calls, profiles and
events of one user are never visible to another.
"""
from __future__ import annotations

import asyncio
import copy
import json
import logging
import math
import re
import secrets
from datetime import datetime
from pathlib import Path
from typing import Any, Literal
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket
from fastapi.responses import JSONResponse, PlainTextResponse, RedirectResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import practice, push, telephony
from .agents import intake, policy
from .auth import CLASSIC_UID, current_user, require_real_call_access
from .bridge import PhoneTransport, WebTransport, finalize_call, run_agent_call, send_text
from .calendar_ics import booking_ics
from .config import get_settings
from .events import (
    DECLINED,
    TERMINAL_STATUSES,
    CallSession,
    add_user_message,
    agent_note,
    answer_question,
    emit,
    persist_new_call,
    registry,
    set_status,
)
from .records import to_record
from .security import check_destination, check_rate_limit, normalize_number, public_base_url, validate_twilio
from .simulator import run_simulated_call
from .store import DEFAULT_PRIVACY, get_store

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("suno")

# FastAPI's built-in OpenTelemetry hooks are off: some Google libraries register a telemetry provider,
# and newer opentelemetry-api versions reject FastAPI 0.165's logger call (every request would fail).
app = FastAPI(title="Suno", telemetry={"tracing": False, "metrics": False, "logs": False})
app.include_router(practice.router)
BACKEND_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BACKEND_DIR / "static"
_background: set[asyncio.Task] = set()

# Seeded demo contacts in the app. Some are real businesses, so they only ever get practice calls.
def _safe_number(raw: str) -> str:
    try:
        return normalize_number(raw)
    except HTTPException:
        return raw


DEMO_NUMBERS = {_safe_number(n) for n in ("+92 21 111 911 911", "+92 321 4458920", "+92 312 8894012", "+92 333 2190441", "118", "+92 300 0000000")}

# Voice personas in Settings -> (Gemini Live voice, grammatical gender of the voice)
# ... and the language the persona starts calls in (a call's own language choice overrides it)
# Voices chosen to match each persona's label (Google's voice catalog descriptions in the comments).
VOICES = {
    "zaid": ("Schedar", "male", "Urdu + Eng"),      # Calm: "Even, balanced, and steady"
    "ayesha": ("Sulafat", "female", "Urdu + Eng"),  # Warm: "Warm, inviting, and comforting"
    "tariq": ("Iapetus", "male", "English"),        # Clear: "Clear, crisp, and articulate"
    "sana": ("Erinome", "female", "English"),       # Clear: "Clear, articulate, and precise"
}

BOOKING_WORDS = re.compile(r"\b(book|booking|appointment|appoint|slot|reserv|consult|check-?up)", re.IGNORECASE)


def _spawn(coro) -> None:
    task = asyncio.create_task(coro)
    _background.add(task)
    task.add_done_callback(_background.discard)


# --- Models -------------------------------------------------------------------


class Privacy(BaseModel):
    """What the assistant may tell the other person (see store.DEFAULT_PRIVACY)."""

    name: bool = DEFAULT_PRIVACY["name"]
    hearing: bool = DEFAULT_PRIVACY["hearing"]
    reason: bool = DEFAULT_PRIVACY["reason"]
    authorized: bool = DEFAULT_PRIVACY["authorized"]
    personal: bool = DEFAULT_PRIVACY["personal"]


class CallRequest(BaseModel):
    mode: Literal["callback", "booking", "task", "assist"]
    to: str = Field(min_length=3, max_length=40)
    transport: Literal["phone", "web"] = "phone"
    simulate: bool = False
    contact_name: str | None = Field(default=None, max_length=80)
    language: str | None = Field(default=None, max_length=20)
    # task (free text) and assisted calls
    task: str | None = Field(default=None, max_length=800)
    # call back
    who: str | None = None
    instructions: str | None = None
    note: str | None = None
    # booking
    business_name: str | None = None
    service: str | None = None
    date: str | None = None
    earliest: str | None = None
    latest: str | None = None
    auto_accept: bool | None = None
    max_price: int | None = Field(default=None, ge=0, le=10_000_000)
    notes: str | None = Field(default=None, max_length=400)
    # what the assistant may say about the user on this call (defaults: the profile)
    privacy: Privacy | None = None
    # per-call personal context, preferences and voice (defaults: the profile)
    context: str | None = Field(default=None, max_length=600)
    preferences: str | None = Field(default=None, max_length=600)
    share_name: bool | None = None
    ask_before_address: bool | None = None
    voice: str | None = Field(default=None, max_length=60)
    pace: str | None = Field(default=None, max_length=30)
    # rehearsal only: which scripted scene to play
    rehearsal: Literal["refuse"] | None = None


class StartCall(BaseModel):
    """What the app's Dialer and Delegate screens send."""

    to: str = Field(min_length=3, max_length=40)
    contact_name: str | None = Field(default=None, max_length=80)
    mode: Literal["ai", "assisted"] = "ai"
    language: str | None = Field(default=None, max_length=20)
    task: str | None = Field(default=None, max_length=800)
    context: list[str] | None = Field(default=None, max_length=12)
    preferences: list[str] | None = Field(default=None, max_length=12)
    share_name: bool | None = None
    approval_above: int | None = Field(default=None, ge=0, le=10_000_000)
    ask_before_address: bool | None = None
    voice: str | None = Field(default=None, max_length=60)
    pace: str | None = Field(default=None, max_length=30)
    simulate: bool = False


class IntakeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class ReplyRequest(BaseModel):
    text: str = Field(min_length=1, max_length=300)


class AnswerRequest(BaseModel):
    question_id: str
    answer: str | None = Field(default=None, max_length=300)
    values: dict[str, str] | None = None  # form cards: field id -> value
    declined: bool = False  # "Don't share"


class TakeoverRequest(BaseModel):
    on: bool


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=60)
    phone: str | None = Field(default=None, max_length=40)
    city: str | None = Field(default=None, max_length=80)
    gender: Literal["female", "male"] | None = None
    auto_accept: bool | None = None
    quick_replies: list[str] | None = None
    standing_instructions: str | None = Field(default=None, max_length=400)
    privacy: Privacy | None = None
    about_me: str | None = Field(default=None, max_length=400)
    # the app's own per-user data
    memory: list[dict[str, Any]] | None = Field(default=None, max_length=40)
    preferences: list[dict[str, Any]] | None = Field(default=None, max_length=40)
    contacts: list[dict[str, Any]] | None = Field(default=None, max_length=200)
    ask_before_address: bool | None = None
    ask_before_cnic: bool | None = None
    settings: dict[str, Any] | None = None
    lang: Literal["en", "ur"] | None = None
    theme: str | None = Field(default=None, max_length=10)
    onboarded: bool | None = None


# --- Helpers --------------------------------------------------------------------


def agent_profile(
    profile: dict,
    *,
    context: str | None = None,
    preferences: str | None = None,
    share_name: bool | None = None,
    ask_before_address: bool | None = None,
    voice: str | None = None,
    pace: str | None = None,
) -> dict:
    """The profile the voice agent sees: the app's memory chips, preferences and settings
    turned into the details it may share, its standing instructions, privacy flags and voice."""
    p = copy.deepcopy(profile)
    memory = [m for m in (profile.get("memory") or []) if isinstance(m, dict)]
    if context is None and memory:
        context = "; ".join(str(m.get("value") or "") for m in memory if m.get("defaultIncluded") and m.get("id") != "mem-name" and m.get("value"))
    if context is not None:
        p["about_me"] = context.strip()[:400]
    if preferences is None and profile.get("preferences"):
        preferences = "; ".join(str(x.get("text") or "") for x in profile["preferences"] if isinstance(x, dict) and x.get("text"))
    settings = profile.get("settings") or {}
    extra = []
    if (profile.get("ask_before_address", True) if ask_before_address is None else ask_before_address):
        extra.append("Never give out the home address without asking first with a disclosure card")
    # Speaking pace was removed from the app; a pace saved earlier is ignored.
    base = preferences if preferences is not None else (profile.get("standing_instructions") or "")
    p["standing_instructions"] = "; ".join(x for x in [base.strip(), *extra] if x)[:600]
    privacy = {**DEFAULT_PRIVACY, **(profile.get("privacy") or {})}
    if memory or context is not None:
        privacy["personal"] = bool((p.get("about_me") or "").strip())
    if share_name is not None:
        privacy["name"] = share_name
    p["privacy"] = privacy
    persona = VOICES.get(((voice or str(settings.get("voicePersona") or "")).split() or [""])[0].lower())
    if persona:
        p["voice"], p["agent_gender"], p["default_language"] = persona
    return p


async def _owned(call_id: str, uid: str) -> tuple[CallSession | None, dict]:
    """The call, if it belongs to this user (404 otherwise, so ids can't be probed)."""
    session = registry.get(call_id)
    if session:
        if session.uid != uid:
            raise HTTPException(status_code=404, detail="Call not found")
        return session, {**session.summary(), "transcript": session.transcript}
    stored = await get_store().get_call(uid, call_id)
    if not stored:
        raise HTTPException(status_code=404, detail="Call not found")
    return None, stored


def _live_owned(call_id: str, uid: str) -> CallSession:
    session = registry.get(call_id)
    if not session or session.uid != uid:
        raise HTTPException(status_code=404, detail="Call not found")
    if session.ended.is_set():
        raise HTTPException(status_code=409, detail="This call has ended.")
    return session


async def _list_calls(uid: str, limit: int = 30) -> list[dict]:
    stored = {c["id"]: c for c in await get_store().list_calls(uid, limit)}
    for session in registry.sessions.values():
        if session.uid == uid:
            stored[session.id] = {**stored.get(session.id, {}), **session.summary(), "transcript": session.transcript}
    return sorted(stored.values(), key=lambda c: c.get("created_at", ""), reverse=True)[:limit]


def _sse(stream) -> StreamingResponse:
    return StreamingResponse(stream, media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# --- Basic --------------------------------------------------------------------


@app.get("/healthz")
async def healthz() -> dict:
    return {"ok": True}


@app.get("/api/config")
async def config() -> dict:
    s = get_settings()
    return {
        "auth": s.auth_mode,
        "firebase": {
            "apiKey": s.firebase_api_key,
            "authDomain": s.firebase_auth_domain,
            "projectId": s.gcp_project,
            "appId": s.firebase_app_id,
        } if s.auth_mode == "firebase" else None,
        "needs_passcode": bool(s.app_passcode),
        "simulate": s.simulate_calls,
        "twilio_ready": s.twilio_ready,
        "gemini_ready": s.gemini_ready,
        "live_model": s.live_model,
        "phone_number": s.twilio_from_number,
        "question_timeout": s.question_timeout_seconds,
        "push_public_key": s.vapid_public_key if s.push_ready else "",
    }


class PushSubscriptionBody(BaseModel):
    endpoint: str = Field(min_length=10, max_length=2000)
    keys: dict[str, str] = Field(default_factory=dict)
    expirationTime: float | None = None


class PushEndpointBody(BaseModel):
    endpoint: str = Field(max_length=2000)


@app.post("/api/push/subscribe")
async def push_subscribe(body: PushSubscriptionBody, request: Request, uid: str = Depends(current_user)) -> dict:
    """Remembers this phone or browser for push notifications (incoming calls, questions, finished calls)."""
    keys = {k: body.keys.get(k, "") for k in ("p256dh", "auth")}
    if not body.endpoint.startswith("https://") or not all(keys.values()):
        raise HTTPException(status_code=400, detail="That isn't a push subscription.")
    await push.subscribe(uid, {"endpoint": body.endpoint, "keys": keys}, request.headers.get("user-agent", ""))
    return {"ok": True}


@app.post("/api/push/test")
async def push_test(uid: str = Depends(current_user)) -> dict:
    """Settings > Test alerts: a real notification to this account's devices (shown even with the app open)."""
    sent = await push.notify(
        uid, "test", "test",
        en=("Suno test alert", "Notifications work: calls will reach you like this."),
        ur=("سُنو کا آزمائشی الرٹ", "اطلاعات کام کر رہی ہیں: کالز اسی طرح آپ تک پہنچیں گی۔"),
        ttl=60,
    )
    return {"sent": sent}


@app.post("/api/push/unsubscribe")
async def push_unsubscribe(body: PushEndpointBody, uid: str = Depends(current_user)) -> dict:
    await push.unsubscribe(uid, body.endpoint)
    return {"ok": True}


@app.get("/api/profile")
async def get_profile(uid: str = Depends(current_user)) -> dict:
    return await get_store().get_profile(uid)


@app.put("/api/profile")
async def update_profile(update: ProfileUpdate, uid: str = Depends(current_user)) -> dict:
    fields = {k: v for k, v in update.model_dump().items() if v is not None}
    if "about_me" in fields:
        fields["about_me"] = fields["about_me"].strip()
    if "quick_replies" in fields:
        fields["quick_replies"] = [r.strip()[:120] for r in fields["quick_replies"] if r.strip()][:8]
    if len(json.dumps(fields, ensure_ascii=False)) > 200_000:
        raise HTTPException(status_code=413, detail="That's too much data to save at once.")
    store = get_store()
    if "phone" in fields:
        new_number = _safe_number(fields["phone"]) if fields["phone"].strip() else ""
        old_number = _safe_number((await store.get_profile(uid)).get("phone") or "")
        if old_number and old_number != new_number:
            await store.clear_phone_owner(old_number, uid)
        if new_number.startswith("+"):
            # Calls forwarded from this number reach this account. Until sign-up verifies the number
            # by SMS, the account that entered it most recently gets its calls.
            await store.set_phone_owner(new_number, uid)
            # One shared Twilio number for now: the first number entered at sign-up owns it.
            await store.claim_line_phone(new_number)
    return await store.save_profile(uid, fields)


@app.post("/api/intake")
async def parse_intake(body: IntakeRequest, uid: str = Depends(current_user)) -> dict:
    return await intake.parse_request(body.text)


@app.get("/api/usage")
async def usage(uid: str = Depends(current_user)) -> dict:
    tz = ZoneInfo(get_settings().timezone)
    now = datetime.now(tz)
    seconds = 0
    for call in await _list_calls(uid, 200):
        try:
            created = datetime.fromisoformat(call.get("created_at", "")).astimezone(tz)
        except ValueError:
            continue
        if (created.year, created.month) == (now.year, now.month):
            seconds += int(call.get("duration_s") or 0)
    return {"minutes_this_month": math.ceil(seconds / 60)}


@app.delete("/api/data")
async def delete_all_data(uid: str = Depends(current_user)) -> dict:
    """Deletes everything stored for this user: calls, transcripts, profile, memory, contacts."""
    mine = [s for s in registry.sessions.values() if s.uid == uid]
    if any(not s.ended.is_set() for s in mine):
        raise HTTPException(status_code=409, detail="End your live call first.")
    await asyncio.gather(*(t for s in mine for t in list(s.persist_tasks)), return_exceptions=True)
    await get_store().delete_user(uid)
    for session in mine:
        registry.sessions.pop(session.id, None)
    return {"ok": True}


# --- Phone line ownership ------------------------------------------------------


@app.get("/api/line")
async def line_info(uid: str = Depends(current_user)) -> dict:
    """The Twilio number to forward your SIM to, and whether calls forwarded from your number reach you."""
    store = get_store()
    phone = _safe_number((await store.get_profile(uid)).get("phone") or "")
    owner = await store.get_phone_owner(phone) if phone.startswith("+") else None
    line_phone = get_settings().line_owner_phone or await store.get_line_phone() or ""
    return {
        "forward_to": get_settings().twilio_from_number,
        "your_number": phone,
        "receives_calls": owner == uid,
        "owns_shared_line": bool(line_phone) and _safe_number(line_phone) == phone and owner == uid,
    }


# --- Calls --------------------------------------------------------------------


async def _create(body: CallRequest, request: Request, uid: str) -> dict:
    settings = get_settings()
    simulate = body.simulate or settings.simulate_calls
    to = normalize_number(body.to)
    if not simulate:
        if to in DEMO_NUMBERS:
            raise HTTPException(status_code=400, detail="That's a demo contact, so it can only get practice calls.")
        require_real_call_access(request, uid)
        if body.transport == "phone":
            check_destination(to)
            if not settings.twilio_ready:
                raise HTTPException(status_code=400, detail="Twilio isn't configured yet. Use the browser test line or rehearsal mode.")
        check_rate_limit()
    if body.mode == "booking" and not body.date:
        raise HTTPException(status_code=400, detail="Booking needs a date.")
    if body.mode == "task" and not (body.task or "").strip():
        raise HTTPException(status_code=400, detail="Tell the assistant what the call is for.")

    stored = await get_store().get_profile(uid)
    profile = agent_profile(
        stored, context=body.context, preferences=body.preferences, share_name=body.share_name,
        ask_before_address=body.ask_before_address, voice=body.voice, pace=body.pace,
    )
    data = body.model_dump(exclude={"simulate", "transport", "context", "preferences", "share_name", "ask_before_address", "voice", "pace"})
    if not simulate:
        data.pop("rehearsal", None)
    data["to"] = to
    data["privacy"] = body.privacy.model_dump() if body.privacy else profile["privacy"]
    if body.mode == "booking":
        data["auto_accept"] = stored.get("auto_accept", True) if body.auto_accept is None else body.auto_accept

    session = registry.create(body.mode, data, profile, simulated=simulate, uid=uid)
    session.transport = "web" if body.transport == "web" and not simulate else "phone"
    await persist_new_call(session)
    if body.mode == "booking":
        budget = f"; budget up to {policy.fmt_rs(body.max_price)}" if body.max_price else ""
        await agent_note(
            session, "Intake",
            f"Request: {body.service or 'appointment'} on {policy.fmt_date(body.date)}, {policy.describe_window(data)}{budget}; "
            f"{'books automatically when it fits' if data['auto_accept'] else 'asks you before booking'}.",
        )
    elif body.mode == "task":
        await agent_note(session, "Intake", f"Task: {body.task.strip()[:160]}")
    elif body.mode == "assist":
        await agent_note(session, "Intake", "Assisted call: you lead, the assistant only says what you type.")

    if simulate:
        _spawn(run_simulated_call(session))
    elif session.transport == "web":
        await set_status(session, "ringing", "Waiting for someone to answer on the browser test line.")
        await registry.broadcast({"type": "web_line_ring", "call_id": session.id, "mode": session.mode}, uid)
    else:
        await set_status(session, "dialing")
        try:
            session.twilio_call_sid = await telephony.place_call(session, public_base_url(request))
        except Exception as exc:  # noqa: BLE001
            log.exception("Twilio call failed")
            await set_status(session, "failed", str(exc))
            _spawn(finalize_call(session))
            raise HTTPException(status_code=502, detail=f"Couldn't place the call: {exc}") from exc
    return {"id": session.id, "mode": session.mode, "token": session.token if session.transport == "web" else None}


@app.post("/api/calls")
async def create_call(body: CallRequest, request: Request, uid: str = Depends(current_user)) -> dict:
    return await _create(body, request, uid)


@app.post("/api/calls/start")
async def start_call(body: StartCall, request: Request, uid: str = Depends(current_user)) -> dict:
    """The app's calls: assisted relay, or the AI agent (a booking if the task is one, otherwise a task)."""
    task = (body.task or "").strip()
    name = (body.contact_name or "").strip() or None
    common: dict[str, Any] = {
        "to": body.to,
        "contact_name": name,
        "language": body.language,
        "simulate": body.simulate,
        "context": "; ".join(c.strip() for c in body.context if c and c.strip())[:600] if body.context is not None else None,
        "preferences": "; ".join(p.strip() for p in body.preferences if p and p.strip())[:600] if body.preferences is not None else None,
        "share_name": body.share_name,
        "ask_before_address": body.ask_before_address,
        "voice": body.voice,
        "pace": body.pace,
    }
    if body.mode == "assisted":
        return await _create(CallRequest(mode="assist", task=task or None, **common), request, uid)
    if task and BOOKING_WORDS.search(task):
        parsed = await intake.parse_request(task[:500])
        budget = parsed.get("max_price") or body.approval_above
        return await _create(
            CallRequest(
                mode="booking", business_name=name, service=parsed.get("service"), date=parsed.get("date"),
                earliest=parsed.get("earliest"), latest=parsed.get("latest"), max_price=budget,
                auto_accept=False, notes=task[:400], **common,  # the user confirms every booking with a card
            ),
            request, uid,
        )
    profile_name = (await get_store().get_profile(uid)).get("name") or "the user"
    return await _create(CallRequest(mode="task", task=task or f"Talk to {name or 'them'} for {profile_name} and pass on what they say.", **common), request, uid)


@app.get("/api/calls")
async def list_calls(uid: str = Depends(current_user)) -> list[dict]:
    return await _list_calls(uid)


@app.get("/api/records")
async def list_records(uid: str = Depends(current_user)) -> list[dict]:
    """Calls shaped like the app's CallRecord (history screen)."""
    return [to_record(call) for call in await _list_calls(uid)]


@app.get("/api/calls/{call_id}")
async def get_call(call_id: str, uid: str = Depends(current_user)) -> dict:
    session, summary = await _owned(call_id, uid)
    events = session.events if session else await get_store().list_events(uid, call_id)
    return {**summary, "events": events}


@app.get("/api/calls/{call_id}/record")
async def get_record(call_id: str, uid: str = Depends(current_user)) -> dict:
    session, summary = await _owned(call_id, uid)
    events = session.events if session else await get_store().list_events(uid, call_id)
    return to_record(summary, events)


@app.get("/api/calls/{call_id}/events")
async def call_events(call_id: str, request: Request, uid: str = Depends(current_user)) -> StreamingResponse:
    session, _ = await _owned(call_id, uid)

    async def stream():
        queue: asyncio.Queue = asyncio.Queue()
        history = list(session.events) if session else await get_store().list_events(uid, call_id)
        if session:
            session.subscribers.add(queue)
        try:
            for event in history:
                yield f"id: {event['id']}\ndata: {json.dumps(event)}\n\n"
            if not session:
                yield 'data: {"type": "closed"}\n\n'
                return
            while True:
                if await request.is_disconnected():
                    break
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=15)
                    yield f"id: {event['id']}\ndata: {json.dumps(event)}\n\n"
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            if session:
                session.subscribers.discard(queue)

    return _sse(stream())


@app.get("/api/events")
async def global_events(request: Request, uid: str = Depends(current_user)) -> StreamingResponse:
    """This user's app-wide events: incoming calls ringing, status changes, browser-line rings."""

    async def stream():
        queue = registry.subscribe(uid)
        try:
            yield 'data: {"type": "hello"}\n\n'
            for session in registry.sessions.values():  # a call that started before the app opened
                if session.uid == uid and session.mode == "incoming" and not session.ended.is_set():
                    yield f"data: {json.dumps(_incoming_event(session))}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=15)
                    yield f"data: {json.dumps(event)}\n\n"
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            registry.unsubscribe(uid, queue)

    return _sse(stream())


@app.post("/api/calls/{call_id}/reply")
async def reply(call_id: str, body: ReplyRequest, uid: str = Depends(current_user)) -> dict:
    session = _live_owned(call_id, uid)
    text = body.text.strip()
    await add_user_message(session, text)
    session.user_replies.put_nowait(text)
    return {"ok": True}


@app.post("/api/calls/{call_id}/answer")
async def answer(call_id: str, body: AnswerRequest, uid: str = Depends(current_user)) -> dict:
    session = _live_owned(call_id, uid)
    text = (body.answer or "").strip()
    if body.values:
        card = session.question_cards.get(body.question_id) or {}
        labels = {f["id"]: f["label"] for f in card.get("fields", [])}
        parts = [f"{labels.get(k, k)}: {str(v).strip()[:120]}" for k, v in body.values.items() if str(v).strip()]
        text = "; ".join(parts + ([text] if text else []))
    if not body.declined and not text:
        raise HTTPException(status_code=400, detail="Type an answer, or choose not to share it.")
    answer_type = session.question_types.get(body.question_id)
    if not answer_question(session, body.question_id, DECLINED if body.declined else text):
        raise HTTPException(status_code=409, detail="That question already closed.")
    if answer_type == "text" and not body.declined:
        await add_user_message(session, text)  # shows in the chat and in the transcript the verifier reads
    return {"ok": True}


@app.post("/api/calls/{call_id}/takeover")
async def takeover(call_id: str, body: TakeoverRequest, uid: str = Depends(current_user)) -> dict:
    """The user takes over an AI call (assisted relay: the AI only says what they type), or hands it back."""
    session = _live_owned(call_id, uid)
    if session.mode == "assist":
        return {"ok": True, "on": True}
    if session.taken_over == body.on:
        return {"ok": True, "on": body.on}
    session.taken_over = body.on
    name = session.profile.get("name") or "The user"
    await emit(session, "takeover", on=body.on)
    await agent_note(session, "App", f"{name} {'took over the call' if body.on else 'handed the call back to the assistant'}.")
    if session.live is not None:
        note = f"[APP] {name} took over the call." if body.on else f"[APP] {name} handed the call back to you."
        try:
            await send_text(session.live, note)
        except Exception:  # noqa: BLE001
            log.warning("couldn't tell the agent about the takeover", exc_info=True)
    return {"ok": True, "on": body.on}


@app.post("/api/calls/{call_id}/hangup")
async def hangup(call_id: str, uid: str = Depends(current_user)) -> dict:
    session = _live_owned(call_id, uid)
    if session.pickup is not None and not session.pickup.done():
        session.pickup.set_result("decline")  # still ringing: the caller hears busy, nothing is answered
        return {"ok": True}
    session.stop_requested.set()
    await agent_note(session, "App", "User pressed hang up.")
    if session.live is None and not session.simulated:
        # Not connected yet (dialing/ringing): cancel the phone call or the browser-line ring.
        await telephony.hangup(session.twilio_call_sid)
        await set_status(session, "canceled")
        _spawn(finalize_call(session))
    return {"ok": True}


@app.delete("/api/calls/{call_id}")
async def delete_call(call_id: str, uid: str = Depends(current_user)) -> dict:
    """Deletes the call's details and transcript. Audio is never stored, so there's nothing else to remove."""
    session, _ = await _owned(call_id, uid)
    if session and not session.ended.is_set():
        raise HTTPException(status_code=409, detail="End the call before deleting it.")
    if session:  # let the last transcript writes land so none are left behind
        await asyncio.gather(*list(session.persist_tasks), return_exceptions=True)
    try:
        await get_store().delete_call(uid, call_id)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail="Couldn't delete the call. Try again.") from exc
    registry.sessions.pop(call_id, None)
    return {"ok": True}


@app.get("/api/calls/{call_id}/calendar.ics")
async def calendar(call_id: str, uid: str = Depends(current_user)) -> Response:
    _, summary = await _owned(call_id, uid)
    verification = summary.get("verification") or {}
    booking = (summary.get("outcome") or {}).get("booking") or {}
    date_iso = verification.get("booking_date") or booking.get("date")
    time_hm = verification.get("booking_time") or booking.get("time")
    if not (date_iso and time_hm and policy.parse_time(time_hm)):
        raise HTTPException(status_code=404, detail="No confirmed booking on this call.")
    request = summary.get("request") or {}
    title = f"{request.get('service') or 'Appointment'} at {request.get('business_name') or 'booking'}"
    ics = booking_ics(call_id, title, date_iso, policy.parse_time(time_hm).strftime("%H:%M"), get_settings().timezone, details="Booked by Suno")
    return Response(ics, media_type="text/calendar", headers={"Content-Disposition": f'attachment; filename="booking-{call_id}.ics"'})


# --- Incoming calls -------------------------------------------------------------


def _incoming_event(session: CallSession) -> dict:
    request = session.request
    return {
        "type": "call_started",
        "call_id": session.id,
        "mode": "incoming",
        "from": request.get("from"),
        "contact_name": request.get("contact_name"),
        "simulated": session.simulated,
    }


async def _start_incoming(uid: str, caller_number: str, simulated: bool = False, **extra: Any) -> CallSession:
    stored = await get_store().get_profile(uid)
    number = _safe_number(caller_number)
    known = next((c for c in stored.get("contacts") or [] if isinstance(c, dict) and _safe_number(str(c.get("phone") or "")) == number), None)
    request = {"from": caller_number, "contact_name": (known or {}).get("name"), **extra}
    session = registry.create("incoming", request, agent_profile(stored), simulated=simulated, uid=uid)
    await persist_new_call(session)
    return session


@app.post("/api/web-line/incoming")
async def web_line_incoming(uid: str = Depends(current_user)) -> dict:
    """The browser test line calls the deaf user's number (incoming-call flow)."""
    check_rate_limit()
    session = await _start_incoming(uid, "browser test line")
    session.transport = "web"
    await set_status(session, "ringing")
    await registry.broadcast(_incoming_event(session), uid)
    push.incoming_call(uid, session.id, session.request)
    return {"id": session.id, "token": session.token}


@app.post("/api/web-line/answer/{call_id}")
async def web_line_answer(call_id: str, uid: str = Depends(current_user)) -> dict:
    session = _live_owned(call_id, uid)
    if session.transport != "web":
        raise HTTPException(status_code=400, detail="Not a browser-line call.")
    return {"id": session.id, "token": session.token}


@app.post("/api/simulate/incoming")
async def simulate_incoming(uid: str = Depends(current_user)) -> dict:
    """Rehearsal: a scripted 'rider at the gate' incoming call."""
    session = await _start_incoming(uid, "+92 300 0000000", simulated=True)
    await registry.broadcast(_incoming_event(session), uid)
    _spawn(run_simulated_call(session))
    return {"id": session.id}


@app.websocket("/web/media/{call_id}")
async def web_media(ws: WebSocket, call_id: str) -> None:
    session = registry.get(call_id)
    token = ws.query_params.get("token", "")
    if not session or session.transport != "web" or not secrets.compare_digest(token, session.token) or session.live or session.finalized:
        await ws.close(code=4403)
        return
    await ws.accept()
    await run_agent_call(session, WebTransport(ws))


# --- Twilio -------------------------------------------------------------------


async def _owner_of_forwarded_call(forwarded_from: str) -> str:
    """Which account a call forwarded to the Twilio number belongs to: the one that signed up with the
    number that forwarded it. Twilio only knows that number when the caller's network passes it on, so the
    fallback is the line's owner: the first number anyone entered at sign-up (or LINE_OWNER_PHONE, if set)."""
    store, settings = get_store(), get_settings()
    for number in (forwarded_from, settings.line_owner_phone or await store.get_line_phone()):
        number = _safe_number(number) if number else ""
        owner = await store.get_phone_owner(number) if number.startswith("+") else None
        if owner:
            return owner
    return settings.line_owner_uid or CLASSIC_UID


@app.post("/twilio/incoming")
async def twilio_incoming(request: Request) -> Response:
    """The Twilio number's 'A call comes in' webhook (calls forwarded from the user's SIM land here).
    Only the account that signed up with the forwarding number is notified."""
    form = await validate_twilio(request)
    uid = await _owner_of_forwarded_call(form.get("ForwardedFrom") or "")
    caller_number = form.get("From") or "unknown"  # the original caller, if the network passes it on
    session = await _start_incoming(uid, caller_number, forwarded_from=form.get("ForwardedFrom"))
    session.twilio_call_sid = form.get("CallSid")
    await set_status(session, "ringing")
    await registry.broadcast(_incoming_event(session), uid)
    push.incoming_call(uid, session.id, session.request)  # reaches a locked phone or a closed app
    twiml = await _ring_then_answer(session, public_base_url(request))
    return Response(content=twiml, media_type="application/xml")


async def _ring_then_answer(session: CallSession, base_url: str) -> str:
    """The caller hears a normal ring while the user's phone flashes and buzzes, and the user chooses:
    Suno answers with the user leading ("assisted"), Suno's AI leads ("ai"), or Decline (busy).
    Twilio allows a call webhook 15 seconds at most, so the ring lasts ring_seconds (11 by default).
    If the user doesn't choose: UNANSWERED_CALLS decides (take a message, missed call, or the AI)."""
    settings = get_settings()
    choice = "ai"  # no ring window (tests, or RING_SECONDS=0): the AI answers at once
    if settings.ring_seconds > 0:
        session.pickup = asyncio.get_running_loop().create_future()
        try:
            choice = await asyncio.wait_for(asyncio.shield(session.pickup), settings.ring_seconds)
        except asyncio.TimeoutError:
            choice = {"missed": "missed", "ai": "ai"}.get(settings.unanswered_calls, "message")
        finally:
            session.pickup = None
    who = str(session.request.get("contact_name") or session.request.get("from") or "the caller")
    if choice in ("decline", "missed"):
        session.outcome = {
            "outcome": "declined" if choice == "decline" else "missed",
            "summary_en": "You declined the call." if choice == "decline" else f"Missed call from {who}.",
            "summary_ur": "آپ نے کال رد کر دی۔" if choice == "decline" else f"{who} کی کال کا جواب نہیں دیا گیا۔",
            "booking": None,
        }
        await emit(session, "outcome", **session.outcome)
        await set_status(session, "canceled" if choice == "decline" else "no-answer")
        _spawn(finalize_call(session))
        return telephony.reject_twiml()
    if choice == "assisted":
        session.taken_over = True  # the user leads from the first word; Suno only says what they type
        await emit(session, "takeover", on=True)
    elif choice == "message":
        session.request["unanswered"] = True
        await agent_note(session, "Caller", "Nobody picked up in time: Suno is taking a message.")
    return telephony.stream_twiml(base_url, session)


class PickupRequest(BaseModel):
    mode: str = Field(pattern="^(ai|assisted)$")


@app.post("/api/calls/{call_id}/pickup")
async def pickup(call_id: str, body: PickupRequest, uid: str = Depends(current_user)) -> dict:
    """The user answered a ringing call: "assisted" (they lead, Suno speaks their words) or "ai" (Suno leads)."""
    session = _live_owned(call_id, uid)
    if session.pickup is not None and not session.pickup.done():
        session.pickup.set_result(body.mode)
        return {"ok": True, "answered": True}
    if session.mode != "incoming" or session.outcome:
        return {"ok": True, "answered": False}  # the ring had already ended
    # Picked up late: the ring window had ended and Suno answered. The user joins the call now
    # instead of being ignored: they lead ("assisted"), or Suno stops only taking a message and
    # asks them with cards ("ai").
    name = session.profile.get("name") or "The user"
    if body.mode == "assisted":
        if not session.taken_over:
            session.taken_over = True
            await emit(session, "takeover", on=True)
            await agent_note(session, "App", f"{name} picked up late and took over the call.")
            await _tell_agent(session, f"[APP] {name} took over the call.")
    elif session.request.get("unanswered"):
        session.request["unanswered"] = False
        await agent_note(session, "App", f"{name} picked up late: Suno now handles the call and asks {name} before deciding.")
        await _tell_agent(
            session,
            f"[APP] {name} is now following this call in the app. Stop only taking a message: handle what they want, "
            f"and before deciding or agreeing to anything, ask {name} with ask_user.",
        )
    return {"ok": True, "answered": True, "late": True}


async def _tell_agent(session: CallSession, note: str) -> None:
    """A line for the live voice agent (nothing to do if it hasn't connected yet: its prompt reads the request)."""
    if session.live is None:
        return
    try:
        await send_text(session.live, note)
    except Exception:  # noqa: BLE001
        log.warning("couldn't pass a note to the agent", exc_info=True)


@app.post("/twilio/status")
async def twilio_status(request: Request) -> PlainTextResponse:
    form = await validate_twilio(request)
    session = registry.get(request.query_params.get("call_id")) or registry.by_twilio_sid(form.get("CallSid"))
    if session:
        status = telephony.STATUS_MAP.get(form.get("CallStatus", ""), form.get("CallStatus", ""))
        if status in {"dialing", "ringing"} and session.live is None:
            await set_status(session, status)
        elif status in TERMINAL_STATUSES and session.live is None and not session.finalized:
            await set_status(session, status)
            _spawn(finalize_call(session))
    return PlainTextResponse("ok")


@app.websocket("/twilio/media")
async def twilio_media(ws: WebSocket) -> None:
    await ws.accept()
    session: CallSession | None = None
    try:
        while session is None:
            message = json.loads(await ws.receive_text())
            if message.get("event") != "start":
                continue
            start = message["start"]
            params = start.get("customParameters") or {}
            candidate = registry.get(params.get("call_id"))
            if not candidate or not secrets.compare_digest(params.get("token", ""), candidate.token):
                log.warning("media stream with unknown call or bad token")
                await ws.close(code=4403)
                return
            session = candidate
            session.stream_sid = start.get("streamSid") or message.get("streamSid")
            session.twilio_call_sid = session.twilio_call_sid or start.get("callSid")
    except Exception:  # noqa: BLE001
        log.exception("media stream closed before start")
        return
    await run_agent_call(session, PhoneTransport(ws, session))


# --- Web app --------------------------------------------------------------------


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)


@app.get("/line.html")
async def old_test_line() -> RedirectResponse:
    return RedirectResponse("/classic/line.html")


# The older plain-JS app (and its browser test line) lives at /classic. The React app is at /.
app.mount("/classic", StaticFiles(directory=STATIC_DIR, html=True), name="classic")
WEB_DIR = Path(get_settings().web_dir) if get_settings().web_dir else BACKEND_DIR.parent / "dist"
app.mount("/", StaticFiles(directory=WEB_DIR if (WEB_DIR / "index.html").exists() else STATIC_DIR, html=True), name="web")
