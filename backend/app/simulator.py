"""Rehearsal mode: a scripted call that runs through the real tools, approval gate and verifier.

No phone line and no voice. Every simulated call is labelled 'Rehearsal' in the app,
so it can't be passed off as a real call in the demo.

Scripts:
  booking   - turns down 4:30, takes 5:30, asks for a cheaper fee if over budget,
              asks the user to type their age, answers "why isn't she calling?" from the privacy choices
  incoming  - a Daraz rider at the gate; the user's typed reply is spoken back
  callback  - behaves like the incoming script, or (rehearsal "refuse") someone who won't
              talk to an AI, so the app shows other ways to reach them
"""
from __future__ import annotations

import asyncio
import logging
import re
from datetime import time

from .agents import caller, policy
from .bridge import finalize_call
from .config import get_settings
from .events import CallSession, add_transcript, agent_note, close_turn, set_status

log = logging.getLogger("suno.simulator")

URDU_HOURS = ["barah", "ek", "do", "teen", "chaar", "paanch", "chhe", "saat", "aath", "nau", "das", "gyarah", "barah"]


class _Stopped(Exception):
    pass


async def _pause(session: CallSession, seconds: float) -> None:
    if session.stop_requested.is_set():
        raise _Stopped
    await asyncio.sleep(seconds * get_settings().sim_speed)


async def _say(session: CallSession, role: str, text: str) -> None:
    for word in text.split():
        await add_transcript(session, role, word + " ")
        await _pause(session, 0.09)
    await close_turn(session, role)
    await _pause(session, 0.6)


def urdu_time(value: str | time | None) -> str:
    """17:30 -> 'shaam saarhe paanch bajay'."""
    t = value if isinstance(value, time) else policy.parse_time(value)
    if t is None:
        return str(value or "")
    period = "subah" if t.hour < 12 else "dopahar" if t.hour < 16 else "shaam" if t.hour < 20 else "raat"
    hour = URDU_HOURS[t.hour % 12]
    if t.minute == 0:
        return f"{period} {hour} bajay"
    if t.minute == 30:
        return f"{period} saarhe {hour} bajay"
    return f"{period} {t.hour % 12 or 12}:{t.minute:02d} bajay"


def urdu_window(request: dict) -> str:
    earliest, latest = policy.parse_time(request.get("earliest")), policy.parse_time(request.get("latest"))
    if earliest and latest:
        return f"{urdu_time(earliest)} se {urdu_time(latest)} ke darmiyan"
    if earliest:
        return f"{urdu_time(earliest)} ke baad"
    if latest:
        return f"{urdu_time(latest)} se pehle"
    return "kisi bhi waqt"


async def run_simulated_call(session: CallSession) -> None:
    try:
        await set_status(session, "dialing" if session.mode != "incoming" else "ringing")
        await _pause(session, 1.0)
        await set_status(session, "ringing")
        await _pause(session, 1.5)
        await set_status(session, "connected")
        await agent_note(session, "Caller", "Rehearsal mode: scripted call, no real phone line or voice.")
        await agent_note(session, "Privacy", caller.privacy_summary(session))
        if session.mode == "booking":
            await _booking_script(session)
        elif session.mode == "callback" and session.request.get("rehearsal") == "refuse":
            await _refusal_script(session)
        elif session.mode == "task":
            await _task_script(session)
        elif session.mode == "assist":
            await _assist_script(session)
        else:
            await _delivery_script(session)
        await _pause(session, 1.0)
    except _Stopped:
        await agent_note(session, "Caller", "Hung up by the user.")
    except Exception:  # noqa: BLE001
        log.exception("simulated call failed")
    finally:
        await finalize_call(session)


