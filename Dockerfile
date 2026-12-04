# One container: build the React app, then run the FastAPI backend that serves it and the API.

# 1) Build the web app
FROM node:22-slim AS web
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json ./
COPY public ./public
COPY src ./src
RUN npm run build

# 2) The backend (Twilio, Gemini Live, Firestore) serves the built app at /
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080 \
    WEB_DIR=/srv/web
WORKDIR /srv
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY backend/static ./static
COPY --from=web /web/dist ./web

# --proxy-headers: Cloud Run terminates HTTPS, so trust X-Forwarded-Proto for the wss:// URLs we give Twilio.
CMD exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips="*" --ws-ping-interval 20 --ws-ping-timeout 20
