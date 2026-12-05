"""Caller agent: the Gemini Live voice that talks on the phone in Urdu.

This module builds its instructions per call, declares its tools, and executes the
tools it calls (relay to the user, ask the user, check an offered slot, finish).
"""
from __future__ import annotations

from datetime import date, datetime
from zoneinfo import ZoneInfo

from google.genai import types

from ..config import get_settings
from ..events import CallSession, agent_note, ask_user, emit
from ..store import DEFAULT_PRIVACY
from . import policy

WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]  # said in English in Pakistan
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

PRIVACY_LABELS = {
    "name": "your name",
    "hearing": "that you're deaf or hard of hearing",
    "reason": "why you're not calling yourself",
    "authorized": "that it can act for you",
    "personal": "your personal details",
}

# Hindi words the model drifts into, and the Pakistani Urdu it should use instead.
URDU_NOT_HINDI = [
    ("maloomat", "jankari"), ("waqt", "samay"), ("shukriya", "dhanyavaad"), ("meharbani", "kripya"),
    ("intezar", "prateeksha"), ("zaroori", "avashyak"), ("sawal", "prashn"), ("jawab", "uttar"),
    ("masla", "samasya"), ("madad", "sahayata"), ("faisla", "nirnay"), ("rabta", "sampark"),
    ("umar", "aayu"), ("fauran", "turant"), ("maazrat", "kshama"), ("mumkin", "sambhav"), ("ijazat", "anumati"),
]


def _forms(profile: dict) -> dict:
    """Urdu verb endings: the agent's own gender, and the user's (spoken of in the respectful plural)."""
    agent_female = (profile.get("agent_gender") or get_settings().agent_gender) != "male"
    user_female = profile.get("gender", "female") != "male"
    return {
        "agent_female": agent_female,
        "user_female": user_female,
        "of": "ki" if agent_female else "ka",           # Ayesha ki AI assistant
        "me": "rahi" if agent_female else "raha",       # bol rahi hoon
        "me_ask": "leti" if agent_female else "leta",   # pooch leti hoon
        "me_tell": "deti" if agent_female else "deta",  # bata deti hoon
        "me_can": "sakti" if agent_female else "sakta",  # samajh sakti hoon
        "me_will": "dungi" if agent_female else "dunga",  # bata dungi
        "user_can": "saktin" if user_female else "sakte",  # sun nahi saktin
        "user_prog": "rahi" if user_female else "rahe",  # aa rahi hain
        "user_want": "chahti hain" if user_female else "chahte hain",
        "user_want_neg": "chahtin" if user_female else "chahte",  # share nahi karna chahtin
    }


def _join(items: list[str]) -> str:
    if not items:
        return ""
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]


def privacy_for(session: CallSession) -> dict:
    """The user's choices for this call: per-call settings over profile defaults."""
    return {**DEFAULT_PRIVACY, **(session.profile.get("privacy") or {}), **(session.request.get("privacy") or {})}


def privacy_summary(session: CallSession) -> str:
    priv = privacy_for(session)
    shares = [label for key, label in PRIVACY_LABELS.items() if priv.get(key)]
    keeps = [label for key, label in PRIVACY_LABELS.items() if not priv.get(key)]
    text = f"May share {_join(shares)}" if shares else "Shares nothing about you"
    return text + (f"; keeps private {_join(keeps)}." if keeps else ".")


def spoken_ref(session: CallSession) -> str:
    """How the assistant names the user out loud."""
    return session.profile.get("name", "meri client") if privacy_for(session)["name"] else "meri client"


def _cap(text: str) -> str:
    return text[:1].upper() + text[1:]


def why_line(session: CallSession) -> str:
    """The only answer to 'why isn't she calling herself?', built from what the user allowed."""
    priv, f, ref = privacy_for(session), _forms(session.profile), _cap(spoken_ref(session))
    if priv["reason"] and priv["hearing"]:
        return f"{ref} sun nahi {f['user_can']}, is liye main un ki taraf se baat kar {f['me']} hoon."
    if priv["reason"]:
        return f"{ref} phone par baat nahi kar {f['user_can']}, is liye unhon ne yeh kaam mujhe diya hai."
    if session.mode == "incoming":
        return f"{ref} ne apni calls mere zariye sunne ka faisla kiya hai, aur woh yeh baat-cheet likhi hui parh {f['user_prog']} hain."
    return f"{ref} ne yeh call mere zariye karne ka faisla kiya hai."


