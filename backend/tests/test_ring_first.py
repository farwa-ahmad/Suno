"""Incoming calls ring first: the user picks how to answer, declines, or doesn't answer in time."""
import asyncio
from types import SimpleNamespace

import pytest

from app import main


def _run(monkeypatch, *, choose=None, unanswered="message"):
    monkeypatch.setattr(main, "get_settings", lambda: SimpleNamespace(ring_seconds=0.3, unanswered_calls=unanswered))

    async def scenario():
        session = await main._start_incoming("dev-ringtester1", "+923001112222")
        if choose:
            async def pick():
                await asyncio.sleep(0.05)
                session.pickup.set_result(choose)
            asyncio.get_running_loop().create_task(pick())
        twiml = await main._ring_then_answer(session, "https://suno.test")
        await asyncio.sleep(0.05)  # let the spawned finalize start
        return session, twiml

    return asyncio.run(scenario())


def test_answer_with_suno_lets_the_user_lead_from_the_first_word(monkeypatch):
    session, twiml = _run(monkeypatch, choose="assisted")
    assert "<Stream" in twiml and session.taken_over is True
    assert any(e["type"] == "takeover" and e["on"] for e in session.events)


def test_let_ai_handle_it_answers_normally(monkeypatch):
    session, twiml = _run(monkeypatch, choose="ai")
    assert "<Stream" in twiml and not session.taken_over and not session.request.get("unanswered")


def test_decline_rejects_with_busy(monkeypatch):
    session, twiml = _run(monkeypatch, choose="decline")
    assert '<Reject reason="busy"' in twiml and "<Stream" not in twiml
    assert session.outcome["outcome"] == "declined"


@pytest.mark.parametrize("unanswered, expected", [("message", "message"), ("missed", "missed"), ("ai", "ai")])
def test_no_choice_in_time(monkeypatch, unanswered, expected):
    session, twiml = _run(monkeypatch, unanswered=unanswered)
    if expected == "missed":
        assert "<Reject" in twiml and session.outcome["outcome"] == "missed"
    else:
        assert "<Stream" in twiml
        assert bool(session.request.get("unanswered")) is (expected == "message")


def test_take_a_message_prompt():
    from app.agents import caller

    session = SimpleNamespace(request={"unanswered": True}, mode="incoming", taken_over=False, profile={"name": "Farwa"})
    assert "ONLY taking a message" in caller._message_only(session, "Farwa")
    session.request = {}
    assert caller._message_only(session, "Farwa") == ""


def test_a_late_pick_up_joins_the_call_instead_of_being_ignored(monkeypatch, client):
    """The ring window ended and Suno was only taking a message; the user then taps Let AI handle it."""
    session, twiml = _run(monkeypatch, unanswered="message")
    assert session.request.get("unanswered") is True
    r = client.post(f"/api/calls/{session.id}/pickup", json={"mode": "ai"}, headers={"Authorization": "Bearer dev-ringtester1"})
    assert r.json()["late"] is True and session.request.get("unanswered") is False


def test_a_late_answer_with_suno_hands_the_call_to_the_user(monkeypatch, client):
    session, twiml = _run(monkeypatch, unanswered="message")
    client.post(f"/api/calls/{session.id}/pickup", json={"mode": "assisted"}, headers={"Authorization": "Bearer dev-ringtester1"})
    assert session.taken_over is True and any(e["type"] == "takeover" and e["on"] for e in session.events)


def test_incoming_calls_ask_before_deciding(monkeypatch):
    from app.agents import caller

    session, _ = _run(monkeypatch, choose="ai")
    assert "call ask_user with a card that fits" in caller.build_system_prompt(session)
