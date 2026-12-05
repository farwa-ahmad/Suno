"""Connects one call's audio to a Gemini Live session and runs the conversation.

Two transports carry the other person's voice:
  PhoneTransport - a real phone call via Twilio Media Streams (mu-law 8 kHz JSON frames)
  WebTransport   - the browser test line (raw PCM16 16 kHz in, PCM16 24 kHz out)

Everything else (transcripts, tools, approvals, hang-up, verification) is shared.
"""
from __future__ import annotations

import asyncio
import base64
import json
import logging
import time
from contextlib import AsyncExitStack
from typing import AsyncIterator, Protocol

from fastapi import WebSocket, WebSocketDisconnect
from google.genai import types

from . import push, telephony
from .agents import caller, verifier
from .agents.genai_client import get_live_client
from .audio import GEMINI_IN_RATE, GeminiToPhone, PhoneToGemini, chunk, rate_from_mime
from .config import get_settings
from .events import (
    TERMINAL_STATUSES,
    CallSession,
    add_transcript,
    agent_note,
    close_all_turns,
    close_turn,
    emit,
    now_iso,
    set_status,
)
from .store import get_store

log = logging.getLogger("suno.bridge")

INPUT_CHUNK_BYTES = GEMINI_IN_RATE * 2 // 10  # 100 ms of 16 kHz PCM16


class Transport(Protocol):
    playback_until: float

    async def send_audio(self, pcm: bytes, rate: int) -> None: ...
    async def clear(self) -> None: ...
    def incoming_audio(self) -> AsyncIterator[bytes]: ...
    async def hangup(self) -> None: ...


class PhoneTransport:
    def __init__(self, ws: WebSocket, session: CallSession) -> None:
        self.ws, self.session = ws, session
        self.to_phone, self.from_phone = GeminiToPhone(), PhoneToGemini()
        self.playback_until = 0.0

    async def send_audio(self, pcm: bytes, rate: int) -> None:
        mulaw = self.to_phone.convert(pcm, rate)
        _extend_playback(self, len(mulaw) / 8000)
        for piece in chunk(mulaw, 1600):  # 200 ms per message
            payload = base64.b64encode(piece).decode()
            await self.ws.send_text(json.dumps({"event": "media", "streamSid": self.session.stream_sid, "media": {"payload": payload}}))

    async def clear(self) -> None:
        self.to_phone.reset()
        self.playback_until = 0.0
        await self.ws.send_text(json.dumps({"event": "clear", "streamSid": self.session.stream_sid}))

    async def incoming_audio(self) -> AsyncIterator[bytes]:
        buffer = b""
        while True:
            try:
                message = json.loads(await self.ws.receive_text())
            except WebSocketDisconnect:
                break
            event = message.get("event")
            if event == "media":
                buffer += self.from_phone.convert(base64.b64decode(message["media"]["payload"]))
                if len(buffer) >= INPUT_CHUNK_BYTES:
                    yield buffer
                    buffer = b""
            elif event == "stop":
                break
        if buffer:
            yield buffer

    async def hangup(self) -> None:
        await telephony.hangup(self.session.twilio_call_sid)
        try:
            await self.ws.close()
        except Exception:  # noqa: BLE001  (Twilio already closed the stream)
            pass


class WebTransport:
    def __init__(self, ws: WebSocket) -> None:
        self.ws = ws
        self.playback_until = 0.0

    async def send_audio(self, pcm: bytes, rate: int) -> None:
        _extend_playback(self, len(pcm) / 2 / rate)
        await self.ws.send_bytes(pcm)

    async def clear(self) -> None:
        self.playback_until = 0.0
        await self.ws.send_text(json.dumps({"type": "clear"}))

    async def incoming_audio(self) -> AsyncIterator[bytes]:
        while True:
            message = await self.ws.receive()
            if message["type"] == "websocket.disconnect":
                break
            if message.get("bytes"):
                yield message["bytes"]
            elif message.get("text") and json.loads(message["text"]).get("type") == "hangup":
                break

    async def hangup(self) -> None:
        try:
            await self.ws.send_text(json.dumps({"type": "hangup"}))
            await self.ws.close()
        except Exception:  # noqa: BLE001  (already closed)
            pass


def _extend_playback(transport: Transport, seconds: float) -> None:
    now = time.monotonic()
    transport.playback_until = max(transport.playback_until, now) + seconds