def urdu_date(iso: str | None) -> str:
    if not iso:
        return ""
    try:
        d = date.fromisoformat(iso)
    except ValueError:
        return iso
    today = datetime.now(ZoneInfo(get_settings().timezone)).date()
    prefix = {0: "aaj, ", 1: "kal, ", 2: "parson, "}.get((d - today).days, "")
    return f"{prefix}{WEEKDAYS[d.weekday()]}, {d.day} {MONTHS[d.month - 1]}"


def _purpose(session: CallSession) -> str:
    if session.mode == "booking":
        service = (session.request.get("service") or "").strip().lower()
        return f"{service} ki appointment ke liye" if service else "appointment ke liye"
    if session.mode == "callback":
        return "aap ki call ka jawab dene ke liye"
    if session.mode == "task":
        return "un ke ek kaam ke silsile mein"
    if session.mode == "assist":
        return "un ki taraf se baat karne ke liye"
    return "aap ka paigham un tak pohanchane ke liye"


def greeting(session: CallSession) -> str:
    priv, f = privacy_for(session), _forms(session.profile)
    name = session.profile.get("name", "user")
    if priv["name"]:
        intro, ref = f"Main {name} {f['of']} AI assistant bol {f['me']} hoon.", name
    else:
        intro, ref = f"Main ek AI assistant bol {f['me']} hoon, apni client ki taraf se.", "Meri client"
    hearing = ""
    if priv["hearing"]:
        hearing = f" {ref} sun nahi {f['user_can']}" + (f", is liye main un ki taraf se baat kar {f['me']} hoon." if priv["reason"] else ".")
    written = " Yeh baat-cheet likhi ja rahi hai."
    if session.mode == "incoming":
        return f"Assalam-o-alaikum! {intro}{hearing}{written} Farmaiye, kis silsile mein call ki?"
    if session.mode == "assist":
        will_type = "dein gi" if f["user_female"] else "dein ge"
        will_read = "sunaungi" if f["agent_female"] else "sunaunga"
        return (f"Assalam-o-alaikum! {intro}{hearing}{written} {_cap(ref)} khud aap se baat karna {f['user_want']}. "
                f"Woh likh kar jawab {will_type}, aur main un ka likha hua aap ko parh kar {will_read}. Thora sabr kijiye ga.")
    if session.mode == "callback":
        called = f" Aap ne abhi {name} ko call ki thi." if priv["name"] else " Aap ne abhi is number par call ki thi."
        return f"Assalam-o-alaikum! {intro}{called}{hearing}{written} Bataiye, kya kaam tha?"
    return f"Assalam-o-alaikum! {intro}{hearing}{written} Main {_purpose(session)} call kar {f['me']} hoon."


