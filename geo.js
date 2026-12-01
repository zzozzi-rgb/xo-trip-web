"use strict";

// 주소 → 좌표. 일본은 국토지리원(GSI), 그 밖은 Nominatim. 좌표는 AI 가 아니라 앱이 구한다.
// 규격: docs/review/ai-structure-spec-2026-12-02.md 2장
globalThis.XO_GEO = (() => {
  const CACHE_KEY = "xo-geo-cache-v1";
  const CACHE_MAX = 500;
  const FAIL_TTL_MS = 24 * 60 * 60 * 1000;
  const MAX_ITEMS = 200;
  const CONCURRENCY = 4;
  const NOMINATIM_GAP_MS = 1000;

  // 가나·한자.
  const JP_CHAR = /[぀-ヿ㐀-䶿一-鿿]/;

  // 47개 도도부현 이름. 都·道·府·県 글자 하나로 판단하면 渋谷区道玄坂·京都市東山区 같은
  // 도도부현 이름을 뺀 주소를 잘못 버린다. 앱 GeoLookup.kt 와 같은 목록.
  const PREFECTURES = [
    "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県",
    "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県",
    "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県",
    "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県",
    "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県",
    "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県",
    "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県",
  ];

  const text = value => (typeof value === "string" ? value : "");

  // 일본 주소로 볼지. 도도부현·시정촌 표시가 있거나, 언어가 ja 이고 일본어 문자가 있으면.
  function isJapanese(address, languageCode) {
    const value = text(address).trim();
    if (!value || !JP_CHAR.test(value)) return false;
    if (/[都道府県市区町村]/.test(value)) return true;
    return text(languageCode).trim().toLowerCase() === "ja";
  }

  // ---- 기억(localStorage) -------------------------------------------------

  function readCache() {
    try {
      const raw = globalThis.localStorage ? localStorage.getItem(CACHE_KEY) : "";
      const data = raw ? JSON.parse(raw) : {};
      return data && typeof data === "object" && !Array.isArray(data) ? data : {};
    } catch (error) {
      return {};
    }
  }

  function writeCache(map) {
    try {
      if (!globalThis.localStorage) return;
      const keys = Object.keys(map);
      if (keys.length > CACHE_MAX) {
        // 오래된 것(기록 시각 t)부터 버린다.
        keys.sort((a, b) => (Number(map[a].t) || 0) - (Number(map[b].t) || 0));
        keys.slice(0, keys.length - CACHE_MAX).forEach(key => delete map[key]);
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(map));
    } catch (error) {
      // 저장 못 해도 이번 계산은 그대로 쓴다.
    }
  }

  // 성공 값 또는 아직 유효한 실패 기억. 없으면 null.
  function cachedPoint(address, now) {
    const entry = readCache()[address];
    if (!entry || typeof entry !== "object") return null;
    if (Number.isFinite(entry.lat) && Number.isFinite(entry.lon)) {
      return { lat: entry.lat, lon: entry.lon };
    }
    if (Number.isFinite(entry.fail)) {
      return now - entry.fail < FAIL_TTL_MS ? { failed: true } : null;
    }
    return null;
  }

  function remember(address, point) {
    const map = readCache();
    const now = Date.now();
    map[address] = point
      ? { lat: point.lat, lon: point.lon, t: now }
      : { fail: now, t: now };
    writeCache(map);
  }

  // ---- 국토지리원(GSI) ----------------------------------------------------

  // 주소에 도도부현 이름이 있나(47개 목록).
  function hasPrefecture(address) {
    const value = text(address);
    return PREFECTURES.some(name => value.includes(name));
  }

  // 결과 제목에서 도도부현 토큰(예: 東京都·京都府·神奈川県·北海道)을 꺼낸다.
  function prefectureToken(title) {
    const value = text(title).trim();
    const match = /^(北海道|.{2,3}?[都道府県])/.exec(value);
    return match ? match[1] : "";
  }

  // 주소에 도도부현이 없으면 받아들이고, 있으면 GSI 결과의 도도부현과 같아야 한다.
  function prefectureMatches(address, title) {
    if (!hasPrefecture(address)) return true;
    const token = prefectureToken(title);
    if (!token) return false;
    return address.includes(token);
  }

  function pointOf(lat, lon) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    if (lat === 0 && lon === 0) return null;
    return { lat, lon };
  }

  async function geocodeGsi(address, signal) {
    const url = "https://msearch.gsi.go.jp/address-search/AddressSearch?q=" + encodeURIComponent(address);
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    const rows = await response.json();
    const first = Array.isArray(rows) ? rows[0] : null;
    const coords = first && first.geometry && first.geometry.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    // GSI 는 [경도, 위도] 순서.
    const point = pointOf(Number(coords[1]), Number(coords[0]));
    if (!point) return null;
    const title = first.properties && first.properties.title;
    if (!prefectureMatches(address, title)) return null;
    return point;
  }

  // ---- Nominatim (1초에 1건 넘지 않게 줄 세운다) ---------------------------

  let nominatimChain = Promise.resolve();

  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function nominatimSlot(task) {
    const run = nominatimChain.then(task);
    // 이번 요청이 끝난 뒤 1초를 두고 다음 요청을 시작한다.
    nominatimChain = run.catch(() => {}).then(() => delay(NOMINATIM_GAP_MS));
    return run;
  }

  async function geocodeNominatim(address, signal) {
    return nominatimSlot(async () => {
      if (signal && signal.aborted) return null;
      const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" +
        encodeURIComponent(address);
      const response = await fetch(url, { signal });
      if (!response.ok) return null;
      const rows = await response.json();
      const first = Array.isArray(rows) ? rows[0] : null;
      if (!first) return null;
      return pointOf(Number(first.lat), Number(first.lon));
    });
  }

  // ---- 좌표 하나 ----------------------------------------------------------

  async function geocode(address, options) {
    const value = text(address).trim();
    if (!value) return null;
    const opts = options || {};
    const signal = opts.signal;
    if (signal && signal.aborted) return null;

    const hit = cachedPoint(value, Date.now());
    if (hit) return hit.failed ? null : { lat: hit.lat, lon: hit.lon };

    let point = null;
    const japanese = isJapanese(value, opts.languageCode);
    try {
      point = japanese
        ? await geocodeGsi(value, signal)
        : await geocodeNominatim(value, signal);
    } catch (error) {
      // 취소·네트워크 오류는 실패로 기억하지 않는다(다음에 다시 시도).
      return null;
    }
    if (signal && signal.aborted) return null;
    remember(value, point);
    return point;
  }

  // ---- 일정 배열 채우기 ---------------------------------------------------

  // AI 가 준 좌표는 지우고 주소로 다시 구한다. MOVE 는 건너뛴다.
  // 주소가 그대로인 항목(이미 좌표가 있는)은 부르는 쪽에서 빼고 넘긴다.
  async function fillItems(items, options) {
    const list = Array.isArray(items) ? items : [];
    const opts = options || {};
    const signal = opts.signal;
    const queue = [];
    let done = 0;
    let failed = 0;

    list.forEach(item => {
      if (!item || typeof item !== "object") return;
      if (item.cat === "MOVE") return;
      const address = text(item.address).trim();
      // 주소가 있든 없든 AI 좌표는 버린다.
      item.lat = null;
      item.lon = null;
      if (!address) return;
      if (queue.length < MAX_ITEMS) queue.push({ item, address });
    });

    let cursor = 0;
    async function worker() {
      while (cursor < queue.length) {
        if (signal && signal.aborted) return;
        const job = queue[cursor];
        cursor += 1;
        let point = null;
        try {
          point = await geocode(job.address, { languageCode: opts.languageCode, signal });
        } catch (error) {
          point = null;
        }
        if (signal && signal.aborted) return;
        if (point) {
          job.item.lat = point.lat;
          job.item.lon = point.lon;
          done += 1;
        } else {
          failed += 1;
        }
        if (typeof opts.onProgress === "function") {
          try {
            opts.onProgress({ done, failed, total: queue.length });
          } catch (error) {
            // 진행 표시 오류는 무시.
          }
        }
      }
    }

    const workers = [];
    const count = Math.min(CONCURRENCY, queue.length);
    for (let i = 0; i < count; i++) workers.push(worker());
    await Promise.all(workers);
    return { done, failed };
  }

  return { isJapanese, prefectureMatches, geocode, fillItems };
})();
