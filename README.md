# Suno (سنو)

**Suno** ("listen" in Urdu) lets deaf and hard-of-hearing people in Pakistan use the phone. An AI agent speaks Urdu on real calls for them, while they follow the call as live English and Urdu captions and answer by tapping cards or typing.

- **Takes incoming calls:** your SIM forwards calls to Suno's line. The agent answers, finds out who is calling and why, and shows you the call live.
- **Makes calls for you:** you type what you need ("book a dermatology appointment Thursday after 2 pm, fee under Rs 2,000"). The agent calls, negotiates, and asks you before agreeing to anything.
- **Assisted relay:** you lead the call yourself. The agent speaks exactly what you type and captions the other side. You can take over an AI call at any time and hand it back.
- **Cards built by the agent:** when the other person asks something only you can answer, the agent designs the card through function calling: a choice, a form, a request to share a saved detail, or an offer to approve.
- **Your data, your rules:** each account (Firebase) has its own memory, contacts, preferences and disclosure permissions. Nothing is shared or agreed without your permission. The agent always says it's an AI.

Built for the *Agents of Change* hackathon on Google Cloud: Gemini Live (voice agent), Gemini Flash (intake, captions, verifier, practice partner) on Vertex AI, Cloud Run, Firestore, Firebase Authentication and Twilio.

## Agents

| Agent | Does |
|---|---|
| Intake (Gemini Flash) | Turns a typed request into a booking: day, time window, budget |
| Voice caller (Gemini Live) | Talks on the call in Pakistani Urdu, with tools: `relay_to_user`, `ask_user` (generates cards), `propose_booking`, `finish_call` |
| Approval gate (rules) | Checks every offered slot against the time window and budget before the agent may agree |
| Captions (Gemini Flash) | English and Urdu-script captions for every line |
| Verifier (Gemini Flash + rules) | Re-reads the transcript after the call and checks the booking claims |
| Practice partner (Gemini Flash) | Plays the other person in practice calls, so the demo works without a phone |

## Run it

```bash
npm install && npm run build                     # the web app -> dist/
cd backend && pip install -r requirements.txt
AUTH_MODE=dev SIMULATE_CALLS=true USE_FIRESTORE=false uvicorn app.main:app --port 8000
# open http://localhost:8000
```

Tests: `cd backend && python -m pytest -q`.

## Deploy

Fill `.env` from `.env.example`, then run `./deploy.sh` (Cloud Shell is easiest). See `CLAUDE.md` for the architecture, API, keys and everything else.