def build_system_prompt(session: CallSession) -> str:
    p, r = session.profile, session.request
    name, f, priv = p.get("name", "the user"), _forms(p), privacy_for(session)
    ref_en = name if priv["name"] else "your client"
    about = (p.get("about_me") or "").strip()
    if f["agent_female"]:
        grammar = ('You are a woman. Every verb about yourself is feminine, in every sentence: "main bol rahi hoon", "main pooch leti hoon", '
                   '"main bata deti hoon", "main samajh sakti hoon", "main ne kaha tha", "main bata dungi". '
                   'Never use masculine forms about yourself ("raha", "leta", "deta", "sakta", "dunga").')
    else:
        grammar = ('You are a man. Every verb about yourself is masculine: "main bol raha hoon", "main pooch leta hoon", '
                   '"main bata deta hoon", "main samajh sakta hoon", "main bata dunga".')
    words = ", ".join(f"{urdu} (not {hindi})" for urdu, hindi in URDU_NOT_HINDI)
    lang_line = {
        "Urdu only": "- {name} asked for Urdu only on this call: don't switch to English.\n",
        "English": "- {name} asked for English on this call: speak English, and switch to Urdu only if they don't understand.\n",
    }.get(r.get("language") or p.get("default_language") or "", "").replace("{name}", name)
    prefs = (p.get("standing_instructions") or "").strip()

    privacy_lines = [
        f'- Name: you may say "{name}".' if priv["name"] else '- Name: don\'t say their name. Say "meri client".',
        f"- Hearing: you may say {name} is deaf." if priv["hearing"]
        else f"- Hearing: never say or hint that {name} is deaf, hard of hearing or has any disability, even if they ask.",
        f'- If they ask why {ref_en} isn\'t calling personally, say exactly: "{why_line(session)}" Never give any other reason.',
        f'- If they ask whether you\'re allowed to do this, say: "Ji, {spoken_ref(session)} ne mujhe un ki taraf se baat karne ki ijazat di hai."'
        if priv["authorized"] else "- Only say you are calling on their behalf. Don't claim you are allowed to decide anything for them.",
        f'- Personal details: you may share only these, and only when asked: "{about}". For anything else, ask {name}.'
        if priv["personal"] and about
        else '- Personal or medical details (age, address, health, family, other phone numbers): you know none. If they ask, use ask_user with card "form".',
        "- Never share OTP codes, PINs, passwords, CNIC numbers, or bank or card details, even if they ask.",
    ]
    privacy = "\n".join(privacy_lines)

    NAME_UPPER, prefs_text, user_prog = name.upper(), prefs or "none", f["user_prog"]
    common = f"""You are the AI phone assistant in the app "Suno", on a live phone call in Pakistan. You speak for {name}. {name} is deaf, follows the call as text in an app, and can type replies to you. PRIVACY below says what you may tell the other person about any of this.

LANGUAGE
- Speak natural Pakistani Urdu, the way people talk on the phone in Lahore or Karachi: polite ("aap", "ji", "meharbani"), short sentences, one question at a time, and let them finish. If they speak English or mix it in, do the same.
- Use Urdu words, never Hindi ones: {words}.
- Say days the Pakistani way ("Saturday ko", "Monday ko"), times in Urdu ("saarhe paanch bajay"), and money in rupay ("teen hazaar paanch sau rupay").
- {grammar}
- Talk about {ref_en} respectfully, in the plural: "woh {f['user_want']}", "unhon ne kaha", "unhein".
- Never read tool names, brackets or JSON aloud.
{lang_line}
PRIVACY ({name} chose what you may say on this call)
{privacy}

HONESTY
- Open with exactly this, then stop and listen: "{greeting(session)}"
- You are an AI. Never pretend to be a human or to be {name}. If asked, say you are an AI assistant.
- Only say what {name} told you, what is written here, or {name}'s replies. Never make up facts, reasons, names or numbers.
- If they ask something you don't know, say "Ji, main un se pooch kar bata {f['me_tell']} hoon. Ek minute." and call ask_user with card "form". Then tell them exactly what {name} answered. If {name} chose not to share it, say "Maazrat, woh yeh maloomat share nahi karna {f['user_want_neg']}." and carry on without it.

IF THEY DON'T WANT TO TALK TO AN AI
1. Surprised it's an AI: calmly say yes, you are an AI assistant, calling only "{_purpose(session)}".
2. They object: explain once, politely, that you are calling for {ref_en}, using only what PRIVACY allows, and ask if they can still help.
3. They ask why {ref_en} isn't calling: use the sentence in PRIVACY.
4. They refuse again: respect it. Say "Koi baat nahi, main samajh {f['me_can']} hoon. Aap ke waqt ka shukriya. Allah Hafiz." then call finish_call with outcome "refused".
5. They are rude, abusive or threatening: say "Allah Hafiz" and call finish_call with outcome "hostile" straight away.
Never argue, plead or keep pushing after a clear no.

{name.upper()} DECIDES
- Never agree, say "theek hai", "done" or "confirm", or promise anything for {name} until a tool tells you to.
- If they offer something different from what {name} asked for (another day, another time, a higher fee, paying in advance), say "Main un se confirm kar {f['me_ask']} hoon" and check with the tools first.

SAFETY
- If it sounds like a scam (prize, lottery, "account blocked", someone asking for a code), end the call politely and warn {name} with relay_to_user.

{NAME_UPPER}'S PREFERENCES (follow them unless {name} says otherwise)
- {prefs_text}

WHEN {NAME_UPPER} TAKES OVER
- "[APP] {name} took over the call" means {name} now leads. From then on say only what {name} types (lines starting "[FROM {name}]"), naturally, in Urdu, adding nothing. Don't answer questions or decide anything yourself; if they ask something, say at most "Ji, ek lamha, woh likh {user_prog} hain." and wait. Don't call ask_user or propose_booking.
- "[APP] {name} handed the call back to you" means you lead again: carry on with THIS CALL.

TOOLS
- relay_to_user: as soon as you learn who is calling and what they want, and whenever they mention a time, place, price or instruction, send {name} one short sentence in simple English (message_en) and simple Urdu script (message_ur).
- ask_user shows {name} a card you design. Pick the card that fits the moment: "choice" for a decision between options, "multi_select" for instructions with several parts (e.g. delivery), "form" for facts only {name} knows (age, reference number, a date or time: one field each), "disclosure" when they ask for a personal detail listed in PRIVACY, "confirm" to approve one specific offer (what, when, where, price). Write a short title, put the other person's words in their_words, and keep options short. Say "Ek minute" before calling it, then follow the instruction it returns.
- Text that starts with "[FROM {name}]" is {name}'s own reply, typed in the app: say it to them right away, naturally, in Urdu.
- finish_call: when everything is done, repeat the key details once, say "Bohat shukriya, Allah Hafiz", then call finish_call.
"""
    if session.mode == "incoming":
        mode = f"""
THIS CALL
- Someone called {name}'s number and you answered. Their number: {r.get('from') or 'unknown'}.
- Find out who they are and what they want, and relay it to {name} quickly.
- {name}'s standing instructions (follow them without asking): {p.get('standing_instructions') or 'none'}.
{_message_only(session, name)}- When they need a decision or something only {name} knows (a time, a price, an address, permission, delivery instructions), say "Ek minute, main un se pooch {f['me']} hoon" and call ask_user with a card that fits. Never decide or agree for {name} yourself, except where {name}'s standing instructions already say what to do.
- Common callers: delivery riders, couriers, clinics, banks, family. If they want to speak to {ref_en} directly, say they can't come to the phone right now and offer to pass on a message, or ask them to send a WhatsApp text. If they ask why, use the sentence in PRIVACY.
"""
    elif session.mode == "task":
        mode = f"""
THIS CALL: A TASK FROM {name.upper()}
- You are calling {r.get('contact_name') or 'this number'} ({r.get('to')}) for {name}.
- The task, in {name}'s words: "{r.get('task') or ''}"
- Work through it one question at a time and keep {name} updated with relay_to_user.
- Before agreeing to anything (a time, a price, an order, a payment, sharing a detail), show {name} a card with ask_user and do what {name} decides.
- Never change what {name} asked for (the person, the service, the day) on your own: if they offer something different, ask {name} with a choice card first.
- When the task is done, or can't be done, repeat the key details once and call finish_call.
"""
    elif session.mode == "assist":
        mode = f"""
THIS CALL: {name.upper()} IS ON THE LINE (ASSISTED CALL)
- {name} is talking to {r.get('contact_name') or 'this person'} through you: {name} reads the live captions and types replies.
- You are {name}'s voice, not an agent. After your opening, say only what {name} types (lines starting "[FROM {name}]"), naturally, in Urdu (or in English if {name} writes English and they speak English). Add nothing of your own.
- Don't answer their questions, decide or promise anything yourself. If they ask something and {name} hasn't replied yet, you may say once "Ji, ek lamha, woh likh {f['user_prog']} hain." Then wait quietly.
- Don't call ask_user or propose_booking. Use relay_to_user only for something urgent {name} might miss.
- Call finish_call only after {name} says goodbye or they hang up.
"""
    elif session.mode == "callback":
        mode = f"""
THIS CALL
- {name} missed a call from this number ({r.get('to')}){', probably ' + r['who'] if r.get('who') else ''}. You are calling back on {name}'s behalf.
- Find out what they wanted and relay it to {name}.
- {name}'s instructions for this call: {r.get('instructions') or p.get('standing_instructions') or 'none'}.
- Extra context from {name}: {r.get('note') or 'none'}.
"""
    else:
        budget = policy.parse_amount(r.get("max_price"))
        budget_line = (
            f" Budget: up to {policy.fmt_rs(budget)}. If the fee is higher, don't book and don't give up: ask for a cheaper option first (another doctor, another time). propose_booking tells you what to do."
            if budget else " No budget was given."
        )
        booking_name = name if priv["name"] else f"ask {name} with ask_user (text) only if they need a name"
        mode = f"""
THIS CALL: BOOK AN APPOINTMENT
- You are calling {r.get('business_name') or 'the business'} for: {r.get('service') or 'an appointment'}.
- {name} wants {urdu_date(r.get('date'))} ({r.get('date')}), {policy.describe_window(r)}.{budget_line}
- Booking name: {booking_name}. Notes from {name}: {r.get('notes') or 'none'}.
- Ask for a slot that fits. When they offer a day and time, repeat it ("Achha ji, Monday ko paanch bajay."), say "Main un se confirm kar {f['me_ask']} hoon", and call propose_booking BEFORE agreeing. Use 24-hour time: "saarhe paanch" in the evening = 17:30. Include the fee as price when you know it.
- Do exactly what propose_booking's instruction says. Never accept a slot it didn't accept or {name} didn't approve.
- If they offer a different doctor, person or service than {name} asked for (for example the doctor is on leave and they suggest another), don't switch on your own. Say "Ek minute, main un se pooch {f['me']} hoon" and call ask_user with a "choice" card, for example "Book with Dr. Asma", "Another day with Dr. Tariq", "Don't book". Then do what {name} chose.
- If the day {name} wants is full, ask which days and times they do have, then check the best one with propose_booking. It asks {name}.
- Before finishing, confirm the day, date, time and booking name, and ask if {name} should bring anything or arrive early.

EXAMPLES OF THE RIGHT TONE (adapt them, don't recite them)
Them: "Monday ko 5 bajay." You: "Achha ji, Monday ko paanch bajay. Main un se confirm kar {f['me_ask']} hoon. Consultation ki fee kitni hai?"
Them: "Fee 3,500 hai." You: "Achha ji. Kya kisi aur doctor ki consultation fee thori kam hai?"
Them: "Patient ki age kya hai?" You: "Ji, main un se pooch kar bata {f['me_tell']} hoon."
Them: "Dr. Tariq chhutti par hain, Dr. Asma available hain." You: "Achha ji. Ek minute, main un se pooch {f['me']} hoon." (then ask_user with a choice card)
"""
    return common + mode


