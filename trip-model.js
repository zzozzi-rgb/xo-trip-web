"use strict";

globalThis.XO_MODEL = (() => {
  // ---- 작은 도우미 --------------------------------------------------------

  const text = value => (typeof value === "string" ? value : "");
  const arr = value => (Array.isArray(value) ? value : []);
  const objects = value => arr(value).filter(entry => entry && typeof entry === "object" && !Array.isArray(entry));

  // Java String.hashCode 와 같은 정수 해시.
  function hashCode(value) {
    let h = 0;
    const s = String(value);
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return h;
  }

  function intOr(value, fallback) {
    if (value == null) return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : fallback;
  }

  function intOrNull(value) {
    if (value == null) return null;
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : null;
  }

  function numOr(value, fallback) {
    if (value == null) return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function numOrNull(value) {
    if (value == null) return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  // 금액은 소수 둘째 자리까지만 남긴다(달러·유로처럼 센트 단위가 있는 통화).
  function amountOr(value, fallback) {
    if (value == null) return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : fallback;
  }

  function amountOrNull(value) {
    if (value == null) return null;
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }

  function stringList(value) {
    return arr(value).map(entry => (typeof entry === "string" ? entry : "")).filter(entry => entry !== "");
  }

  function round2(value) {
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  }

  function formatNum(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "0";
  }

  // Kotlin stripEmoji 와 같은 규칙.
  function stripEmoji(value) {
    const s = String(value ?? "");
    if (!s) return "";
    let out = "";
    for (let i = 0; i < s.length; ) {
      const code = s.codePointAt(i);
      i += code > 0xffff ? 2 : 1;
      const pictograph = (code >= 0x1f000 && code <= 0x1faff) ||
        (code >= 0x2600 && code <= 0x27bf) ||
        (code >= 0x2b00 && code <= 0x2bff) ||
        code === 0xfe0f || code === 0x200d ||
        (code >= 0x1f3fb && code <= 0x1f3ff);
      if (!pictograph) out += String.fromCodePoint(code);
    }
    return out.replace(/[ \t]{2,}/g, " ").trim();
  }

  const FORBIDDEN_IDS = new Set(["__proto__", "constructor", "prototype"]);
  function rejectId(id) {
    if (FORBIDDEN_IDS.has(id)) throw new Error("사용할 수 없는 ID입니다.");
  }

  // ---- 통화 · 시간대 (Trip.kt) -------------------------------------------

  function symbolOf(trip) {
    if (trip.currencySymbol) return trip.currencySymbol;
    switch ((trip.currency || "").toUpperCase()) {
      case "JPY": return "¥";
      case "EUR": return "€";
      case "THB": return "฿";
      case "USD": return "$";
      case "GBP": return "£";
      case "CNY": return "¥";
      case "TWD": return "NT$";
      case "VND": return "₫";
      case "KRW": return "₩";
      case "AUD": return "A$";
      case "SGD": return "S$";
      case "HKD": return "HK$";
      case "CAD": return "C$";
      case "CHF": return "CHF";
      case "CZK": return "Kč";
      case "TRY": return "₺";
      case "MYR": return "RM";
      case "IDR": return "Rp";
      case "MOP": return "MOP$";
      default: return "";
    }
  }

  function unitFor(code) {
    switch ((code || "").toUpperCase()) {
      case "JPY": return "엔";
      case "EUR": return "유로";
      case "THB": return "바트";
      case "USD": return "달러";
      case "CNY": return "위안";
      case "TWD": return "대만달러";
      case "VND": return "동";
      case "GBP": return "파운드";
      case "IDR": return "루피아";
      case "MOP": return "파타카";
      case "HKD": return "홍콩달러";
      case "SGD": return "싱가포르달러";
      case "PHP": return "페소";
      case "MYR": return "링깃";
      case "AUD": return "호주달러";
      case "CAD": return "캐나다달러";
      case "CHF": return "프랑";
      case "CZK": return "코루나";
      case "TRY": return "리라";
      case "KRW": return "원";
      default: return "";
    }
  }

  const CAT_LABELS = {
    MEAL: "식사", COFFEE: "커피", CAFE: "카페", DRINK: "술",
    MOVE: "이동", SHOP: "쇼핑", SEE: "명소", ART: "미술",
    WALK: "산책", STAY: "숙소", CAMERA: "카메라", PHOTO: "사진",
    CLOTHES: "옷", ARCH: "건축", JAZZ: "째즈", TEMPLE: "사원",
    MARKET: "시장", MASSAGE: "마사지",
  };

  // ---- ScheduleLogic.kt ---------------------------------------------------

  function defaultDuration(catKey) {
    switch (catKey) {
      case "MEAL": return 60;
      case "CAMERA": return 60;
      case "ARCH": case "WALK": case "PHOTO": return 30;
      case "CLOTHES": return 40;
      case "COFFEE": return 40;
      case "JAZZ": return 120;
      case "DRINK": return 90;
      case "MOVE": return 20;
      default: return 30;
    }
  }

  function bufferAfter(catKey) {
    return catKey === "MOVE" ? 0 : 10;
  }

  // 숙소와 체크인은 머무는 시간이 짧아 기본 15분으로 본다.
  function itemDefaultDuration(item) {
    const cat = item && item.cat;
    const title = String((item && item.title) || "");
    if (cat === "STAY" || title.includes("체크인")) return 15;
    return defaultDuration(cat);
  }

  // 두 지점 사이 직선거리(km).
  function straightKm(from, to) {
    const R = 6371;
    const toRad = deg => deg * Math.PI / 180;
    const dLat = toRad(to.lat - from.lat);
    const dLon = toRad(to.lon - from.lon);
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function hasCoords(item) {
    return Boolean(item) && Number.isFinite(item.lat) && Number.isFinite(item.lon);
  }

  // 카드에 적은 총 이동 분(구글 확인값) — 앞 카드가 그대로일 때만.
  function cardMoveMinutes(from, to) {
    if (to && to.moveMinutes > 0 && to.moveFrom && from && to.moveFrom === from.id &&
        to.cat !== "MOVE" && from.cat !== "MOVE") return to.moveMinutes;
    return null;
  }

  // 앞 일정 → 다음 일정 이동에 걸리는 시간(분).
  // 좌표가 둘 다 있으면 거리로 어림하고, 다음 일정이 이동(MOVE)이면 그 자체가 이동이라 0.
  function travelGapMinutes(from, to) {
    // 카드에 적은 총 이동 분(구글 확인값) — 앞 카드가 그대로일 때만, 거리 어림보다 먼저.
    const written = cardMoveMinutes(from, to);
    if (written != null) return written;
    if (hasCoords(from) && hasCoords(to)) {
      const km = straightKm(from, to);
      const speed = km < 1.2 ? 4.5 : 25; // 1.2km 미만은 걷기, 그 이상은 대중교통
      const minutes = Math.min(90, Math.max(5, (km * 1.3) / speed * 60));
      return Math.ceil(minutes / 5) * 5;
    }
    if (to && to.cat === "MOVE") return 0;
    return 15;
  }

  // "HH:mm" → 자정 이후 분. 잘못된 값은 null.
  function parseTime(value) {
    const cleaned = String(value ?? "").trim();
    if (!cleaned) return null;
    const parts = cleaned.split(":");
    if (parts.length !== 2) return null;
    const hourText = parts[0].trim();
    const minuteText = parts[1].trim();
    if (!/^\d{1,2}$/.test(hourText) || !/^\d{1,2}$/.test(minuteText)) return null;
    const hour = parseInt(hourText, 10);
    const minute = parseInt(minuteText, 10);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return hour * 60 + minute;
  }

  // 자정 이후 분 → "HH:mm". 앱(LocalTime)처럼 24시간을 넘으면 감는다.
  function formatTime(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "";
    const m = ((Math.floor(n) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  }

  // 00:00–04:59 는 그날 밤(다음 날 새벽)으로 센다. 자정을 넘겨도 늦음으로 읽히지 않게.
  function dayMinutes(minutes) {
    return minutes < 300 ? minutes + 1440 : minutes;
  }

  // 00:00–04:59 는 그날 23:59 뒤의 심야로 본다. 하루 안 정렬용 분.
  function itemMinutes(item) {
    const minutes = parseTime(item && item.time);
    return minutes == null ? null : dayMinutes(minutes);
  }

  // 그날이 차지한 배열 자리(slot)는 두고, 시각이 있는 카드만 시간순으로 다시 채운다.
  // 시각 없는 카드(시간 -·빈칸)는 제자리. 다른 날은 그대로. 새 배열을 돌려준다.
  function sortDayByTime(items, day) {
    const targetDay = Number(day);
    const result = items.slice();
    const slots = [];
    for (let i = 0; i < result.length; i++) {
      if (result[i] && Number(result[i].day) === targetDay) slots.push(i);
    }
    const timed = slots
      .map((index, order) => ({ item: result[index], minutes: itemMinutes(result[index]), order }))
      .filter(entry => entry.minutes != null)
      .sort((a, b) => a.minutes - b.minutes || a.order - b.order);
    let next = 0;
    slots.forEach(index => {
      if (itemMinutes(result[index]) == null) return; // 시각 없는 카드는 제자리.
      result[index] = timed[next].item;
      next += 1;
    });
    return result;
  }

  // 그날 카드를 배열 순서로 훑어, 시각 없는 카드는 건너뛰고 시간이 거꾸로 가는 곳이 있으면 true.
  function dayOutOfTimeOrder(items, day) {
    const targetDay = Number(day);
    let previous = -Infinity;
    for (const item of items) {
      if (!item || Number(item.day) !== targetDay) continue;
      const minutes = itemMinutes(item);
      if (minutes == null) continue;
      if (minutes < previous) return true;
      previous = minutes;
    }
    return false;
  }

  // 출발지 문구가 바로 앞 카드와 다른(옛 순서 기준) 카드 id — 취소 카드는 건너뛰고 그날 첫 카드는 잡지 않는다.
  function staleRouteIds(items, day) {
    const targetDay = Number(day);
    const stale = [];
    let previous = null;
    for (const item of items) {
      if (!item || Number(item.day) !== targetDay) continue;
      if (item.status === "취소") continue;
      if (previous) {
        const match = String(item.route || "").trim().match(/^[^\p{L}\p{N}]*([^\s,(]{1,20})에서(?=\s|,|$)/u); // 앞의 🚶 같은 그림 글자는 건너뛴다
        if (match) {
          const token = match[1];
          const prevText = [previous.title, previous.mapQuery, previous.nameLocal, previous.address]
            .map(value => value == null ? "" : String(value)).join(" ");
          const ok = prevText.includes(token) ||
            ((token === "호텔" || token === "숙소") && /호텔|숙소|체크인|ホテル/.test(prevText));
          if (!ok) stale.push(item.id);
        }
      }
      previous = item;
    }
    return stale;
  }

  // 출발지 문구를 다시 쓰게 할 때 AI 에게 줄 부탁 — 카드마다 바로 앞 카드를 적어 준다.
  // "순서에 맞게"만 말하면 AI 가 옛 문구('호텔에서')를 그대로 두는 일이 있었다. 앱 ScheduleLogic.routeFixRequest 와 같은 글.
  function routeFixRequest(items, day) {
    const short = title => {
      const t = String(title || "").trim();
      const head = t.split(/—|\(/)[0].trim() || t;
      return head.length > 16 ? head.slice(0, 15) + "…" : head;
    };
    const list = items.filter(item => item && Number(item.day) === Number(day) && item.status !== "취소");
    const lines = list.map((item, index) => index === 0
      ? `- ${short(item.title)}: 그날 첫 일정`
      : `- ${short(item.title)}: 바로 앞 '${short(list[index - 1].title)}'에서 출발`);
    const base = "이 날 카드 순서와 시간은 그대로 두고, 지금 순서에 맞게 각 일정의 route(어디서 출발하는지·이동 방법·걸리는 시간)만 다시 써 줘. " +
      "route 는 바로 앞 카드 장소에서 출발하는 것으로 쓰고, 예전 문구의 출발지(호텔 등)는 따르지 마.";
    // 서버가 부탁글 1,500자를 넘으면 거절한다 — 넘칠 만큼 긴 날은 목록 없이 보낸다.
    const full = base + "\n" + lines.join("\n");
    return full.length <= 1400 ? full : base;
  }

  // 여행 시작 자정 기준 절대 분. 심야는 다음 날 새벽으로 넘긴다.
  function itemAbsMinutes(item) {
    const minutes = itemMinutes(item);
    return minutes == null ? null : (intOr(item.day, 1) - 1) * 1440 + minutes;
  }

  // ---- TripJson.kt --------------------------------------------------------

  const MEMO_WARN_PREFIX = "⚠ 확인:";

  // 옛 memo 의 "⚠ 확인:" 줄을 모두 지우고 첫 줄 내용을 flag 로 옮긴다(한 번만).
  // ai-check.js 의 migrateMemoFlag 와 같은 규칙. trip-model 이 먼저 로드돼도 되게 여기에 둔다.
  function migrateMemoFlag(item) {
    if (!item || typeof item !== "object") return item;
    const lines = (item.memo == null ? "" : String(item.memo)).split(/\r?\n/);
    const rest = [];
    let firstReason = "";
    let found = false;
    lines.forEach(line => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith(MEMO_WARN_PREFIX)) {
        if (!found) {
          firstReason = trimmed.slice(MEMO_WARN_PREFIX.length).trim();
          found = true;
        }
        return;
      }
      rest.push(line);
    });
    if (!found) return item;
    item.memo = rest.join("\n").replace(/^\n+|\n+$/g, "");
    if (!text(item.flag).trim()) item.flag = firstReason;
    if (String(item.status == null ? "" : item.status).trim() === "확인 필요" &&
        String(item.statusTone == null ? "" : item.statusTone).trim() === "alert") {
      item.status = "";
      item.statusTone = "none";
    }
    return item;
  }

  function parseItem(raw) {
    const cat = text(raw.cat) || "MISC";
    const title = text(raw.title);
    const id = text(raw.id) || "item_" + hashCode(text(raw.title));
    rejectId(id);
    const duration = intOr(raw.durationMinutes, -1);
    const moveMinutes = intOr(raw.moveMinutes, -1);
    const item = {
      id,
      day: intOr(raw.day, 1),
      time: text(raw.time),
      cat,
      title,
      route: text(raw.route),
      cost: amountOrNull(raw.cost),
      status: text(raw.status),
      statusTone: text(raw.statusTone) || "none",
      memo: text(raw.memo),
      mapQuery: text(raw.mapQuery),
      nameLocal: text(raw.nameLocal),
      address: text(raw.address),
      flag: text(raw.flag),
      sourceUrl: text(raw.sourceUrl),
      unverified: text(raw.unverified),
      durationMinutes: duration < 0 ? itemDefaultDuration({ cat, title }) : duration,
      moveMinutes: moveMinutes > 0 ? moveMinutes : null,
      moveFrom: text(raw.moveFrom),
      isFixedTime: raw.isFixedTime === true,
      lat: numOrNull(raw.lat),
      lon: numOrNull(raw.lon),
      together: raw.together === true,
      togetherMates: stringList(raw.togetherMates),
    };
    return migrateMemoFlag(item);
  }

  function parseItems(value) {
    return objects(value).map(parseItem);
  }

  function parseSection(raw) {
    return {
      title: text(raw.title),
      kicker: text(raw.kicker),
      bullets: stringList(raw.bullets),
      action: text(raw.action),
      actionLabel: text(raw.actionLabel),
      actionUrl: text(raw.actionUrl),
    };
  }

  // 예약 톤은 불러온 파일에서 오므로 알려진 값만 받는다(CSS .tone-dot / toneColor 와 같은 목록).
  const RESERVATION_TONES = new Set(["info", "positive", "warn", "alert", "muted"]);
  function toneOr(value) {
    const tone = text(value).trim().toLowerCase();
    return RESERVATION_TONES.has(tone) ? tone : "info";
  }

  function parseTickets(value) {
    return objects(value).map(raw => ({
      id: text(raw.id) || "ticket_" + hashCode(text(raw.title)),
      type: text(raw.type) || "other",
      title: text(raw.title),
      subtitle: text(raw.subtitle),
      code: text(raw.code),
      note: text(raw.note),
      url: text(raw.url),
      phone: text(raw.phone),
    }));
  }

  // JSON 객체(또는 문자열)를 앱과 같은 필드/기본값의 여행 객체로 만든다.
  function parseTrip(raw) {
    let rawText;
    if (typeof raw === "string") {
      rawText = raw;
      try {
        raw = JSON.parse(raw);
      } catch (error) {
        throw new Error("여행 JSON을 읽지 못했어요.");
      }
    } else {
      rawText = JSON.stringify(raw);
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("여행 JSON 형식이 아닙니다.");
    }
    if (raw.items != null && !Array.isArray(raw.items)) {
      throw new Error("여행의 일정(items)이 올바르지 않아요.");
    }
    const items = parseItems(raw.items);
    const title = text(raw.title);
    if (!title.trim() && items.length === 0) {
      throw new Error("여행 제목과 일정이 모두 없어요.");
    }

    const declaredCats = objects(raw.categories).map(j => {
      const key = text(j.key);
      return { key, label: text(j.label) || key, glyph: text(j.glyph) || "·" };
    });
    let categories = declaredCats;
    if (!categories.length) {
      const seen = [];
      categories = [];
      items.forEach(item => {
        if (seen.includes(item.cat)) return;
        seen.push(item.cat);
        categories.push({ key: item.cat, label: CAT_LABELS[item.cat.toUpperCase()] || item.cat, glyph: "·" });
      });
    }

    let days = objects(raw.days).map(j => ({
      index: intOr(j.index, 1),
      date: text(j.date),
      weekday: text(j.weekday),
      headline: text(j.headline),
      summary: text(j.summary),
    }));
    if (!days.length) {
      const seen = [];
      items.forEach(item => {
        if (!seen.includes(item.day)) seen.push(item.day);
      });
      seen.sort((a, b) => a - b);
      days = seen.map(day => ({ index: day, date: "", weekday: "", headline: "", summary: "" }));
    }

    const currency = text(raw.currency).trim().toUpperCase();
    const unit = text(raw.currencyUnit) || unitFor(currency);
    const id = text(raw.id) || "trip_" + Math.abs(hashCode(rawText));
    rejectId(id);

    const trip = {
      id,
      title: title || id,
      place: text(raw.place),
      dateRange: text(raw.dateRange),
      startDate: text(raw.startDate),
      endDate: text(raw.endDate),
      stay: text(raw.stay),
      currency,
      currencySymbol: text(raw.currencySymbol).trim(),
      currencyUnit: unit,
      krwPerUnit: numOr(raw.krwPerUnit, 0),
      timezone: text(raw.timezone).trim(),
      languageCode: text(raw.languageCode).trim().toLowerCase(),
      mapUrl: text(raw.mapUrl),
      mapTitle: text(raw.mapTitle) || "내 지도",
      mapNote: text(raw.mapNote),
      categories,
      filters: objects(raw.filters).map(j => ({ label: text(j.label), cats: stringList(j.cats) })),
      days,
      items,
      spots: objects(raw.spots).map(j => ({
        name: text(j.name) || text(j.title),
        cat: text(j.cat) || "MISC",
        day: intOr(j.day, 0),
        whenText: text(j.whenText),
        place: text(j.place),
        route: text(j.route),
        cost: amountOrNull(j.cost),
        memo: text(j.memo),
        lat: numOrNull(j.lat),
        lon: numOrNull(j.lon),
      })),
      reservations: objects(raw.reservations).map(j => ({
        title: text(j.title),
        badge: text(j.badge),
        tone: toneOr(j.tone),
        code: text(j.code),
        lines: stringList(j.lines),
        phone: text(j.phone),
      })),
      tickets: parseTickets(raw.tickets),
      checklist: objects(raw.checklist).map(j => ({
        key: text(j.key) || "chk_" + hashCode(text(j.text)),
        text: text(j.text),
        due: text(j.due),
      })),
      sections: objects(raw.sections).map(parseSection),
      guides: objects(raw.guides).map(parseSection),
      costs: objects(raw.costs).map(j => ({
        label: text(j.label),
        amount: amountOrNull(j.amount),
        unit: text(j.unit) || unit,
        note: text(j.note),
      })),
      costHeadline: text(raw.costHeadline),
      costNotes: stringList(raw.costNotes),
      showCards: objects(raw.showCards).map(j => ({
        title: text(j.title),
        japanese: text(j.japanese),
        korean: text(j.korean),
        reading: text(j.reading),
      })),
      packing: objects(raw.packing).map(j => ({
        key: text(j.key) || "pack_" + hashCode(text(j.text)),
        text: text(j.text),
        due: text(j.due),
      })),
      emergency: objects(raw.emergency).map(j => ({
        label: text(j.label),
        number: text(j.number),
        note: text(j.note),
      })),
      sources: text(raw.sources),
      extra: {},
    };

    // 모르는 키는 그대로 보존해 내보낼 때 다시 넣는다.
    const known = new Set([
      "id", "title", "place", "dateRange", "startDate", "endDate", "stay", "currency",
      "currencySymbol", "currencyUnit", "krwPerUnit", "timezone", "languageCode", "mapUrl",
      "mapTitle", "mapNote", "categories", "filters", "days", "items", "spots", "reservations",
      "tickets", "checklist", "sections", "guides", "costs", "costHeadline", "costNotes",
      "showCards", "packing", "emergency", "sources",
    ]);
    Object.keys(raw).forEach(key => {
      if (!known.has(key)) Object.defineProperty(trip.extra, key, {
        value: raw[key], enumerable: true, writable: true, configurable: true,
      });
    });

    return trip;
  }

  // 날짜 범위로 days 를 만든 빈 여행. id 는 영문/숫자/밑줄.
  function newTrip({ title, place, startDate, endDate, currency, timezone, languageCode } = {}) {
    const code = text(currency).trim().toUpperCase();
    const id = "trip_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1296).toString(36);
    return {
      id,
      title: text(title) || text(place) || "새 여행",
      place: text(place),
      dateRange: shortRange(startDate, endDate),
      startDate: text(startDate),
      endDate: text(endDate),
      stay: "",
      currency: code,
      currencySymbol: symbolOf({ currency: code }),
      currencyUnit: unitFor(code),
      krwPerUnit: 0,
      timezone: text(timezone).trim(),
      languageCode: text(languageCode).trim().toLowerCase(),
      mapUrl: "",
      mapTitle: "내 지도",
      mapNote: "",
      categories: [],
      filters: [],
      days: buildDays(startDate, endDate),
      items: [],
      spots: [],
      reservations: [],
      tickets: [],
      checklist: [],
      sections: [],
      guides: [],
      costs: [],
      costHeadline: "",
      costNotes: [],
      showCards: [],
      packing: [],
      emergency: [],
      sources: "",
      extra: {},
    };
  }

  function parseDate(value) {
    const s = text(value);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (date.getUTCFullYear() !== +m[1] || date.getUTCMonth() !== +m[2] - 1 || date.getUTCDate() !== +m[3]) return null;
    return date;
  }

  function addDays(iso, n) {
    const d = parseDate(iso);
    if (!d) return iso;
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function weekdayKo(iso) {
    const d = parseDate(iso);
    return d ? ["일", "월", "화", "수", "목", "금", "토"][d.getUTCDay()] : "";
  }

  function buildDays(startDate, endDate) {
    const start = parseDate(startDate);
    if (!start) return [{ index: 1, date: "", weekday: "", headline: "", summary: "" }];
    const end = parseDate(endDate);
    let count = 1;
    if (end && end.getTime() >= start.getTime()) {
      count = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
    }
    if (count < 1) count = 1;
    if (count > 366) count = 366;
    return Array.from({ length: count }, (_, i) => {
      const date = addDays(text(startDate), i);
      return { index: i + 1, date, weekday: weekdayKo(date), headline: "", summary: "" };
    });
  }

  function shortRange(startDate, endDate) {
    const s = parseDate(startDate);
    if (!s) return "";
    const left = `${s.getUTCMonth() + 1}.${String(s.getUTCDate()).padStart(2, "0")}`;
    const e = parseDate(endDate);
    if (!e || e.getTime() === s.getTime()) return left;
    const right = `${e.getUTCMonth() + 1}.${String(e.getUTCDate()).padStart(2, "0")}`;
    return `${left} – ${right}`;
  }

  // ---- TripExchange.kt ----------------------------------------------------

  function categoryJson(cat) {
    return { key: cat.key, label: cat.label, glyph: cat.glyph };
  }

  function dayJson(day) {
    return { index: day.index, date: day.date, weekday: day.weekday, headline: day.headline, summary: day.summary };
  }

  function itemJson(item, withTogether) {
    const json = {
      id: item.id, day: item.day, time: item.time, cat: item.cat, title: item.title,
      route: item.route, status: item.status, statusTone: item.statusTone, memo: item.memo,
      mapQuery: item.mapQuery, nameLocal: item.nameLocal || "", address: item.address || "",
      durationMinutes: item.durationMinutes, isFixedTime: !!item.isFixedTime,
      cost: item.cost == null ? null : item.cost,
    };
    if (item.flag) json.flag = item.flag;
    if (item.moveMinutes > 0) json.moveMinutes = item.moveMinutes;
    if (item.moveFrom) json.moveFrom = item.moveFrom;
    if (item.sourceUrl) json.sourceUrl = item.sourceUrl;
    if (item.unverified) json.unverified = item.unverified;
    if (item.lat != null) json.lat = item.lat;
    if (item.lon != null) json.lon = item.lon;
    if (withTogether && item.together) {
      json.together = true;
      if (item.togetherMates && item.togetherMates.length) json.togetherMates = item.togetherMates;
    }
    return json;
  }

  function spotJson(spot) {
    const json = {
      name: spot.name, cat: spot.cat, day: spot.day, whenText: spot.whenText, place: spot.place,
      route: spot.route, memo: spot.memo, cost: spot.cost == null ? null : spot.cost,
    };
    if (spot.lat != null) json.lat = spot.lat;
    if (spot.lon != null) json.lon = spot.lon;
    return json;
  }

  function ticketJson(ticket) {
    return {
      id: ticket.id, type: ticket.type, title: ticket.title, subtitle: ticket.subtitle,
      code: ticket.code, note: ticket.note, url: ticket.url, phone: ticket.phone,
    };
  }

  function reservationJson(reservation) {
    return {
      title: reservation.title, badge: reservation.badge, tone: reservation.tone,
      code: reservation.code, lines: reservation.lines, phone: reservation.phone,
    };
  }

  function sectionJson(section) {
    return {
      title: section.title, kicker: section.kicker, bullets: section.bullets,
      action: section.action, actionLabel: section.actionLabel, actionUrl: section.actionUrl,
    };
  }

  function checklistJson(item) {
    return { key: item.key, text: item.text, due: item.due };
  }

  function costJson(row) {
    return { label: row.label, amount: row.amount == null ? null : row.amount, unit: row.unit, note: row.note };
  }

  function filterJson(filter) {
    return { label: filter.label, cats: filter.cats };
  }

  // 앱의 currentJson 과 같은 모양(xoRoundTrip 포함)의 JSON 객체. 앱이 다시 불러올 수 있다.
  function exportTrip(trip, items, tickets) {
    const out = {
      ...trip.extra,
      schemaVersion: 1,
      id: trip.id,
      title: trip.title,
      place: trip.place,
      dateRange: trip.dateRange,
      startDate: trip.startDate,
      endDate: trip.endDate,
      stay: trip.stay,
      currencyUnit: trip.currencyUnit,
      krwPerUnit: round2(trip.krwPerUnit),
      currency: trip.currency,
      currencySymbol: trip.currencySymbol,
      timezone: trip.timezone,
      languageCode: trip.languageCode,
      mapUrl: trip.mapUrl,
      mapTitle: trip.mapTitle,
      mapNote: trip.mapNote,
      categories: arr(trip.categories).map(categoryJson),
      days: arr(trip.days).filter(day => items.some(item => item.day === day.index)).map(dayJson),
      items: items.map(item => itemJson(item, true)),
      spots: arr(trip.spots).map(spotJson),
      reservations: arr(trip.reservations).map(reservationJson),
      tickets: tickets.map(ticketJson),
      checklist: arr(trip.checklist).map(checklistJson),
      sections: arr(trip.sections).map(sectionJson),
      guides: arr(trip.guides).map(sectionJson),
      costs: arr(trip.costs).map(costJson),
      costHeadline: trip.costHeadline,
      costNotes: arr(trip.costNotes),
      showCards: arr(trip.showCards),
      packing: arr(trip.packing).map(checklistJson),
      emergency: arr(trip.emergency),
      sources: trip.sources,
      filters: arr(trip.filters).map(filterJson),
      xoRoundTrip: "xo-trip-roundtrip/1",
      guide: "이 JSON은 XO Trip의 일정 원본입니다. items(와 days)만 고쳐서, 설명 없이 JSON 하나로만 돌려주세요. " +
        "고치지 않은 일정은 그대로 두고, 새 일정은 id를 새로 붙이세요. together 는 메이트와 함께하는 일정 표시이니 함부로 지우지 마세요. " +
        globalThis.XO_AI_RULES.tripRules,
    };
    return out;
  }

  // ---- ScheduleState.kt ---------------------------------------------------

  // 앱 ScheduleLogic.isLocked 와 같은 규칙. 고정 시각이거나, 예약·예매·확정·발권 상태이면서
  // 필요·없이·취소·대기·미확정·예정·예약 전·발권 전·안 함·불가 가 없는 카드.
  function isLocked(item) {
    if (item.isFixedTime) return true;
    const status = String(item.status || "");
    const booked = ["예약", "예매", "확정", "발권"];
    const notBooked = ["필요", "없이", "취소", "대기", "미확정", "예정", "예약 전", "발권 전", "안 함", "불가"];
    return booked.some(word => status.includes(word)) && !notBooked.some(word => status.includes(word));
  }

  // 제목의 "HH:mm부터 줄" 또는 "HH:mm 개점" 시각(자정 이후 분). 메모는 다른 가게 이야기일 수 있어 보지 않는다. 없으면 null.
  function openingMinutes(item) {
    const text = String(item.title || "");
    const fromLine = /(\d{1,2}):(\d{2})\s*부터\s*줄/.exec(text);
    const match = fromLine || /(\d{1,2}):(\d{2})\s*개점/.exec(text);
    if (!match) return null;
    const hour = parseInt(match[1], 10);
    const minute = parseInt(match[2], 10);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return hour * 60 + minute;
  }

  // 시간 정리 — 손대지 않은 카드는 앞당기지 않고 늦을 때만 도착 시각으로 민다(뒤 여유가 밀림을 흡수).
  // 제자리를 벗어난 카드(movedId, 모르면 바로 다음 카드보다 원래 시각이 늦은 카드)는 도착 시각에 놓는다. 폰과 같음.
  function recalculatePreview(items, day, movedId) {
    let cursor = null;
    let prev = null;
    const timedDay = items.filter(it => it.day === day && String(it.time || "").trim() !== "-" && it.status !== "취소");
    const entries = [];
    let dayStopCount = 0;
    let hasLunch = false;
    const next = items.map(item => {
      if (item.day !== day) return item;
      // 시간이 '-'인 일정(언제든 들를 곳)과 취소 카드는 시간을 매기지 않고, 앞뒤 계산에도 끼지 않는다.
      if (String(item.time || "").trim() === "-" || item.status === "취소") return item;
      const ownMin = itemMinutes(item);
      const locked = isLocked(item);
      // 앞 카드나 이번 카드가 이동(MOVE)이면 이동 시간은 0. 좌표가 둘 다 있으면 거리로 어림한
      // 이동 시간, 없으면 예전처럼 앞 일정 뒤 여유 시간(둘을 더하지 않는다).
      const travel = !prev ? 0
        : (prev.cat === "MOVE" || item.cat === "MOVE") ? 0
        : cardMoveMinutes(prev, item) ?? ((hasCoords(prev) && hasCoords(item)) ? travelGapMinutes(prev, item) : bufferAfter(prev.cat));
      const natural = cursor != null ? dayMinutes(cursor) + travel : null;
      let start;
      if (locked) {
        // 잠긴 카드는 원래 시각 그대로 — 그 뒤 카드는 다시 여기서부터 센다.
        start = ownMin != null ? ownMin : (natural != null ? natural : 9 * 60);
      } else {
        const nextItem = timedDay[timedDay.indexOf(item) + 1];
        const nextOwn = nextItem ? itemMinutes(nextItem) : null;
        const misplaced = movedId != null ? item.id === movedId
          : ownMin != null && nextOwn != null && ownMin > nextOwn;
        const base = (misplaced || ownMin == null)
          ? (natural != null ? natural : (misplaced && nextOwn != null ? nextOwn : (ownMin != null ? ownMin : 9 * 60)))
          : Math.max(natural != null ? natural : ownMin, ownMin);
        const opens = openingMinutes(item);
        start = opens != null && dayMinutes(opens) > base ? dayMinutes(opens) : base;
      }
      const duration = item.durationMinutes || itemDefaultDuration(item);
      const end = start + duration;
      const warnings = [];
      if (end > 22 * 60) warnings.push("늦은 시간이에요");
      if (locked && natural != null && ownMin != null && ownMin < natural) warnings.push("고정 시간과 겹쳐요");
      if (item.cat !== "MOVE") dayStopCount += 1;
      if (item.cat === "MEAL" && start >= 11 * 60 + 30 && start <= 14 * 60) hasLunch = true;
      entries.push({
        id: item.id, title: item.title || "제목 없음", cat: item.cat,
        travelMinutes: travel, start, end, warnings,
      });
      cursor = end;
      prev = item;
      return { ...item, time: formatTime(start) };
    });
    const dayWarnings = [];
    if (dayStopCount >= 3 && !hasLunch) dayWarnings.push("점심 시간이 비어 있어요");
    return { items: next, entries, dayWarnings };
  }

  function recalculate(items, day, movedId) {
    return recalculatePreview(items, day, movedId).items;
  }

  // 그날 안에서 from → to 로 순서를 옮긴다. 모두 새 배열을 돌려준다.
  function reorder(items, day, fromIndex, toIndex) {
    const dayItems = items.filter(item => item.day === day);
    if (fromIndex < 0 || fromIndex >= dayItems.length || toIndex < 0 || toIndex >= dayItems.length || fromIndex === toIndex) {
      return items.slice();
    }
    const reordered = dayItems.slice();
    const moved = reordered.splice(fromIndex, 1)[0];
    reordered.splice(toIndex, 0, moved);
    let slot = 0;
    return items.map(item => (item.day === day ? reordered[slot++] : item));
  }

  // 앱처럼 대상 날 맨 뒤로 옮긴다.
  function moveToDay(items, id, newDay) {
    const index = items.findIndex(item => item.id === id);
    if (index < 0) return items.slice();
    const moved = { ...items[index], day: newDay };
    const rest = items.slice();
    rest.splice(index, 1);
    let last = -1;
    for (let i = 0; i < rest.length; i++) if (rest[i].day === newDay) last = i;
    if (last >= 0) rest.splice(last + 1, 0, moved);
    else rest.push(moved);
    return rest;
  }

  // 그날 마지막 일정 뒤에 더한다.
  function addItem(items, item) {
    const next = items.slice();
    let last = -1;
    for (let i = 0; i < next.length; i++) if (next[i].day === item.day) last = i;
    if (last >= 0) next.splice(last + 1, 0, item);
    else next.push(item);
    return next;
  }

  // 같은 날이면 자리 유지, 다른 날이면 그날 맨 뒤로.
  function updateItem(items, item) {
    const index = items.findIndex(entry => entry.id === item.id);
    if (index < 0) return items.slice();
    if (items[index].day === item.day) {
      const next = items.slice();
      next[index] = item;
      return next;
    }
    const rest = items.slice();
    rest.splice(index, 1);
    let last = -1;
    for (let i = 0; i < rest.length; i++) if (rest[i].day === item.day) last = i;
    if (last >= 0) rest.splice(last + 1, 0, item);
    else rest.push(item);
    return rest;
  }

  function removeItem(items, id) {
    return items.filter(item => item.id !== id);
  }

  // ---- DayRoute.kt --------------------------------------------------------

  const MAX_STOPS_PER_SEGMENT = 5;

  function segmentOf(stops) {
    const origin = stops[0];
    const destination = stops[stops.length - 1];
    const waypoints = stops.slice(1, -1);
    let url = "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent(origin.query) +
      "&destination=" + encodeURIComponent(destination.query);
    if (waypoints.length) url += "&waypoints=" + waypoints.map(stop => encodeURIComponent(stop.query)).join("%7C");
    return { from: origin.number, to: destination.number, url };
  }

  // 그날 일정을 카드 순서·취소 제외 (카드와 같은 순서)로 이은 구글 지도 경로(5곳씩 끝점 공유).
  function daySegments(items, day) {
    const sorted = items.filter(item => item.day === day && item.status !== "취소");

    const stops = [];
    sorted.forEach((item, index) => {
      const query = item.lat != null && item.lon != null
        ? `${item.lat},${item.lon}`
        : text(item.mapQuery);
      if (!query) return;
      stops.push({ number: index + 1, label: item.title, query });
    });

    const segments = [];
    if (stops.length >= 2) {
      let start = 0;
      while (start < stops.length - 1) {
        const end = Math.min(start + MAX_STOPS_PER_SEGMENT - 1, stops.length - 1);
        segments.push(segmentOf(stops.slice(start, end + 1)));
        start = end;
      }
    }
    return { stops, segments };
  }

  // 한 곳 검색 링크.
  function mapUrl(item) {
    const query = text(item.mapQuery) || text(item.title);
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
  }

  // ---- KML ----------------------------------------------------------------

  // 일자별 동선 선 색. KML 은 aabbggrr(알파·파랑·초록·빨강) 순서다. 일곱 날을 넘으면 같은 색을 다시 쓴다.
  const DAY_LINE_COLORS = ["ff3b6bd6", "ff2fb37a", "ff2f8fe0", "ff8a4bd6", "ffd6a02f", "ff2fc9c1", "ffc92f6b"];

  // XML 특수문자 이스케이프. XML 에 못 쓰는 제어문자는 버린다.
  function xmlEscape(raw) {
    let out = "";
    for (const ch of Array.from(String(raw ?? ""))) {
      const code = ch.codePointAt(0);
      if (ch === "&") out += "&amp;";
      else if (ch === "<") out += "&lt;";
      else if (ch === ">") out += "&gt;";
      else if (ch === "\"") out += "&quot;";
      else if (ch === "'") out += "&apos;";
      else if (ch === "\n" || ch === "\t") out += ch;
      else if (ch === "\r") continue;
      else if (code >= 0x20) out += ch;
    }
    return out;
  }

  function pointOrNull(point) {
    const lat = numOrNull(point && point.lat);
    const lon = numOrNull(point && point.lon);
    if (lat == null || lon == null) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { lat, lon };
  }

  function kmlPinName(number, item) {
    const time = text(item.time).trim();
    const title = text(item.title).trim().slice(0, 60) || text(item.mapQuery).trim();
    return [`${number}.`, time, title].filter(part => part !== "").join(" ");
  }

  function kmlDescription(item) {
    const memo = text(item.memo).trim().slice(0, 200);
    const route = text(item.route).trim();
    return [memo, route].filter(Boolean).join("\n");
  }

  // 경도,위도,고도 순서.
  function kmlCoordinates(point) {
    return point.lon.toFixed(6) + "," + point.lat.toFixed(6) + ",0";
  }

  // 앱 TripKml.kt 와 같은 모양. pointOf(item) 은 지금 동선 거리 계산과 같은 좌표 찾기(없으면 null).
  function buildTripKml(trip, items, pointOf, dayIndex) {
    const oneDay = dayIndex == null ? null : intOr(dayIndex, null);
    const tripTitle = text(trip && trip.title).trim();
    const resolve = typeof pointOf === "function"
      ? item => pointOrNull(pointOf(item))
      : item => pointOrNull({ lat: item && item.lat, lon: item && item.lon });
    const list = arr(items);

    const plan = new Map();
    arr(trip && trip.days)
      .map(entry => ({ index: intOr(entry.index, 1), date: text(entry.date).trim(), headline: text(entry.headline).trim() }))
      .sort((a, b) => a.index - b.index)
      .forEach(day => { if (!plan.has(day.index)) plan.set(day.index, day); });
    if (oneDay != null) {
      if (!plan.has(oneDay)) plan.set(oneDay, { index: oneDay, date: "", headline: "" });
    } else {
      // 일자 계획에 없는 날에 일정이 남아 있어도 빠뜨리지 않는다.
      [...new Set(list.map(item => intOr(item.day, 1)))].sort((a, b) => a - b).forEach(day => {
        if (!plan.has(day)) plan.set(day, { index: day, date: "", headline: "" });
      });
    }
    const outDays = oneDay != null ? [plan.get(oneDay)] : [...plan.values()];

    let placed = 0;
    let skipped = 0;
    const xml = [];
    xml.push(`<?xml version="1.0" encoding="UTF-8"?>`);
    xml.push(`<kml xmlns="http://www.opengis.net/kml/2.2">`);
    xml.push(`<Document>`);
    xml.push(`  <name>${xmlEscape(kmlDocumentName(tripTitle, oneDay != null ? plan.get(oneDay) : null, oneDay))}</name>`);

    outDays.forEach(day => {
      const color = DAY_LINE_COLORS[((day.index - 1) % DAY_LINE_COLORS.length + DAY_LINE_COLORS.length) % DAY_LINE_COLORS.length];
      xml.push(`  <Style id="day${day.index}">`);
      xml.push(`    <LineStyle><color>${color}</color><width>3</width></LineStyle>`);
      xml.push(`  </Style>`);
    });

    outDays.forEach(day => {
      const dayItems = list.filter(item => intOr(item.day, 1) === day.index);
      const line = [];
      xml.push(`  <Folder>`);
      xml.push(`    <name>${xmlEscape(["Day " + day.index, day.date, day.headline].filter(Boolean).join(" · "))}</name>`);
      dayItems.forEach((item, index) => {
        const point = resolve(item);
        if (!point) {
          // 이동 카드는 "곳"이 아니라서 빠진 곳으로 세지 않는다.
          if (item.cat !== "MOVE") skipped += 1;
          return;
        }
        placed += 1;
        const coordinates = kmlCoordinates(point);
        line.push(coordinates);
        xml.push(`    <Placemark>`);
        xml.push(`      <name>${xmlEscape(kmlPinName(index + 1, item))}</name>`);
        const description = kmlDescription(item);
        if (description) xml.push(`      <description>${xmlEscape(description)}</description>`);
        xml.push(`      <Point><coordinates>${coordinates}</coordinates></Point>`);
        xml.push(`    </Placemark>`);
      });
      if (line.length >= 2) {
        xml.push(`    <Placemark>`);
        xml.push(`      <name>${xmlEscape("Day " + day.index + " 동선")}</name>`);
        xml.push(`      <styleUrl>#day${day.index}</styleUrl>`);
        xml.push(`      <LineString><tessellate>1</tessellate><coordinates>${line.join(" ")}</coordinates></LineString>`);
        xml.push(`    </Placemark>`);
      }
      xml.push(`  </Folder>`);
    });

    xml.push(`</Document>`);
    xml.push(`</kml>`);
    xml.push("");
    return { text: xml.join("\n"), placed, skipped };
  }

  // Document 이름 — "<여행 제목> · Day N (12/8)" 또는 "<여행 제목> · 전체".
  function kmlDocumentName(base, day, oneDay) {
    if (oneDay == null) return base ? base + " · 전체" : "전체";
    const tail = "Day " + oneDay + (day && day.date ? " (" + day.date + ")" : "");
    return base ? base + " · " + tail : tail;
  }

  // ---- 인쇄 ---------------------------------------------------------------

  // 브라우저 인쇄(PDF 저장)용 문서 한 장. 일정은 받은 순서 그대로 둔다.
  function buildPrintHtml(trip, items) {
    const t = trip && typeof trip === "object" ? trip : {};
    const title = text(t.title).trim();
    const list = arr(items);
    const line = value => text(value).split(/\r?\n/).map(xmlEscape).join("<br>");

    const dayMap = new Map();
    arr(t.days).forEach(entry => {
      if (!entry || typeof entry !== "object") return;
      const index = intOr(entry.index, 1);
      if (!dayMap.has(index)) {
        dayMap.set(index, {
          index,
          date: text(entry.date).trim(),
          weekday: text(entry.weekday).trim(),
          headline: text(entry.headline).trim(),
        });
      }
    });
    // 일자 계획에 없는 날에 일정이 남아 있어도 빠뜨리지 않는다.
    list.forEach(item => {
      const index = intOr(item && item.day, 1);
      if (!dayMap.has(index)) dayMap.set(index, { index, date: "", weekday: "", headline: "" });
    });
    const days = [...dayMap.values()].sort((a, b) => a.index - b.index);

    const rowsOf = day => list.filter(item => intOr(item && item.day, 1) === day.index).map(item => {
      const it = item && typeof item === "object" ? item : {};
      const nameLocal = text(it.nameLocal).trim();
      const name = xmlEscape(text(it.title).trim()) +
        (nameLocal ? `<small>${xmlEscape(nameLocal)}</small>` : "");
      const status = text(it.status).trim();
      const move = [text(it.route).trim(), text(it.memo).trim(), status ? `[${status}]` : ""]
        .filter(Boolean).map(line).join("<br>");
      return `<tr><td class="time">${xmlEscape(text(it.time).trim())}</td>` +
        `<td>${name}</td><td>${move}</td><td>${xmlEscape(text(it.address).trim())}</td></tr>`;
    });

    const place = text(t.place).trim();
    const range = text(t.dateRange).trim();
    const stay = text(t.stay).trim();
    const header = [
      `<h1>${xmlEscape(title || "여행")}</h1>`,
      place || range ? `<p class="sub">${[place, range].filter(Boolean).map(xmlEscape).join(" · ")}</p>` : "",
      stay ? `<p class="sub">숙소 · ${xmlEscape(stay)}</p>` : "",
    ].join("");
    const sections = days.map(day => {
      const parts = [`${day.index}일차`];
      if (day.date) parts.push(day.weekday ? `${day.date} (${day.weekday})` : day.date);
      else if (day.weekday) parts.push(day.weekday);
      if (day.headline) parts.push(day.headline);
      const rows = rowsOf(day);
      const table = rows.length
        ? `<table><thead><tr><th class="time">시간</th><th>일정</th><th>이동·메모</th><th>주소</th></tr></thead>` +
          `<tbody>${rows.join("")}</tbody></table>`
        : `<p class="empty">일정 없음</p>`;
      return `<section class="day"><h2>${parts.map(xmlEscape).join(" · ")}</h2>${table}</section>`;
    }).join("\n");

    return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${xmlEscape(title || "여행")} 일정</title>
<style>
@page { size: A4; margin: 14mm; }
body { margin: 0; font-family: -apple-system, "Segoe UI", "Malgun Gothic", sans-serif; font-size: 11pt; line-height: 1.45; color: #000; }
h1 { font-size: 18pt; margin: 0 0 4pt; }
h2 { font-size: 13pt; margin: 16pt 0 6pt; padding-bottom: 3pt; border-bottom: 1px solid #000; break-after: avoid; page-break-after: avoid; }
p { margin: 0 0 4pt; }
.sub { color: #333; }
table { width: 100%; border-collapse: collapse; margin-bottom: 6pt; }
th, td { border: 1px solid #777; padding: 4pt 6pt; text-align: left; vertical-align: top; }
th { background: #ededed; font-weight: 600; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
td.time { width: 15%; white-space: nowrap; }
small { display: block; font-size: 9pt; color: #444; }
.empty { color: #555; }
tr { break-inside: avoid; page-break-inside: avoid; }
</style>
</head>
<body>
${header}
${sections}
</body>
</html>`;
  }

  // ---- MateShare.kt -------------------------------------------------------

  const PRIVATE_WORDS = [
    "마운자로", "클리닉", "병원", "진료", "처방", "약국", "의원", "치료", "수술", "주사",
    "개인", "정산", "지출", "카드값",
  ];
  const PRIVATE_CATS = new Set(["MED", "HEALTH", "PRIVATE", "PERSONAL"]);

  function sharedWith(item, mate) {
    return item.together === true && (!item.togetherMates || !item.togetherMates.length || item.togetherMates.includes(mate));
  }

  function isPrivate(item) {
    if (PRIVATE_CATS.has(item.cat)) return true;
    const value = stripEmoji([item.title, item.memo, item.route].join(" "));
    return PRIVATE_WORDS.some(word => value.includes(word));
  }

  function isAvailableForShare(item, mate) {
    return !isPrivate(item) && (!item.together || sharedWith(item, mate));
  }

  function pickableItems(items, mate) {
    return items.filter(item => isAvailableForShare(item, mate));
  }

  function shareableItems(items, mate, selectedIds) {
    if (selectedIds == null) return items.filter(item => sharedWith(item, mate) && !isPrivate(item));
    const set = selectedIds instanceof Set ? selectedIds : new Set(selectedIds);
    return items.filter(item => set.has(item.id) && isAvailableForShare(item, mate));
  }

  function matches(item, spot) {
    const name = text(spot.name).trim();
    if (!name) return false;
    const title = stripEmoji(item.title);
    const query = stripEmoji(item.mapQuery);
    return title.includes(name) || query.includes(name) || (title.length >= 4 && name.includes(title.slice(0, 8)));
  }

  function isPrivateReservation(reservation) {
    const value = text(reservation.title) + " " + stringList(reservation.lines).join(" ");
    return PRIVATE_WORDS.some(word => value.includes(word));
  }

  function slugOf(mate) {
    const slug = text(mate).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);
    return slug || Math.abs(hashCode(mate)).toString(36);
  }

  // 앱의 TripExchange.mateJson 과 같은 모양(xoShare 포함). 공유할 일정이 없으면 null.
  function mateJson(trip, items, tickets, mate, selectedIds) {
    const shared = shareableItems(items, mate, selectedIds);
    if (!shared.length) return null;
    const spots = arr(trip.spots).filter(spot => shared.some(item => matches(item, spot)));
    const flights = arr(tickets).filter(ticket => ticket.type === "flight");
    const reservations = arr(trip.reservations).filter(reservation =>
      !isPrivateReservation(reservation) &&
      shared.some(item => stripEmoji([item.title, item.memo].join(" ")).includes(stripEmoji(text(reservation.title)).trim())));
    return {
      schemaVersion: 1,
      xoShare: "xo-trip-mate/1",
      sharedWith: mate,
      id: trip.id + "-mate-" + slugOf(mate),
      title: (trip.title || trip.place) + " · " + mate + " 함께",
      place: trip.place,
      dateRange: trip.dateRange,
      startDate: trip.startDate,
      endDate: trip.endDate,
      stay: trip.stay,
      currencyUnit: trip.currencyUnit,
      krwPerUnit: round2(trip.krwPerUnit),
      categories: arr(trip.categories).filter(cat => shared.some(item => item.cat === cat.key)).map(categoryJson),
      days: arr(trip.days).filter(day => shared.some(item => item.day === day.index)).map(dayJson),
      items: shared.map(item => itemJson(item, false)),
      spots: spots.map(spotJson),
      tickets: flights.map(ticketJson),
      reservations: reservations.map(reservationJson),
      note: `${mate}님과 함께하는 일정만 모았어요. 개인 일정과 살 것, 지출 내역은 빠져 있어요.`,
    };
  }

  // ---- TripWebLink.kt -----------------------------------------------------

  const BASE = "https://zzozzi-rgb.github.io/Xo-trip-share/";
  const SAFE_LENGTH = 8000;

  const SENSITIVE_MEMO = /(여권|passport|예약번호|booking|pnr|처방|처방전|병원|클리닉|의원|진료|주사|마운자로|약국|복용|카드|visa|mastercard|잔액|승인|결제|수령)/i;

  function sanitizeMemo(value) {
    return String(value ?? "").split("\n")
      .filter(line => !SENSITIVE_MEMO.test(line))
      .join("\n")
      .trim();
  }

  function redactSensitive(value) {
    let out = String(value ?? "");
    out = out.replace(/(여권\s*(?:번호)?\s*[:：]?\s*)[A-Z0-9-]{5,}/gi, (match, head) => head + "••••");
    out = out.replace(/((?:예약|booking)\s*(?:번호|코드|ref)?\s*[:：]?\s*)[A-Z0-9-]{5,}/gi, (match, head) => head + "••••");
    out = out.replace(/(PNR\s*[:：]?\s*)[A-Z0-9]{5,}/gi, (match, head) => head + "••••");
    out = out.replace(/\b[A-Z]\d{3}[A-Z]\d{4}\b/g, "••••");
    out = out.replace(/\b[A-Z]{1,2}\d{7,9}\b/g, "••••");
    return out;
  }

  function putText(target, key, value) {
    const out = redactSensitive(text(value).trim());
    if (out) target[key] = out;
  }

  // 뷰어가 읽는 필드만 담은 문서.
  function documentJson(trip, items, tickets, title) {
    const root = {};
    putText(root, "id", trip.id);
    putText(root, "title", title);
    putText(root, "place", trip.place);
    putText(root, "dateRange", trip.dateRange);
    putText(root, "startDate", trip.startDate);
    putText(root, "endDate", trip.endDate);
    putText(root, "stay", trip.stay);
    putText(root, "currency", trip.currency);
    putText(root, "currencySymbol", symbolOf(trip));
    putText(root, "currencyUnit", trip.currencyUnit);
    if (trip.krwPerUnit > 0) root.krwPerUnit = round2(trip.krwPerUnit);

    const days = arr(trip.days).filter(day => items.some(item => item.day === day.index)).map(day => {
      const json = { index: day.index };
      putText(json, "date", day.date);
      putText(json, "weekday", day.weekday);
      putText(json, "headline", day.headline);
      putText(json, "summary", day.summary);
      return json;
    });
    if (days.length) root.days = days;

    root.items = items.map(item => {
      const json = {};
      putText(json, "id", item.id);
      json.day = item.day;
      putText(json, "time", item.time);
      putText(json, "cat", item.cat);
      putText(json, "title", item.title);
      putText(json, "route", item.route);
      putText(json, "memo", sanitizeMemo(item.memo));
      putText(json, "nameLocal", item.nameLocal);
      putText(json, "address", item.address);
      putText(json, "sourceUrl", item.sourceUrl);
      putText(json, "unverified", item.unverified);
      putText(json, "flag", item.flag);
      if (item.cost != null && item.cost > 0) json.cost = item.cost;
      putText(json, "status", item.status);
      if (item.statusTone && item.statusTone !== "none") json.statusTone = item.statusTone;
      if (item.lat != null && item.lon != null) {
        json.lat = item.lat;
        json.lon = item.lon;
      } else {
        putText(json, "mapQuery", item.mapQuery);
      }
      if (item.together) json.together = true;
      return json;
    });

    if (tickets.length) {
      root.tickets = tickets.map(ticket => {
        const json = {};
        putText(json, "type", ticket.type);
        putText(json, "title", ticket.title);
        putText(json, "subtitle", ticket.subtitle);
        if (/^https?:\/\//.test(text(ticket.url))) json.url = text(ticket.url);
        return json;
      });
    }
    return root;
  }

  function base64Url(bytes) {
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  async function deflateRaw(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function buildLink(trip, items, tickets, title) {
    const doc = documentJson(trip, items, tickets, title);
    const bytes = new TextEncoder().encode(JSON.stringify(doc));
    const plain = "p" + base64Url(bytes);
    let packed = plain;
    let compressed = false;
    if (typeof CompressionStream === "function") {
      try {
        const z = "z" + base64Url(await deflateRaw(bytes));
        if (z.length <= plain.length) {
          packed = z;
          compressed = true;
        }
      } catch (error) {
        // 압축 실패 시 평문으로.
      }
    }
    const url = BASE + "#d=" + packed;
    return {
      url,
      length: url.length,
      tooLong: url.length > SAFE_LENGTH,
      itemCount: items.length,
      dayCount: new Set(items.map(item => item.day)).size,
      compressed,
    };
  }

  // 여행 전체를 뷰어 링크로(쿠폰 티켓 제외).
  async function webLink(trip, items, tickets, title) {
    if (!items.length) return null;
    return buildLink(trip, items, arr(tickets).filter(ticket => ticket.type !== "coupon"), title || trip.title);
  }

  // 메이트 공유 일정 + 항공 티켓만 담은 링크. 서버 업로드는 하지 않는다.
  async function mateLink(trip, items, tickets, mate, selectedIds) {
    const shared = shareableItems(items, mate, selectedIds);
    if (!shared.length) return null;
    return buildLink(trip, shared, arr(tickets).filter(ticket => ticket.type === "flight"), `${trip.title} · ${mate} 함께`);
  }

  // ---- Trip.kt 표시 도우미 -------------------------------------------------

  // 여행지 이름 → 통화·시간대·회화 언어. 앱 data/Destinations.kt 와 같은 표(하나만 둔다).
  // 새 여행을 만들 때(통화·시간대)와 languageOf 가 쓴다. 짐작한 언어는 저장하지 않는다 — 표를 고치면 따라 바뀌게.
  // 영문 이름은 낱말 전체만 — Portofino 의 porto, Chinatown 의 china 에 걸리지 않게.
  const dest = (korean, latin) => new RegExp(`${korean}|(?:^|[^a-z])(?:${latin})(?![a-z])`, "i");
  // 다른 낱말과 겹치는 이름은 좁게 건다: 나라(奈良)·세부는 그 말만 적었을 때("유럽 3개 나라"·"세부 일정"),
  // 파리·니스는 앞에 한글이 없을 때(사파리·베니스·테니스).
  const DESTINATIONS = [
    [dest("도쿄|오사카|교토|후쿠오카|삿포로|오키나와|나고야|요코하마|고베|^나라$|홋카이도|일본", "tokyo|osaka|kyoto|japan"), "JPY", "Asia/Tokyo", "ja"],
    [dest("방콕|치앙마이|푸켓|파타야|끄라비|태국", "bangkok|thailand|phuket"), "THB", "Asia/Bangkok", "th"],
    [dest("다낭|하노이|호치민|나트랑|푸꾸옥|베트남", "danang|hanoi|vietnam"), "VND", "Asia/Ho_Chi_Minh", "vi"],
    [dest("타이베이|타이완|대만|가오슝", "taipei|taiwan"), "TWD", "Asia/Taipei", "zh-tw"],
    [dest("마카오", "macau"), "MOP", "Asia/Macau", "zh-hk"],
    [dest("홍콩", "hong ?kong"), "HKD", "Asia/Hong_Kong", "zh-hk"],
    [dest("상하이|베이징|칭다오|중국", "shanghai|beijing|china"), "CNY", "Asia/Shanghai", "zh"],
    [dest("싱가포르", "singapore"), "SGD", "Asia/Singapore", "en"],
    [dest("^세부$|마닐라|보라카이|보홀|필리핀", "cebu|manila|philippines"), "PHP", "Asia/Manila", "en"],
    [dest("쿠알라룸푸르|코타키나발루|말레이시아", "kuala lumpur|malaysia"), "MYR", "Asia/Kuala_Lumpur", "ms"],
    [dest("발리|롬복", "bali"), "IDR", "Asia/Makassar", "id"],
    [dest("자카르타|인도네시아", "jakarta|indonesia"), "IDR", "Asia/Jakarta", "id"],
    [dest("(?:^|[^가-힣])(?:파리|니스)|프랑스", "paris|france"), "EUR", "Europe/Paris", "fr"],
    [dest("로마|밀라노|피렌체|베네치아|베니스|이탈리아", "rome|venice|portofino|italy"), "EUR", "Europe/Rome", "it"],
    [dest("바르셀로나|마드리드|스페인", "barcelona|madrid|spain"), "EUR", "Europe/Madrid", "es"],
    [dest("베를린|뮌헨|독일", "berlin|germany"), "EUR", "Europe/Berlin", "de"],
    [dest("리스본|포르투|포르투갈", "lisbon|porto|portugal"), "EUR", "Europe/Lisbon", "pt"],
    [dest("브라질|상파울루|리우", "brazil|sao paulo|rio de janeiro"), "BRL", "America/Sao_Paulo", "pt-br"],
    [dest("프라하|체코", "prague|czech"), "CZK", "Europe/Prague", "cs"],
    [dest("이스탄불|튀르키예|터키", "istanbul|turkey"), "TRY", "Europe/Istanbul", "tr"],
    [dest("암스테르담|네덜란드", "amsterdam|netherlands"), "EUR", "Europe/Amsterdam", "nl"],
    [dest("런던|영국", "london|england"), "GBP", "Europe/London", "en"],
    [dest("제네바|로잔", "geneva|lausanne"), "CHF", "Europe/Zurich", "fr"],
    [dest("취리히|인터라켄|스위스", "zurich|switzerland"), "CHF", "Europe/Zurich", "de"],
    [dest("하와이|호놀룰루", "hawaii|honolulu"), "USD", "Pacific/Honolulu", "en"],
    [dest("괌|사이판", "guam|saipan"), "USD", "Pacific/Guam", "en"],
    [dest("뉴욕|보스턴|워싱턴", "new york"), "USD", "America/New_York", "en"],
    [dest("엘에이|로스앤젤레스|샌프란시스코|라스베이거스|시애틀", "los angeles|san francisco|las vegas"), "USD", "America/Los_Angeles", "en"],
    [dest("시드니|멜버른|호주", "sydney|melbourne|australia"), "AUD", "Australia/Sydney", "en"],
    [dest("몬트리올|퀘벡", "montr[eé]al|qu[eé]bec"), "CAD", "America/Toronto", "fr"],
    [dest("토론토", "toronto"), "CAD", "America/Toronto", "en"],
    [dest("밴쿠버|캐나다", "vancouver|canada"), "CAD", "America/Vancouver", "en"],
    [dest("제주|서울|부산|강릉|경주|여수|한국", "korea|seoul"), "KRW", "Asia/Seoul", "ko"],
    // '빈' 한 글자는 '빈티지' 같은 낱말에도 걸린다 — 다른 여행지가 먼저 걸리도록 맨 뒤에 둔다.
    [dest("(?:^|[\\s,·])빈(?:$|[\\s,·])|비엔나|잘츠부르크|오스트리아", "vienna|austria"), "EUR", "Europe/Vienna", "de"],
  ];

  // 여행지(place)로 먼저 찾고, 못 찾을 때만 제목(title)을 본다 — "로마 세부 일정" 같은 제목 낱말에 속지 않게.
  function destinationOf(place, title) {
    for (const value of [place, title]) {
      const p = text(value).trim();
      const hit = p && DESTINATIONS.find(([re]) => re.test(p));
      if (hit) return { currency: hit[1], timezone: hit[2], languageCode: hit[3] };
    }
    return null;
  }

  // 통화만으로 한 나라 말이 확실한 것. EUR·USD·GBP·AUD·SGD·CHF·CAD 등은 짐작하지 않는다.
  const CURRENCY_LANGUAGE = {
    JPY: "ja", THB: "th", VND: "vi", KRW: "ko",
    TWD: "zh-tw", HKD: "zh-hk", CNY: "zh", MOP: "zh-hk",
  };

  function languageOf(trip) {
    if (!trip) return "";
    const declared = text(trip.languageCode).trim().toLowerCase();
    const table = (destinationOf(trip.place, trip.title) || {}).languageCode || "";
    // AI는 두 글자(zh·pt)만 적는다 — 표가 같은 말의 지역(zh-tw·pt-br)을 알면 그쪽을 쓴다.
    if (declared) return table.startsWith(declared + "-") ? table : declared;
    if (table) return table;
    return CURRENCY_LANGUAGE[text(trip.currency).trim().toUpperCase()] || "";
  }

  function languageButtonLabel(trip) {
    return languageLabel(trip);
  }

  function languageLabel(trip) {
    switch (languageOf(trip).split("-")[0]) {
      case "ja": return "일본어";
      case "en": return "영어";
      case "fr": return "프랑스어";
      case "th": return "태국어";
      case "zh": return "중국어";
      case "vi": return "베트남어";
      case "es": return "스페인어";
      case "it": return "이탈리아어";
      case "de": return "독일어";
      case "pt": return "포르투갈어";
      case "nl": return "네덜란드어";
      case "cs": return "체코어";
      case "tr": return "튀르키예어";
      case "id": return "인도네시아어";
      case "ms": return "말레이어";
      case "ko": return "한국어";
      default: return "현지어";
    }
  }

  // 여행 전·중·후. 날짜를 읽을 수 없으면 "NONE".
  function tripPhase(trip) {
    const start = parseDate(trip.startDate);
    if (!start) return "NONE";
    const end = parseDate(trip.endDate) || start;
    const today = parseDate(dateInZone(new Date(), trip.timezone).date);
    if (!today) return "NONE";
    if (today < start) return "BEFORE";
    if (today > end) return "AFTER";
    return "DURING";
  }

  function ddayLabel(trip) {
    const start = parseDate(trip.startDate);
    if (!start) return "";
    const end = parseDate(trip.endDate) || start;
    const today = parseDate(dateInZone(new Date(), trip.timezone).date);
    if (!today) return "";
    if (today < start) return "D-" + Math.round((start - today) / 86400000);
    if (today > end) return "여행 종료";
    return (Math.round((today - start) / 86400000) + 1) + "일차";
  }

  function shortDateRange(trip) {
    const start = parseDate(trip.startDate);
    if (!start) return trip.dateRange;
    const end = parseDate(trip.endDate);
    if (!end) return trip.dateRange;
    const left = `${start.getUTCMonth() + 1}.${String(start.getUTCDate()).padStart(2, "0")}`;
    const right = `${end.getUTCMonth() + 1}.${String(end.getUTCDate()).padStart(2, "0")}`;
    return `${left} – ${right}`;
  }

  function headerLine(trip) {
    return [trip.place, trip.dateRange].filter(value => value && value.trim()).join(" · ");
  }

  // ---- Shop.kt ------------------------------------------------------------

  function taxFreeRule(currency) {
    switch ((currency || "").toUpperCase()) {
      case "JPY": return { minimum: 5000, percent: 10 };
      case "EUR": return { minimum: 100, percent: 12 };
      case "THB": return { minimum: 2000, percent: 7 };
      default: return { minimum: 2147483647, percent: 0 };
    }
  }

  function isTaxFree(amount, currency) {
    return (currency || "").toUpperCase() !== "KRW" && amount >= taxFreeRule(currency).minimum;
  }

  function refundOf(amount, currency) {
    if (!isTaxFree(amount, currency)) return 0;
    return Math.floor(amount * taxFreeRule(currency).percent / 100);
  }

  // wishlist 행 정규화(Shop.kt 의 WishItem 필드).
  function normalizeWish(row) {
    const r = row && typeof row === "object" ? row : {};
    return {
      id: text(r.id) || "wish_" + hashCode(text(r.name)),
      name: text(r.name),
      nameLocal: text(r.nameLocal),
      note: text(r.note),
      yen: amountOr(r.yen, 0),
      shop: text(r.shop),
      purchased: r.purchased === true,
      paidYen: amountOr(r.paidYen, 0),
    };
  }

  // 면세 장부 행 정규화(Shop.kt 의 DutyItem 필드).
  function normalizeDuty(row) {
    const r = row && typeof row === "object" ? row : {};
    return {
      id: text(r.id) || "duty_" + hashCode(text(r.name)),
      name: text(r.name),
      yen: amountOr(r.yen, 0),
      refunded: r.refunded === true,
      cabin: r.cabin !== false,
      payment: r.payment === "cash" ? "cash" : "card",
      date: text(r.date),
      currency: /^[A-Z]{3}$/.test(text(r.currency)) ? text(r.currency).toUpperCase() : "JPY",
    };
  }

  // ---- 다음 일정 · 금액 ---------------------------------------------------

  function dateInZone(date, timezone) {
    const options = { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
    let parts;
    try {
      parts = new Intl.DateTimeFormat("en-CA", { ...options, timeZone: timezone || undefined }).formatToParts(date);
    } catch (error) {
      parts = new Intl.DateTimeFormat("en-CA", options).formatToParts(date);
    }
    const fields = {};
    parts.forEach(part => { fields[part.type] = part.value; });
    return { date: `${fields.year}-${fields.month}-${fields.day}`, minutes: Number(fields.hour) * 60 + Number(fields.minute) };
  }

  // 여행 시간대 기준 다음 일정. 00:00–04:59 는 그날의 심야로 본다.
  function nextStop(trip, items, doneIds, now = new Date()) {
    const done = new Set(doneIds || []);
    const active = items.filter(item =>
      item.status !== "취소" && item.status !== "완료" && !done.has(item.id));
    const local = dateInZone(now, trip.timezone);
    const start = Date.parse(trip.startDate);
    if (Number.isNaN(start)) {
      return active.slice().sort((left, right) => (itemAbsMinutes(left) ?? Infinity) - (itemAbsMinutes(right) ?? Infinity))[0];
    }
    const elapsed = (Date.parse(local.date) - start) / 86400000;
    if (trip.endDate && local.date > trip.endDate) return undefined;
    const nowAbs = elapsed * 1440 + local.minutes;
    const upcoming = active
      .map(item => ({ item, abs: itemAbsMinutes(item) }))
      .filter(entry => entry.abs != null && entry.abs >= nowAbs)
      .sort((left, right) => left.abs - right.abs);
    if (upcoming.length) return upcoming[0].item;
    // 시간 없는 일정만 남았으면 오늘 이후 날짜의 첫 일정.
    return active.find(item => itemMinutes(item) == null && item.day - 1 >= elapsed);
  }

  // 센트 단위가 있는 통화는 정수가 아닐 때 소수 둘째 자리까지 보여준다.
  const DECIMAL_CURRENCIES = new Set(["USD", "EUR", "GBP", "AUD", "CAD", "SGD", "CHF", "MYR"]);
  function formatMoney(value, currency) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "0";
    const twoDecimals = DECIMAL_CURRENCIES.has((currency || "").toUpperCase()) && n % 1 !== 0;
    return n.toLocaleString("en-US", twoDecimals
      ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
      : { maximumFractionDigits: 0 });
  }

  // currencySymbol 또는 currencyUnit 으로 금액 표시.
  function money(amount, trip) {
    if (amount == null) return "";
    if (amount === 0) return "무료";
    const sign = symbolOf(trip);
    const num = formatMoney(amount, trip.currency);
    if (sign) return sign + num;
    if (!trip.currencyUnit) return num;
    return num + trip.currencyUnit;
  }

  // 기호만 붙이는 표시(0원도 "¥0"처럼). 쇼핑 합계에서 쓴다.
  function moneySign(amount, trip) {
    if (amount == null) return "";
    const sign = symbolOf(trip);
    const num = formatMoney(amount, trip.currency);
    if (sign) return sign + num;
    return trip.currencyUnit ? num + trip.currencyUnit : num;
  }

  // krwPerUnit > 0 이면 원화 환산 문자열.
  function krw(amount, trip) {
    if (amount == null || amount <= 0 || !(trip.krwPerUnit > 0) || trip.currencyUnit === "원") return "";
    return "약 " + formatNum(Math.round(amount * trip.krwPerUnit)) + "원";
  }

  return {
    parseTrip,
    parseItem,
    migrateMemoFlag,
    itemJson,
    exportTrip,
    newTrip,
    destinationOf,
    languageOf,
    languageButtonLabel,
    languageLabel,
    tripPhase,
    ddayLabel,
    shortDateRange,
    headerLine,
    defaultDuration,
    itemDefaultDuration,
    bufferAfter,
    travelGapMinutes,
    parseTime,
    formatTime,
    itemMinutes,
    sortDayByTime,
    dayOutOfTimeOrder,
    staleRouteIds,
    routeFixRequest,
    itemAbsMinutes,
    dateInZone,
    recalculate,
    recalculatePreview,
    isLocked,
    openingMinutes,
    reorder,
    moveToDay,
    addItem,
    updateItem,
    removeItem,
    daySegments,
    mapUrl,
    buildTripKml,
    buildPrintHtml,
    isPrivate,
    pickableItems,
    shareableItems,
    mateJson,
    webLink,
    mateLink,
    taxFreeRule,
    isTaxFree,
    refundOf,
    normalizeWish,
    normalizeDuty,
    nextStop,
    money,
    moneySign,
    krw,
  };
})();
