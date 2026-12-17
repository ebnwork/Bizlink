const CACHE = 'masheree-v2';
const ASSETS = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).catch(() => {}).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (cs.some(c => c.focused && c.visibilityState === 'visible')) return;
    const isCall = d.type === 'call' || d.tag === 'call';
    const opts = {
      body: d.body || '',
      icon: 'icon-192.png',
      badge: 'icon-192.png',
      tag: d.tag || (isCall ? 'call' : 'masheree'),
      renotify: true,
      requireInteraction: isCall,
      vibrate: isCall ? [260, 120, 260, 120, 320] : [180, 90, 180],
      data: {
        url: d.url || self.registration.scope,
        type: d.type || (isCall ? 'call' : 'chat'),
        peer: d.peer || '',
        callId: d.callId || ''
      }
    };
    if (isCall) {
      opts.actions = [
        { action: 'answer', title: 'Answer' },
        { action: 'decline', title: 'Decline' }
      ];
    } else if (d.peer) {
      opts.actions = [
        { action: 'reply', title: 'Reply' },
        { action: 'open', title: 'Open' }
      ];
    }
    await self.registration.showNotification(d.title || 'Masheree', opts);
  })());
});

self.addEventListener('notificationclick', e => {
  const act = e.action;
  const info = (e.notification && e.notification.data) || {};
  e.notification.close();
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) {
      if ('focus' in c) {
        await c.focus();
        if (info.type === 'call' || e.notification.tag === 'call') {
          c.postMessage({ type: 'call-action', action: act === 'decline' ? 'decline' : 'answer', callId: info.callId, peer: info.peer });
        } else if (info.peer) {
          c.postMessage({ type: 'open-chat', peer: info.peer, action: act || 'open' });
        }
        return;
      }
    }
    return self.clients.openWindow(info.url || self.registration.scope || './');
  })());
});