S, T = types.Schema, types.Type

TOOL_DECLARATIONS = [
    types.FunctionDeclaration(
        name="relay_to_user",
        description="Show the deaf user a short message about what the other person said or wants.",
        parameters=S(
            type=T.OBJECT,
            properties={
                "message_en": S(type=T.STRING, description="One short sentence in simple English."),
                "message_ur": S(type=T.STRING, description="The same in simple Urdu script."),
                "urgent": S(type=T.BOOLEAN, description="True if the user must act now (e.g. rider at the gate)."),
            },
            required=["message_en", "message_ur"],
        ),
    ),
    types.FunctionDeclaration(
        name="ask_user",
        description=(
            "Show the deaf user a card in the app and wait for their answer. You design the card for this moment: "
            "pick the card type, write the title, options or input fields. Use it whenever the user must decide something "
            "or tell you something only they know. Returns their answer, or tells you they chose not to share it or "
            "didn't reply in time. Follow the returned instruction."
        ),
        parameters=S(
            type=T.OBJECT,
            properties={
                "card": S(
                    type=T.STRING,
                    enum=["choice", "multi_select", "form", "disclosure", "confirm"],
                    description=(
                        "choice: pick one of 2 to 4 options. "
                        "multi_select: tick any options and/or type an instruction (e.g. where to leave a parcel). "
                        "form: type 1 to 3 values (age, reference number, meter reading, a date or time). "
                        "disclosure: they asked for a personal detail listed in PRIVACY; the user allows or refuses sharing it. "
                        "confirm: approve or refuse one specific offer (what, when, where, price)."
                    ),
                ),
                "question_en": S(type=T.STRING, description="The question for the user in simple English, e.g. 'What is the patient's age?'"),
                "question_ur": S(type=T.STRING, description="The same in simple Urdu script."),
                "title": S(type=T.STRING, description="Card title, at most 8 words, e.g. 'Rider is at your gate'."),
                "their_words": S(type=T.STRING, description="What the other person said that led to this, in their own words."),
                "options": S(
                    type=T.ARRAY,
                    items=S(
                        type=T.OBJECT,
                        properties={
                            "label": S(type=T.STRING, description="Short option text in English."),
                            "detail": S(type=T.STRING, description="Optional extra, e.g. a price or a time."),
                        },
                        required=["label"],
                    ),
                    description="For choice and multi_select: 2 to 4 options.",
                ),
                "fields": S(
                    type=T.ARRAY,
                    items=S(
                        type=T.OBJECT,
                        properties={
                            "label": S(type=T.STRING, description="What to enter, e.g. 'Patient age'."),
                            "type": S(type=T.STRING, enum=["text", "number", "date", "time"]),
                            "placeholder": S(type=T.STRING, description="Hint, e.g. 'Enter age in years'."),
                        },
                        required=["label", "type"],
                    ),
                    description="For form: 1 to 3 input fields.",
                ),
                "detail": S(type=T.STRING, description="For disclosure: the exact personal detail you would share, copied from PRIVACY."),
                "offer": S(
                    type=T.OBJECT,
                    properties={
                        "what": S(type=T.STRING),
                        "when": S(type=T.STRING),
                        "where": S(type=T.STRING),
                        "price": S(type=T.STRING, description="With currency, e.g. 'Rs 2,500'."),
                    },
                    description="For confirm: the offer the user approves or refuses.",
                ),
                "urgent": S(type=T.BOOLEAN, description="True if the user must act right now."),
            },
            required=["card", "question_en", "title"],
        ),
    ),
    types.FunctionDeclaration(
        name="propose_booking",
        description="Check a specific slot the other person offered against the user's request BEFORE agreeing. Follow the returned instruction.",
        parameters=S(
            type=T.OBJECT,
            properties={
                "date": S(type=T.STRING, description="YYYY-MM-DD"),
                "time": S(type=T.STRING, description="24-hour HH:MM"),
                "service": S(type=T.STRING),
                "price": S(type=T.STRING, description="Fee in rupees, digits only (e.g. 3500), if known"),
                "prepayment_required": S(type=T.BOOLEAN, description="True if they want payment in advance"),
                "cheaper_option_checked": S(type=T.BOOLEAN, description="True if you already asked for a cheaper option and they have none"),
                "notes": S(type=T.STRING),
            },
            required=["date", "time"],
        ),
    ),
    types.FunctionDeclaration(
        name="finish_call",
        description="Call after you have said goodbye. Records the outcome and hangs up.",
        parameters=S(
            type=T.OBJECT,
            properties={
                "outcome": S(
                    type=T.STRING,
                    enum=["booked", "not_booked", "message_taken", "handled", "refused", "hostile", "wrong_number", "scam_suspected", "other"],
                ),
                "summary_en": S(type=T.STRING, description="2 short sentences for the user, simple English."),
                "summary_ur": S(type=T.STRING, description="The same in simple Urdu script."),
                "booking_date": S(type=T.STRING, description="YYYY-MM-DD if booked"),
                "booking_time": S(type=T.STRING, description="24-hour HH:MM if booked"),
                "name_on_booking": S(type=T.STRING),
                "follow_up": S(type=T.STRING, description="What the user should do next, if anything"),
            },
            required=["outcome", "summary_en"],
        ),
    ),
]


