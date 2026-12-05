"""Live call sessions and the event stream the web app listens to.

Every call has a CallSession in memory (Cloud Run runs a single instance for the
demo, so the phone audio WebSocket and the browser's event stream meet here).
Events are pushed to browser subscribers immediately and persisted to the store.
"""
from __future__ import annotations

import asyncio
import logging
import secrets
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from .script import to_urdu_script
from .store import get_store

log = logging.getLogger("suno.events")

TERMINAL_STATUSES = {"ended", "failed", "busy", "no-answer", "canceled"}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@dataclass
class CallSession:
    id: str
    mode: str  # "incoming" | "callback" | "booking" | "task" | "assist"
    request: dict
    profile: dict
    uid: str = "classic"  # the Firebase user this call belongs to
    simulated: bool = False
    status: str = "created"
    token: str = field(default_factory=lambda: secrets.token_urlsafe(16))
    created_at: str = field(default_factory=now_iso)
    started_monotonic: float = field(default_factory=time.monotonic)
    twilio_call_sid: str | None = None
    pickup: asyncio.Future | None = None  # a ringing incoming call: resolved with the user's choice
    stream_sid: str | None = None
    live: Any = None  # Gemini Live session while the call is connected
    events: list[dict] = field(default_factory=list)
    subscribers: set[asyncio.Queue] = field(default_factory=set)
    seq: int = 0
    pending: dict[str, asyncio.Future] = field(default_factory=dict)
    persist_tasks: set = field(default_factory=set)  # in-flight event writes
    question_types: dict[str, str] = field(default_factory=dict)  # question_id -> "choice" | "text"
    question_cards: dict[str, dict] = field(default_factory=dict)  # question_id -> the card the agent designed
    approved_slots: list[dict] = field(default_factory=list)  # slots the user approved on an approval card
    transcript: list[dict] = field(default_factory=list)
    open_turns: dict[str, dict] = field(default_factory=dict)  # role -> {"turn_id", "text"}
    outcome: dict | None = None
    verification: dict | None = None
    transport: str = "phone"  # "phone" (Twilio) or "web" (browser test line)
    user_replies: asyncio.Queue = field(default_factory=asyncio.Queue)  # typed/tapped by the deaf user
    finish_requested: asyncio.Event = field(default_factory=asyncio.Event)  # agent called finish_call
    stop_requested: asyncio.Event = field(default_factory=asyncio.Event)  # user pressed hang up
    ended: asyncio.Event = field(default_factory=asyncio.Event)
    finalized: bool = False
    taken_over: bool = False  # the user is leading the call; the agent only speaks their typed lines
    connected_monotonic: float | None = None
    duration_s: int = 0

    def summary(self) -> dict:
        return {
            "id": self.id,
            "mode": self.mode,
            "status": self.status,
            "simulated": self.simulated,
            "transport": self.transport,
            "created_at": self.created_at,
            "request": self.request,
            "outcome": self.outcome,
            "verification": self.verification,
            "duration_s": self.duration_s,
            "taken_over": self.taken_over,
        }


class Registry:
    def __init__(self) -> None:
        self.sessions: dict[str, CallSession] = {}
        self.global_subscribers: dict[str, set[asyncio.Queue]] = {}  # uid -> app-wide streams

    def create(self, mode: str, request: dict, profile: dict, simulated: bool = False, uid: str = "classic") -> CallSession:
        call_id = uuid.uuid4().hex[:12]
        session = CallSession(id=call_id, mode=mode, request=request, profile=profile, uid=uid, simulated=simulated)
        self.sessions[call_id] = session
        return session

    def get(self, call_id: str | None) -> CallSession | None:
        if not call_id:
            return None
        return self.sessions.get(call_id)

    def by_twilio_sid(self, call_sid: str | None) -> CallSession | None:
        if not call_sid:
            return None
        return next((s for s in self.sessions.values() if s.twilio_call_sid == call_sid), None)

    def subscribe(self, uid: str) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue()
        self.global_subscribers.setdefault(uid, set()).add(queue)
        return queue

    def unsubscribe(self, uid: str, queue: asyncio.Queue) -> None:
        self.global_subscribers.get(uid, set()).discard(queue)

    async def broadcast(self, event: dict, uid: str) -> None:
        """App-wide events go only to the user the call belongs to."""
        for queue in list(self.global_subscribers.get(uid, ())):
            queue.put_nowait(event)


registry = Registry()


async def persist_new_call(session: CallSession) -> None:
    await get_store().create_call(session.uid, session.summary())


async def emit(session: CallSession, event_type: str, /, persist: bool = True, **payload: Any) -> dict:
    session.seq += 1
    event = {"id": f"{session.id}-{session.seq}", "seq": session.seq, "type": event_type, "ts": now_iso(), **payload}
    session.events.append(event)
    for queue in list(session.subscribers):
        queue.put_nowait(event)
    if persist:
        task = asyncio.create_task(_persist_event(session, event))
        session.persist_tasks.add(task)
        task.add_done_callback(session.persist_tasks.discard)
    return event


