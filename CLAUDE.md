# Suno: project context

Read this first. It is the full context for anyone (human or AI) continuing work on Suno.

## What Suno is

Suno (سنو, "listen" in Urdu) is a phone assistant for deaf and hard-of-hearing people in Pakistan. An AI agent speaks Urdu on real phone calls for the user, while the user follows the call as live captions (English and Urdu script) and answers by tapping cards or typing. It:

- answers real incoming calls to the user's number (SIM call forwarding to a Twilio number),
- places calls for the user: book appointments with constraints (day, time window, budget), call people back, or do any task the user types,
- runs **assisted relay calls**, where the user leads and the AI only speaks what the user types (and captions the other side),
- asks the user before agreeing to anything, through cards the agent generates during the call.

Owner: Farwa (full-stack engineer, Pakistan). Built for the **"Agents of Change"** AI-agents hackathon (Dec 2026).

### Hackathon brief (what the judges score)

- Brief: rebuild an existing way of doing something with AI agents at the core; web or mobile; Pakistan problems have their own award; Google Cloud credits are compulsory, with proof of redemption and use; teams of 1 to 4.
- Criteria: Idea and uniqueness, End-to-end functionality, UI/UX, Shippability (deployed, working DB/backend), Use of agents (single, multi-agent, multimodal).
- The deadline was extended to 10 am PKT on 5 Dec 2026 (it had been midnight on 4 Dec, first announced as 11 pm). After the credits end the project runs on Farwa's own billing (card or $300 free trial). Proof screenshots: Vertex AI API traffic, Cloud Run metrics, Firestore data, Billing report (lags up to a day).

### Product requirements (agreed with Farwa, do not drop)