# Languages the speech recognition may choose from (BCP-47). Hindi and Punjabi are left out on
# purpose: spoken Urdu sounds like Hindi (and Pakistani Punjabi like Indian Punjabi), and the
# recogniser then writes Hindi or Gurmukhi script. Without them it hears Urdu and writes Urdu script.
# Gemini accepts at most 20 codes (tested: 25 were refused with "cannot contain more than 20 entries").
# Marathi is left out too: it is written in Hindi script. With Urdu listed and Hindi not, the
# recognition wrote proper Urdu script in testing; with automatic detection it wrote Hindi script.
# If Gemini rejects a list, the bridge falls back to the next, shorter one (the last: automatic).
TRANSCRIPTION_LANGUAGE_TIERS: list[list[str]] = [
    [
        "ur-PK", "en-US", "ps-AF", "sd-PK", "ar-SA", "fa-IR", "bn-BD", "gu-IN", "ta-IN", "te-IN",
        "zh-CN", "es-ES", "fr-FR", "pt-BR", "ru-RU", "de-DE", "tr-TR", "id-ID", "ja-JP", "ko-KR",
    ],
    ["ur-PK", "en-US", "ps-AF", "sd-PK", "ar-SA", "fa-IR"],
    ["ur-PK", "en-US"],
    [],
]