async def send_text(live, text: str) -> None:
    """Text into the live session (kick-off and the deaf user's replies)."""
    try:
        await live.send_realtime_input(text=text)
    except Exception:  # noqa: BLE001  (older models only accept client content)
        await live.send_client_content(turns=types.Content(role="user", parts=[types.Part(text=text)]), turn_complete=True)


# The first transcription-language list Gemini accepted; lists it rejected are skipped from then on.
_language_tier = 0

# If Gemini refuses a persona's voice, the call goes on in a voice of the same gender, so the voice
# still matches the persona's male or female verb forms. Puck and Kore are long-tested Live voices.
FALLBACK_VOICES = {"male": "Puck", "female": "Kore"}


def _fallback_voice(session: CallSession) -> str:
    return FALLBACK_VOICES.get(str(session.profile.get("agent_gender") or ""), get_settings().live_voice)


async def _open_live(stack: AsyncExitStack, session: CallSession):
    """Opens the Gemini Live session with the first transcription-language list Gemini accepts."""
    global _language_tier
    settings = get_settings()
    tiers = caller.TRANSCRIPTION_LANGUAGE_TIERS
    voice = None  # the persona's voice; the default voice if Gemini refuses it
    index = min(_language_tier, len(tiers) - 1)
    while index < len(tiers):
        languages = tiers[index]
        try:
            live = await stack.enter_async_context(
                get_live_client().aio.live.connect(model=settings.live_model, config=caller.build_live_config(session, languages, voice))
            )
        except Exception as exc:  # noqa: BLE001  (a rejected setup: try the default voice, then shorter lists)
            if voice is None and "voice" in str(exc).lower():
                fallback = _fallback_voice(session)
                if session.profile.get("voice") not in (None, fallback):
                    voice = fallback
                    log.warning("Gemini Live refused voice %s (%s); using %s", session.profile.get("voice"), str(exc)[:200], voice)
                    continue
            if not languages or index == len(tiers) - 1:
                raise
            rcvd = getattr(exc, "rcvd", None)  # websockets' ConnectionClosed carries the close frame
            code = getattr(rcvd, "code", None) or getattr(exc, "code", None)  # google.genai's APIError carries .code
            log.warning("Gemini Live refused transcription languages %s (%s: %s); trying the next list", languages, code, str(exc)[:200])
            if code == 1007:  # invalid setup: don't offer this list again
                _language_tier = index + 1
            index += 1
            continue
        log.info("Gemini Live transcription languages: %s", ", ".join(languages) if languages else "automatic")
        return live
    raise RuntimeError("no transcription language list to try")


