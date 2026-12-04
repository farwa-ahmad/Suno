import re
import time

from tests.conftest import HEADERS


def wait_for(client, call_id, predicate, timeout=15):
    deadline = time.time() + timeout
    while time.time() < deadline:
        call = client.get(f"/api/calls/{call_id}", headers=HEADERS).json()
        if predicate(call):
            return call
        time.sleep(0.05)
    raise AssertionError(f"timed out; last status {call.get('status')}, events {[e['type'] for e in call['events']]}")


def ended(call):
    return call["status"] in {"ended", "failed", "canceled"} and any(e["type"] == "verification" for e in call["events"])


def booking_body(**extra):
    body = {"mode": "booking", "to": "0300 1234567", "business_name": "City Clinic", "service": "Doctor check-up",
            "date": "2026-12-05", "earliest": "17:00", "latest": None, "simulate": True}
    body.update(extra)
    return body


def test_passcode_required(client):
    assert client.get("/api/config").status_code == 200
    assert client.get("/api/profile").status_code == 401
    assert client.get("/api/profile", headers=HEADERS).status_code == 200


def test_intake_endpoint_reads_roman_urdu(client):
    r = client.post("/api/intake", json={"text": "Kal shaam 5 ke baad"}, headers=HEADERS).json()
    assert r["earliest"] == "17:00" and r["latest"] is None


def test_simulated_booking_declines_then_accepts(client):
    call_id = client.post("/api/calls", json=booking_body(auto_accept=True), headers=HEADERS).json()["id"]
    call = wait_for(client, call_id, ended)
    proposals = [e for e in call["events"] if e["type"] == "proposal"]
    assert [(p["time"], p["verdict"]) for p in proposals] == [("16:30", "decline"), ("17:30", "accept")]
    verification = next(e for e in call["events"] if e["type"] == "verification")
    assert verification["verified"] is True
    assert call["outcome"]["outcome"] == "booked"
    ics = client.get(f"/api/calls/{call_id}/calendar.ics", headers=HEADERS)
    assert ics.status_code == 200 and "DTSTART:20261205T123000Z" in ics.text  # 17:30 PKT = 12:30 UTC


def test_simulated_booking_waits_for_user_approval(client):
    call_id = client.post("/api/calls", json=booking_body(auto_accept=False), headers=HEADERS).json()["id"]
    call = wait_for(client, call_id, lambda c: any(e["type"] == "question" and e.get("kind") == "approval" for e in c["events"]))
    question = next(e for e in call["events"] if e["type"] == "question")
    assert client.post(f"/api/calls/{call_id}/answer", json={"question_id": question["question_id"], "answer": "Yes, book it"}, headers=HEADERS).status_code == 200
    call = wait_for(client, call_id, ended)
    assert call["outcome"]["outcome"] == "booked"


def test_simulated_incoming_call_relays_and_speaks_reply(client):
    call_id = client.post("/api/simulate/incoming", headers=HEADERS).json()["id"]
    wait_for(client, call_id, lambda c: any(e["type"] == "relay" for e in c["events"]))
    assert client.post(f"/api/calls/{call_id}/reply", json={"text": "I'm coming in 2 minutes"}, headers=HEADERS).status_code == 200
    call = wait_for(client, call_id, ended)
    agent_lines = [e["text"] for e in call["events"] if e["type"] == "transcript" and e["role"] == "agent" and e["final"]]
    assert any("I'm coming in 2 minutes" in line for line in agent_lines)
    assert call["outcome"]["outcome"] == "handled"


def test_hangup_stops_a_rehearsal(client):
    call_id = client.post("/api/calls", json=booking_body(), headers=HEADERS).json()["id"]
    wait_for(client, call_id, lambda c: c["status"] == "connected")
    client.post(f"/api/calls/{call_id}/hangup", headers=HEADERS)
    call = wait_for(client, call_id, lambda c: c["status"] == "ended")
    assert call["outcome"]["outcome"] == "ended_early"


def test_phone_call_needs_twilio(client):
    r = client.post("/api/calls", json=booking_body(simulate=False), headers=HEADERS)
    assert r.status_code == 400 and "Twilio" in r.json()["detail"]


def test_twilio_incoming_returns_stream_twiml(client):
    r = client.post("/twilio/incoming", data={"From": "+923001112222", "To": "+15550001111", "CallSid": "CA123"})
    assert r.status_code == 200
    assert '<Stream url="ws://testserver/twilio/media">' in r.text
    call_id = re.search(r'name="call_id" value="(\w+)"', r.text).group(1)
    call = client.get(f"/api/calls/{call_id}", headers=HEADERS).json()
    assert call["mode"] == "incoming" and call["request"]["from"] == "+923001112222"


def test_profile_update(client):
    r = client.put("/api/profile", json={"name": "Farah", "gender": "female", "quick_replies": ["Wait 5 minutes", " "]}, headers=HEADERS).json()
    assert r["name"] == "Farah" and r["quick_replies"] == ["Wait 5 minutes"]