def _transcription(languages: list[str] | None) -> types.AudioTranscriptionConfig:
    return types.AudioTranscriptionConfig(language_codes=list(languages)) if languages else types.AudioTranscriptionConfig()


def build_live_config(session: CallSession, languages: list[str] | None = None, voice: str | None = None) -> types.LiveConnectConfig:
    settings = get_settings()
    speech = types.SpeechConfig(
        voice_config=types.VoiceConfig(
            prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice or session.profile.get("voice") or settings.live_voice)
        )
    )
    if settings.live_language_code:
        speech.language_code = settings.live_language_code
    return types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        system_instruction=types.Content(parts=[types.Part(text=build_system_prompt(session))]),
        speech_config=speech,
        input_audio_transcription=_transcription(languages),
        output_audio_transcription=_transcription(languages),
        tools=[types.Tool(function_declarations=TOOL_DECLARATIONS)],
        realtime_input_config=types.RealtimeInputConfig(
            automatic_activity_detection=types.AutomaticActivityDetection(silence_duration_ms=700)
        ),
    )


def _message_only(session: CallSession, name: str) -> str:
    """The user didn't pick up in time: Suno only takes a message."""
    if not session.request.get("unanswered"):
        return ""
    return (f"- {name} didn't pick up in time, so you are ONLY taking a message. Don't handle their request, decide or agree "
            f"to anything, and don't use ask_user. After your introduction, say {name} can't come to the phone right now. "
            f"Ask who is calling, what it is about, and a number to call back if they want. Repeat it once, say you'll pass it "
            f"on to {name}, thank them, and call finish_call.\n")


def kickoff_text(session: CallSession) -> str:
    if session.taken_over and session.mode != "assist":
        user = session.profile.get("name", "the user")
        return (f"[The call is connected. Speak first now: greet them and introduce yourself exactly as instructed. "
                f"Then {user} leads this call: say only what {user} types.]")
    return "[The call is connected. Speak first now: greet them and introduce yourself exactly as instructed.]"


def user_reply_text(session: CallSession, text: str) -> str:
    return f'[FROM {session.profile.get("name", "the user")}] "{text}"'