1. **Firebase Authentication** with individual accounts and user-level data isolation (anonymous sign-in for now).
2. **Persistent per-user data**: personal context ("memory" chips), calling preferences, contacts, disclosure permissions, settings.
3. **Generative UI during calls**: the agent creates the question cards (choices, input fields, disclosure requests, confirmation cards) through function calling. Never hardcode these interactions.
4. **Real incoming Twilio phone calls** (inbound and outbound are tested and working), not browser simulations.
5. **Two separate modes**: assisted relay (user leads, AI is their voice) and autonomous agent (AI leads, asks the user before deciding). The user can take over an AI call and hand it back.
6. **Installable PWA**.
7. **Don't change what's visible on screen.** The React UI (from Stitch, built in AI Studio/Antigravity) is final. Change data wiring, API calls and logic only.
8. **OTP / email verification screens stay, with no backend.** People can open the app and use it.
9. **No passcode for the demo.** `APP_PASSCODE` is optional (empty = real calls open to signed-in users, still limited by the safety rules below).
10. **Incoming calls are matched on the phone number entered at sign-up**, not a passcode or a setting. For the demo there is one account (Farwa's).

### Product principles

Accessibility, Autonomy (the user decides), Consent (nothing shared or agreed without permission), Adaptability, Localization (Pakistani Urdu, not Hindi; feminine/masculine verb forms by voice), Transparency (the agent always says it is an AI; the "disclose AI" toggle can't turn this off).

### Behaviour rules already built into the agent (from testing the raw model in AI Studio)

- Opens with a disclosure: who it speaks for, that it's an AI, that the call is transcribed. It only says the user is deaf if the user allowed it (privacy flags).
- Privacy flags per user/call: `name` (say the user's name), `hearing` (may say they're deaf), `reason` (may give that as the reason), `authorized` (may say it's allowed to act), `personal` (may share the personal details the user selected). Defaults: name on, hearing off, reason off, authorized on, personal off.
- Questions only the user can answer (age, address...) go to the user as a typed answer, with a "Don't share" option.
- Refusal policy: if the other person won't talk to an AI, explain once, then accept politely (`outcome: refused`). Rude or abusive: end at once (`outcome: hostile`).
- Budget: ask the fee, look for a cheaper option, then ask the user (deterministic approval gate in `policy.py`).
- Never shares OTPs, PINs, passwords, CNIC or bank/card details.
- Pakistani Urdu word list (Urdu over Hindi words), feminine grammar for a female voice.

## Repository layout

```
/                  React 19 + Vite + Tailwind v4 frontend (from AI Studio "Build"; keep visuals unchanged)
  src/context/SunoContext.tsx   all app state and the call engine (real calls + practice calls)
  src/lib/                      api client, Firebase auth, mapping of backend events to UI types
  src/screens/*, src/components/*   UI (don't change what's visible)
  server.ts        local dev server only (Vite middleware; proxies /api to the Python backend if SUNO_BACKEND_URL is set)
  public/          PWA manifest, service worker, icons
  design/          Stitch exports (reference only)
backend/           FastAPI backend (Python 3.13)
  app/main.py      HTTP API, SSE streams, Twilio webhooks, serves the built frontend
  app/auth.py      Firebase ID token check -> uid (or dev tokens locally)
  app/store.py     Firestore (per-user) or in-memory store
  app/events.py    call sessions, event stream, questions to the user
  app/bridge.py    Twilio/browser audio <-> Gemini Live, finalize + verify
  app/agents/caller.py    voice agent prompt + tools (generative cards via ask_user)
  app/agents/intake.py    free text -> structured booking request
  app/agents/policy.py    deterministic approval gate (time window, budget)
  app/agents/verifier.py  re-reads the transcript after the call, checks claims
  app/agents/captions.py  per finished line: spoken language, the line as spoken, Roman Urdu, English, Urdu script
  app/script.py           rewrites Hindi-script speech transcription in Urdu script
  app/practice.py         practice calls: Gemini plays the other person (demo scenarios)
  app/simulator.py        scripted rehearsal calls (tests, no keys needed)
  static/          the older plain-JS UI, served at /classic (includes the browser test line)
  tests/           pytest suite
Dockerfile         builds the frontend, then runs the backend serving it (one Cloud Run service)
deploy.sh          one-command deploy to Cloud Run
firestore.rules    deny all direct client access (only the backend reads/writes Firestore)
```

## Architecture

- **One Cloud Run service** (`suno`), always-on single instance (phone audio WebSockets and the app's SSE streams must reach the same process). It serves the React build at `/` and the API.
- **Phone line**: Twilio number +1 786 964 4762 (bought for the hackathon; Pakistan numbers aren't sold by Twilio). The user's SIM forwards calls to it (`**21*<number>#` all, `**61*<number>#` unanswered, `##21#` off). Twilio Media Streams (8 kHz mu-law over WebSocket) <-> backend <-> **Gemini Live** (native audio, input/output transcription, function calling) via **Vertex AI** (renamed Gemini Enterprise Agent Platform, Apr 2026). No API key on Cloud Run: the service account has `roles/aiplatform.user`.
- **Agents**: intake (Gemini Flash: text -> booking request), voice caller (Gemini Live), approval gate (deterministic), captions (Gemini Flash), verifier (Gemini Flash + deterministic cross-check), practice partner (Gemini Flash plays the other person).
- **Data**: Firestore, per user under `users/{uid}` (profile doc with memory, preferences, contacts, privacy, settings) and `users/{uid}/calls/{callId}` (+ `events` subcollection). `phones/{e164}` maps a sign-up phone number to the account that entered it most recently. Audio is never stored.
- **Incoming call routing** (one shared Twilio number): a call forwarded from a SIM goes to the account that signed up with that SIM's number (Twilio's `ForwardedFrom`). Networks often don't pass that on for forwarding abroad, so the fallback is the shared line's owner: the first number anyone entered at sign-up (stored in `settings/line`; `LINE_OWNER_PHONE` overrides it), then `LINE_OWNER_UID`. Anonymous sign-in is per browser, so sign up last on the device used for the demo.
- **Auth**: Firebase anonymous sign-in in the browser; every API call sends `Authorization: Bearer <Firebase ID token>`; SSE uses `?auth=<token>`. The backend verifies tokens with firebase-admin and scopes every read/write to that uid. `firestore.rules` denies direct client access.
- **Real vs practice calls**: numbers typed by the user place real calls. The seeded demo contacts and scenario chips ("Hospital Slot", "Daraz Rider", ...) are practice calls simulated by Gemini; they never dial (some seed numbers are real businesses). The backend also refuses real calls to the demo numbers.
- **Future**: Jazz SIP trunk (arrives after the deadline) replaces Twilio for local Pakistani numbers. PTA hasn't issued CVAS voice licences since 2019; WhatsApp's Business API bans general AI chatbots (Jan 2026); Android only lets preloaded dialers read call audio. So a SIP trunk is the long-term route.

## API (all under the same origin)

Auth: `Authorization: Bearer <idToken>` (or `?auth=` for EventSource). Public: `/healthz`, `/api/config`, Twilio webhooks (signature-checked).

| Method | Path | What |
|---|---|---|
| GET | `/api/config` | auth mode, Firebase web config, twilio/gemini readiness, phone number |
| GET/PUT | `/api/profile` | the user's profile: name, phone, city, memory chips, preferences, contacts, privacy, ask-before flags, settings |
| POST | `/api/calls/start` | UI call: `{to, contact_name, mode: ai\|assisted, language, task, context[], preferences[], approval_above, ask_before_address, ask_before_cnic, voice}` -> `{id, mode}`. AI mode picks `booking` (if the task is a booking) or `task` |
| POST | `/api/calls` | low-level call: `mode: booking\|callback\|task\|assist` (used by tests and the classic UI) |
| GET | `/api/calls`, `/api/calls/{id}` | list / one call (+ events) |
| GET | `/api/records`, `/api/calls/{id}/record` | calls shaped as the UI's `CallRecord` |
| GET | `/api/calls/{id}/events` | SSE: the call's live events |
| GET | `/api/events` | SSE: this user's app-wide events (incoming calls, status) |
| POST | `/api/calls/{id}/reply` | `{text}`: the agent says it on the call |
| POST | `/api/calls/{id}/answer` | `{question_id, answer?, values?, declined?}`: answer a card |
| POST | `/api/calls/{id}/takeover` | `{on}`: user takes over (assisted relay) or hands back |
| POST | `/api/calls/{id}/hangup` | end the call |
| DELETE | `/api/calls/{id}` | delete one call; `DELETE /api/data` deletes all the user's data |
| GET | `/api/usage` | minutes used this month |
| GET | `/api/line` | the Twilio number to forward your SIM to, and whether calls forwarded from your number reach you |
| POST | `/api/call/turn`, `/api/call/translate`, `/api/call/outcome` | practice calls (Gemini plays the other person) |
| POST | `/twilio/incoming`, `/twilio/status`, WS `/twilio/media` | Twilio webhooks |

### Call events (SSE `data:` JSON, each has `id`, `seq`, `type`, `ts`)

- `status` {status: dialing\|ringing\|connected\|ended\|failed\|busy\|no-answer\|canceled, detail}
- `transcript` {role: caller\|agent\|user, turn_id, text, final}
- `caption` {role, turn_id, lang: ur|en, original, roman, en, ur}: a finished line as spoken (Urdu in Urdu script), in Roman letters, in English and in Urdu script
- `relay` {message_en, message_ur, urgent}: the agent tells the user something
- `question` {question_id, kind: question\|approval, card{type: choice\|multi_select\|form\|disclosure\|confirm, title, badge, description, options[{label, detail}], fields[{id, label, type: text\|number\|date\|time, placeholder}], detail, offer{what, when, where, price}, urgent}, question, question_ur, their_words, options[], answer_type: choice\|text, timeout}. The agent designs `card` through its `ask_user` tool; the approval gate builds a `confirm` card from `propose_booking`.
- `question_resolved` {question_id, answered_by, answer, declined}
- `proposal` {date, time, price, budget, verdict, reason, window}
- `takeover` {on}
- `agent` {agent, text}: the "how the agents decided" timeline
- `outcome` {outcome, summary_en, summary_ur, booking, follow_up}
- `verification` {summary_en, summary_ur, booking_confirmed, booking_date, booking_time, issues[], verified}
- `error` {message}

## Keys and settings (root `.env`, read by `deploy.sh`; never commit it)

| Name | Needed for | Where to get it |
|---|---|---|
| `GOOGLE_CLOUD_PROJECT`, `REGION` | everything | Google Cloud console |
| `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_APP_ID` | sign-in | Firebase console > Project settings > Your apps (web app). Enable Authentication > Anonymous |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER=+17869644762` | phone calls | Twilio console |
| `LINE_OWNER_PHONE` | optional override: who gets incoming calls Twilio can't attribute (default: the first number entered at sign-up) | leave empty |
| `APP_PASSCODE` | optional: locks real calls until a browser opens the app once with `?key=<passcode>` | leave empty for the demo |
| `LIVE_MODEL`, `TEXT_MODEL`, `LIVE_VOICE` | model choice | Vertex AI model garden (check exact IDs) |
| `GEMINI_API_KEY` | only if not using Vertex AI (`GOOGLE_GENAI_USE_VERTEXAI=false`) | AI Studio |
| `CUSTOM_URL` | short address `https://<name>.cloud.run` | pick a free name |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | push notifications | generate once: `py_vapid` key pair (base64url raw private key, uncompressed public point); subject = the app's https URL. Changing them makes every device re-subscribe |

Twilio console > the number > Voice > "A call comes in": `https://<run.app address>/twilio/incoming` (POST). Use the run.app address, not the short one.

## Run and deploy

- Tests: `cd backend && python -m pytest -q`
- Local, no keys: `cd backend && SIMULATE_CALLS=true AUTH_MODE=dev USE_FIRESTORE=false uvicorn app.main:app --port 8000`, then `npm run build` and open http://localhost:8000 (the backend serves `dist/`). Or `SUNO_BACKEND_URL=http://localhost:8000 npm run dev` for hot reload.
- Deploy: fill `.env`, then `./deploy.sh` (Cloud Shell is easiest). It enables APIs (incl. Identity Toolkit for Firebase Auth), creates Firestore, grants the service account Vertex AI User + Firestore (Datastore User), builds the Dockerfile with Cloud Build, deploys, and optionally claims the short `.cloud.run` address.

## Safety limits on real calls (always on)

Pakistani numbers only (`ALLOWED_PREFIXES=+92`, or an exact list in `ALLOWED_DESTINATIONS`); the seeded demo contacts can never be dialled (frontend and backend both check); 30 calls an hour and 8 minutes a call; Twilio's balance caps the spend (keep auto-recharge off).

## What the frontend does (no visual changes)

- `src/lib/api.ts`: signs in (Firebase anonymous, or a local dev account), adds the ID token to every request, builds event-stream URLs.
- `src/context/SunoContext.tsx`: typed numbers place real calls (`POST /api/calls/start`, then the call's SSE stream drives the transcript, captions, cards, status and outcome); seeded contacts and scenario chips stay practice calls (`/api/call/turn`); real incoming calls arrive on `/api/events` and open the incoming screen; "Answer with Suno" = assisted relay (take over), "Let AI handle it" = autonomous agent, "Decline" hangs up; the account's profile (name, phone, memory chips, preferences, contacts, ask-before flags, settings) is loaded on sign-in and saved on change; history merges real records from `/api/records`; "Delete all data" calls `DELETE /api/data`.
- `src/lib/cards.ts` + `DynamicInteractionCard.tsx`: the agent's generated cards (choice, multi_select, form, disclosure, confirm) render in the existing card designs; answers go back as `{answer | values | declined}`.
- Captions keep the language each line was spoken in (Urdu never in Hindi script). Settings > Voice > "Caption script": Roman Urdu (default) shows `roman`; "Urdu + English" shows Urdu script with the English helper line. Saved transcripts (`/api/records`) keep `text` (as spoken) and `textRoman`.
- PWA: `public/manifest.webmanifest`, `public/sw.js` (app shell cache; API never cached; push notifications), icons in `public/icons/` (the ear from the app's logo), registered in `src/main.tsx`. Don't add `vite-plugin-pwa`: its generated `sw.js` overwrites ours and drops the push code. The Docker build uses `npm ci`, so `package-lock.json` must match `package.json` (AI Studio updates only `bun.lock`).
- Install screen (`src/screens/InstallSunoScreen.tsx`, `src/hooks/usePWAInstall.ts`, designed in Stitch/AI Studio): shown after sign-up on phones where Suno isn't installed; Home and Settings link to it (hidden inside the installed app). Android step 2 asks for notification permission.
- Alerts (`src/lib/alerts.ts`): an incoming call rings by vibration (Android), blinks the flashlight (Android, after camera permission) and pulses the screen (every device), for up to 30 s or until the user leaves the incoming screen; the agent needing the user gives three buzzes and one pulse. Settings switches: "Camera flash on incoming call" (flashlight + pulses) and "Strong vibration for AI pauses"; switching one on asks for notification (and camera) permission and shows a sample. Flashes stay at 2 per second or fewer (WCAG 2.3.1). Browsers allow these only while the app is on screen.
- Incoming calls ring first (`main._ring_then_answer`): the Twilio webhook waits up to `RING_SECONDS` (13; Twilio's hard limit is 15 s) for the user's choice on the incoming screen (`POST /api/calls/{id}/pickup` with ai|assisted; Decline = hangup = `<Reject reason="busy">`). No choice: `UNANSWERED_CALLS` = message (Suno only takes a message), missed (busy) or ai. Tests run with `RING_SECONDS=0` (answer at once).
- Push notifications (`src/lib/push.ts`, `backend/app/push.py`, `sw.js`): Web Push with VAPID keys; subscriptions live on the profile (`push_subscriptions`, newest 5 devices; 404/410 ones are dropped). Sent for an incoming call, a question to the user, and a finished call (same tag per call, so the last replaces the earlier ones), in the account's app language. The service worker shows nothing while the app is visible (the app alerts by itself). Tapping one opens `/?call=<id>`: the incoming screen, the live call, or its outcome. iPhones need the app installed to the home screen.

## Status (5 Dec 2026, 12:40 am PKT)

- **Billing (5 Dec, 7:20 am PKT):** the event's credit billing account ("GDP Event Credit: Devfest buildathon") closed, which stopped the app (503) and blocked deploys ("Billing account ... is not open"). The project now runs on Farwa's own billing account (Google Cloud free trial). Revision `suno-00023-kt8` (logo fix + install screen) deployed after that.
- **Live:** https://suno-613851186351.us-central1.run.app (Cloud Run service `suno`, project `gdp-event-5emlrc`, us-central1), deployed from branch `connect-backend`. Pull request #1 (`connect-backend` into `main`) is open with no conflicts; main's Urdu translations are merged in. The Twilio number's "A call comes in" webhook points at `/twilio/incoming` there.
- Verified on the deployment: the app loads with no console errors; Firebase anonymous sign-in; per-user profile in Firestore; 401 without sign-in; practice calls on Vertex AI Gemini; PWA files served; Twilio webhooks answer (403 to unsigned requests). Farwa placed real outgoing calls with the voice agent speaking; her feedback led to the Urdu-script and caption-script changes.
- Gemini setup: text models (captions, intake, verifier, practice) run on Vertex AI in the `global` location (the 3.8 models return 404 in us-central1 for this project). The voice agent uses the Gemini API key (`LIVE_USE_VERTEXAI=false`) on API version `v1beta`, pinned in code: `gemini-3.8-live` is only listed on v1beta, and the SDK's default, v1, answers 404. Speech recognition gets a list of expected languages without Hindi and Punjabi (`TRANSCRIPTION_LANGUAGE_TIERS` in `caller.py`), so spoken Urdu is written in Urdu script; if Gemini refuses a list at setup, `bridge._open_live` tries shorter ones, down to automatic detection. The log line "Gemini Live transcription languages: ..." shows which list is in use. Tested in Cloud Shell (Gemini's own Urdu speech played back as a caller): automatic detection wrote Hindi script (even "₹2000"); Urdu + English wrote proper Urdu script; more than 20 codes is refused (1007); `ur-Latn` is accepted but still writes Urdu script, so Roman Urdu comes from the captions agent.
- Not yet tested: an incoming call since the fixes; Roman captions on a real call; whether AI Studio accepts the language lists (see the log line above). The short `suno-calls.cloud.run` address wasn't granted (Google asked for domain verification), so `CUSTOM_URL` is empty.
- Gotchas: FastAPI 0.165's built-in OpenTelemetry hooks broke every request in the container (turned off in `main.py`); the image needs `python-multipart` for Twilio's form posts (a dev machine may have it anyway); the voice client must pass `vertexai=False` (otherwise the SDK reads `GOOGLE_GENAI_USE_VERTEXAI=true` and sends the key to Vertex: WebSocket 1007) and `api_version="v1beta"`; `deploy.sh` uses `--set-env-vars`, so env vars added in the console are dropped on the next deploy; IAM grants can hit "concurrent policy changes" right after Firestore is created (deploy.sh retries); never edit `deploy.sh` while it runs; tokens from `gcloud auth print-access-token` last an hour; the Claude sandbox can't open WebSockets, so the voice agent can't be tested from there.
- Backend: 92 tests pass. Frontend: `npx tsc --noEmit` clean, `npm run build` OK.

## Costs (approx.)

Cloud Run always-on 1 vCPU/1 GiB: free tier covers about 3 days a month, then about $1.70/day. Gemini Live: roughly 10 to 25 cents per few-minute call. Firestore: free tier. Twilio to Pakistan: $0.155/min landline, $0.18/min mobile.
