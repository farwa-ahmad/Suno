"""Speech recognition languages: Urdu is never written as Hindi, and a refused list never breaks a call."""
import asyncio
from contextlib import AsyncExitStack
from types import SimpleNamespace

from google.genai.errors import APIError
from websockets.exceptions import ConnectionClosedError
from websockets.frames import Close

from app.agents import caller


def test_language_lists_leave_out_hindi_and_punjabi():
    tiers = caller.TRANSCRIPTION_LANGUAGE_TIERS
    for tier in tiers:
        assert not any(code.split("-")[0] in {"hi", "pa"} for code in tier)
    assert all("ur-PK" in tier and "en-US" in tier for tier in tiers[:-1])
    assert tiers[-1] == []  # last resort: automatic detection
    assert all(len(tier) <= 20 for tier in tiers)  # Gemini refuses more than 20 codes
    assert not any(code.startswith("mr") for tier in tiers for code in tier)  # Marathi is written in Hindi script
    assert caller._transcription(["ur-PK", "en-US"]).language_codes == ["ur-PK", "en-US"]
    assert caller._transcription([]).language_codes is None


def test_a_refused_language_list_falls_back_to_a_shorter_one(monkeypatch):
    from app import bridge

    tried = []

    class Connect:
        def __init__(self, languages):
            self.languages = languages

        async def __aenter__(self):
            tried.append(self.languages)
            if len(self.languages or []) > 6:  # refused the way google.genai reports it
                raise APIError(1007, {"error": {"message": "language_codes cannot contain more than 20 entries."}})
            if len(self.languages or []) > 2:  # refused as a raw WebSocket close
                raise ConnectionClosedError(Close(1007, "Invalid resource field value in the request."), None)
            return "live-session"

        async def __aexit__(self, *exc):
            return False

    client = SimpleNamespace(aio=SimpleNamespace(live=SimpleNamespace(connect=lambda *, model, config: Connect(config))))
    monkeypatch.setattr(bridge, "get_live_client", lambda: client)
    monkeypatch.setattr(bridge.caller, "build_live_config", lambda session, languages=None, voice=None: languages)
    monkeypatch.setattr(bridge, "_language_tier", 0)

    async def open_once():
        async with AsyncExitStack() as stack:
            return await bridge._open_live(stack, None)

    tiers = caller.TRANSCRIPTION_LANGUAGE_TIERS
    assert asyncio.run(open_once()) == "live-session"
    assert tried == [tiers[0], tiers[1], tiers[2]]
    assert bridge._language_tier == 2  # refused lists are skipped on the next call
    tried.clear()
    assert asyncio.run(open_once()) == "live-session"
    assert tried == [tiers[2]]


def test_persona_sets_the_starting_language_and_pace_is_ignored():
    from app.main import agent_profile

    tariq = agent_profile({"name": "Farwa", "settings": {"voicePersona": "Tariq (Clear, English)", "speakingPace": "0.85x Slower"}})
    assert (tariq["voice"], tariq["default_language"]) == ("Iapetus", "English")
    assert "slower" not in (tariq.get("standing_instructions") or "").lower()  # speaking pace was removed
    ayesha = agent_profile({"name": "Farwa", "settings": {"voicePersona": "Ayesha (Warm, Urdu/Eng)"}})
    assert (ayesha["agent_gender"], ayesha["default_language"]) == ("female", "Urdu + Eng")


def test_a_refused_persona_voice_falls_back_to_a_voice_of_the_same_gender(monkeypatch):
    from app import bridge
    from app.config import get_settings

    tried = []

    class Connect:
        def __init__(self, voice):
            self.voice = voice

        async def __aenter__(self):
            tried.append(self.voice)
            if self.voice is None:  # the persona's voice
                raise APIError(1007, {"error": {"message": "Invalid voice name: Sulafat"}})
            return "live-session"

        async def __aexit__(self, *exc):
            return False

    client = SimpleNamespace(aio=SimpleNamespace(live=SimpleNamespace(connect=lambda *, model, config: Connect(config))))
    monkeypatch.setattr(bridge, "get_live_client", lambda: client)
    monkeypatch.setattr(bridge.caller, "build_live_config", lambda session, languages=None, voice=None: voice)
    monkeypatch.setattr(bridge, "_language_tier", 0)
    async def open_once(session):
        async with AsyncExitStack() as stack:
            return await bridge._open_live(stack, session)

    assert asyncio.run(open_once(SimpleNamespace(profile={"voice": "Sulafat", "agent_gender": "female"}))) == "live-session"
    assert tried == [None, "Kore"]
    assert bridge._language_tier == 0  # a refused voice says nothing about the language list
    tried.clear()
    assert asyncio.run(open_once(SimpleNamespace(profile={"voice": "Schedar", "agent_gender": "male"}))) == "live-session"
    assert tried == [None, "Puck"]  # Zaid keeps a man's voice, matching his verb forms
    tried.clear()
    asyncio.run(open_once(SimpleNamespace(profile={"voice": "Sulafat"})))
    assert tried == [None, get_settings().live_voice]  # no persona gender: the server default


def test_practice_calls_only_show_complete_cards():
    from app.practice import _drop_incomplete_card

    empty = _drop_incomplete_card({"needsInteraction": True, "interactionCard": {"variant": "choice", "options": []}})
    assert empty["needsInteraction"] is False and "interactionCard" not in empty  # the "Decline"-only card
    one = _drop_incomplete_card({"needsInteraction": True, "interactionCard": {"variant": "choice", "title": "Which slot?", "options": [{"label": "3 PM", "summary": "3 PM"}]}})
    assert one["needsInteraction"] is False
    good = {"needsInteraction": True, "interactionCard": {"variant": "choice", "title": "Which slot?",
            "options": [{"label": "3 PM", "summary": "3 PM"}, {"label": "5 PM", "summary": "5 PM"}]}}
    assert _drop_incomplete_card(good)["needsInteraction"] is True
