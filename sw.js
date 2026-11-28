"use strict";

const CACHE = "xo-trip-paper-v3";
const FILES = ["./", "index.html", "app.js", "trip-model.js", "trips.js", "help.js", "style.css", "manifest.webmanifest", "icon.png"];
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
  event.respondWith(fetch(event.request).catch(async () => {
    const cached = await caches.match(event.request, { ignoreSearch: true });
    return cached || new Response("XO Trip을 오프라인에서 처음 열 수 없습니다.", { status: 503 });
  }));
});
