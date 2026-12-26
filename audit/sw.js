/*
 * Analytica Audit: offline support.
 * Keeps a copy of this tool's own files so it opens and runs with no internet.
 * It stores page files only. Data sheets are read in the page and are never stored or sent.
 * Copyright (c) 2026 Analytica Medical Research Consultancy.
 */
const CACHE = "analytica-audit-2026.12.1";
const FILES = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./forensic-engine.js",
  "./cleaner.js",
  "./vendor/jszip.min.js",
  "./vendor/xlsx.full.min.js",
  "../icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("analytica-audit-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== self.location.origin && !isFont) return;

  // Serve the stored copy at once; refresh it in the background when online.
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