async def _persist_event(session: CallSession, event: dict) -> None:
    try:
        await get_store().add_event(session.uid, session.id, event)
    except Exception:  # noqa: BLE001
        log.exception("persist event failed")


async def set_status(session: CallSession, status: str, detail: str = "") -> None:
    if session.status == status:
        return
    session.status = status
    if status == "connected" and session.connected_monotonic is None:
        session.connected_monotonic = time.monotonic()
    await emit(session, "status", status=status, detail=detail)
    await get_store().update_call(session.uid, session.id, {"status": status})
    await registry.broadcast({"type": "call_status", "call_id": session.id, "status": status, "mode": session.mode}, session.uid)


async def agent_note(session: CallSession, agent: str, text: str, **extra: Any) -> None:
    """A line for the 'how the agents decided' timeline in the app."""
    await emit(session, "agent", agent=agent, text=text, **extra)


# --- Transcript handling -----------------------------------------------------
# Speech-to-text arrives in fragments. We keep one open turn per speaker and
# close it when the other side starts talking or the turn completes.


async def add_transcript(session: CallSession, role: str, fragment: str) -> None:
    if not fragment:
        return
    other = "agent" if role == "caller" else "caller"
    if other in session.open_turns:
        await close_turn(session, other)
    turn = session.open_turns.get(role)
    if turn is None:
        turn = {"turn_id": f"{role}-{session.seq + 1}", "text": ""}
        session.open_turns[role] = turn
    turn["text"] += fragment
    text = to_urdu_script(turn["text"].strip())  # the recogniser often writes Urdu in Hindi letters
    await emit(session, "transcript", persist=False, role=role, turn_id=turn["turn_id"], text=text, final=False)


async def close_turn(session: CallSession, role: str) -> None:
    turn = session.open_turns.pop(role, None)
    if not turn or not turn["text"].strip():
        return
    raw = turn["text"].strip()
    text = to_urdu_script(raw)  # Urdu stays Urdu: never shown or stored in Hindi script
    session.transcript.append({"role": role, "text": text})
    await emit(session, "transcript", role=role, turn_id=turn["turn_id"], text=text, final=True)
    if not session.simulated:
        from .agents import captions  # late import: captions uses Gemini, events stays dependency-free

        captions.schedule(session, role, turn["turn_id"], raw)


async def close_all_turns(session: CallSession) -> None:
    for role in list(session.open_turns):
        await close_turn(session, role)


async def add_user_message(session: CallSession, text: str) -> None:
    """What the deaf user typed or tapped (the agent then says it on the call)."""
    session.transcript.append({"role": "user", "text": text})
    await emit(session, "transcript", role="user", turn_id=f"user-{session.seq + 1}", text=text, final=True)


# --- Questions for the user (approval cards and typed answers) ---------------------

DECLINED = "__declined__"  # the user tapped "Don't share"


async def ask_user(
    session: CallSession,
    question: str,
    options: list[str],
    timeout: float,
    kind: str = "question",
    answer_type: str = "choice",
    **extra: Any,
) -> dict:
    """Shows the user a question and waits for a tap or a typed answer.

    Returns {"answered_by": "user"|"timeout", "answer": str|None, "declined": bool}.
    """
    question_id = uuid.uuid4().hex[:8]
    loop = asyncio.get_running_loop()
    future: asyncio.Future = loop.create_future()
    session.pending[question_id] = future
    session.question_types[question_id] = answer_type
    if isinstance(extra.get("card"), dict):
        session.question_cards[question_id] = extra["card"]
    await emit(
        session, "question", question_id=question_id, question=question, options=options,
        timeout=round(timeout), kind=kind, answer_type=answer_type, **extra,
    )
    if not session.simulated:
        from . import push  # late import: push talks to the network, events stays dependency-free

        push.question(session.uid, session.id, question, str(extra.get("question_ur") or ""))
    try:
        answer = await asyncio.wait_for(future, timeout=timeout)
        if answer == DECLINED:
            result = {"answered_by": "user", "answer": None, "declined": True}
        else:
            result = {"answered_by": "user", "answer": answer, "declined": False}
    except asyncio.TimeoutError:
        result = {"answered_by": "timeout", "answer": None, "declined": False}
    finally:
        session.pending.pop(question_id, None)
        session.question_types.pop(question_id, None)
        session.question_cards.pop(question_id, None)
    await emit(session, "question_resolved", question_id=question_id, **result)
    return result


def answer_question(session: CallSession, question_id: str, answer: str) -> bool:
    future = session.pending.get(question_id)
    if future is None or future.done():
        return False
    future.set_result(answer)
    return True
