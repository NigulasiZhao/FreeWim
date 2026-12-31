/* FreeWim Service Worker — Apple-grade offline shell, strict API safety.
 * Entry point: /app (scope = /)
 * SAFETY RULES:
 *  - Never intercept non-GET requests (POST apply/withdraw/check-in never touched).
 *  - Never cache /api/*, /hangfire/*, /mcp/*, /scalar/* responses (always live from network).
 *  - Never intercept navigation to non-mobile pages (/dashboard, /network, / etc.).
 *  - Never serve cross-origin requests from cache.
 */
const VERSION = 'freewim-pwa-v1.3.0';
const SHELL_CACHE = VERSION + '-shell';
const STATIC_CACHE = VERSION + '-static';

const MOBILE_BASE = self.location.origin + '/views/overtime_leave_query/';
const APP_ENTRY = self.location.origin + '/app';
const SHELL_URLS = [APP_ENTRY, MOBILE_BASE + 'index.html'];

function isAppNavigation(pathname) {
  return pathname === '/app' || pathname === '/app/' || pathname.startsWith('/views/overtime_leave_query');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE);
      const stat = await caches.open(STATIC_CACHE);

      // Fetch /app shell fresh and precache its referenced hashed JS/CSS so offline works immediately.
      try {
        const resp = await fetch(APP_ENTRY, { cache: 'no-cache' });
        if (resp && resp.ok) {
          await shell.put(APP_ENTRY, resp.clone());
          await shell.put(MOBILE_BASE + 'index.html', resp.clone());
          const html = await resp.text();
          const matches = html.match(/\/views\/overtime_leave_query\/(?:assets|icons)\/[^"'\s>]+/g) || [];
          await Promise.allSettled(Array.from(new Set(matches)).map(async (p) => {
            try {
              const r = await fetch(self.location.origin + p, { cache: 'force-cache' });
              if (r && r.ok) await stat.put(self.location.origin + p, r);
            } catch (_) {}
          }));
        }
      } catch (_) {}

      await Promise.allSettled([
        MOBILE_BASE + 'manifest.webmanifest',
        MOBILE_BASE + 'icons/icon-192.png',
        MOBILE_BASE + 'icons/icon-512.png'
      ].map(async (u) => {
        try {
          const r = await fetch(u);
          if (r && r.ok) await stat.put(u, r);
        } catch (_) {}
      }));
      // Do NOT call skipWaiting() automatically here; new SW activates after old tabs close
      // so an in-progress form is never reloaded unexpectedly.
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Hard rule 1: never touch non-GET (POST/PUT/DELETE etc. go straight to network)
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Only same-origin
  if (url.origin !== self.location.origin) return;

  // Hard rule 2: never intercept API, admin, MCP or OpenAPI endpoints
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/hangfire') ||
    url.pathname.startsWith('/scalar') ||
    url.pathname.startsWith('/mcp') ||
    url.pathname.startsWith('/openapi')
  ) {
    return;
  }

  // Navigation requests: ONLY mobile app paths; other pages (/dashboard, /, etc.) untouched.
  if (req.mode === 'navigate') {
    if (!isAppNavigation(url.pathname)) return;
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) {
            const cache = await caches.open(SHELL_CACHE);
            cache.put(APP_ENTRY, fresh.clone());
            cache.put(MOBILE_BASE + 'index.html', fresh.clone());
          }
          return fresh;
        } catch (_) {
          const cache = await caches.open(SHELL_CACHE);
          const cached =
            (await cache.match(APP_ENTRY)) ||
            (await cache.match(MOBILE_BASE + 'index.html'));
          if (cached) return cached;
          return Response.error();
        }
      })()
    );
    return;
  }

  // Static assets under mobile base (hashed JS/CSS, icons, manifest): cache-first with network fill
  if (!url.pathname.startsWith('/views/overtime_leave_query/')) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok && fresh.type === 'basic') {
          cache.put(req, fresh.clone());
        }
        return fresh;
      } catch (_) {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })()
  );
});
