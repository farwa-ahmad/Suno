/**
 * Alerts a deaf user can feel or see: vibration, the phone's flashlight, and a bright screen pulse.
 * Browsers only allow these while Suno is open on screen (push notifications cover a locked phone).
 * Vibration and the flashlight work on Android; iPhones get the screen pulse only.
 * Flashes stay at two per second or fewer, under the three-per-second seizure limit (WCAG 2.3.1).
 * Inside the Android app, vibration and the flashlight come from native code (src/lib/native.ts).
 */

import { callNative, inNativeApp } from './native';

const RING_LIMIT_MS = 30_000;
const RING_PATTERN = [800, 400, 800, 400, 800, 400]; // like a phone ringing: 3.6 s, repeated
const ATTENTION_PATTERN = [400, 150, 400, 150, 400]; // three strong buzzes: "the agent needs you"
const FLASH_HALF_PERIOD_MS = 250; // on 250 ms, off 250 ms: two flashes a second

let ringInterval: number | undefined;
let ringTimeout: number | undefined;
let torch: MediaStreamTrack | null = null;
let torchInterval: number | undefined;

function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // not supported (iPhone, desktop)
  }
}

/** Bright amber pulses over the whole screen, visible in light and dark mode (not red: red flashes
 *  carry more seizure risk). They never block taps. */
export function pulseScreen(times = 1): void {
  if (typeof document === 'undefined' || !document.body) return;
  const overlay = document.createElement('div');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:2147483647;pointer-events:none;background:#FFB300;opacity:0;transition:opacity 120ms ease-out';
  document.body.appendChild(overlay);
  let step = 0;
  const tick = () => {
    if (step >= times * 2) {
      overlay.remove();
      return;
    }
    overlay.style.opacity = step % 2 === 0 ? '0.7' : '0';
    step += 1;
    window.setTimeout(tick, FLASH_HALF_PERIOD_MS);
  };
  tick();
}

async function cameraAllowed(): Promise<boolean> {
  try {
    const status = await navigator.permissions?.query({ name: 'camera' as PermissionName });
    return status?.state === 'granted';
  } catch {
    return false;
  }
}

/** The back camera's light, if this phone lets the browser control it (Android Chrome does). */
async function openTorch(): Promise<MediaStreamTrack | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
    const track = stream.getVideoTracks()[0];
    const capabilities = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
    if (!track || !capabilities.torch) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    return track;
  } catch {
    return null;
  }
}

function setTorch(track: MediaStreamTrack, on: boolean): void {
  track.applyConstraints({ advanced: [{ torch: on } as unknown as MediaTrackConstraintSet] }).catch(() => undefined);
}

async function startTorchBlink(): Promise<void> {
  if (torch || !(await cameraAllowed())) return; // never ask for the camera while a call is ringing
  const track = await openTorch();
  if (!track) return;
  if (ringInterval === undefined) {
    track.stop(); // the call stopped ringing while the camera was starting
    return;
  }
  torch = track;
  let on = false;
  torchInterval = window.setInterval(() => {
    on = !on;
    setTorch(track, on);
  }, FLASH_HALF_PERIOD_MS);
}

function stopTorchBlink(): void {
  window.clearInterval(torchInterval);
  torchInterval = undefined;
  if (torch) {
    setTorch(torch, false);
    torch.stop();
    torch = null;
  }
}

/** An incoming call: rings by vibration and, if flash alerts are on, blinks the flashlight and pulses the screen. */
export function startRinging(options: { flash: boolean }): void {
  stopRinging();
  const nativeRing = callNative('ring', { flash: options.flash }); // the app rings and blinks by itself
  const ring = () => {
    if (!nativeRing) vibrate(RING_PATTERN);
    if (options.flash) pulseScreen(2);
  };
  ring();
  ringInterval = window.setInterval(ring, 3600);
  ringTimeout = window.setTimeout(stopRinging, RING_LIMIT_MS);
  if (options.flash && !nativeRing) void startTorchBlink();
}

export function stopRinging(): void {
  const wasRinging = ringInterval !== undefined;
  window.clearInterval(ringInterval);
  window.clearTimeout(ringTimeout);
  ringInterval = undefined;
  ringTimeout = undefined;
  if (wasRinging && !callNative('stop')) vibrate(0); // Chrome logs an error for vibrate() before the first tap
  stopTorchBlink();
}

/** The agent needs the user (a question card, a pause, an urgent message). */
export function attention(options: { vibrate: boolean; flash: boolean }): void {
  if (options.vibrate && !callNative('buzz')) vibrate(ATTENTION_PATTERN);
  if (options.flash) pulseScreen(1);
}

/** Asks for the camera once (only for its light), so a later call can blink it without a prompt. */
export async function allowFlashlight(): Promise<boolean> {
  if (inNativeApp()) return true; // the app's flashlight needs no camera permission
  const track = await openTorch();
  track?.stop();
  return Boolean(track);
}
