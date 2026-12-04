"""The phone <-> Gemini Live bridge, tested against a fake Live session.

Checks the parts that are hard to debug on a real call: the Twilio stream handshake,
audio both ways, barge-in 'clear', transcripts, tool calls, the user's typed reply
reaching the model, finish_call hanging up, and the verifier running afterwards.
"""
import asyncio
import base64
import json
import re
import time

from google.genai import types

from tests.conftest import HEADERS

PCM_24K_100MS = b"\x10\x00" * 2400


def msg(**kwargs) -> types.LiveServerMessage:
    return types.LiveServerMessage(**kwargs)


def audio_turn(text: str, complete: bool = True) -> list[types.LiveServerMessage]:
    return [
        msg(server_content=types.LiveServerContent(
            model_turn=types.Content(parts=[types.Part(inline_data=types.Blob(data=PCM_24K_100MS, mime_type="audio/pcm;rate=24000"))]),
            output_transcription=types.Transcription(text=text),
        )),
        msg(server_content=types.LiveServerContent(turn_complete=complete)),
    ]


class FakeSession:
    """Scripted stand-in for google.genai AsyncSession."""

    def __init__(self, record: dict) -> None:
        self.queue: asyncio.Queue = asyncio.Queue()
        self.record = record
        self.got_audio = False

    async def send_realtime_input(self, *, audio=None, text=None, **_):
        if text:
            self.record.setdefault("texts", []).append(text)
            if text.startswith("[The call is connected"):
                for m in audio_turn("Assalam-o-alaikum! Main Ayesha ki AI assistant bol rahi hoon."):
                    await self.queue.put(m)
            elif text.startswith("[FROM"):
                for m in audio_turn("Ayesha keh rahi hain ke woh do minute mein aa rahi hain."):
                    await self.queue.put(m)
                await self.queue.put(msg(tool_call=types.LiveServerToolCall(function_calls=[
                    types.FunctionCall(id="t2", name="finish_call", args={"outcome": "handled", "summary_en": "Rider will wait at the gate."})
                ])))
        if audio is not None:
            self.record["audio_bytes"] = self.record.get("audio_bytes", 0) + len(audio.data)
            if not self.got_audio:
                self.got_audio = True
                await self.queue.put(msg(server_content=types.LiveServerContent(interrupted=True)))
                await self.queue.put(msg(server_content=types.LiveServerContent(input_transcription=types.Transcription(text="Main Daraz ka rider hoon, gate pe hoon."))))
                await self.queue.put(msg(tool_call=types.LiveServerToolCall(function_calls=[
                    types.FunctionCall(id="t1", name="relay_to_user", args={"message_en": "Daraz rider is at the gate.", "message_ur": "رائیڈر گیٹ پر ہے", "urgent": True})
                ])))

    async def send_client_content(self, **_):
        pass

    async def send_tool_response(self, *, function_responses):
        self.record.setdefault("tool_responses", []).extend(r.name for r in function_responses)

    async def receive(self):
        while True:
            message = await self.queue.get()
            yield message
            if message.server_content and message.server_content.turn_complete:
                return


class FakeConnect:
    def __init__(self, record):
        self.record = record

    def __call__(self, *, model, config):
        self.record["model"] = model
        self.record["system_prompt"] = config.system_instruction.parts[0].text
        return self

    async def __aenter__(self):
        return FakeSession(self.record)

    async def __aexit__(self, *exc):
        return False


class FakeClient:
    def __init__(self, record):
        self.aio = type("Aio", (), {"live": type("Live", (), {"connect": FakeConnect(record)})()})()


