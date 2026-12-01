"use strict";

// AI 답 무료 검사 — 결과는 항목의 flag 로만 쓴다. memo·status 는 건드리지 않는다.
// 규격: docs/review/ai-structure-spec-2026-12-02.md 3·4장
globalThis.XO_AI_CHECK = (() => {
  const EARTH_RADIUS_KM = 6371;
  const MAX_DISTANCE_KM = 60;
  const TIME_GAP_MINUTES = 30;
  const UNVERIFIED_LIMIT = 60;
  const CODE_ORDER = ["no_address", "no_coord", "far", "renamed", "time_overlap", "unverified"];
  const RETRY_CODES = ["no_address", "no_coord", "far", "renamed"];
  const RENAMED_REASON = "장소 이름이 바뀌었는데 주소는 그대로예요";
  const WARN_PREFIX = "⚠ 확인:";

  const text = value => (typeof value === "string" ? value : "");
  const hasOwn = (target, key) => Object.prototype.hasOwnProperty.call(target, key);

  // 좌표로 쓸 수 있는 값만. 없거나 범위 밖이거나 0,0 이면 null.
  function coordOf(item) {
    if (!item || typeof item !== "object") return null;
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    if (item.lat == null || item.lon == null) return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    if (lat === 0 && lon === 0) return null;
    return { lat, lon };
  }

  function median(values) {
    const sorted = values.slice().sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function distanceKm(from, to) {
    const toRad = value => value * Math.PI / 180;
    const dLat = toRad(to.lat - from.lat);
    const dLon = toRad(to.lon - from.lon);
    const h = Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // "HH:MM" → 하루 안 분. 00:00–04:59 는 심야로 보고 +1440.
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

  function durationOf(item) {
    const value = Number(item && item.durationMinutes);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  // ---- 일차별 기준점 ------------------------------------------------------

  // 그 일차의 좌표 목록. 현재 항목을 먼저 넣고 참조(기존 일정)로 모자란 것을 채운다.
  function coordsByDay(items, reference) {
    const byDay = new Map();
    const seen = new Set();
    const add = item => {
      if (!item || typeof item !== "object") return;
      const id = text(item.id);
      if (id) {
        if (seen.has(id)) return;
        seen.add(id);
      }
      const point = coordOf(item);
      if (!point) return;
      const day = Number(item.day);
      if (!Number.isInteger(day)) return;
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push(point);
    };
    (Array.isArray(items) ? items : []).forEach(add);
    (Array.isArray(reference) ? reference : []).forEach(add);
    return byDay;
  }

  function maxDayOf(byDay, items, reference) {
    let max = 0;
    byDay.forEach((value, day) => { if (day > max) max = day; });
    [].concat(Array.isArray(items) ? items : [], Array.isArray(reference) ? reference : [])
      .forEach(item => {
        const day = Number(item && item.day);
        if (Number.isInteger(day) && day > max) max = day;
      });
    return max;
  }

  // 3곳 이상인 가장 가까운 일차의 중앙값. 없으면 null.
  function baselineFor(day, byDay, maxDay) {
    const own = byDay.get(day);
    if (own && own.length >= 3) {
      return { lat: median(own.map(point => point.lat)), lon: median(own.map(point => point.lon)) };
    }
    for (let d = day - 1; d >= 1; d--) {
      const points = byDay.get(d);
      if (points && points.length >= 3) {
        return { lat: median(points.map(point => point.lat)), lon: median(points.map(point => point.lon)) };
      }
    }
    for (let d = day + 1; d <= maxDay; d++) {
      const points = byDay.get(d);
      if (points && points.length >= 3) {
        return { lat: median(points.map(point => point.lat)), lon: median(points.map(point => point.lon)) };
      }
    }
    return null;
  }

  // ---- 검사 --------------------------------------------------------------

  function targetIdsOf(onlyIds) {
    if (onlyIds == null) return null;
    if (onlyIds instanceof Set) return onlyIds;
    return new Set(Array.isArray(onlyIds) ? onlyIds.map(String) : []);
  }

  // 항목의 flag 만 쓴다. 걸리지 않은 검사 대상의 flag 는 지운다.
  function check(items, options) {
    const list = (Array.isArray(items) ? items : []).filter(item => item && typeof item === "object");
    const opts = options || {};
    const newTrip = Boolean(opts.newTrip);
    const reference = Array.isArray(opts.reference) ? opts.reference : [];
    const onlyIds = targetIdsOf(opts.onlyIds);
    // 이름만 바뀌고 주소가 그대로인 update id(부르는 쪽이 비교해 넘긴다).
    const renamedIds = opts.renamedIds instanceof Set ? opts.renamedIds : new Set(opts.renamedIds || []);
    const isTarget = item => onlyIds == null || onlyIds.has(text(item.id));

    const codes = new Map();
    const addCode = (item, code) => {
      if (!codes.has(item)) codes.set(item, []);
      const entry = codes.get(item);
      if (!entry.includes(code)) entry.push(code);
    };

    // 1·2. 주소와 좌표 — MOVE 는 건너뛴다.
    list.forEach(item => {
      if (item.cat === "MOVE" || !isTarget(item)) return;
      const address = text(item.address).trim();
      if (!address) addCode(item, "no_address");
      else if (!coordOf(item)) addCode(item, "no_coord");
      if (renamedIds.has(text(item.id))) addCode(item, "renamed");
    });

    // 3. 그날 동선에서 60km 넘게 떨어진 곳.
    const byDay = coordsByDay(list, reference);
    const maxDay = maxDayOf(byDay, list, reference);
    const baselines = new Map();
    const farKms = new Map();
    list.forEach(item => {
      if (item.cat === "MOVE" || !isTarget(item)) return;
      const point = coordOf(item);
      if (!point) return;
      const day = Number(item.day);
      if (!Number.isInteger(day)) return;
      if (!baselines.has(day)) baselines.set(day, baselineFor(day, byDay, maxDay));
      const base = baselines.get(day);
      if (!base) return;
      const km = distanceKm(base, point);
      if (km > MAX_DISTANCE_KM) {
        farKms.set(item, km);
        addCode(item, "far");
      }
    });

    // 4. 시간 겹침 — 새 여행만. 앞 일정 끝이 다음 시작보다 30분 넘게 늦을 때.
    if (newTrip) {
      const byDayTime = new Map();
      list.forEach(item => {
        const minutes = timeMinutes(item.time);
        if (minutes == null) return;
        const day = Number(item.day);
        if (!Number.isInteger(day)) return;
        if (!byDayTime.has(day)) byDayTime.set(day, []);
        byDayTime.get(day).push({ item, minutes, duration: durationOf(item) });
      });
      byDayTime.forEach(entries => {
        entries.sort((a, b) => a.minutes - b.minutes);
        for (let i = 1; i < entries.length; i++) {
          const prev = entries[i - 1];
          if (prev.minutes + prev.duration > entries[i].minutes + TIME_GAP_MINUTES &&
              isTarget(entries[i].item)) {
            addCode(entries[i].item, "time_overlap");
          }
        }
      });
    }

    // 5. AI 가 확인 못 한 것 — 모든 항목.
    list.forEach(item => {
      if (!isTarget(item)) return;
      if (text(item.unverified).trim()) addCode(item, "unverified");
    });

    const flagged = [];
    list.forEach(item => {
      if (!isTarget(item)) return;
      // 코드 순서대로 정리하고 문구를 " · " 로 잇는다.
      const found = (codes.get(item) || []).filter(code => CODE_ORDER.includes(code));
      let reason = "";
      if (found.length) {
        found.sort((a, b) => CODE_ORDER.indexOf(a) - CODE_ORDER.indexOf(b));
        reason = found.map(code => {
          if (code === "no_address") return "주소 없음";
          if (code === "no_coord") return "주소로 위치를 못 찾음";
          if (code === "far") return `그날 동선에서 ${Math.round(farKms.get(item) || 0)}km 떨어져 있어요`;
          if (code === "renamed") return RENAMED_REASON;
          if (code === "time_overlap") return "앞 일정과 시간이 겹쳐요";
          return "AI 확인 못 함: " + text(item.unverified).trim().slice(0, UNVERIFIED_LIMIT);
        }).join(" · ");
        flagged.push({ id: text(item.id), codes: found, reason });
      }
      item.flag = reason;
    });

    return { flagged };
  }

  // 다시 묻기 대상 — 고칠 수 있는 이유만.
  function retryable(flagged) {
    return (Array.isArray(flagged) ? flagged : []).filter(entry =>
      entry && Array.isArray(entry.codes) && entry.codes.some(code => RETRY_CODES.includes(code)));
  }

  function retryKeys(flagged) {
    const keys = new Set();
    (Array.isArray(flagged) ? flagged : []).forEach(entry => {
      if (!entry) return;
      (Array.isArray(entry.codes) ? entry.codes : []).forEach(code => {
        if (RETRY_CODES.includes(code)) keys.add(text(entry.id) + "|" + code);
      });
    });
    return keys;
  }

  // 이전 번과 같은 id·코드만 남았으면 true(다시 묻기 멈춤).
  function sameAsBefore(prevFlagged, nextFlagged) {
    const before = retryKeys(prevFlagged);
    const after = retryKeys(nextFlagged);
    if (before.size !== after.size) return false;
    for (const key of before) if (!after.has(key)) return false;
    return true;
  }

  // ---- 다시 묻기 고치기 합치기 ---------------------------------------------

  const MERGE_FIELDS = ["title", "nameLocal", "address", "sourceUrl", "unverified"];

  // 받은 필드만 덮는다. 빈 값은 무시하고(기존 값 유지) unverified 만 지우는 것을 허용한다.
  // title 은 받은 nameLocal 이 비었거나 원래 nameLocal 과 같을 때만 받는다(장소 바꾸기 방지).
  function mergeFix(items, fixItems) {
    const list = Array.isArray(items) ? items : [];
    const fixes = Array.isArray(fixItems) ? fixItems : [];
    const changed = [];
    fixes.forEach(entry => {
      if (!entry || typeof entry !== "object") return;
      const id = text(entry.id);
      if (!id) return;
      const item = list.find(candidate => candidate && text(candidate.id) === id);
      if (!item) return;
      const beforeAddress = text(item.address);
      const originalNameLocal = text(item.nameLocal);
      const receivedNameLocal = hasOwn(entry, "nameLocal") && typeof entry.nameLocal === "string"
        ? entry.nameLocal
        : "";
      const titleAllowed = receivedNameLocal.trim() === "" || receivedNameLocal === originalNameLocal;
      let touched = false;
      MERGE_FIELDS.forEach(name => {
        if (!hasOwn(entry, name)) return;
        const value = entry[name];
        if (typeof value !== "string") return;
        if (name === "title" && !titleAllowed) return;
        if (value.trim() === "") {
          // 빈 값은 기존 값을 지키고, 확인 못 한 내용(unverified)만 지우는 것을 허용한다.
          if (name === "unverified" && text(item.unverified) !== "") {
            item.unverified = "";
            touched = true;
          }
          return;
        }
        if (text(item[name]) === value) return;
        item[name] = value;
        touched = true;
      });
      if (!touched) return;
      if (text(item.address) !== beforeAddress) {
        item.lat = null;
        item.lon = null;
      }
      changed.push(id);
    });
    return changed;
  }

  // ---- 옛 memo 경고 줄 옮기기 ---------------------------------------------

  // "⚠ 확인:" 으로 시작하는 줄을 모두 지우고 첫 줄 내용을 flag 로. status 도 정리.
  function migrateMemoFlag(item) {
    if (!item || typeof item !== "object") return item;
    const lines = (item.memo == null ? "" : String(item.memo)).split(/\r?\n/);
    const rest = [];
    let firstReason = "";
    let found = false;
    lines.forEach(line => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith(WARN_PREFIX)) {
        if (!found) {
          firstReason = trimmed.slice(WARN_PREFIX.length).trim();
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

  // ---- 서버 fix 모드 data -------------------------------------------------

  function reasonText(value) {
    if (typeof value === "string") return value;
    if (value && typeof value === "object") {
      if (typeof value.reason === "string") return value.reason;
      if (Array.isArray(value.codes)) return value.codes.join(" · ");
    }
    return "";
  }

  // flaggedById: Map·배열(Flagged)·{ id: 이유 } 모두 받는다.
  function fixData(place, items, flaggedById) {
    const reasons = new Map();
    if (flaggedById instanceof Map) {
      flaggedById.forEach((value, key) => reasons.set(String(key), reasonText(value)));
    } else if (Array.isArray(flaggedById)) {
      flaggedById.forEach(entry => {
        if (entry && entry.id != null) reasons.set(text(entry.id), reasonText(entry));
      });
    } else if (flaggedById && typeof flaggedById === "object") {
      Object.keys(flaggedById).forEach(key => reasons.set(key, reasonText(flaggedById[key])));
    }
    const rows = [];
    (Array.isArray(items) ? items : []).forEach(item => {
      if (!item || typeof item !== "object") return;
      const id = text(item.id);
      if (!id || !reasons.has(id)) return;
      rows.push({
        id,
        title: text(item.title),
        nameLocal: text(item.nameLocal),
        address: text(item.address),
        reason: reasons.get(id),
      });
    });
    return { place: text(place), items: rows };
  }

  return { check, retryable, sameAsBefore, mergeFix, migrateMemoFlag, fixData };
})();
