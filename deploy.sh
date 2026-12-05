#!/usr/bin/env bash
# Deploys Suno (web app + backend, one container) to Cloud Run. Run from the repo root after filling in .env.
set -euo pipefail

if [[ ! -f .env ]]; then
  echo "Copy .env.example to .env and fill it in first." >&2
  exit 1
fi
set -a; source .env; set +a

PROJECT="${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT in .env}"
REGION="${REGION:-us-central1}"
SERVICE="${SERVICE:-suno}"

gcloud config set project "$PROJECT" >/dev/null
echo "Enabling APIs..."
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  aiplatform.googleapis.com firestore.googleapis.com identitytoolkit.googleapis.com fcm.googleapis.com >/dev/null

if ! gcloud firestore databases describe --database="(default)" >/dev/null 2>&1; then
  echo "Creating Firestore database..."
  gcloud firestore databases create --location="$REGION" --type=firestore-native
fi

echo "Granting the Cloud Run service account access to Gemini (Vertex AI) and Firestore..."
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
for ROLE in roles/aiplatform.user roles/datastore.user roles/firebasecloudmessaging.admin; do
  # Retried: creating Firestore or enabling APIs can change the project's IAM policy at the same moment.
  for ATTEMPT in 1 2 3 4 5; do
    if gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:${SA}" --role="$ROLE" --condition=None >/dev/null 2>&1; then
      break
    fi
    if [[ "$ATTEMPT" == 5 ]]; then
      echo "Couldn't grant $ROLE to $SA. Grant it in IAM, then run ./deploy.sh again." >&2
      exit 1
    fi
    sleep $((ATTEMPT * 3))
  done
done

# Twilio always reaches the server on its run.app address (Cloud Run makes it from the service name and
# project number), even when people open the app on the short .cloud.run address.
RUN_URL="https://${SERVICE}-${PROJECT_NUMBER}.${REGION}.run.app"

ENV_VARS="GOOGLE_CLOUD_PROJECT=${PROJECT}@PUBLIC_BASE_URL=${RUN_URL}"
for NAME in GOOGLE_CLOUD_LOCATION GOOGLE_GENAI_USE_VERTEXAI GEMINI_API_KEY LIVE_MODEL TEXT_MODEL VERIFIER_MODEL LIVE_VOICE \
            LIVE_USE_VERTEXAI LIVE_LOCATION \
            AGENT_GENDER TWILIO_ACCOUNT_SID TWILIO_AUTH_TOKEN TWILIO_FROM_NUMBER APP_PASSCODE ALLOWED_PREFIXES \
            ALLOWED_DESTINATIONS MAX_CALLS_PER_HOUR MAX_CALL_SECONDS QUESTION_TIMEOUT_SECONDS SIMULATE_CALLS \
            FIREBASE_API_KEY FIREBASE_AUTH_DOMAIN FIREBASE_APP_ID AUTH_MODE LINE_OWNER_PHONE LINE_OWNER_UID \
            VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY VAPID_SUBJECT RING_SECONDS UNANSWERED_CALLS; do
  if [[ -n "${!NAME:-}" ]]; then ENV_VARS+="@${NAME}=${!NAME}"; fi
done

if [[ -z "${FIREBASE_API_KEY:-}" ]]; then
  echo "Note: FIREBASE_API_KEY is empty, so the app runs without Firebase sign-in (one shared local account per browser)."
fi
echo "Deploying to Cloud Run (Cloud Build builds the web app and the backend, a few minutes)..."
# One always-on instance: phone audio WebSockets and the app's live event stream must meet on the same server.
gcloud run deploy "$SERVICE" \
  --source . \
  --region "$REGION" \
  --allow-unauthenticated \
  --min-instances 1 --max-instances 1 \
  --no-cpu-throttling \
  --timeout 3600 \
  --session-affinity \
  --memory 1Gi \
  --set-env-vars "^@^${ENV_VARS}"

# Cloud Run serves the service on two addresses; keep the predictable one for Twilio if it answers.
URL="$RUN_URL"
if ! curl -fsS -m 15 "$RUN_URL/api/config" >/dev/null 2>&1; then  # not /healthz: Cloud Run reserves it
  # A very long service name gets no predictable address, so hand Twilio the one Cloud Run assigned.
  URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(status.url)')"
  gcloud run services update "$SERVICE" --region "$REGION" --update-env-vars "PUBLIC_BASE_URL=${URL}" >/dev/null
fi

SHORT_URL=""
if [[ -n "${CUSTOM_URL:-}" ]]; then
  SUB="${CUSTOM_URL#https://}"; SUB="${SUB%/}"; SUB="${SUB%.cloud.run}"
  DOMAIN="${SUB}.cloud.run"
  if gcloud beta run domain-mappings describe --domain="$DOMAIN" --region "$REGION" >/dev/null 2>&1; then
    SHORT_URL="https://${DOMAIN}"
  elif gcloud beta run domain-mappings create --service="$SERVICE" --domain="$DOMAIN" --region "$REGION" >/dev/null; then
    SHORT_URL="https://${DOMAIN}"
  else
    echo "Couldn't claim https://${DOMAIN} (taken, or Google wants it verified for this project). The run.app address works; leave CUSTOM_URL empty to skip this." >&2
  fi
fi

echo
echo "Deployed: ${URL}"
if [[ -n "$SHORT_URL" ]]; then
  echo "Short address for people: ${SHORT_URL} (give it a minute the first time)"
fi
echo "Twilio console > your number > Voice > 'A call comes in': ${URL}/twilio/incoming (HTTP POST)"
echo "  Use the run.app address for Twilio, not the short one."
echo "App: ${SHORT_URL:-$URL}   (older UI and the browser test line: ${URL}/classic/)"