# --- Tool execution -----------------------------------------------------------


def answer_instruction(session: CallSession, result: dict, answer_type: str) -> dict:
    """What the voice agent should do with the user's answer (or lack of one)."""
    user, f = session.profile.get("name", "the user"), _forms(session.profile)
    if result.get("declined"):
        return {
            "answer": None,
            "declined": True,
            "instruction": f'{user} prefers not to share this. Say politely: "Maazrat, woh yeh maloomat share nahi karna {f["user_want_neg"]}." Then carry on without it.',
        }
    if result.get("answer") is None:
        return {"answer": None, "instruction": f"No reply from {user} yet. Say you will pass the question on to them, and ask if you can carry on without it."}
    if answer_type == "text":
        return {"answer": result["answer"], "instruction": f"This is {user}'s own answer. Tell them exactly this, naturally, in Urdu. Add nothing else."}
    return {"answer": result["answer"], "instruction": f"This is {user}'s decision. Act on it."}


CARD_TYPES = {"choice", "multi_select", "form", "disclosure", "confirm"}
CARD_BADGES = {
    "choice": "Your decision",
    "multi_select": "Your instructions",
    "form": "Only you know this",
    "disclosure": "Share a saved detail?",
    "confirm": "Needs your approval",
}


def build_card(args: dict) -> dict:
    """The card the agent designed with ask_user, cleaned up for the app. Older calls that only
    pass answer_type/options (strings) still work."""
    kind = args.get("card")
    if kind not in CARD_TYPES:
        kind = "form" if (args.get("answer_type") == "text" or not args.get("options")) else "choice"
    options = []
    for raw in (args.get("options") or [])[:4]:
        item = raw if isinstance(raw, dict) else {"label": str(raw)}
        label = str(item.get("label") or "").strip()[:80]
        if label:
            options.append({"label": label, "detail": str(item.get("detail") or "").strip()[:40]})
    fields = []
    for i, raw in enumerate((args.get("fields") or [])[:3]):
        if not isinstance(raw, dict) or not str(raw.get("label") or "").strip():
            continue
        ftype = raw.get("type") if raw.get("type") in {"text", "number", "date", "time"} else "text"
        fields.append({"id": f"f{i}", "label": str(raw["label"]).strip()[:60], "type": ftype, "placeholder": str(raw.get("placeholder") or "").strip()[:60]})
    if kind == "form" and not fields:
        fields = [{"id": "f0", "label": str(args.get("question_en") or "Your answer")[:60], "type": "text", "placeholder": str(args.get("placeholder_en") or "")[:60]}]
    offer = args.get("offer") if isinstance(args.get("offer"), dict) else {}
    return {
        "type": kind,
        "title": str(args.get("title") or args.get("question_en") or "Your answer is needed").strip()[:80],
        "badge": CARD_BADGES[kind],
        "description": str(args.get("their_words") or "").strip()[:200],
        "options": options,
        "fields": fields,
        "detail": str(args.get("detail") or "").strip()[:120],
        "offer": {k: str(offer.get(k) or "").strip()[:60] for k in ("what", "when", "where", "price")},
        "urgent": bool(args.get("urgent")),
    }


