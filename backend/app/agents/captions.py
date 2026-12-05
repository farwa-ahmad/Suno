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
from ..script import has_hindi_script, to_urdu_script
from .genai_client import generate_json

log = logging.getLogger("suno.captions")

SYSTEM = (
    "You caption a live phone call in Pakistan for a deaf reader. You get one line of speech from a "
    "speech recogniser, which sometimes writes Urdu in Hindi (Devanagari) script. Return:\n"
    "- lang: the language the line was spoken in, as a short code (\"ur\", \"en\", \"ps\", \"sd\", \"ar\"...). "
    "Hindi and Urdu are the same spoken language: a Hindi line is Urdu, so answer \"ur\".\n"
    "- original: the line exactly as it was spoken, in that language. Do not translate it. Urdu (and anything "
    "written in Hindi script) is written in Urdu script with Urdu spelling and Urdu words, never in Hindi script; "
    "Punjabi in Shahmukhi (Urdu script); any other language in its own usual script; English stays English. "
    "Pakistanis often mix Urdu and English in one line: then keep each word in its own script, Urdu words in "
    "Urdu script and English words in English letters, the way people text it (for example \"ڈاکٹر طارق تو "
    "available نہیں ہیں\", \"آپ کی appointment confirm ہو گئی ہے\"). Don't spell English words in Urdu script "
    "(not \"اویلیبل\"), except words Urdu always writes in Urdu script (ڈاکٹر, ہسپتال). For a mixed line, lang is "
    "the language of the sentence (usually \"ur\").\n"
    "- roman: the line as spoken, in Roman letters: Urdu in Roman Urdu the way Pakistanis text it "
    "(for example \"Aap kal teen baje aa sakte hain?\"), English unchanged. Do not translate it.\n"
    "- en: a natural English translation.\n"
    "- ur: the line in Urdu script.\n"
    "Keep names, numbers, dates, times and prices exactly. Add nothing else."
)
SCHEMA = {
    "type": "object",
    "properties": {
        "lang": {"type": "string"},
        "original": {"type": "string"},
        "roman": {"type": "string"},
        "en": {"type": "string"},
        "ur": {"type": "string"},
    },
    "required": ["lang", "original", "roman", "en", "ur"],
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
    en, ur = str(result.get("en") or "").strip(), to_urdu_script(str(result.get("ur") or "").strip())
    lang = str(result.get("lang") or "ur").strip().lower().split("-")[0][:8] or "ur"
    if lang in {"hi", "hin", "hindi", "urdu"}:  # Hindi and Urdu are one spoken language: always Urdu
        lang = "ur"
    original = to_urdu_script(str(result.get("original") or "").strip()) or (en if lang == "en" else ur)
    roman = str(result.get("roman") or "").strip()
    if roman and (has_hindi_script(roman) or any("\u0600" <= c <= "\u06ff" for c in roman)):
        roman = ""  # not Roman letters; the app falls back to the Urdu-script line
    if en or ur or original:
        await emit(session, "caption", role=role, turn_id=turn_id, en=en, ur=ur, original=original, roman=roman, lang=lang)