def first_question(call, answer_type):
    return next((e for e in call["events"] if e["type"] == "question" and e.get("answer_type") == answer_type), None)


def agent_says(call):
    return " ".join(e["text"] for e in call["events"] if e["type"] == "transcript" and e["role"] == "agent" and e["final"])


def test_user_types_an_answer_the_agent_does_not_know(client):
    call_id = client.post("/api/calls", json=booking_body(), headers=HEADERS).json()["id"]
    call = wait_for(client, call_id, lambda c: first_question(c, "text") is not None)
    question = first_question(call, "text")
    assert question["their_words"] == "Patient ki umar kya hai?" and question["placeholder"] == "Enter your age"
    r = client.post(f"/api/calls/{call_id}/answer", json={"question_id": question["question_id"], "answer": "34"}, headers=HEADERS)
    assert r.status_code == 200
    call = wait_for(client, call_id, ended)
    assert "un ki umar 34 saal hai" in agent_says(call)
    assert any(e["type"] == "transcript" and e["role"] == "user" and e["text"] == "34" for e in call["events"])
    assert call["outcome"]["outcome"] == "booked"


def test_user_can_decline_to_share(client):
    call_id = client.post("/api/calls", json=booking_body(), headers=HEADERS).json()["id"]
    call = wait_for(client, call_id, lambda c: first_question(c, "text") is not None)
    question = first_question(call, "text")
    assert client.post(f"/api/calls/{call_id}/answer", json={"question_id": question["question_id"]}, headers=HEADERS).status_code == 400
    client.post(f"/api/calls/{call_id}/answer", json={"question_id": question["question_id"], "declined": True}, headers=HEADERS)
    call = wait_for(client, call_id, ended)
    assert "share nahi karna chahtin" in agent_says(call)
    resolved = next(e for e in call["events"] if e["type"] == "question_resolved" and e["question_id"] == question["question_id"])
    assert resolved["declined"] is True


def test_privacy_choices_shape_what_is_said(client):
    call_id = client.post("/api/calls", json=booking_body(), headers=HEADERS).json()["id"]
    call = wait_for(client, call_id, ended)
    said = agent_says(call)
    assert "sun nahi" not in said and "mere zariye karne ka faisla" in said
    assert call["request"]["privacy"]["hearing"] is False

    allowed = {"name": True, "hearing": True, "reason": True, "authorized": True, "personal": False}
    call_id = client.post("/api/calls", json=booking_body(privacy=allowed), headers=HEADERS).json()["id"]
    call = wait_for(client, call_id, ended)
    assert "Ayesha sun nahi saktin" in agent_says(call)
    assert not any("hearing" in i for i in next(e for e in call["events"] if e["type"] == "verification")["issues"])


def test_over_budget_asks_for_cheaper_option_first(client):
    call_id = client.post("/api/calls", json=booking_body(max_price=3000), headers=HEADERS).json()["id"]
    call = wait_for(client, call_id, ended)
    verdicts = [(p["time"], p["verdict"], p.get("price")) for p in call["events"] if p["type"] == "proposal"]
    assert verdicts == [("16:30", "decline", None), ("17:30", "ask_price", None), ("17:30", "explore", 3500), ("17:30", "accept", 2500)]
    assert call["outcome"]["outcome"] == "booked"


def test_callback_refused_by_the_other_person(client):
    body = {"mode": "callback", "to": "0300 7654321", "who": None, "simulate": True, "rehearsal": "refuse"}
    call_id = client.post("/api/calls", json=body, headers=HEADERS).json()["id"]
    call = wait_for(client, call_id, ended)
    assert call["outcome"]["outcome"] == "refused"
    assert "Allah Hafiz" in agent_says(call)


def test_delete_call_removes_it(client):
    call_id = client.post("/api/calls", json=booking_body(), headers=HEADERS).json()["id"]
    wait_for(client, call_id, lambda c: c["status"] == "connected")
    assert client.delete(f"/api/calls/{call_id}", headers=HEADERS).status_code == 409  # still on the call
    client.post(f"/api/calls/{call_id}/hangup", headers=HEADERS)
    wait_for(client, call_id, ended)
    assert client.delete(f"/api/calls/{call_id}", headers=HEADERS).status_code == 200
    assert client.get(f"/api/calls/{call_id}", headers=HEADERS).status_code == 404
    assert call_id not in [c["id"] for c in client.get("/api/calls", headers=HEADERS).json()]


def test_profile_privacy_and_about_me(client):
    body = {"privacy": {"name": False, "hearing": False, "reason": True, "authorized": True, "personal": True}, "about_me": " Age 34 "}
    r = client.put("/api/profile", json=body, headers=HEADERS).json()
    assert r["privacy"]["name"] is False and r["about_me"] == "Age 34"
    call_id = client.post("/api/calls", json={"mode": "callback", "to": "0300 7654321", "who": "courier", "simulate": True}, headers=HEADERS).json()["id"]
    call = client.get(f"/api/calls/{call_id}", headers=HEADERS).json()
    assert call["request"]["privacy"]["name"] is False  # new calls start from the saved defaults
