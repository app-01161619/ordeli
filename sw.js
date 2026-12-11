/* Ordelook seller PWA service worker.
   Customer tracking pages (/t/<token> and /customer/) do not use this worker. */

const CACHE_VERSION = "ordeli-v2026-12-10-01";
const APP_SHELL = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/css/style.css",
  "/js/config.js",
  "/js/theme.js",
  "/js/illustrations.js",
  "/js/delight.js",
  "/js/boot.js",
  "/js/register-sw.js",
  "/js/supabase.js",
  "/js/app.js?v=2026-12-10-01",
  "/icons/icon-192.png",
  "/icons/icon.svg",
  "/icons/icon-512.png"
];

// Libraries hosted with the app (created by scripts/vendor-libs.mjs). They are cached when they exist
// and silently skipped when they do not, so the worker installs either way.
const OPTIONAL_SHELL = [
  "/vendor/supabase.umd.js",
  "/vendor/qrcode.min.js",
  "/vendor/html5-qrcode.min.js",
  "/vendor/leaflet.js",
  "/vendor/leaflet.css",
  "/vendor/images/marker-icon.png",
  "/vendor/images/marker-icon-2x.png",
  "/vendor/images/marker-shadow.png",
  "/vendor/images/layers.png",
  "/vendor/images/layers-2x.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(async (cache) => {
        await cache.addAll(APP_SHELL);
        await Promise.allSettled(OPTIONAL_SHELL.map(async (url) => {
          const response = await fetch(url, { cache: "reload" });
          if (response.ok && !String(response.headers.get("content-type") || "").includes("text/html")) await cache.put(url, response);
        }));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("sync", (event) => {
  if (event.tag !== "ordeli-offline-orders") return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => clients.forEach((client) => client.postMessage({ type: "ordeli-sync-request" })))
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/t/") || url.pathname.startsWith("/customer/")) return;

  const isAppAsset =
    url.pathname === "/" ||
    url.pathname.endsWith("/") ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".webmanifest");

  if (isAppAsset) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            caches.open(CACHE_VERSION)
              .then((cache) => cache.put(request, response.clone()))
              .catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => {
          if (cached) return cached;
          return new Response("Offline asset unavailable", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
        }))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});


const CDN_CACHE = "ordeli-cdn-v2026-12-10-01";
const CDN_HOSTS = new Set(["cdn.jsdelivr.net", "cdnjs.cloudflare.com", "unpkg.com", "fonts.googleapis.com", "fonts.gstatic.com"]);

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (!CDN_HOSTS.has(url.hostname)) return;
  event.respondWith(
    caches.open(CDN_CACHE).then(async (cache) => {
      try {
        const response = await fetch(request);
        if (response && (response.ok || response.type === "opaque")) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (_) {
        const cached = await cache.match(request);
        if (cached) return cached;
        throw _;
      }
    })
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) { data = { title: "Ordelook", body: event.data ? event.data.text() : "" }; }
  const title = data.title || "Ordelook";
  const options = {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url: data.url || "/" },
    tag: data.tag || undefined
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          client.postMessage({ type: "ordeli-notification-click", url: targetUrl });
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
