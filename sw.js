"use strict";

const CACHE = "xo-trip-paper-v34";
const FILES = ["./", "index.html", "app.js", "ai-wizard.js", "ai-check.js", "ai-patch.js", "ai-ask.js", "explore.js", "schedule.js", "shopping.js", "pass.js", "phrases.js", "phrase.js", "trip-model.js", "cloud.js", "cloud-ui.js", "auth.html", "auth-callback.js", "trips.js", "help.js", "style.css", "manifest.webmanifest", "icon.png"];
const paths = new Set(FILES.map(file => new URL(file, self.registration.scope).pathname));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key.startsWith("xo-trip-paper-") && key !== CACHE).map(key => caches.delete(key)))
  ).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || !paths.has(url.pathname)) return;
  event.respondWith(fetch(event.request).then(response => {
    // Keep the offline copy as fresh as the last successful online load.
    if (response.ok) { const copy = response.clone(); event.waitUntil(caches.open(CACHE).then(cache => cache.put(event.request, copy))); }
    return response;
  }).catch(async () => {
    const cached = await caches.match(event.request, { ignoreSearch: true });
    return cached || new Response("XO Trip을 오프라인에서 처음 열 수 없습니다.", { status: 503 });
  }));
});
