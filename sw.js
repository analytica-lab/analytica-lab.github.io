/*
 * Analytica: offline support for the whole site.
 * Pages load fresh from the internet when online and from the stored copy when offline.
 * It stores the site's own files only. Nothing typed or uploaded is stored or sent.
 * Copyright (c) 2026 Analytica Medical Research Consultancy.
 */
const CACHE = "analytica-site-2026.12.2";
const FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./mobile.css",
  "./pwa.js",
  "./icon.png",
  "./logo.png",
  "./logo-dark.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./finder/",
  "./finder/index.html",
  "./finder/styles.css",
  "./finder/app.js",
  "./finder/catalog.js",
  "./audit/",
  "./audit/index.html",
  "./audit/styles.css",
  "./audit/app.js",
  "./audit/forensic-engine.js",
  "./audit/cleaner.js",
  "./audit/vendor/jszip.min.js",
  "./audit/vendor/xlsx.full.min.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("analytica-site-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== self.location.origin && !isFont) return;

  // Pages: fresh copy first, stored copy when offline.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  // Files and fonts: stored copy at once, refreshed in the background.
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