async def run_agent_call(session: CallSession, transport: Transport) -> None:
    settings = get_settings()
    tasks: list[asyncio.Task] = []
    try:
        async with AsyncExitStack() as stack:
            live = await _open_live(stack, session)
            session.live = live
            await set_status(session, "connected")
            await agent_note(session, "Caller", f"Voice agent connected ({settings.live_model}).")
            await agent_note(session, "Privacy", caller.privacy_summary(session))
            if isinstance(transport, WebTransport):
                await transport.ws.send_text(json.dumps({"type": "ready", "rate": 24000}))
            ending = [
                asyncio.create_task(_pump_caller_audio(transport, live)),
                asyncio.create_task(_pump_agent(session, transport, live)),
                asyncio.create_task(_watch_for_end(session, transport)),
            ]
            tasks = ending + [
                asyncio.create_task(_pump_user_replies(session, live)),
                asyncio.create_task(_kickoff(session, live)),
            ]
            done, _ = await asyncio.wait(ending, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                if task.exception():
                    log.error("call %s ended with error: %r", session.id, task.exception())
    except Exception as exc:  # noqa: BLE001
        log.exception("live session failed for call %s", session.id)
        await emit(session, "error", message=f"Voice agent error: {exc}")
    finally:
        for task in tasks:
            task.cancel()
        session.live = None
        await transport.hangup()
        await finalize_call(session)


async def _pump_caller_audio(transport: Transport, live) -> None:
    async for pcm in transport.incoming_audio():
        await live.send_realtime_input(audio=types.Blob(data=pcm, mime_type=f"audio/pcm;rate={GEMINI_IN_RATE}"))


async def _pump_agent(session: CallSession, transport: Transport, live) -> None:
    while True:
        async for message in live.receive():
            content = message.server_content
            if content:
                if content.interrupted:
                    await transport.clear()
                    await close_turn(session, "agent")
                if content.input_transcription and content.input_transcription.text:
                    await add_transcript(session, "caller", content.input_transcription.text)
                if content.output_transcription and content.output_transcription.text:
                    await add_transcript(session, "agent", content.output_transcription.text)
                if content.model_turn and content.model_turn.parts:
                    for part in content.model_turn.parts:
                        if part.inline_data and part.inline_data.data:
                            await transport.send_audio(part.inline_data.data, rate_from_mime(part.inline_data.mime_type))
                if content.turn_complete:
                    await close_turn(session, "agent")
            if message.tool_call and message.tool_call.function_calls:
                for call in message.tool_call.function_calls:
                    asyncio.create_task(_run_tool(session, live, call))
            if message.go_away:
                log.warning("call %s: server will close soon (%s)", session.id, message.go_away.time_left)


async def _run_tool(session: CallSession, live, call: types.FunctionCall) -> None:
    try:
        result = await caller.run_tool(session, call.name or "", dict(call.args or {}))
    except Exception as exc:  # noqa: BLE001
        log.exception("tool %s failed", call.name)
        result = {"error": str(exc)}
    try:
        await live.send_tool_response(function_responses=[types.FunctionResponse(id=call.id, name=call.name, response=result)])
    except Exception:  # noqa: BLE001  (call already ended)
        log.info("tool response for %s not delivered (session closed)", call.name)


async def _pump_user_replies(session: CallSession, live) -> None:
    while True:
        text = await session.user_replies.get()
        await send_text(live, caller.user_reply_text(session, text))


async def _kickoff(session: CallSession, live) -> None:
    """Outgoing calls: give the other person a moment to say 'Hello?'. Incoming: speak first."""
    if session.mode == "incoming":
        await asyncio.sleep(0.4)
    else:
        for _ in range(20):  # up to 2 s
            if session.open_turns.get("caller") or session.transcript:
                break
            await asyncio.sleep(0.1)
    if not any(line["role"] == "agent" for line in session.transcript) and "agent" not in session.open_turns:
        await send_text(live, caller.kickoff_text(session))


async def _watch_for_end(session: CallSession, transport: Transport) -> None:
    settings = get_settings()
    finish = asyncio.create_task(session.finish_requested.wait())
    stop = asyncio.create_task(session.stop_requested.wait())
    done, pending = await asyncio.wait({finish, stop}, timeout=settings.max_call_seconds, return_when=asyncio.FIRST_COMPLETED)
    for task in pending:
        task.cancel()
    if finish in done:
        # Let the goodbye finish playing before hanging up (max 10 s).
        await asyncio.sleep(0.6)
        deadline = time.monotonic() + 10
        while time.monotonic() < min(transport.playback_until + 0.5, deadline):
            await asyncio.sleep(0.2)
    elif not done:
        await agent_note(session, "Caller", "Call reached the time limit, hanging up.")


async def finalize_call(session: CallSession) -> None:
    if session.finalized:
        return
    session.finalized = True
    await close_all_turns(session)
    if session.outcome is None:
        never_connected = session.status in TERMINAL_STATUSES - {"ended"}
        session.outcome = {
            "outcome": session.status if never_connected else "ended_early",
            "summary_en": {
                "busy": "The line was busy.",
                "no-answer": "Nobody answered.",
                "failed": "The call could not be placed.",
                "canceled": "The call was cancelled.",
            }.get(session.status, "The call ended before the assistant finished."),
            "summary_ur": "",
            "booking": None,
        }
        await emit(session, "outcome", **session.outcome)
    if session.status not in TERMINAL_STATUSES:
        await set_status(session, "ended")
    if not session.simulated:  # replaces the call's earlier notification on a locked phone
        outcome = session.outcome or {}
        push.call_finished(session.uid, session.id, str(outcome.get("summary_en") or ""), str(outcome.get("summary_ur") or ""))
    if session.transcript:
        result = await verifier.verify(
            session.mode, session.request, session.outcome, session.transcript,
            privacy=caller.privacy_for(session), approved=session.approved_slots,
        )
        session.verification = result
        await emit(session, "verification", **result)
        verdict = {True: "booking confirmed in the transcript", False: "booking NOT confirmed, check issues"}.get(result.get("verified"), "summary checked")
        await agent_note(session, "Verifier", f"Re-read the transcript: {verdict}.")
    if session.connected_monotonic is not None:
        session.duration_s = int(time.monotonic() - session.connected_monotonic)
    await get_store().update_call(
        session.uid,
        session.id,
        {
            "outcome": session.outcome,
            "verification": session.verification,
            "transcript": session.transcript,
            "ended_at": now_iso(),
            "duration_s": session.duration_s,
        },
    )
    session.ended.set()
