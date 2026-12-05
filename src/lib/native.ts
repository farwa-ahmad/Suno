/**
 * The Android app (Capacitor, android/) opens this same site and adds native code a website can't
 * have: SunoNativePlugin rings with alarm-style vibration (it doesn't depend on the Media vibration
 * setting) and blinks the flashlight without camera permission. In a browser these helpers do
 * nothing and return false, so callers fall back to the web APIs.
 */

type CapacitorBridge = {
  isNativePlatform?: () => boolean;
  nativePromise?: (plugin: string, method: string, options?: object) => Promise<unknown>;
};

function bridge(): CapacitorBridge | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorBridge }).Capacitor;
  return cap?.isNativePlatform?.() && typeof cap.nativePromise === 'function' ? cap : null;
}

/** True inside the Android app, false in a browser or the installed web app. */
export function inNativeApp(): boolean {
  return bridge() !== null;
}

/** Asks SunoNativePlugin for something (the push token); null outside the Android app or on failure. */
export async function askNative<T>(method: 'pushToken', options: object = {}): Promise<T | null> {
  const cap = bridge();
  if (!cap?.nativePromise) return null;
  try {
    return (await cap.nativePromise('SunoNative', method, options)) as T;
  } catch {
    return null;
  }
}

/** Calls SunoNativePlugin; returns false (and does nothing) outside the Android app. */
export function callNative(method: 'ring' | 'stop' | 'buzz', options: object = {}): boolean {
  const cap = bridge();
  if (!cap?.nativePromise) return false;
  cap.nativePromise('SunoNative', method, options).catch(() => undefined);
  return true;
}
