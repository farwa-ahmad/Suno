"""Captions agent: turns each finished line of speech into English and Urdu-script captions.

Gemini Live's transcript can come back as Urdu script, Roman Urdu or even Hindi script.
A deaf reader needs something they can read at a glance, so every finished line gets an
English caption and an Urdu-script caption, sent to the app as a "caption" event.
"""

from __future__ import annotations

import asyncio
import logging

from ..config import get_settings
from ..events import CallSession, emit
from .genai_client import generate_json

log = logging.getLogger("suno.captions")

SYSTEM = (
    "You caption a live phone call in Pakistan for a deaf reader. You get one line of speech. "
    "It may be Urdu in Urdu script, Roman Urdu, Hindi script, English, or a mix. Return:\n"
    "- en: a natural English translation.\n"
    "- ur: the same line in Urdu script, with Urdu words (not Hindi ones).\n"
    "Keep names, numbers, dates, times and prices exactly. Add nothing else."
)
SCHEMA = {
    "type": "object",
    "properties": {"en": {"type": "string"}, "ur": {"type": "string"}},
    "required": ["en", "ur"],
}


def schedule(session: CallSession, role: str, turn_id: str, text: str) -> None:
    """Captions a finished line in the background so the call audio never waits for it."""
    if role not in {"caller", "agent"} or not text.strip() or not get_settings().gemini_ready:
        return
    task = asyncio.create_task(_caption(session, role, turn_id, text))
    session.persist_tasks.add(task)
    task.add_done_callback(session.persist_tasks.discard)


async def _caption(session: CallSession, role: str, turn_id: str, text: str) -> None:
    try:
        result = await generate_json(get_settings().text_model, SYSTEM, text, SCHEMA)
    except Exception:  # noqa: BLE001  (captions are a nice-to-have; the raw transcript is already shown)
        log.warning("caption failed for call %s", session.id, exc_info=True)
        return
    en, ur = str(result.get("en") or "").strip(), str(result.get("ur") or "").strip()
    if en or ur:
        await emit(session, "caption", role=role, turn_id=turn_id, en=en, ur=ur)
