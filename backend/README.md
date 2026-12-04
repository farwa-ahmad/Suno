# Suno (سنو)

Suno ("listen" in Urdu) is an Urdu-speaking phone assistant for deaf people in Pakistan. It answers calls to the user's number, calls people back, and books appointments, while the deaf user follows every call as live text and replies by tapping or typing. The user decides what the assistant may say about them, and approves anything they didn't ask for.

Built for the "Agents of Change" hackathon on Google Cloud: Gemini Live for the phone voice, Gemini for intake and verification, Cloud Run, Firestore, and Twilio for the phone line.

## What the agents do

| Agent | Job | Where |
|---|---|---|
| Intake | Turns "Kal shaam 5 ke baad" into Sat 5 Dec, after 5:00 PM (Gemini, with a rule-based fallback) and shows it back before calling | `app/agents/intake.py` |
| Caller | The Gemini Live voice on the phone: says it's an AI assistant, speaks Pakistani Urdu in the feminine, relays what the other person wants, says the user's replies, asks the user for anything it doesn't know, and only says what the user's privacy choices allow | `app/agents/caller.py` |
| Approval gate | Plain code, not an LLM: checks every offered slot against the user's day, time window and budget; accepts, declines, asks the fee, asks for something cheaper, or asks the user | `app/agents/policy.py` |
| Verifier | After the call, re-reads the whole transcript, extracts what the other side actually agreed to, cross-checks it (including slots the user approved), and flags anything the assistant said that the user didn't allow | `app/agents/verifier.py` |

The phone audio bridge (`app/bridge.py`) connects Twilio Media Streams (8 kHz mu-law) to the Gemini Live API (16 kHz in, 24 kHz out). The same code also serves the browser test line.

## Three ways to make a call

- **Phone call**: real calls through Twilio. Incoming calls arrive when you forward your SIM to the Twilio number.
- **Browser test line** (`/line.html`): open it on a second phone or laptop and talk to the assistant through the microphone. No phone network or Twilio needed, so you can test the voice agent right after deploying. Use headphones.
- **Rehearsal**: scripted calls that run the real tools, approval gate and verifier, with no voice. Always labelled "Rehearsal" in the app. On the home screen, "Rehearse a call" offers three scenes: a rider at the gate; a booking that turns down 4:30, asks for a cheaper fee and asks you to type your age; and someone who won't talk to an AI.

## Product principles

- **Accessibility:** independence, not another person's help.
- **Autonomy:** the assistant handles routine conversations without constant supervision.
- **Consent:** the user controls commitments and personal information.
- **Adaptability:** it handles unexpected questions, objections and alternative offers.
- **Localization:** natural Pakistani Urdu, English and mixed-language conversation.
- **Transparency:** it never pretends to be human and never makes up information.

## Your information, your choice

Before each call (defaults in Settings) the user chooses what the assistant may say:

| Choice | Off (default unless noted) | On |
|---|---|---|
| My name (on by default) | Says "meri client" | Uses the name |
| That I'm deaf or hard of hearing | Never says or hints at it | Says it in the greeting |
| Why I can't make the call myself | "She decided to make this call through me." | "She can't talk on the phone" (or, with the previous choice on, that she can't hear) |
| That my assistant may act for me (on by default) | Only says it's calling on her behalf | Says she gave it permission |
| My personal or medical details | Knows none: asks the user each time | May share the details saved in Settings. If this is off, the model never even receives them |

When the other side asks something only the user knows ("Patient ki age kya hai?"), the assistant says "Ji, main un se pooch kar bata deti hoon", and the user sees the question with the receptionist's own words. They can type the answer or tap **Don't share**. After the call, the verifier flags it if the assistant mentioned the user's hearing without permission.

## When someone won't talk to an AI

| Situation | What the assistant does |
|---|---|
| Surprised it's an AI | Explains what it's calling about |
| Objects | Explains once why it's calling for the user, within the privacy choices |
| Asks why the user can't call | Gives only the reason the user allowed |
| Refuses again | Respects it, says goodbye, outcome "refused" |
| Becomes hostile | Says Allah Hafiz and ends the call at once |
| Call unsuccessful | The app shows "Reach them another way": a drafted message for WhatsApp, SMS or copying |

## What we fixed after testing the raw model in AI Studio

| Test | Raw model | Fix |
|---|---|---|
| Respecting a refusal | Kept pushing | Refusal steps above, with "refused" and "hostile" outcomes |
| Privacy | Said the user has trouble communicating | Privacy choices; fixed sentences for "why isn't she calling?"; verifier check |
| User preferences | Nearly confirmed Monday without approval | Never agrees before the approval gate; another day always goes to the user |
| Budget | Gave up when the fee was too high | The gate asks the fee, then asks for a cheaper option, then asks the user |
| Unknown information | Didn't invent it, but couldn't get it | Typed answers from the user, with a "Don't share" option |
| Pakistani Urdu | Used Hindi words like "jankari" | A list of Urdu words to use instead (maloomat, waqt, shukriya...) and Pakistani day and time phrasing |
| Gender | Slipped into masculine verbs | Explicit feminine verb forms and examples ("confirm kar leti hoon") |

## What the app stores

- **Firestore, in your own Google Cloud project:** each call's number, request (place, day, time window, budget, privacy choices), status, written transcript, the questions the assistant asked and your answers, and the final summary; plus your settings. Delete any call from its page (`DELETE /api/calls/{id}` removes the transcript too).
- **Not stored:** call audio. It passes through memory between Twilio and Gemini and is gone when the call ends.
- **Twilio** keeps its own call log (numbers, times, length). Recording is off.
- **Gemini on Vertex AI:** Google says it doesn't train on your data; prompts may be kept briefly for caching and abuse checks.

