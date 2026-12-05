"use strict";

const CACHE = "xo-trip-paper-v47";
const FILES = ["./", "index.html", "app.js", "ai-wizard.js", "geo.js", "ai-check.js", "ai-progress.js", "ai-patch.js", "ai-ask.js", "explore.js", "schedule.js", "shopping.js", "pass.js", "phrases.js", "phrase.js", "trip-model.js", "samples/tokyo-sample.js", "cloud.js", "cloud-ui.js", "auth.html", "auth-callback.js", "trips.js", "help.js", "style.css", "manifest.webmanifest", "icon.png", "shared/ai-rules.js"];
const paths = new Set(FILES.map(file => new URL(file, self.registration.scope).pathname));

// 페이지 이동은 새 배포가 바로 보이도록 네트워크를 이만큼만 기다린다.
const NAVIGATE_TIMEOUT_MS = 2500;
const OFFLINE_TEXT = "XO Trip을 오프라인에서 처음 열 수 없습니다.";

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE)
    // 한 파일이 없어도(예: 아직 배포 전인 shared/ai-rules.js) install 이 실패하지 않게 하나씩 담는다.
    .then(cache => Promise.all(FILES.map(file => cache.add(file).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key.startsWith("xo-trip-paper-") && key !== CACHE).map(key => caches.delete(key)))
  ).then(() => self.clients.claim()));
});

// 네트워크 응답을 받아 성공하면 캐시에 갱신해 두고, 그 응답을 돌려준다. 실패하면 null.
function fetchAndCache(event, cache) {
  return fetch(event.request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      const put = caches.open(cache).then(c => c.put(event.request, copy));
      try { event.waitUntil(put); } catch (e) { /* 이미 응답을 돌려준 뒤면 갱신만 건너뛴다 */ }
    }
    return response;
  }).catch(() => null);
}

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || !paths.has(url.pathname)) return;

  event.respondWith((async () => {
    const cached = await caches.match(event.request, { ignoreSearch: true });

    // 모든 파일: 네트워크를 최대 2.5초 기다리고, 못 받으면 저장본을 돌려준다(지하철에서도 3초 안에 열림).
    // 저장본을 바로 주는 방식(stale-while-revalidate)은 배포 직후 새 index.html 과 옛 JS 가 섞여 쓰지 않는다.
    // 늦게 온 응답도 캐시는 갱신한다(fetchAndCache).
    const network = fetchAndCache(event, CACHE);
    if (!cached) {
      return (await network) || new Response(OFFLINE_TEXT, { status: 503 });
    }
    const fresh = await Promise.race([
      network,
      new Promise(resolve => setTimeout(() => resolve(null), NAVIGATE_TIMEOUT_MS)),
    ]);
    if (!fresh) { try { event.waitUntil(network); } catch (e) { /* 이미 응답함 */ } }
    return fresh || cached;
  })());
});