async def _offer(session: CallSession, slot: str, fee: int, budget: int | None) -> dict:
    """Checks an offered slot with the approval gate and plays the agent's side, like the voice agent would."""
    args = {"date": session.request.get("date"), "time": slot}
    result = await caller.run_tool(session, "propose_booking", args)
    if result["verdict"] == "ask_price":
        await _say(session, "agent", "Achha ji. Fee kitni hai?")
        await _say(session, "caller", f"Fee {fee:,} rupay hai.")
        args["price"] = str(fee)
        result = await caller.run_tool(session, "propose_booking", args)
    if result["verdict"] == "explore":
        cheaper = max((budget or fee) - 500, (budget or fee) // 2)
        await _say(session, "agent", "Achha ji. Kya kisi aur doctor ki fee thori kam hai?")
        await _say(session, "caller", f"Ji, Dr. Sana ki fee {cheaper:,} rupay hai. Un ka bhi isi waqt slot khaali hai.")
        args["price"] = str(cheaper)
        result = await caller.run_tool(session, "propose_booking", args)
    return result


async def _booking_script(session: CallSession) -> None:
    request, profile = session.request, session.profile
    f, priv = caller._forms(profile), caller.privacy_for(session)
    name = profile.get("name", "user")
    service = (request.get("service") or "appointment").strip()
    when = caller.urdu_date(request.get("date"))
    earliest = policy.parse_time(request.get("earliest"))
    budget = policy.parse_amount(request.get("max_price"))
    fee = 3500 if budget and budget < 3500 else 2500
    they = "rahin" if f["user_can"] == "saktin" else "rahe"

    await _say(session, "agent", caller.greeting(session))
    await _say(session, "caller", f"Wa alaikum assalam. AI? Pehli dafa kisi AI se baat ho rahi hai. Woh khud call kyun nahi kar {they}?")
    await _say(session, "agent", f"Ji, main AI assistant hoon. {caller.why_line(session)} Kya aap meri madad kar sakte hain?")
    await _say(session, "caller", "Achha, theek hai. Bataiye, kis cheez ki appointment chahiye?")
    await _say(session, "agent", f"{service.capitalize()} ke liye, {when}, {urdu_window(request)} koi waqt mil sakta hai?")

    early = f"{max((earliest.hour if earliest else 17) - 1, 9):02d}:30"
    await _say(session, "caller", f"{urdu_time(early).capitalize()} ka slot khaali hai.")
    await _say(session, "agent", f"Achha ji, {urdu_time(early)}. Main un se confirm kar {f['me_ask']} hoon.")
    result, slot = await _offer(session, early, fee, budget), early
    if result["verdict"] in {"decline", "rejected_by_user"}:
        await _say(session, "agent", f"Maazrat, yeh waqt un ke liye theek nahi. {urdu_window(request).capitalize()} koi waqt hai?")
        slot = f"{(earliest.hour if earliest else 17):02d}:30"
        await _say(session, "caller", f"{urdu_time(slot).capitalize()} ho jayega.")
        await _say(session, "agent", f"Achha ji, {urdu_time(slot)}. Main un se confirm kar {f['me_ask']} hoon.")
        result = await _offer(session, slot, fee, budget)

    if result["verdict"] in {"accept", "approved_by_user"}:
        named = f", {name} ke naam se" if priv["name"] else ""
        await _say(session, "agent", f"Theek hai, {when}, {urdu_time(slot)}{named}.")
        await _ask_age(session, service)
        await _say(session, "agent", "Kuch saath lana ho ya pehle aana ho?")
        await _say(session, "caller", "Bas das minute pehle aa jayein.")
        await caller.run_tool(session, "relay_to_user", {"message_en": "Booked. Please arrive 10 minutes early.", "message_ur": "بکنگ ہو گئی۔ دس منٹ پہلے پہنچ جائیں۔"})
        await _say(session, "agent", "Bohat shukriya, Allah Hafiz.")
        await caller.run_tool(
            session,
            "finish_call",
            {
                "outcome": "booked",
                "summary_en": f"Booked for {policy.fmt_date(request.get('date'))} at {policy.fmt_time(policy.parse_time(slot))}. Arrive 10 minutes early.",
                "summary_ur": "اپائنٹمنٹ بک ہو گئی۔ دس منٹ پہلے پہنچ جائیں۔",
                "booking_date": request.get("date"),
                "booking_time": slot,
                "name_on_booking": name,
            },
        )
    elif result["verdict"] == "no_reply":
        await _say(session, "agent", f"Kya aap yeh slot pandrah minute ke liye rok sakte hain? Woh WhatsApp par confirm kar dein {'gi' if f['user_can'] == 'saktin' else 'ge'}.")
        await _say(session, "caller", "Ji theek hai, rok leta hoon.")
        await _say(session, "agent", "Bohat shukriya, Allah Hafiz.")
        await caller.run_tool(session, "finish_call", {"outcome": "message_taken", "summary_en": "They are holding the slot for 15 minutes. Confirm on WhatsApp.", "follow_up": "Confirm on WhatsApp"})
    else:
        await _say(session, "agent", "Koi baat nahi, shukriya. Allah Hafiz.")
        await caller.run_tool(session, "finish_call", {"outcome": "not_booked", "summary_en": "No suitable slot was booked."})


async def _ask_age(session: CallSession, service: str) -> None:
    """The receptionist asks something only the user knows: the user types the answer (or declines)."""
    f = caller._forms(session.profile)
    medical = re.search(r"doctor|dentist|lab|clinic|check", service, re.IGNORECASE)
    their_words = "Patient ki umar kya hai?" if medical else "Register ke liye un ki umar kya hai?"
    await _say(session, "caller", their_words + " Form mein likhni hai.")
    await _say(session, "agent", f"Ji, main un se pooch kar bata {f['me_tell']} hoon. Ek minute.")
    reply = await caller.run_tool(
        session,
        "ask_user",
        {
            "card": "form", "title": "They need your age", "question_en": "What is your age?", "question_ur": "آپ کی عمر کیا ہے؟",
            "their_words": their_words, "fields": [{"label": "Age", "type": "number", "placeholder": "Enter your age"}],
        },
    )
    if reply.get("declined"):
        await _say(session, "agent", f"Maazrat, woh yeh maloomat share nahi karna {f['user_want_neg']}.")
        await _say(session, "caller", "Koi baat nahi, umar ke baghair bhi ho jayega.")
    elif reply.get("answer"):
        answer = reply["answer"].strip()
        line = f"Ji, un ki umar {answer} saal hai." if answer.isdigit() else f"Ji, unhon ne bataya hai: {answer}."
        await _say(session, "agent", line)
        await _say(session, "caller", "Shukriya, likh liya.")
    else:
        await _say(session, "agent", "Un ka jawab abhi nahi aaya. Kya is ke baghair appointment ho sakti hai?")
        await _say(session, "caller", "Ji, koi masla nahi.")


async def _task_script(session: CallSession) -> None:
    """A free-text task: the other person offers two times and the agent shows a choice card it designed."""
    f = caller._forms(session.profile)
    await _say(session, "agent", caller.greeting(session))
    await _say(session, "caller", "Wa alaikum assalam. Ji, bataiye, kya kaam hai?")
    await _say(session, "agent", "Ji, main un ke kaam ke silsile mein pooch rahi hoon. Aap kab aa sakte hain?" if f["agent_female"] else "Ji, main un ke kaam ke silsile mein pooch raha hoon. Aap kab aa sakte hain?")
    await _say(session, "caller", "Kal subah das bajay ya shaam chaar bajay aa sakta hoon.")
    await _say(session, "agent", f"Ek minute, main un se pooch {f['me']} hoon.")
    reply = await caller.run_tool(
        session,
        "ask_user",
        {
            "card": "choice", "title": "Pick a time", "question_en": "They can come tomorrow at 10 am or 4 pm. Which suits you?",
            "their_words": "Kal subah das bajay ya shaam chaar bajay.",
            "options": [{"label": "Tomorrow 10 am"}, {"label": "Tomorrow 4 pm"}],
        },
    )
    choice = reply.get("answer")
    if choice:
        await _say(session, "agent", f"Ji, {choice} theek rahega.")
        await _say(session, "caller", "Theek hai, note kar liya.")
    else:
        await _say(session, "agent", "Main un se confirm kar ke aap ko dobara bata dungi." if f["agent_female"] else "Main un se confirm kar ke aap ko dobara bata dunga.")
    await _say(session, "agent", "Bohat shukriya, Allah Hafiz.")
    await caller.run_tool(
        session,
        "finish_call",
        {"outcome": "handled", "summary_en": f"They can come {choice}." if choice else "They offered tomorrow 10 am or 4 pm; nothing agreed yet.", "summary_ur": ""},
    )


async def _assist_script(session: CallSession) -> None:
    """Assisted call: the other person waits while the user types; the agent only says what was typed."""
    await _say(session, "agent", caller.greeting(session))
    await _say(session, "caller", "Wa alaikum assalam. Ji, main sun raha hoon, bataiye.")
    wait = max(2.0, 60 * get_settings().sim_speed)
    for _ in range(3):
        try:
            text = await asyncio.wait_for(session.user_replies.get(), timeout=wait)
        except asyncio.TimeoutError:
            break
        await _say(session, "agent", text)
        await _say(session, "caller", "Ji, theek hai. Aur kuch?")
    await _say(session, "agent", "Bohat shukriya, Allah Hafiz.")
    await caller.run_tool(session, "finish_call", {"outcome": "handled", "summary_en": "Assisted call: you led the conversation.", "summary_ur": ""})


async def _delivery_script(session: CallSession) -> None:
    f, ref = caller._forms(session.profile), caller.spoken_ref(session)
    await _say(session, "agent", caller.greeting(session))
    await _say(session, "caller", "Ji main Daraz ka rider bol raha hoon. Aap ka parcel hai, main gate pe khara hoon. Cash on delivery 2,350 rupay hain.")
    await caller.run_tool(
        session,
        "relay_to_user",
        {"message_en": "Daraz rider is at your gate with a parcel. Cash on delivery: Rs 2,350.", "message_ur": "دراز کا رائیڈر گیٹ پر ہے۔ کیش آن ڈیلیوری: 2,350 روپے۔", "urgent": True},
    )
    await _say(session, "agent", f"Ji, main {ref} ko bata {f['me']} hoon, ek minute.")
    try:
        reply = await asyncio.wait_for(session.user_replies.get(), timeout=max(1.0, 25 * get_settings().sim_speed))
        says = "keh rahi hain" if f["user_can"] == "saktin" else "keh rahe hain"
        await _say(session, "agent", f"{caller._cap(ref)} {says}: {reply}")
    except asyncio.TimeoutError:
        await agent_note(session, "Caller", "No reply from the user, following standing instructions.")
        coming = "aa rahi hain" if f["user_can"] == "saktin" else "aa rahe hain"
        await _say(session, "agent", f"Woh do minute mein {coming}, meharbani kar ke thora intezar kar lein.")
    await _say(session, "caller", "Theek hai, main wait kar raha hoon.")
    await _say(session, "agent", "Bohat shukriya, Allah Hafiz.")
    await caller.run_tool(
        session,
        "finish_call",
        {"outcome": "handled", "summary_en": "Daraz rider is waiting at the gate. Cash on delivery: Rs 2,350.", "summary_ur": "دراز کا رائیڈر گیٹ پر انتظار کر رہا ہے۔", "follow_up": "Go to the gate with Rs 2,350."},
    )


async def _refusal_script(session: CallSession) -> None:
    """The other person won't talk to an AI: explain once, then respect the no."""
    f, ref = caller._forms(session.profile), caller.spoken_ref(session)
    they = "rahin" if f["user_can"] == "saktin" else "rahe"
    await _say(session, "agent", caller.greeting(session))
    await _say(session, "caller", "Ji, main ne call ki thi. Magar yeh AI kya hai? Main AI se baat nahi karta.")
    await _say(session, "agent", f"Ji, main AI assistant hoon. Main {ref} ki taraf se sirf aap ki call ka jawab dene ke liye call kar {f['me']} hoon. Kya aap bata sakte hain ke aap ne kis liye call ki thi?")
    await _say(session, "caller", f"Woh khud baat kyun nahi kar {they}?")
    await _say(session, "agent", caller.why_line(session))
    await _say(session, "caller", "Nahi, mujhe AI se baat nahi karni. Main baad mein dekh loon ga.")
    await _say(session, "agent", f"Koi baat nahi, main samajh {f['me_can']} hoon. Aap ke waqt ka shukriya. Allah Hafiz.")
    await caller.run_tool(
        session,
        "finish_call",
        {
            "outcome": "refused",
            "summary_en": "They didn't want to talk to an AI assistant, so your assistant ended the call politely.",
            "summary_ur": "انہوں نے AI اسسٹنٹ سے بات کرنے سے انکار کیا، اس لیے کال شائستگی سے ختم کر دی گئی۔",
            "follow_up": "Send them a WhatsApp or text message instead.",
        },
    )