def test_phone_bridge_end_to_end(client, monkeypatch):
    from app import bridge

    record: dict = {}
    monkeypatch.setattr(bridge, "get_live_client", lambda: FakeClient(record))

    twiml = client.post("/twilio/incoming", data={"From": "+923001112222", "CallSid": "CA9"}).text
    call_id = re.search(r'name="call_id" value="(\w+)"', twiml).group(1)
    token = re.search(r'name="token" value="([^"]+)"', twiml).group(1)

    received = []
    silence = base64.b64encode(b"\xff" * 160).decode()
    with client.websocket_connect("/twilio/media") as ws:
        ws.send_text(json.dumps({"event": "connected"}))
        ws.send_text(json.dumps({"event": "start", "streamSid": "MZ1", "start": {"streamSid": "MZ1", "callSid": "CA9", "customParameters": {"call_id": call_id, "token": token}}}))
        for _ in range(10):  # 200 ms of caller audio
            ws.send_text(json.dumps({"event": "media", "media": {"payload": silence}}))
        # Wait for the relay (and the greeting), then reply as the deaf user.
        for _ in range(200):
            call = client.get(f"/api/calls/{call_id}", headers=HEADERS).json()
            if any(e["type"] == "relay" for e in call["events"]) and any(e["type"] == "transcript" and e["role"] == "agent" for e in call["events"]):
                break
            time.sleep(0.05)
        client.post(f"/api/calls/{call_id}/reply", json={"text": "I'm coming in 2 minutes"}, headers=HEADERS)
        try:
            while True:
                received.append(json.loads(ws.receive_text()))
        except Exception:  # server closes the stream after finish_call
            pass

    for _ in range(100):
        call = client.get(f"/api/calls/{call_id}", headers=HEADERS).json()
        if any(e["type"] == "verification" for e in call["events"]):
            break
        time.sleep(0.05)

    kinds = [m["event"] for m in received]
    assert "media" in kinds and "clear" in kinds  # agent audio reached the phone; barge-in flushed it
    assert all(m["streamSid"] == "MZ1" for m in received)
    assert record["audio_bytes"] >= 3200  # caller audio reached Gemini as 16 kHz PCM
    assert record["tool_responses"][:1] == ["relay_to_user"] and "finish_call" in record["tool_responses"]
    assert any(t.startswith('[FROM Ayesha] "I\'m coming in 2 minutes"') for t in record["texts"])
    assert "AI assistant" in record["system_prompt"] and "deaf" in record["system_prompt"]

    types_seen = [e["type"] for e in call["events"]]
    assert call["status"] == "ended"
    assert call["outcome"]["outcome"] == "handled"
    assert "verification" in types_seen
    finals = [(e["role"], e["text"]) for e in call["events"] if e["type"] == "transcript" and e["final"]]
    assert ("caller", "Main Daraz ka rider hoon, gate pe hoon.") in finals
    assert ("user", "I'm coming in 2 minutes") in finals


def test_media_stream_rejects_bad_token(client):
    twiml = client.post("/twilio/incoming", data={"From": "+923001112222", "CallSid": "CA10"}).text
    call_id = re.search(r'name="call_id" value="(\w+)"', twiml).group(1)
    with client.websocket_connect("/twilio/media") as ws:
        ws.send_text(json.dumps({"event": "start", "start": {"streamSid": "MZ2", "customParameters": {"call_id": call_id, "token": "wrong"}}}))
        try:
            ws.receive_text()
            closed = False
        except Exception:
            closed = True
    assert closed


def test_browser_test_line_end_to_end(client, monkeypatch):
    from app import bridge

    record: dict = {}
    monkeypatch.setattr(bridge, "get_live_client", lambda: FakeClient(record))
    call = client.post("/api/web-line/incoming", headers=HEADERS).json()
    got_text, got_bytes = [], 0
    with client.websocket_connect(f"/web/media/{call['id']}?token={call['token']}") as ws:
        ws.send_bytes(b"\x00\x00" * 1600)  # 100 ms of 16 kHz mic audio
        deadline = time.time() + 5
        while time.time() < deadline and not (got_bytes and "clear" in got_text):
            message = ws.receive()
            if message.get("text"):
                got_text.append(json.loads(message["text"])["type"])
            elif message.get("bytes"):
                got_bytes += len(message["bytes"])
        ws.send_text(json.dumps({"type": "hangup"}))
    assert got_text[0] == "ready" and "clear" in got_text
    assert got_bytes > 0  # agent audio reached the browser as 24 kHz PCM
    assert record["audio_bytes"] == 3200
    for _ in range(100):
        state = client.get(f"/api/calls/{call['id']}", headers=HEADERS).json()
        if state["status"] == "ended":
            break
        time.sleep(0.05)
    assert state["status"] == "ended" and state["transport"] == "web"


def test_web_media_rejects_wrong_token(client):
    call = client.post("/api/web-line/incoming", headers=HEADERS).json()
    try:
        with client.websocket_connect(f"/web/media/{call['id']}?token=nope") as ws:
            ws.receive_text()
        rejected = False
    except Exception:
        rejected = True
    assert rejected