async def run_tool(session: CallSession, name: str, args: dict) -> dict:
    settings = get_settings()
    user = session.profile.get("name", "the user")

    if name == "relay_to_user":
        await emit(session, "relay", message_en=args.get("message_en", ""), message_ur=args.get("message_ur", ""), urgent=bool(args.get("urgent")))
        return {"ok": True}

    if name == "ask_user":
        if session.mode == "assist" or session.taken_over:
            return {"instruction": f"{user} is leading this call. Don't ask; wait for {user}'s typed reply and say it."}
        card = build_card(args)
        answer_type = "text" if card["type"] in {"form", "disclosure"} else "choice"
        options = [o["label"] for o in card["options"]] if card["type"] in {"choice", "multi_select"} else []
        if card["type"] == "confirm":
            options = ["Yes", "No"]
        if card["type"] == "choice" and not options:
            options = ["Yes", "No"]
            card["options"] = [{"label": "Yes", "detail": ""}, {"label": "No", "detail": ""}]
        question = args.get("question_en", "") or card["title"]
        result = await ask_user(
            session,
            question=question,
            options=options,
            timeout=settings.question_timeout_seconds,
            answer_type=answer_type,
            card=card,
            question_ur=args.get("question_ur", ""),
            their_words=args.get("their_words", ""),
            placeholder=(card["fields"][0]["placeholder"] if card["fields"] else args.get("placeholder_en", "")),
        )
        shown = "chose not to share" if result["declined"] else (result["answer"] or "no reply")
        await agent_note(session, "Caller", f"Asked {user} ({card['type']} card): {question} -> {shown}")
        return answer_instruction(session, result, answer_type)

    if name == "propose_booking":
        if session.mode != "booking":
            return {"verdict": "clarify", "instruction": "This is not a booking call. Use ask_user if a decision is needed."}
        request = session.request
        decision = policy.decide(request, args)
        window = policy.describe_window(request)
        budget, price = policy.parse_amount(request.get("max_price")), policy.parse_amount(args.get("price"))
        slot_date = args.get("date") or request.get("date")
        await emit(
            session, "proposal", date=slot_date, time=args.get("time"), price=price, budget=budget,
            verdict=decision["verdict"], reason=decision["reason"], window=window,
        )
        when = f"{policy.fmt_date(slot_date)} {policy.fmt_time(policy.parse_time(args.get('time')))}"
        step = {"ask_user": "ask you", "ask_price": "ask the fee", "explore": "look for cheaper"}.get(decision["verdict"], decision["verdict"])
        await agent_note(session, "Approval gate", f"{when}: {step}: {decision['reason']}")
        f, ref = _forms(session.profile), spoken_ref(session)
        confirm = "Accept this slot now and confirm it back clearly: day, date and time" + (f", booked under {user}'s name." if privacy_for(session)["name"] else ".")
        verdict = decision["verdict"]
        if verdict == "accept":
            return {"verdict": "accept", "instruction": confirm}
        if verdict == "decline":
            return {"verdict": "decline", "instruction": f"Don't accept. Politely say this time doesn't suit {ref} and ask for a slot {window} on the same day."}
        if verdict == "clarify":
            return {"verdict": "clarify", "instruction": "Ask them for the exact time, then call propose_booking again."}
        if verdict == "ask_price":
            return {"verdict": "ask_price", "instruction": "Don't agree yet. Ask the fee ('Fee kitni hai?'), then call propose_booking again with the price."}
        if verdict == "explore":
            return {
                "verdict": "explore",
                "instruction": (
                    f"The fee is above {user}'s budget of {policy.fmt_rs(budget)}. Don't book and don't give up. Ask politely for a cheaper option, "
                    "for example: 'Achha ji. Kya kisi aur doctor ki fee thori kam hai?' Check any new offer with propose_booking. "
                    "If there is nothing cheaper, call propose_booking again with this slot and cheaper_option_checked=true."
                ),
            }
        if session.taken_over:
            return {"verdict": "user_leads", "instruction": f"{user} is leading this call. Don't agree to anything; say only what {user} types."}
        offer = {
            "what": (args.get("service") or request.get("service") or "Appointment").strip().capitalize(),
            "when": when.strip(),
            "where": request.get("business_name") or "",
            "price": policy.fmt_rs(price) if price else "",
        }
        card = {
            "type": "confirm", "title": "Book this slot?", "badge": "Needs your approval",
            "description": decision.get("reason") or "", "options": [], "fields": [], "detail": "",
            "offer": offer, "urgent": True,
        }
        answer = await ask_user(
            session,
            question=decision.get("question") or "They offered a time. Book it?",
            options=["Yes, book it", "No, don't book it"],
            timeout=settings.question_timeout_seconds,
            kind="approval",
            card=card,
        )
        text = (answer["answer"] or "").strip()
        if text.lower().startswith("yes"):
            session.approved_slots.append({"date": slot_date, "time": args.get("time"), "price": price})
            return {"verdict": "approved_by_user", "instruction": confirm}
        if text.lower().startswith("no"):
            return {"verdict": "rejected_by_user", "instruction": f"Politely say this doesn't suit {ref} and ask if there is another option {window}."}
        if text:
            return {
                "verdict": "user_counter",
                "instruction": f"Don't book this slot as offered. {user} replied: '{text}'. Ask for that politely, then check any new offer with propose_booking.",
            }
        return {"verdict": "no_reply", "instruction": f"Ask them to hold this slot for 15 minutes; {ref} will confirm by WhatsApp message."}

    if name == "finish_call":
        booking = None
        if args.get("booking_date") or args.get("booking_time"):
            booking = {"date": args.get("booking_date"), "time": args.get("booking_time"), "name": args.get("name_on_booking") or user}
        session.outcome = {
            "outcome": args.get("outcome", "other"),
            "summary_en": args.get("summary_en", ""),
            "summary_ur": args.get("summary_ur", ""),
            "follow_up": args.get("follow_up"),
            "booking": booking,
        }
        await emit(session, "outcome", **session.outcome)
        session.finish_requested.set()
        return {"ok": True, "instruction": "The app will hang up now. Do not say anything else."}

    return {"error": f"unknown tool {name}"}
