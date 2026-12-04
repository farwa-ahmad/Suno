/**
 * Push notifications (Web Push): reach a locked phone or a closed app when a call comes in,
 * the agent needs an answer, or a call ends. The service worker (public/sw.js) shows them.
 * On iPhone they only work once Suno is installed to the home screen.
 */
import { api } from './api';

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function sameKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const current = subscription.options?.applicationServerKey;
  if (!current) return true;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((b, i) => b === key[i]);
}

/**
 * Registers this device with the backend for push notifications.
 * Asks for permission only when `ask` is true (call it from a tap, before anything else awaits).
 */
export async function syncPush(publicKey: string | undefined, ask = false): Promise<boolean> {
  if (!publicKey || !pushSupported()) return false;
  try {
    let permission = Notification.permission;
    if (permission === 'default' && ask) permission = await Notification.requestPermission();
    if (permission !== 'granted') return false;
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return false; // the service worker only runs in the built app
    const key = keyBytes(publicKey);
    let subscription = await registration.pushManager.getSubscription();
    if (subscription && !sameKey(subscription, key)) {
      await subscription.unsubscribe(); // the app's push keys changed
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await api('/api/push/subscribe', { body: subscription.toJSON() });
    return true;
  } catch {
    return false;
  }
}
