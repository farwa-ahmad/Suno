/* Suno service worker: makes the app installable and opens it instantly (and offline) from the home screen.
   Pages: network first, cached copy when offline. Built assets: cache first (their names change on every build).
   Calls, events and the API always go to the network. */
const CACHE = 'suno-shell-v3';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png?v=2', '/icons/icon-512.png?v=2'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (/^\/(api|twilio|web|classic|healthz)\b/.test(url.pathname)) return; // live data: never cached

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('/', copy));
          return response;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
  }
});

/* Push notifications: an incoming call, a question only the user can answer, a finished call.
   While Suno is on screen the app alerts by itself (flash, vibration), so nothing is shown here. */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Suno', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // While the app is on screen it alerts by itself; a test notification always shows.
      if (data.type !== 'test' && windows.some((client) => client.visibilityState === 'visible')) return;
      const incoming = data.type === 'incoming';
      await self.registration.showNotification(data.title || 'Suno', {
        body: data.body || '',
        icon: '/icons/icon-192.png?v=2',
        badge: '/icons/badge-96.png',
        tag: data.tag || 'suno',
        renotify: data.type !== 'finished',
        requireInteraction: incoming,
        silent: data.type === 'finished',
        vibrate: incoming ? [800, 400, 800, 400, 800, 400, 800] : [400, 150, 400, 150, 400],
        data: { url: data.url || '/', callId: data.callId, type: data.type },
      });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { url = '/', callId, type } = event.notification.data || {};
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        open.postMessage({ type: 'suno-open-call', callId, kind: type });
        return open.focus();
      }
      return self.clients.openWindow(url);
    })()
  );
});
