"use strict";

// AI 답 무료 검사 — AI가 만든 일정(새 여행 JSON, 패치의 add)을 적용 전에 코드로 검사한다.
// 돈·네트워크 없음. 문제가 있는 일정은 status 를 "확인 필요"로 바꾸고 memo 앞에 이유를 붙인다.
// 규격: docs/review/ai-check-spec-2026-12-01.md
globalThis.XO_AI_CHECK = (() => {
  const EARTH_RADIUS_KM = 6371;
  const MAX_DISTANCE_KM = 150;
  const TIME_GAP_MINUTES = 30;

  // 숫자로 읽히면 숫자, 아니면 null. ""·null·undefined 는 좌표 없음으로 본다.
  function number(value) {
    if (value == null || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  // 좌표로 쓸 수 있는 값만 { lat, lon }. 없거나 범위 밖이거나 둘 다 0 이면 null.
  function coordOf(item) {
    if (!item || typeof item !== "object") return null;
    const lat = number(item.lat);
    const lon = number(item.lon);
    if (lat == null || lon == null) return null;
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

  function durationOf(item) {
    const value = number(item.durationMinutes);
    return value == null || value < 0 ? 0 : value;
  }

  function statusEmpty(item) {
    const status = item.status == null ? "" : String(item.status).trim();
    return !status || status === "-";
  }

  // items 를 제자리에서 고치고, 걸린 일정 수를 돌려준다.
  // referenceItems: 패치일 때 기존 일정. 새 여행(newTrip)이면 items 전체를 기준으로 쓴다.
  function flagItems(items, referenceItems, options) {
    const list = Array.isArray(items) ? items : [];
    const newTrip = Boolean(options && options.newTrip);
    const reasons = list.map(() => []);
    const coords = list.map(item => coordOf(item));

    // 1. 좌표 없음/잘못됨 — 이동(MOVE)은 건너뛴다.
    list.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      if (item.cat === "MOVE") return;
      if (!coords[index]) reasons[index].push("주소·좌표 없음");
    });

    // 2. 여행지에서 너무 멂 — 기준점은 좌표가 있는 일정들의 위도·경도 중앙값.
    const reference = newTrip ? list : (Array.isArray(referenceItems) ? referenceItems : []);
    const referenceCoords = reference.map(coordOf).filter(Boolean);
    if (referenceCoords.length >= 3) {
      const base = {
        lat: median(referenceCoords.map(coord => coord.lat)),
        lon: median(referenceCoords.map(coord => coord.lon)),
      };
      list.forEach((item, index) => {
        const coord = coords[index];
        if (!coord) return;
        const km = distanceKm(base, coord);
        if (km > MAX_DISTANCE_KM) reasons[index].push(`여행지에서 ${Math.round(km)}km 떨어져 있어요`);
      });
    }

    // 3. 시간 겹침 (새 여행만) — 같은 날 time 순으로, 앞 일정 끝이 다음 시작보다 30분 넘게 늦으면.
    if (newTrip) {
      const byDay = new Map();
      list.forEach((item, index) => {
        if (!item || typeof item !== "object") return;
        const minutes = timeMinutes(item.time);
        if (minutes == null) return;
        const day = Number(item.day);
        if (!byDay.has(day)) byDay.set(day, []);
        byDay.get(day).push({ index, minutes, duration: durationOf(item) });
      });
      for (const entries of byDay.values()) {
        entries.sort((a, b) => a.minutes - b.minutes);
        for (let i = 1; i < entries.length; i++) {
          const prev = entries[i - 1];
          if (prev.minutes + prev.duration > entries[i].minutes + TIME_GAP_MINUTES) {
            reasons[entries[i].index].push("앞 일정과 시간이 겹쳐요");
          }
        }
      }
    }

    // 4. 같은 장소 중복 (새 여행만) — 좌표가 소수 4자리까지 같고 이름이 다르면 둘째부터.
    if (newTrip) {
      const groups = new Map();
      list.forEach((item, index) => {
        const coord = coords[index];
        if (!coord) return;
        const key = coord.lat.toFixed(4) + "," + coord.lon.toFixed(4);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(index);
      });
      for (const indices of groups.values()) {
        if (indices.length < 2) continue;
        const titles = new Set(indices.map(index => {
          const item = list[index];
          return item.title == null ? "" : String(item.title).trim();
        }));
        if (titles.size < 2) continue;
        indices.slice(1).forEach(index => reasons[index].push("다른 장소와 좌표가 같아요"));
      }
    }

    // 표시 — 상태가 비어 있을 때만 덮고, 메모 앞에는 항상 경고를 붙인다.
    let count = 0;
    list.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      const why = reasons[index];
      if (!why.length) return;
      count += 1;
      if (statusEmpty(item)) {
        item.status = "확인 필요";
        item.statusTone = "alert";
      }
      const memo = item.memo == null ? "" : String(item.memo);
      item.memo = "⚠ 확인: " + why.join(" · ") + (memo ? "\n" + memo : "");
    });
    return count;
  }

  // memo 첫 줄이 "⚠ 확인:" 이면 그 줄을 지우고, 그때만 status 를 비운다.
  // (AI가 스스로 단 "확인 필요"는 memo 에 경고 줄이 없으므로 그대로 남는다.)
  function clearFlag(item) {
    if (!item || typeof item !== "object") return;
    const memo = item.memo == null ? "" : String(item.memo);
    const lines = memo.split(/\r?\n/);
    if (!lines.length || !lines[0].startsWith("⚠ 확인:")) return;
    item.memo = lines.slice(1).join("\n");
    if (String(item.status == null ? "" : item.status).trim() === "확인 필요") {
      item.status = "";
      item.statusTone = "none";
    }
  }

  // status 가 "확인 필요" 인 일정만.
  function flaggedItems(items) {
    return (Array.isArray(items) ? items : []).filter(item =>
      item && typeof item === "object" &&
      String(item.status == null ? "" : item.status).trim() === "확인 필요");
  }

  // 6-1. 새 여행 고치기 요청 문구.
  function fixTripPrompt(tripInfo, flagged) {
    const info = tripInfo && typeof tripInfo === "object" ? tripInfo : {};
    const field = value => (value == null ? "" : String(value).trim());
    const place = field(info.place);
    const range = [field(info.startDate), field(info.endDate)].filter(Boolean).join("~");
    return [
      "[XO Trip 일정 확인 요청]",
      "여행: " + [place, range].filter(Boolean).join(" "),
      "아래 일정들은 확인이 필요하다고 표시됐다(이유는 memo 첫 줄 '⚠ 확인:').",
      "각 일정을 웹 검색으로 확인해서, 실제 있는 장소면 정확한 이름·지점·주소(현지어)·lat·lon(소수 6자리)·영업시간으로 고쳐라.",
      "확인할 수 없으면 같은 날 같은 시간대에 맞는, 검색으로 확인된 근처 실제 장소로 바꿔라.",
      "id·day·time·cat 은 그대로 둔다. 고친 일정은 status \"\", statusTone \"none\" 으로, memo 의 '⚠ 확인:' 줄은 지운다.",
      "그래도 확인 못 한 일정만 status \"확인 필요\", statusTone \"alert\" 로 두고 memo 첫 줄에 이유를 쓴다. 지어내지 마라.",
      "답은 JSON 하나만: {\"items\":[고친 일정 객체들]}",
      "일정: " + JSON.stringify(Array.isArray(flagged) ? flagged : []),
    ].join("\n");
  }

  // 6-2. 패치 고치기 요청 문구 = 원래 요청 문구 + 이전 답 + 확인 결과.
  function fixPatchPrompt(originalPrompt, previousRaw, flaggedAdds) {
    const rows = (Array.isArray(flaggedAdds) ? flaggedAdds : []).map(add => {
      const title = add && add.title != null ? String(add.title) : "";
      const reason = add && add.reason != null ? String(add.reason) : "";
      return "- " + title + ": " + reason;
    });
    return String(originalPrompt == null ? "" : originalPrompt) +
      "\n\n[이전 답]\n" + String(previousRaw == null ? "" : previousRaw) +
      "\n\n[확인 결과]\n" + rows.join("\n") +
      "\n위 add 일정들을 웹 검색으로 확인해서 고치거나, 확인된 근처 실제 장소로 바꿔라. 지어내지 마라." +
      "\n나머지는 그대로 두고, 고친 patch 전체를 같은 형식(JSON 하나)으로 다시 줘.";
  }

  return { flagItems, clearFlag, flaggedItems, fixTripPrompt, fixPatchPrompt };
})();
