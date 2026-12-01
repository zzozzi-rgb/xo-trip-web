"use strict";

// "AI에게 부탁" 순수 로직 — 부탁 문구 만들기, AI 답(패치) 알아보기, 일정에 적용.
// 화면(UI)은 건드리지 않는다. 규격: docs/review/ai-ask-spec-2026-12-01.md (3장·4장)

globalThis.XO_AI_PATCH = (() => {
  // ---- 작은 도우미 --------------------------------------------------------

  const text = value => (typeof value === "string" ? value : "");
  const arr = value => (Array.isArray(value) ? value : []);
  const has = (target, key) => Object.prototype.hasOwnProperty.call(target, key);

  // 값 다듬기 결과에 쓰는 표식. 실제 값과 겹치지 않게 Symbol 을 쓴다.
  const INVALID = Symbol("invalid");
  const IGNORE = Symbol("ignore");

  // update·add 에서 받는 필드와 미리보기 라벨(규격 4장 순서).
  const FIELD_ORDER = [
    "day", "time", "cat", "title", "route", "cost", "status", "statusTone",
    "memo", "mapQuery", "durationMinutes", "isFixedTime", "lat", "lon",
    "nameLocal", "address",
  ];
  const FIELD_LABELS = {
    day: "일차", time: "시간", cat: "분류", title: "이름", route: "이동",
    cost: "비용", status: "상태", statusTone: "상태 색", memo: "메모",
    mapQuery: "지도 검색어", durationMinutes: "머무는 시간", isFixedTime: "시간 고정",
    lat: "위도", lon: "경도", nameLocal: "현지어 이름", address: "주소",
  };
  const TONES = new Set(["none", "alert", "positive", "info", "warn", "muted"]);
  const STRING_FIELDS = new Set(["title", "route", "status", "memo", "mapQuery", "nameLocal", "address"]);

  const intOr = (value, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : fallback;
  };

  // ---- AI 답에서 JSON 꺼내기 ---------------------------------------------
  // ai-wizard.js 의 extractJson 과 같은 규칙(그쪽은 내부 함수라 여기에 따로 둔다).
  // ```json 울타리 → 첫 { ~ 마지막 } → 스마트 따옴표 → \[ \] \_ 같은 복사용 이스케이프.
  function extractJson(raw) {
    let value = String(raw == null ? "" : raw).trim();
    const fence = value.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
    if (fence && fence[1].includes("{")) value = fence[1].trim();
    const start = value.indexOf("{");
    const end = value.lastIndexOf("}");
    if (start >= 0 && end > start) value = value.slice(start, end + 1);
    value = value.replace(/[“”]/g, '"');
    try { JSON.parse(value); } catch {
      const plain = value.replace(/\\([\[\]_*#`~>+\-.!(){}|])/g, "$1");
      try { JSON.parse(plain); return plain; } catch {}
    }
    return value;
  }

  function readObject(raw) {
    if (typeof raw !== "string" || !raw.trim()) return null;
    try {
      const data = JSON.parse(extractJson(raw));
      return data && typeof data === "object" && !Array.isArray(data) ? data : null;
    } catch (error) {
      return null;
    }
  }

  function isPatchObject(data) {
    if (!data) return false;
    if (data.xo === "patch/1") return true;
    return Array.isArray(data.update) || Array.isArray(data.add) ||
      Array.isArray(data.remove) || Array.isArray(data.wish);
  }

  // ---- 값 다듬기 (규격 4장) ----------------------------------------------

  // 분류 key 를 찾는다. 대소문자만 다른 값도 받아 준다. 없으면 null.
  function catKeyOf(value, ctx) {
    if (typeof value !== "string") return null;
    const key = value.trim();
    if (!key) return null;
    if (ctx.byKey.has(key)) return key;
    return ctx.byLower.get(key.toLowerCase()) || null;
  }

  function cleanField(name, value, ctx) {
    switch (name) {
      case "day": {
        if (typeof value !== "number" || !Number.isInteger(value)) return INVALID;
        if (value < 1 || value > ctx.maxDay) return INVALID;
        return value;
      }
      case "time": {
        if (typeof value !== "string") return INVALID;
        const time = value.trim();
        if (time === "-") return "-";
        const match = /^(\d{1,2}):(\d{2})$/.exec(time);
        if (!match) return INVALID;
        const hour = Number(match[1]);
        const minute = Number(match[2]);
        if (hour > 23 || minute > 59) return INVALID;
        return String(hour).padStart(2, "0") + ":" + match[2];
      }
      case "cat": {
        const key = catKeyOf(value, ctx);
        return key == null ? INVALID : key;
      }
      case "cost": {
        if (value === null) return null;
        if (typeof value !== "number" || !Number.isFinite(value)) return INVALID;
        return Math.round(value);
      }
      case "statusTone": {
        if (typeof value !== "string") return INVALID;
        const tone = value.trim().toLowerCase();
        return TONES.has(tone) ? tone : INVALID;
      }
      case "durationMinutes": {
        if (typeof value !== "number" || !Number.isFinite(value)) return INVALID;
        const minutes = Math.round(value);
        return minutes < 0 || minutes > 1440 ? INVALID : minutes;
      }
      case "isFixedTime":
        return typeof value === "boolean" ? value : INVALID;
      case "lat":
      case "lon": {
        if (typeof value !== "number" || !Number.isFinite(value)) return INVALID;
        const limit = name === "lat" ? 90 : 180;
        return value < -limit || value > limit ? INVALID : value;
      }
      default:
        if (!STRING_FIELDS.has(name)) return IGNORE;
        return typeof value === "string" ? value : INVALID;
    }
  }

  // 일정에 없는 필드는 규격 4장의 기본값으로 본다(비교용).
  function itemValue(item, name) {
    switch (name) {
      case "day": return Number.isInteger(item.day) ? item.day : 1;
      case "time": return text(item.time);
      case "cat": return text(item.cat);
      case "title": return text(item.title);
      case "route": return text(item.route);
      case "cost": {
        if (item.cost == null) return null;
        const cost = Number(item.cost);
        return Number.isFinite(cost) ? cost : null;
      }
      case "status": return text(item.status);
      case "statusTone": return text(item.statusTone) || "none";
      case "memo": return text(item.memo);
      case "mapQuery": return text(item.mapQuery);
      case "durationMinutes": {
        const minutes = Number(item.durationMinutes);
        return Number.isFinite(minutes) ? minutes : 30;
      }
      case "isFixedTime": return item.isFixedTime === true;
      case "lat": {
        const lat = Number(item.lat);
        return item.lat != null && Number.isFinite(lat) ? lat : null;
      }
      case "lon": {
        const lon = Number(item.lon);
        return item.lon != null && Number.isFinite(lon) ? lon : null;
      }
      case "nameLocal": return text(item.nameLocal);
      case "address": return text(item.address);
      default: return undefined;
    }
  }

  // 미리보기 표시값. 40자가 넘으면 "…"으로 자른다.
  function cut(value) {
    const string = String(value);
    return string.length > 40 ? string.slice(0, 40) + "…" : string;
  }

  // 상태 색 이름 — Android StatusPicker 와 같다.
  const TONE_LABELS = { none: "없음", alert: "알림", positive: "완료", info: "정보", warn: "주의", muted: "흐림" };

  function displayValue(name, value, ctx) {
    if (name === "cat") return cut(catLabelOf(value, ctx));
    if (name === "cost") return cut(value == null ? "없음" : String(value));
    if (name === "isFixedTime") return value ? "예" : "아니오";
    if (name === "statusTone") return TONE_LABELS[value] || String(value);
    if (value == null) return "없음";
    return cut(String(value));
  }

  function catLabelOf(key, ctx) {
    const category = ctx.byKey.get(key);
    return category ? (text(category.label) || key) : String(key == null ? "" : key);
  }

  // "HH:MM" → 하루 안 분. 00:00–04:59 는 그날 심야로 보고 +1440(XO_MODEL.itemMinutes 와 같다).
  function timeMinutes(value) {
    if (typeof value !== "string") return null;
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) return null;
    const total = hour * 60 + minute;
    return total < 300 ? total + 1440 : total;
  }

  // add·날짜 이동 위치: 같은 날에서 처음으로 더 늦은 일정 바로 앞, 없으면(또는 "-") 그날 맨 뒤.
  function insertIndexFor(list, day, time) {
    const targetDay = Number(day);
    let last = -1;
    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      if (entry && Number(entry.day) === targetDay) last = i;
    }
    const target = timeMinutes(time);
    if (target == null) return last >= 0 ? last + 1 : list.length;
    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      if (!entry || Number(entry.day) !== targetDay) continue;
      const minutes = timeMinutes(text(entry.time));
      if (minutes != null && minutes > target) return i;
    }
    return last >= 0 ? last + 1 : list.length;
  }

  // ---- 패치 적용 ---------------------------------------------------------

  function buildContext(trip, items, wishes, nowMs) {
    const safeTrip = trip && typeof trip === "object" ? trip : {};
    const categories = arr(safeTrip.categories)
      .filter(category => category && typeof category === "object" && text(category.key));
    const byKey = new Map(categories.map(category => [category.key, category]));
    const byLower = new Map(categories.map(category => [category.key.toLowerCase(), category.key]));

    let maxDay = 0;
    arr(safeTrip.days).forEach(day => {
      const index = day && Number(day.index);
      if (Number.isInteger(index) && index > maxDay) maxDay = index;
    });
    arr(items).forEach(item => {
      const day = item && Number(item.day);
      if (Number.isInteger(day) && day > maxDay) maxDay = day;
    });

    return {
      byKey,
      byLower,
      maxDay: maxDay < 1 ? 1 : maxDay,
      nowMs: Number.isFinite(nowMs) ? nowMs : Date.now(),
      fallbackCat: byKey.has("ETC") ? "ETC" : (categories[0] ? categories[0].key : "ETC"),
      // 입력은 건드리지 않도록 얕은 복사본으로 시작한다.
      items: arr(items).map(item => (item && typeof item === "object" ? { ...item } : item)),
      wishes: arr(wishes).map(wish => (wish && typeof wish === "object" ? { ...wish } : wish)),
      changes: [],
      removedIds: new Set(),
      addCount: 0,
      addedItems: [],
    };
  }

  function applyUpdate(entry, ctx) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return;
    const id = text(entry.id);
    if (!id) return;
    // 같은 id 가 remove 에도 있으면 remove 우선.
    if (ctx.removedIds.has(id)) return;
    const index = ctx.items.findIndex(item => item && typeof item === "object" && item.id === id);
    if (index < 0) return;

    const current = ctx.items[index];
    const next = { ...current };
    const fields = [];
    let movedDay = false;
    FIELD_ORDER.forEach(name => {
      if (!has(entry, name)) return;
      const value = cleanField(name, entry[name], ctx);
      if (value === INVALID || value === IGNORE) return;
      const before = itemValue(current, name);
      if (before === value) return;
      next[name] = value;
      fields.push({
        name,
        label: FIELD_LABELS[name],
        before: displayValue(name, before, ctx),
        after: displayValue(name, value, ctx),
      });
      if (name === "day") movedDay = true;
    });
    if (!fields.length) return;

    ctx.items[index] = next;
    if (movedDay) {
      // 날짜가 바뀌면 빼서 새 날의 시간 위치로 다시 넣는다.
      ctx.items.splice(index, 1);
      const at = insertIndexFor(ctx.items, next.day, next.time);
      ctx.items.splice(at, 0, next);
    }
    ctx.changes.push({
      kind: "update",
      id: next.id,
      title: text(next.title),
      day: next.day,
      time: text(next.time),
      fields,
    });
  }

  function applyRemove(id, ctx) {
    if (typeof id !== "string" || !id) return;
    const index = ctx.items.findIndex(item => item && typeof item === "object" && item.id === id);
    if (index < 0) return;
    const item = ctx.items[index];
    ctx.items.splice(index, 1);
    ctx.changes.push({
      kind: "remove",
      id,
      title: text(item.title),
      day: Number.isInteger(item.day) ? item.day : 1,
      time: text(item.time),
      fields: [],
    });
  }

  function applyAdd(entry, ctx) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return;

    const day = cleanField("day", entry.day, ctx);
    if (day === INVALID || day === IGNORE) return;
    const time = cleanField("time", entry.time, ctx);
    if (time === INVALID || time === IGNORE) return;
    const title = cleanField("title", entry.title, ctx);
    if (title === INVALID || title === IGNORE || !title.trim()) return;

    // 분류가 없거나 틀리면 ETC(없으면 첫 분류).
    let cat = cleanField("cat", entry.cat, ctx);
    if (cat === INVALID || cat === IGNORE) cat = ctx.fallbackCat;

    const item = {
      id: `ai_${ctx.nowMs}_${ctx.addCount + 1}`,
      day,
      time,
      cat,
      title,
      route: "",
      cost: null,
      status: "",
      statusTone: "none",
      memo: "",
      mapQuery: title,
      durationMinutes: 30,
      isFixedTime: false,
      lat: null,
      lon: null,
      nameLocal: "",
      address: "",
      together: false,
      togetherMates: [],
    };

    FIELD_ORDER.forEach(name => {
      if (name === "day" || name === "time" || name === "cat" || name === "title") return;
      if (!has(entry, name)) return;
      const value = cleanField(name, entry[name], ctx);
      if (value === INVALID || value === IGNORE) return;
      // 지도 검색어 기본값은 새 일정 이름이다. 빈 문자열이면 그대로 둔다.
      if (name === "mapQuery" && value === "") return;
      item[name] = value;
    });

    ctx.addCount += 1;
    const at = insertIndexFor(ctx.items, day, time);
    ctx.items.splice(at, 0, item);
    // 변경 목록은 apply() 가 검사(flagItems) 뒤에 만든다 — 미리보기에 상태가 반영되도록.
    ctx.addedItems.push(item);
  }

  function applyWish(entry, ctx) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return;
    const id = text(entry.id);
    if (!id) return;
    const index = ctx.wishes.findIndex(wish => wish && typeof wish === "object" && wish.id === id);
    if (index < 0) return;

    const current = ctx.wishes[index];
    const next = { ...current };
    const fields = [];
    [["nameLocal", "현지어 이름"], ["note", "설명"]].forEach(([name, label]) => {
      if (!has(entry, name)) return;
      const value = entry[name];
      if (typeof value !== "string" || !value.trim()) return; // 빈 문자열은 안 바꾼다.
      const before = text(current[name]);
      if (before === value) return;
      next[name] = value;
      fields.push({ name, label, before: cut(before), after: cut(value) });
    });
    if (!fields.length) return;

    ctx.wishes[index] = next;
    ctx.changes.push({
      kind: "wish",
      id,
      title: text(current.name),
      day: null,
      time: "",
      fields,
    });
  }

  function isPatch(raw) {
    return isPatchObject(readObject(raw));
  }

  // null 이면 패치가 아니거나 읽지 못한 답. 성공하면 새 배열·변경 목록·요약.
  function apply(raw, trip, items, wishes, nowMs = Date.now()) {
    const data = readObject(raw);
    if (!isPatchObject(data)) return null;

    const ctx = buildContext(trip, items, wishes, nowMs);
    // 검사 기준점은 패치 전 기존 일정 전체.
    const existingItems = ctx.items.slice();
    // remove 에 있는 id 는 update 보다 먼저 표시해 둔다(같은 id 면 remove 우선).
    arr(data.remove).forEach(id => {
      if (typeof id === "string") ctx.removedIds.add(id);
    });

    arr(data.update).forEach(entry => applyUpdate(entry, ctx));
    arr(data.remove).forEach(id => applyRemove(id, ctx));
    arr(data.add).forEach(entry => applyAdd(entry, ctx));
    // 새로 생긴 일정을 기존 일정 기준으로 검사한 뒤 add 변경 목록을 만든다.
    const flagged = globalThis.XO_AI_CHECK && ctx.addedItems.length
      ? globalThis.XO_AI_CHECK.flagItems(ctx.addedItems, existingItems, { newTrip: false })
      : 0;
    ctx.addedItems.forEach(item => {
      ctx.changes.push({ kind: "add", id: item.id, title: text(item.title), day: item.day, time: item.time, fields: [] });
    });
    arr(data.wish).forEach(entry => applyWish(entry, ctx));

    return {
      items: ctx.items,
      wishes: ctx.wishes,
      changes: ctx.changes,
      summary: text(data.summary),
      flagged,
    };
  }

  // ---- 부탁 문구 (규격 3장) ----------------------------------------------

  // 빈 문자열·null·기본값(statusTone none, isFixedTime false)은 빼서 짧게. 한 줄 JSON.
  function promptItem(item) {
    const out = {};
    const id = text(item.id);
    if (id) out.id = id;
    const day = Number(item.day);
    out.day = Number.isInteger(day) ? day : 1;
    const time = text(item.time);
    if (time) out.time = time;
    const cat = text(item.cat);
    if (cat) out.cat = cat;
    const title = text(item.title);
    if (title) out.title = title;
    const route = text(item.route);
    if (route) out.route = route;
    const cost = Number(item.cost);
    if (item.cost != null && Number.isFinite(cost)) out.cost = cost;
    const status = text(item.status);
    if (status) out.status = status;
    if (item.statusTone && item.statusTone !== "none") out.statusTone = item.statusTone;
    const memo = text(item.memo);
    if (memo) out.memo = memo;
    const mapQuery = text(item.mapQuery);
    if (mapQuery) out.mapQuery = mapQuery;
    const duration = Number(item.durationMinutes);
    if (Number.isFinite(duration)) out.durationMinutes = duration;
    if (item.isFixedTime === true) out.isFixedTime = true;
    const lat = Number(item.lat);
    if (item.lat != null && Number.isFinite(lat)) out.lat = lat;
    const lon = Number(item.lon);
    if (item.lon != null && Number.isFinite(lon)) out.lon = lon;
    const nameLocal = text(item.nameLocal);
    if (nameLocal) out.nameLocal = nameLocal;
    const address = text(item.address);
    if (address) out.address = address;
    return out;
  }

  function promptWish(wish) {
    const out = { id: text(wish.id) };
    const name = text(wish.name);
    if (name) out.name = name;
    const shop = text(wish.shop);
    if (shop) out.shop = shop;
    const nameLocal = text(wish.nameLocal);
    if (nameLocal) out.nameLocal = nameLocal;
    const note = text(wish.note);
    if (note) out.note = note;
    return out;
  }

  // scopeDay 가 숫자면 그날 일정만(글자 수 절약). null 이면 전체.
  function prompt(trip, items, wishes, scopeDay, request) {
    const safeTrip = trip && typeof trip === "object" ? trip : {};
    const allItems = arr(items).filter(item => item && typeof item === "object");
    const scope = Number.isInteger(scopeDay) ? scopeDay : null;
    const scoped = scope == null ? allItems : allItems.filter(item => Number(item.day) === scope);

    const wishRows = arr(wishes)
      .filter(wish => wish && typeof wish === "object")
      .slice(0, 80)
      .map(promptWish);

    const lines = [];
    lines.push("[XO Trip 일정 수정 요청]");
    lines.push("아래 일정을 내 요청대로 고쳐 줘. 바꿀 것만 JSON 하나로 답해. 설명 문장 없이, 코드 블록 하나에 JSON 만.");
    lines.push("");
    lines.push("요청: " + text(request));
    lines.push("");
    lines.push("답 형식:");
    lines.push('{"xo":"patch/1","summary":"무엇을 바꿨는지 한국어 한 줄","update":[{"id":"기존 id", 바꿀 필드만}],"add":[{새 일정}],"remove":["지울 id"],"wish":[{"id":"살 것 id","nameLocal":"현지어 상품명","note":"한 줄 설명"}]}');
    lines.push("");
    lines.push("규칙:");
    lines.push("- update 에는 id 와 바뀌는 필드만. 안 바뀌는 일정은 넣지 마.");
    lines.push('- 필드: day(정수 일차), time("HH:MM" 또는 "-"), cat(아래 분류 key), title, route, cost(정수 또는 null), status, statusTone(none|alert|positive|info|warn|muted), memo, mapQuery, durationMinutes(정수 분), isFixedTime(true/false), lat, lon(소수 6자리), nameLocal(현지어 이름), address(현지어 주소).');
    lines.push("- 예약 상태: 필요=alert, 예약 완료·확정=positive, 현장 대기=warn, 취소=muted. 예약번호·시간은 memo 맨 앞에.");
    lines.push("- add 는 day, time, cat, title 필수. 새 장소엔 address 와 lat·lon 도.");
    lines.push("- together, togetherMates 는 건드리지 마.");
    lines.push("- 요청과 상관없는 일정은 고치지 마. 할 수 없는 요청이면 update·add·remove 를 비우고 summary 에 이유를 써.");
    lines.push('- 지어내지 마. 실제로 있는 장소만 넣고, 새 장소의 이름·지점·주소·좌표·영업시간·가격은 검색으로 확인한 것만 써. 확인 못 한 add 는 status "확인 필요", statusTone "alert" 로 두고 memo 맨 앞에 무엇을 확인 못 했는지 써.');
    lines.push("");

    const place = text(safeTrip.place).trim();
    const range = [text(safeTrip.startDate).trim(), text(safeTrip.endDate).trim()].filter(Boolean).join("~");
    const unit = text(safeTrip.currencyUnit).trim();
    lines.push("여행: " + [place, range].filter(Boolean).join(" ") + (unit ? ", 통화 " + unit : ""));

    const days = arr(safeTrip.days).filter(day => day && typeof day === "object");
    if (days.length) {
      lines.push("날짜: " + days
        .map(day => intOr(day.index, 1) + "일차 " + text(day.date) + "(" + text(day.weekday) + ")")
        .join(" / "));
    }

    const categories = arr(safeTrip.categories)
      .filter(category => category && typeof category === "object" && text(category.key));
    if (categories.length) {
      lines.push("분류: " + categories.map(category => category.key + "=" + (text(category.label) || category.key)).join(", "));
    }

    if (scope == null) {
      lines.push("범위: 전체");
    } else {
      lines.push("범위: " + scope + "일차만 보냄 — 다른 날 id 는 쓰지 마. 다른 날로 옮길 땐 update 의 day 만 바꿔.");
    }

    lines.push("일정: " + JSON.stringify(scoped.map(promptItem)));
    if (wishRows.length) lines.push("살 것: " + JSON.stringify(wishRows));

    return lines.join("\n");
  }

  return { prompt, isPatch, apply };
})();
