/**
 * Talking to the Suno backend: sign-in (Firebase anonymous accounts, or a local dev account),
 * authenticated requests, event-stream URLs and file downloads.
 */

export interface ServerConfig {
  auth: 'firebase' | 'dev';
  firebase: { apiKey: string; authDomain: string; projectId: string; appId: string } | null;
  needs_passcode: boolean;
  simulate: boolean;
  twilio_ready: boolean;
  gemini_ready: boolean;
  phone_number: string;
  question_timeout: number;
  /** Web Push public key; empty when push notifications aren't set up. */
  push_public_key?: string;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const ACCESS_KEY = 'suno_access_key';
const DEV_TOKEN = 'suno_dev_token';

let configPromise: Promise<ServerConfig> | null = null;
let authPromise: Promise<string> | null = null;
let getToken: (() => Promise<string>) | null = null;

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Optional: if the server sets APP_PASSCODE, opening the app once with ?key=... unlocks real calls on this device. */
function captureAccessKey(): void {
  try {
    const url = new URL(window.location.href);
    const key = url.searchParams.get('key');
    if (!key) return;
    localStorage.setItem(ACCESS_KEY, key);
    url.searchParams.delete('key');
    window.history.replaceState(null, '', url.toString());
  } catch {
    // ignore
  }
}

export function getConfig(): Promise<ServerConfig> {
  configPromise ??= fetch('/api/config').then((res) => {
    if (!res.ok) throw new ApiError('Suno server is not reachable.', res.status);
    return res.json() as Promise<ServerConfig>;
  });
  return configPromise;
}

function randomId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Signs in once (anonymous Firebase account on the deployed app) and returns the user id. */
export function initAuth(): Promise<string> {
  authPromise ??= (async () => {
    captureAccessKey();
    const config = await getConfig();
    if (config.auth === 'firebase' && config.firebase?.apiKey) {
      const { firebaseSignIn } = await import('./firebase');
      const user = await firebaseSignIn(config.firebase);
      getToken = () => user.getIdToken();
      return user.uid;
    }
    let token = readStorage(DEV_TOKEN);
    if (!token) {
      token = `dev-${randomId()}`;
      try {
        localStorage.setItem(DEV_TOKEN, token);
      } catch {
        // private mode: this session only
      }
    }
    const devToken = token;
    getToken = async () => devToken;
    return devToken;
  })();
  authPromise.catch(() => {
    authPromise = null; // let the next attempt retry
  });
  return authPromise;
}

async function authHeaders(): Promise<Headers> {
  await initAuth();
  const headers = new Headers();
  if (getToken) headers.set('Authorization', `Bearer ${await getToken()}`);
  const key = readStorage(ACCESS_KEY);
  if (key) headers.set('X-App-Passcode', key);
  return headers;
}

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers = await authHeaders();
  let body: string | undefined;
  if (init.body !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(init.body);
  }
  const res = await fetch(path, { method: init.method ?? (body ? 'POST' : 'GET'), headers, body });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError((data && (data.detail || data.error)) || `Request failed (${res.status}).`, res.status);
  }
  return data as T;
}

/** URL for an EventSource stream (event streams can't send headers, so the token goes in the query). */
export async function streamUrl(path: string): Promise<string> {
  await initAuth();
  const params = new URLSearchParams();
  if (getToken) params.set('auth', await getToken());
  const key = readStorage(ACCESS_KEY);
  if (key) params.set('key', key);
  return `${path}?${params.toString()}`;
}

export async function download(path: string, filename: string): Promise<void> {
  const res = await fetch(path, { headers: await authHeaders() });
  if (!res.ok) throw new ApiError('Download failed.', res.status);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Digits only, Pakistani local format folded into 92..., for comparing numbers. */
export function numberKey(raw: string): string {
  let digits = (raw || '').replace(/[^\d]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
  return digits;
}

export function prettyNumber(raw: string | null | undefined): string {
  const value = (raw || '').trim();
  if (/^\+92\d{10}$/.test(value)) return `+92 ${value.slice(3, 6)} ${value.slice(6)}`;
  return value;
}