## Gemini: Vertex AI, not an API key

The app calls Gemini through Vertex AI (renamed "Gemini Enterprise Agent Platform" in April 2026), so usage is billed to the Google Cloud project that holds the hackathon credits and shows up in its billing report. On Cloud Run there is no API key: the service account signs in, and `deploy.sh` grants it the Vertex AI User role. Locally, run `gcloud auth application-default login`. An AI Studio key also works (`GOOGLE_GENAI_USE_VERTEXAI=false`, `GEMINI_API_KEY=...`), but it's billed from AI Studio's own balance, probably not your credits.

Speech-to-text: Gemini Live hears the caller directly and returns a transcript of both sides (`input_audio_transcription` / `output_audio_transcription`), so there's no separate Speech-to-Text service.

## Run it locally (rehearsal mode, no accounts needed)

```bash
pip install -r requirements.txt
SIMULATE_CALLS=true APP_PASSCODE=test USE_FIRESTORE=false uvicorn app.main:app --reload --port 8000
# open http://localhost:8000 and enter passcode: test
```

Tests (including the phone bridge against a fake Gemini Live session):

```bash
pip install pytest httpx && python -m pytest -q
```

## Deploy to Cloud Run

1. `cp .env.example .env` and fill it in. Check the exact Live and Flash model IDs in the Vertex AI console for your region.
2. `gcloud auth login`
3. `./deploy.sh`

The script enables the APIs, creates Firestore, gives the Cloud Run service account Vertex AI and Firestore access, and deploys one always-on instance (phone audio and the app's live updates must reach the same server).

It prints two addresses. Both stay the same when you redeploy or move the project to another billing account.

| Address | Looks like | Use it for |
|---|---|---|
| run.app | `https://suno-<project number>.us-central1.run.app` | Twilio's webhook. The app also gives Twilio this address for call audio. |
| Short (optional) | `https://suno-calls.cloud.run` | People: the submission form, the demo, your phone. Set `CUSTOM_URL` in `.env` to claim one. It's a Cloud Run preview feature, and names are first come, first served. |

**Proof of credits:** everything runs in the project that holds the credits. Costs can take up to a day to reach Billing reports, so on the day also screenshot the live graphs: APIs & Services > Vertex AI API (aiplatform.googleapis.com) traffic, and Cloud Run > suno > Metrics. Screenshot Billing > Reports, grouped by service (Vertex AI, Cloud Run, Firestore, Cloud Build), once the costs show.

## Connect the phone line (Twilio)

1. Buy a Twilio number. In Voice > Geo permissions, allow Pakistan.
2. On the number, set **A call comes in** to `https://<your run.app address>/twilio/incoming` (HTTP POST). Use the run.app address, not the short one: the app checks Twilio's signature against it.
3. Forward your SIM to the Twilio number: Phone app > Settings > Calls > Call forwarding, or dial `**21*<twilio number>#` (all calls) or `**61*<twilio number>#` (unanswered calls only). `##21#` turns it off. Some networks block or charge for forwarding abroad: test it first.
4. On a Twilio trial you can only call verified numbers and every call starts with a trial notice. Verify your other SIMs for testing; add credit before the demo.

## Order of testing (go/no-go by hour 4)

1. Rehearsal call in the deployed app (proves Cloud Run, Firestore, the UI). If you claimed a short address, make this call on it: Google's docs don't say whether it carries live streams, so check the call's text arrives live. If it doesn't, give people the run.app address instead.
2. Browser test line: incoming call, then a booking with "Browser test line" selected (proves Gemini Live in Urdu).
3. Twilio outgoing call to one of your other SIMs.
4. Call your forwarded SIM from another phone (incoming).

If step 2 fails, read the error banner on the call screen: it shows the Gemini error (usually a wrong `LIVE_MODEL` or `LIVE_VOICE`).

## Demo script (3 minutes)

1. Problem in one line: Pakistan has over 10 million people with hearing loss and very few interpreters; phone-only tasks still need a hearing relative.
2. Incoming: a "rider" calls your real number. The app flashes and vibrates, the assistant answers in Urdu, "Rider at the gate, COD Rs 2,350" appears, you tap "I'm coming in 2 minutes", the rider hears it in Urdu.
3. Booking: type "Kal shaam 5 ke baad, 3000 tak", show how it was read, open "Your information, your choice", call. The receptionist (a teammate on the browser test line) asks "Woh khud call kyun nahi kartin?": the assistant answers without mentioning deafness. They offer 4:30: declined. 5:30 for Rs 3,500: the assistant asks for something cheaper. They ask "Patient ki age kya hai?": the question pops up on the phone, you type 34, the assistant says it. The verifier confirms the booking from the transcript; add to calendar.
4. Ask the teammate to refuse to talk to an AI on a second call: the assistant explains once, ends politely, and the app offers WhatsApp or SMS with a drafted message.
5. Open "How your assistant decided" (or look at the side panel on a laptop) to show each agent's decisions.

## Safety

- The assistant always says it is an AI assistant and that the conversation is being written down. It mentions the user's hearing only if the user allows it.
- It never shares OTPs, PINs, CNIC or bank details and never agrees to payments without the user's approval.
- The API needs `APP_PASSCODE`; outgoing calls are limited to `ALLOWED_PREFIXES` / `ALLOWED_DESTINATIONS` and `MAX_CALLS_PER_HOUR`; Twilio webhooks are signature-checked; media streams need a per-call secret token.
- For a real launch, move secrets to Secret Manager and add per-user accounts.
