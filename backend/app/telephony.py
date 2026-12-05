"""Twilio: place outgoing calls, build the TwiML that streams call audio to us, hang up."""
from __future__ import annotations

import asyncio
import logging

from twilio.rest import Client
from twilio.twiml.voice_response import Connect, VoiceResponse

from .config import get_settings
from .events import CallSession

log = logging.getLogger("suno.telephony")

# Twilio CallStatus -> our status names
STATUS_MAP = {
    "queued": "dialing",
    "initiated": "dialing",
    "ringing": "ringing",
    "in-progress": "answered",
    "completed": "ended",
    "busy": "busy",
    "no-answer": "no-answer",
    "canceled": "canceled",
    "failed": "failed",
}


def _client() -> Client:
    settings = get_settings()
    return Client(settings.twilio_account_sid, settings.twilio_auth_token)


def reject_twiml() -> str:
    """Doesn't answer: the caller hears busy, and nothing is charged."""
    response = VoiceResponse()
    response.reject(reason="busy")
    return str(response)


def stream_twiml(base_url: str, session: CallSession) -> str:
    """<Connect><Stream>: Twilio opens a WebSocket to /twilio/media and streams both directions.

    Stream URLs can't carry query strings, so the call id and secret token travel as
    <Parameter>s and arrive in the stream's 'start' message.
    """
    ws_url = base_url.replace("https://", "wss://", 1).replace("http://", "ws://", 1) + "/twilio/media"
    response = VoiceResponse()
    connect = Connect()
    stream = connect.stream(url=ws_url)
    stream.parameter(name="call_id", value=session.id)
    stream.parameter(name="token", value=session.token)
    response.append(connect)
    return str(response)


async def place_call(session: CallSession, base_url: str) -> str:
    settings = get_settings()

    def _create() -> str:
        call = _client().calls.create(
            to=session.request["to"],
            from_=settings.twilio_from_number,
            twiml=stream_twiml(base_url, session),
            status_callback=f"{base_url}/twilio/status?call_id={session.id}",
            status_callback_event=["initiated", "ringing", "answered", "completed"],
            status_callback_method="POST",
            time_limit=settings.max_call_seconds,
            timeout=30,
        )
        return call.sid

    return await asyncio.to_thread(_create)


async def hangup(call_sid: str | None) -> None:
    if not call_sid or not get_settings().twilio_ready:
        return
    try:
        await asyncio.to_thread(lambda: _client().calls(call_sid).update(status="completed"))
    except Exception:  # noqa: BLE001  (already ended, etc.)
        log.info("hangup: call %s already finished", call_sid)
