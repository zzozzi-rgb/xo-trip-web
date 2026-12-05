"use strict";

// ---- 일정 (ScheduleScreen.kt / TripStatusBanner.kt / SpotsScreen.kt) --------

let statusOpen = false;
let detailId = null;
let spotsQuery = "";
let spotsFilterIndex = 0;
let spotsNearby = false;
let snackTimer = null;
let dragPress = null;
const timeOrderDismissed = new Set();
let routeFixKey = null;
let routeFixBusyKey = null;
let routeFixToken = 0;

// ---- 카드 상태 메뉴 (_status-spec.md) --------------------------------------
const STATUS_PRESETS = [
  { label: "필요", tone: "alert" },
  { label: "예약 완료", tone: "positive" },
  { label: "확정", tone: "positive" },
  { label: "현장 대기", tone: "warn" },
  { label: "취소", tone: "muted" },
];
const STATUS_TONES = [
  { key: "alert", label: "알림" },
  { key: "positive", label: "완료" },
  { key: "info", label: "정보" },
  { key: "warn", label: "주의" },
  { key: "muted", label: "흐림" },
];

// 완료 체크와는 별개 — "완료"·"-"는 상태 표시로 쓰지 않는다.
function statusOf(item) {
  return item && item.status && item.status !== "-" && item.status !== "완료" ? item.status : "";
}

function statusTagHtml(item, toneOverride) {
  const status = statusOf(item);
  if (!status) return "";
  const tone = toneOverride || item.statusTone || "none";
  return `<button type="button" class="tag status-tag ${escape(tone)}" data-action="item-status" data-id="${escape(item.id)}" aria-label="상태 바꾸기: ${escape(status)}">${escape(status)}</button>`;
}

function openStatusMenu(itemId) {
  const trip = activeTrip();
  const item = trip ? itemsOf(trip).find(i => i.id === itemId) : null;
  if (!item) return;
  const current = statusOf(item);
  showDialog("상태 바꾸기", `
    <p class="meta">${escape(item.title || "일정")}</p>
    <div class="status-menu">
      ${STATUS_PRESETS.map(p => `<button type="button" class="status-option" data-action="item-status-set" data-id="${escape(item.id)}" data-value="${escape(p.label)}" data-tone="${p.tone}" aria-pressed="${current === p.label}">
        <span class="tag ${p.tone}">${escape(p.label)}</span>
        ${current === p.label ? `<span class="status-check" aria-hidden="true">✓</span>` : ""}
      </button>`).join("")}
      <button type="button" class="status-option" data-action="item-status-set" data-id="${escape(item.id)}" data-value="" data-tone="none" aria-pressed="${!current}">
        <span class="status-none">상태 지우기</span>
        ${!current ? `<span class="status-check" aria-hidden="true">✓</span>` : ""}
      </button>
      <button type="button" class="status-option custom" data-action="item-status-custom" data-id="${escape(item.id)}">직접 입력…</button>
    </div>`);
}

function openStatusReservation(itemId, status, tone) {
  const trip = activeTrip();
  const item = trip ? itemsOf(trip).find(i => i.id === itemId) : null;
  if (!item) return;
  showDialog("예약 정보", `<form class="editor" data-form="item-status-reserve" data-id="${escape(item.id)}" data-status="${escape(status)}" data-tone="${escape(tone || "none")}">
    <p class="meta">'${escape(status)}'로 바꾸고, 예약번호나 시간을 메모 앞에 적어 둘 수 있어요.</p>
    <label>예약번호·시간 <small class="meta">선택</small>
      <input name="note" maxlength="80" placeholder="예: 1234 5678 · 14:30">
    </label>
    <div class="detail-row">
      <button type="submit" class="button button--primary">저장</button>
      <button type="button" class="button button--outline" data-action="item-status-menu" data-id="${escape(item.id)}">뒤로</button>
    </div>
  </form>`);
}

function openStatusCustom(itemId) {
  const trip = activeTrip();
  const item = trip ? itemsOf(trip).find(i => i.id === itemId) : null;
  if (!item) return;
  const current = statusOf(item);
  const tone = STATUS_TONES.some(t => t.key === item.statusTone) ? item.statusTone : "alert";
  showDialog("상태 직접 입력", `<form class="editor status-form" data-form="item-status" data-id="${escape(item.id)}">
    <label>상태 글자<input name="status" maxlength="20" value="${escape(current)}" placeholder="예: 예약 확인 중" required></label>
    <div>
      <span class="label-like">색</span>
      <div class="status-tone-row">${STATUS_TONES.map(t => `<label class="status-tone">
        <input type="radio" name="tone" value="${t.key}" ${t.key === tone ? "checked" : ""}>
        <span class="tag ${t.key}">${t.label}</span>
      </label>`).join("")}</div>
    </div>
    <div class="detail-row">
      <button type="submit" class="button button--primary">저장</button>
      <button type="button" class="button button--outline" data-action="item-status-menu" data-id="${escape(item.id)}">뒤로</button>
    </div>
  </form>`);
}

// status·statusTone 만 바꾸고 기존 저장·동기화(setItems)를 그대로 탄다.
function applyItemStatus(itemId, status, tone, note = "") {
  const trip = activeTrip();
  if (!trip) return;
  const items = itemsOf(trip);
  const item = items.find(i => i.id === itemId);
  if (!item) return;
  const clean = String(status || "").trim();
  const next = { ...item, status: clean, statusTone: clean ? (tone || "none") : "none" };
  if (note) next.memo = "예약 완료: " + note + ". " + String(item.memo || "");
  setItems(trip, model.updateItem(items, next));
  closeDialog();
  render();
  if (detailId === item.id && $("#sheet").open) renderItemDetail();
  toast(clean ? "상태를 바꿨어요" : "상태를 지웠어요");
}

// status "완료" 도 체크된 일정으로 본다 — 체크 원 하나만 완료 신호.
function effectiveDone(trip) {
  const set = doneSet(trip);
  itemsOf(trip).forEach(item => { if (item.status === "완료") set.add(item.id); });
  return set;
}
function isItemDone(item, done) {
  return done.has(item.id) || item.status === "완료";
}
function showUndoSnackbar(message, label, action, ms = 5000) {
  let el = document.getElementById("undo-snack");
  if (!el) {
    el = document.createElement("div");
    el.id = "undo-snack";
    el.className = "undo-snack";
    el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  el.innerHTML = `<span>${escape(message)}</span><button type="button">${escape(label)}</button>`;
  el.classList.add("show");
  clearTimeout(snackTimer);
  const btn = el.querySelector("button");
  btn.onclick = () => {
    clearTimeout(snackTimer);
    el.classList.remove("show");
    action();
  };
  snackTimer = setTimeout(() => el.classList.remove("show"), ms);
}

const RESTORE_PATH = "M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8z";
const SUBWAY_PATH = "M12 2c-4 0-8 .5-8 4v9.5C4 17.43 5.57 19 7.5 19L6 20.5v.5h12v-.5L16.5 19c1.93 0 3.5-1.57 3.5-3.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm3.5-7H6V6h5v4zm2 0V6h5v4h-5zm3.5 7c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z";

function restoreIcon() {
  return `<svg class="icon" aria-hidden="true" fill="currentColor"><path d="${RESTORE_PATH}"/></svg>`;
}
function subwayIcon() {
  return `<svg class="icon" aria-hidden="true" fill="currentColor"><path d="${SUBWAY_PATH}"/></svg>`;
}
function stripEmojiLocal(value) {
  const s = String(value ?? "");
  if (!s) return "";
  let out = "";
  for (let i = 0; i < s.length; ) {
    const code = s.codePointAt(i);
    i += code > 0xffff ? 2 : 1;
    const picto = (code >= 0x1f000 && code <= 0x1faff) ||
      (code >= 0x2600 && code <= 0x27bf) ||
      (code >= 0x2b00 && code <= 0x2bff) ||
      code === 0xfe0f || code === 0x200d ||
      (code >= 0x1f3fb && code <= 0x1f3ff);
    if (!picto) out += String.fromCodePoint(code);
  }
  return out.replace(/[ \t]{2,}/g, " ").trim();
}

function schedulePage(trip) {
  const items = itemsOf(trip);
  const done = effectiveDone(trip);
  if (!trip.days.length) day = 1;
  else if (!trip.days.some(d => d.index === day)) day = trip.days[0].index;
  const dayIndex = day;
  const dayItems = items.filter(i => i.day === dayIndex);
  const next = model.nextStop(trip, items, Array.from(done));
  const orderPrompt = timeOrderPrompt(trip, dayIndex, dayItems);
  // 시간순이고 문구를 맞추는 중이 아니면, 옛 순서 기준 출발지 문구가 남은 날을 한 번만 자동으로 맞춘다.
  if (orderPrompt === "" && staleRouteKey(trip, dayIndex)) {
    setTimeout(() => {
      // 그 사이 다른 보정이 돌기 시작했거나 날·순서·문구가 바뀌었으면 다시 보고 부른다(진행 중 보정을 밀어내지 않게).
      const current = activeTrip();
      if (routeFixBusyKey || !current || current.id !== trip.id || day !== dayIndex || route() !== "schedule") return;
      const key = staleRouteKey(current, dayIndex);
      if (!key) return;
      markRouteChecked(key);
      autoRouteFix(current.id, dayIndex);
    }, 0);
  }
  const parts = [];
  parts.push(statusBar(trip));
  parts.push(orderPrompt ? "" : dayFlagBanner(dayItems, dayIndex));
  if (next) parts.push(nextHero(trip, next));
  parts.push(dayTabs(trip, items, dayIndex));
  parts.push(dayHeader(trip, dayIndex, dayItems, done));
  parts.push(iconRow(trip, dayIndex));
  if (dayItems.length || editing) {
    parts.push(`<div class="schedule-add"><button type="button" class="button" data-action="new-item">${icon("add")} 일정 추가</button></div>`);
  }
  parts.push(orderPrompt);
  parts.push(timeline(trip, dayItems, done, next, dayIndex));
  return parts.join("");
}

// ---- A. 상태 배너 ----------------------------------------------------------

function statusMiniText(trip) {
  const phase = model.tripPhase(trip);
  const chk = trip.checklist || [];
  const pack = trip.packing || [];
  const chkDone = chk.filter(c => checklistMap(trip)["chk:" + c.key]).length;
  const packDone = pack.filter(p => checklistMap(trip)["pack:" + p.key]).length;
  const total = chk.length + pack.length;
  if (phase === "BEFORE") {
    if (total > 0) {
      const detail = [chk.length ? `출발 전 ${chk.length}` : "", pack.length ? `짐 ${pack.length}` : ""].filter(Boolean).join(" · ");
      return `준비 ${chkDone + packDone}/${total}` + (detail ? ` (${detail})` : "");
    }
    return model.ddayLabel(trip) || "여행 전";
  }
  if (phase === "DURING") return "여행 중 · " + (model.ddayLabel(trip) || "1일차");
  if (phase === "AFTER") return "여행 끝";
  return "여행 정보";
}

// 출발 3시간 전부터 탑승 시각까지 — 상태 줄에 탑승권 열기 칩을 보여준다.
function flightSoon(trip) {
  if (typeof allFlights !== "function" || typeof flightDateTime !== "function") return null;
  const now = Date.now();
  const soon = allFlights(trip).find(({ pass }) => {
    const at = flightDateTime(trip, pass);
    if (!at) return false;
    const diff = at.getTime() - now;
    return diff >= 0 && diff <= 3 * 3600 * 1000;
  });
  return soon || null;
}

function statusBar(trip) {
  const text = statusMiniText(trip);
  const soon = flightSoon(trip);
  return `<section class="status-row${soon ? " has-flight" : ""}">
    <button type="button" class="status-pill" data-action="status-toggle" aria-expanded="${statusOpen}">
      <span class="status-dot" aria-hidden="true"></span>
      <span class="status-text">${escape(text)}</span>
      ${icon("chevron_down", "status-chev" + (statusOpen ? " open" : ""))}
    </button>
    ${soon ? `<button type="button" class="flight-open-chip" data-action="quick-pass">${icon("flight")}<span>탑승권 열기</span></button>` : ""}
  </section>${statusOpen ? statusPanel(trip) : ""}`;
}

function statusPanel(trip) {
  const phase = model.tripPhase(trip);
  const items = itemsOf(trip);
  const done = effectiveDone(trip);
  if (phase === "BEFORE") {
    const days = model.ddayLabel(trip) || "D-?";
    const chk = trip.checklist || [];
    const pack = trip.packing || [];
    const chkDone = chk.filter(c => checklistMap(trip)["chk:" + c.key]).length;
    const packDone = pack.filter(p => checklistMap(trip)["pack:" + p.key]).length;
    let headline = `체크리스트 ${chkDone}/${chk.length}`;
    if (pack.length) headline += ` · 짐 ${packDone}/${pack.length}`;
    const t = ticketsOf(trip).length;
    const r = (trip.reservations || []).length;
    return `<div class="status-panel">
      <span class="kicker accent">여행 준비 · ${escape(days)}</span>
      <p class="status-headline">${escape(headline)}</p>
      <p class="meta">티켓 ${t}건 · 예약 ${r}건이 이 기기에 저장돼 있어요.</p>
      <button type="button" class="button small" data-action="offline-prep">출국 전 오프라인 준비</button>
    </div>`;
  }
  if (phase === "DURING") {
    const next = model.nextStop(trip, items, Array.from(done));
    return `<div class="status-panel">
      <span class="kicker accent">여행 중 · ${escape(model.ddayLabel(trip) || "1일차")}</span>
      ${next
        ? `<button type="button" class="status-headline status-link" data-action="next-open" data-id="${escape(next.id)}">다음 일정 · ${escape(next.time)}  ${escape(next.title)}</button>`
        : `<p class="status-headline">오늘 일정을 모두 마쳤어요</p>`}
      <p class="meta">${next ? "누르면 일정 상세를 볼 수 있어요" : "바우처와 티켓은 하단 패스에서 볼 수 있어요"}</p>
    </div>`;
  }
  if (phase === "AFTER") {
    const count = items.filter(i => i.status !== "취소").length;
    return `<div class="status-panel">
      <span class="kicker accent">여행 후 · 마무리</span>
      <p class="status-headline">일정 ${count}건을 한 장으로</p>
      <p class="meta">인스타그램 4:5 비율 · 갤러리 저장 또는 바로 공유</p>
      <button type="button" class="button small" data-action="summary-card">인스타 4:5 요약 카드 만들기</button>
    </div>`;
  }
  return "";
}

// ---- B. 다음 일정 ----------------------------------------------------------

function headTitle(title) {
  const s = String(title || "");
  const idx = s.indexOf(" (");
  const t = (idx >= 0 ? s.slice(0, idx) : s).trim();
  return t || s;
}

function mdWeekday(date, weekday) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ""));
  if (!m) return String(date || "");
  return `${+m[2]}/${+m[3]}${weekday ? `(${weekday})` : ""}`;
}

function nextKicker(trip, next) {
  const phase = model.tripPhase(trip);
  const plan = trip.days.find(d => d.index === next.day);
  const when = plan && plan.date ? mdWeekday(plan.date, plan.weekday) : "";
  if (phase === "BEFORE") {
    return ["첫 일정", [when, next.time].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
  }
  if (phase !== "DURING") return ["다음 일정", next.time].filter(Boolean).join(" · ");
  const start = Date.parse(trip.startDate);
  const local = model.dateInZone(new Date(), trip.timezone);
  if (Number.isNaN(start) || !local) return ["다음 일정", next.time].filter(Boolean).join(" · ");
  const elapsed = (Date.parse(local.date) - start) / 86400000;
  const offset = Math.round(next.day - 1 - elapsed);
  const dayLabel = offset === 0 ? "오늘" : offset === 1 ? "내일" : `${next.day}일차`;
  let text = ["다음 일정", [dayLabel, next.time].filter(Boolean).join(" ")].join(" · ");
  if (offset === 0) {
    const abs = model.itemAbsMinutes(next);
    const diff = abs == null ? null : abs - (elapsed * 1440 + local.minutes);
    if (diff != null && diff > 0) text += ` · ${diff}분 후`;
  }
  return text;
}

function nextHero(trip, next) {
  return `<div class="next-hero-stack">
    <button type="button" class="next-hero" data-action="next-open" data-id="${escape(next.id)}">
      <span class="next-contour" aria-hidden="true"></span>
      <span class="next-main">
        <span class="kicker light">${escape(nextKicker(trip, next))}</span>
        <span class="next-title">${escape(headTitle(next.title))}</span>
        <span class="next-sub">${escape(catLabel(trip, next.cat))} · ${next.day}일차</span>
      </span>
      <span class="next-arrow" aria-hidden="true">→</span>
    </button>
    <div class="next-hero-actions">
      <a class="button--outline" href="${escape(directionsUrl(next))}" target="_blank" rel="noopener">길찾기</a>
      <button type="button" class="button--outline" data-action="show-staff" data-id="${escape(next.id)}">보여주기</button>
    </div>
  </div>`;
}

// ---- C. 날짜 탭 ------------------------------------------------------------

// 비행기 이동(✈·항공·비행)은 "N곳" 셈에서 뺀다 — 장소를 둘러보는 곳만 센다.
function isFlightMove(item) {
  return !!item && item.cat === "MOVE" && /✈|항공|비행/.test(String(item.title || ""));
}

function dayTabs(trip, items, current) {
  return `<div class="days schedule-days" role="group" aria-label="일차 선택">${trip.days.map(d => {
    const count = items.filter(i => i.day === d.index && !isFlightMove(i)).length;
    const dateLine = [d.date, d.weekday].filter(Boolean).join(" ");
    const sub = [dateLine, count ? `${count}곳` : ""].filter(Boolean).join(" · ");
    return `<button type="button" class="daytab ${d.index === current ? "on" : ""}" data-action="day" data-day="${d.index}">
      <strong>${d.index}일차</strong>
      <span class="day-rule" aria-hidden="true"></span>
      <small>${escape(sub)}</small></button>`;
  }).join("")}</div>`;
}

function dayHeader(trip, dayIndex, dayItems, done) {
  const plan = trip.days.find(d => d.index === dayIndex);
  const title = plan ? (plan.headline || plan.summary || "") : "";
  const doneCount = dayItems.filter(i => isItemDone(i, done)).length;
  return `<div class="day-header">
    ${title ? `<h2 class="day-title">${escape(title)}</h2>` : `<span class="day-title"></span>`}
    <span class="day-count">${doneCount} / ${dayItems.length} 완료</span>
  </div>`;
}

// ---- D. 아이콘 줄 ----------------------------------------------------------

function labeledIcon(iconHtml, label, action, extra = "", filled = false) {
  return `<button type="button" class="icon-action labeled${filled ? " filled" : ""}" data-action="${action}"${extra} aria-label="${escape(label)}">
    <span class="icon-box">${iconHtml}</span>
    <span class="icon-label">${escape(label)}</span>
  </button>`;
}

function iconRow(trip, dayIndex) {
  if (editing) {
    return `<div class="icon-row labeled-row">
      ${trip.items?.length ? labeledIcon(restoreIcon(), "원본 복구", "restore-day") : ""}
      <span class="icon-spacer"></span>
      ${labeledIcon(icon("check"), "완료", "edit-toggle", "", true)}
    </div>`;
  }
  return `<div class="icon-row labeled-row">
    ${labeledIcon(icon("auto_awesome"), "AI에게 요청", "ai-ask", ` data-day="${dayIndex}"`)}
    ${labeledIcon(icon("map"), "동선", "day-route")}
    ${labeledIcon(icon("group"), "일행", "mates-locate")}
    ${labeledIcon(icon("edit"), "편집", "edit-toggle")}
    ${labeledIcon(icon("chevron_down"), "더보기", "more-menu")}
  </div>`;
}

// 아이콘 줄 [⋯ 더보기] — 자주 쓰지 않는 세 가지를 작은 시트로 모은다.
function openMoreMenu() {
  showDialog("더 보기", `<div class="manage-actions">
    <button type="button" class="button button--outline" data-action="recalc-day">${icon("schedule")}시간 정리</button>
    <button type="button" class="button button--outline" data-action="spots-open">${icon("place")}추천 장소</button>
    <button type="button" class="button button--outline" data-action="offline-prep">${icon("flight")}출국 준비</button>
    <button type="button" class="button button--outline" data-action="print-pdf">${icon("content_copy")}일정 PDF로 저장</button>
  </div>`);
}

// ---- 확인 필요 (flag) ------------------------------------------------------

let flagOpenDay = null;

function flaggedItemsOf(items) {
  return (Array.isArray(items) ? items : []).filter(item => String(item && item.flag || "").trim());
}

function dayFlagBanner(dayItems, dayIndex) {
  const flagged = flaggedItemsOf(dayItems);
  if (!flagged.length) return "";
  const open = flagOpenDay === dayIndex;
  return `<section class="flag-banner">
    <button type="button" class="flag-banner-head" data-action="flag-toggle" data-day="${dayIndex}" aria-expanded="${open}">
      <span class="pill flag">확인 필요</span>
      <span class="flag-banner-text">확인이 필요한 곳 ${flagged.length}곳</span>
      <span class="flag-banner-more">${open ? "접기" : "보기"}</span>
    </button>
    ${open ? `<ul class="flag-list">${flagged.map(item => `<li class="flag-item">
      <div class="flag-item-head"><strong>${escape(item.title)}</strong><span class="meta">${escape(item.time || "")}</span></div>
      <p class="flag-item-reason">${escape(item.flag)}</p>
      <div class="flag-item-actions">
        <a class="button--outline" href="${escape(model.mapUrl(item))}" target="_blank" rel="noopener">지도에서 보기</a>
        <button type="button" class="button--outline" data-action="flag-clear" data-id="${escape(item.id)}">확인했어요</button>
      </div>
    </li>`).join("")}</ul>` : ""}
  </section>`;
}

function clearItemFlag(id) {
  const trip = activeTrip();
  if (!trip) return;
  const items = itemsOf(trip);
  const item = items.find(candidate => candidate.id === id);
  if (!item || !String(item.flag || "").trim()) return;
  setItems(trip, model.updateItem(items, { ...item, flag: "" }));
  render();
  if (detailId === id && $("#sheet").open) renderItemDetail();
  toast("확인했어요로 표시했어요");
}

// ---- E. 타임라인 -----------------------------------------------------------

function timeOrderPrompt(trip, dayIndex, items) {
  const key = `${trip.id}:${dayIndex}`;
  if (model.dayOutOfTimeOrder(items, dayIndex) && !timeOrderDismissed.has(key)) {
    return `<div class="time-order-prompt">
      <p class="meta" role="status">카드 순서가 시간과 달라요</p>
      <div class="time-order-actions">
        <button type="button" class="button small" data-action="time-order-sort">시간순으로 놓기</button>
        <button type="button" class="text-button" data-action="time-order-dismiss">닫기</button>
      </div>
    </div>`;
  }
  if (routeFixBusyKey === key) {
    return `<div class="time-order-prompt"><p class="meta" role="status">출발지 문구를 지금 순서에 맞추는 중이에요</p></div>`;
  }
  if (routeFixKey === key) {
    return `<div class="time-order-prompt">
      <p class="meta" role="status">출발지·이동 문구는 옛 순서 기준일 수 있어요</p>
      <div class="time-order-actions">
        <button type="button" class="button small" data-action="route-fix-ai">AI에게 요청</button>
        <button type="button" class="text-button" data-action="route-fix-dismiss">닫기</button>
      </div>
    </div>`;
  }
  return "";
}

function pinColor(key, label) {
  const u = String(key).toUpperCase();
  const l = label || "";
  if (["MEAL", "COFFEE", "CAFE", "DRINK", "JAZZ"].includes(u) || l.includes("식사") || l.includes("커피") || l.includes("술")) return "#9E441F";
  if (u === "MOVE" || u === "TRANSIT" || l.includes("이동")) return "#245D72";
  if (u === "STAY" || l.includes("숙소")) return "#70512D";
  return "#28684D";
}

// RouteEstimator.kt 아이디어(오프라인): 직선 거리 × 1.3, 70 m/분.
function haversineMeters(a, b) {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function legBetween(from, to) {
  if (!from || !to || from.id === to.id) return null;
  if (from.lat == null || from.lon == null || to.lat == null || to.lon == null) return null;
  const straight = haversineMeters(from, to);
  if (straight > 60000) return null;
  const meters = straight * 1.3;
  if (meters <= 2500) {
    return { minutes: Math.max(1, Math.ceil(meters / 70)), meters: Math.round(meters), mode: "WALK" };
  }
  const km = meters / 1000;
  const near = Math.min(km, 10);
  const far = Math.max(0, km - 10);
  const riding = near / 22 * 60 + far / 32 * 60;
  return { minutes: Math.ceil(riding) + 8, meters: Math.round(meters), mode: "TRANSIT" };
}

function legLabel(leg) {
  const d = leg.meters >= 1000
    ? (leg.meters / 1000).toFixed(1) + "km"
    : leg.meters >= 100 ? Math.round(leg.meters / 10) + "0m" : leg.meters + "m";
  return `${leg.mode === "WALK" ? "도보" : "전철·택시"} ${leg.minutes}분 · ${d}`;
}

function dayLegMap(dayItems) {
  const map = {};
  let located = null;
  dayItems.forEach(item => {
    if (item.cat !== "MOVE" && located) {
      const leg = legBetween(located, item);
      if (leg) map[item.id] = leg;
    }
    if (item.lat != null && item.lon != null) located = item;
  });
  return map;
}

function legRowHtml(leg) {
  const iconHtml = leg.mode === "WALK" ? icon("directions_walk") : subwayIcon();
  return `<div class="leg-row">${iconHtml}<span>${escape(legLabel(leg))}</span></div>`;
}

function timeline(trip, dayItems, done, next, dayIndex) {
  if (!dayItems.length) {
    return `<div class="schedule-empty"><p class="empty">이 날은 아직 일정이 없어요.</p><div class="empty-actions">${editing ? "" : `<button type="button" class="button" data-action="new-item">${icon("add")} 일정 추가</button>`}<button type="button" class="button button--outline" data-action="ai-ask" data-day="${dayIndex}" data-force-day="1">AI에게 요청</button></div></div>`;
  }
  const legs = dayLegMap(dayItems);
  const refundIds = taxRefundDepartureIds(trip);
  return `<ol class="timeline">${dayItems.map((item, index) => {
    const checked = done.has(item.id);
    const cancelled = item.statusTone === "muted" && item.status === "취소";
    const isNext = next && next.id === item.id;
    return timelineRow(trip, item, index, dayItems.length, legs[item.id], checked, cancelled, isNext, refundIds.has(item.id));
  }).join("")}</ol>`;
}

function timelineRow(trip, item, index, count, leg, isDone, cancelled, isNext, isRefund) {
  const tone = (isDone || cancelled) ? "muted" : (item.statusTone || "none");
  const cat = catLabel(trip, item.cat);
  const color = pinColor(item.cat, cat);
  const routeLines = String(item.route || "").split("\n");
  const memoLines = String(item.memo || "").split("\n");
  const summary = routeLines.concat(memoLines).map(l => stripEmojiLocal(l)).find(l => l.trim())
    || (item.durationMinutes > 0 ? `${cat} · ${item.durationMinutes}분` : cat);
  return `<li class="${isNext ? "next" : ""}" style="--pin:${color}">
    <div class="tl-rail"><span class="pin">${String(index + 1).padStart(2, "0")}</span></div>
    <div class="tl-col">
      ${leg ? legRowHtml(leg) : ""}
      <article class="stop ${isDone || cancelled ? "done" : ""}"${editing ? ` data-action="item-edit" data-id="${escape(item.id)}"` : ""}>
        <div class="stop-top">
          <time>${escape(item.time || "—")}</time>
          <span class="stop-cat">${escape(cat)}</span>
          ${item.isFixedTime ? `<span class="tag-pin" title="고정 시간">${icon("push_pin")}<span class="tag-pin-text">고정</span></span>` : ""}
          ${item.together ? `<span class="tag-pin" title="일행과 함께">${icon("group")}</span>` : ""}
          ${isRefund ? `<span class="tag info">면세 환급</span>` : ""}
          ${statusTagHtml(item, tone)}
          ${String(item.flag || "").trim() ? `<button type="button" class="pill flag" data-action="item-detail" data-id="${escape(item.id)}" aria-label="확인 필요: ${escape(item.flag)}">확인 필요</button>` : ""}
          ${editing ? "" : `<button type="button" class="stop-check" data-action="done" data-id="${escape(item.id)}" aria-pressed="${isDone}" aria-label="${isDone ? "완료 취소" : "완료"}: ${escape(item.title)}"><span aria-hidden="true">${isDone ? "✓" : ""}</span></button>`}
        </div>
        <button type="button" class="stop-title" data-action="${editing ? "item-edit" : "item-detail"}" data-id="${escape(item.id)}" style="${cancelled ? "text-decoration:line-through;color:var(--on-surface-variant)" : ""}">${escape(item.title)}</button>
        <p class="stop-note">${escape(summary)}</p>
        ${editing ? `<div class="stop-edit">
          <button type="button" class="text-button" data-action="item-up" data-id="${escape(item.id)}" ${index === 0 ? "disabled" : ""}>↑</button>
          <button type="button" class="text-button" data-action="item-down" data-id="${escape(item.id)}" ${index === count - 1 ? "disabled" : ""}>↓</button>
          <button type="button" class="text-button danger" data-action="item-delete" data-id="${escape(item.id)}">삭제</button>
        </div>` : ""}
      </article>
    </div>
  </li>`;
}

// ---- F. 일정 상세 시트 -----------------------------------------------------

function isMovementStop(item) {
  return item.cat === "MOVE" || item.cat === "WALK" || /항공|비행기|출국|귀국|이동/.test(item.title || "");
}

// 현지어로 적어 둔 이름·주소. 택시 기사나 점원에게 보여 줄 때 쓴다.
function localPlaceOf(item) {
  return String(item.nameLocal || "").trim() || String(item.address || "").trim();
}

function japaneseNameOf(item) {
  const m = /[（(]([^()（）]*[ぁ-んァ-ヶ一-龯][^()（）]*)[)）]/.exec(item.title || "");
  const jp = m ? m[1].trim() : "";
  return jp || localPlaceOf(item) || item.mapQuery || item.title || "";
}

function directionsUrl(item) {
  const q = localPlaceOf(item) || item.mapQuery || item.title || "";
  return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(q);
}
function taxiUrl(item) {
  const q = localPlaceOf(item) || item.mapQuery || item.title || "";
  return "https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[formatted_address]=" + encodeURIComponent(q);
}
function placeLabelOf(item) {
  const fromMap = String(item.mapQuery || "").trim();
  let titleHead = String(item.title || "").trim().split("—")[0].split("(")[0].split("/")[0].trim();
  const colon = titleHead.indexOf(":");
  if (colon >= 1 && colon <= 8 && !/[0-9]/.test(titleHead.slice(0, colon))) {
    titleHead = titleHead.slice(colon + 1).trim();
  }
  let label = (fromMap && fromMap.length <= 24) ? fromMap : (titleHead || fromMap);
  if (label.length > 24) label = label.slice(0, 23).trimEnd() + "…";
  return label;
}

function openItemDetail(item) {
  detailId = item.id;
  renderItemDetail();
}

// 직원에게 보여주기 — 바우처 사진 → 예약번호 → 이 장소 회화 카드 순서로 가장 빠른 것을 연다.
async function showStaffFor(id) {
  const trip = activeTrip();
  const item = trip ? itemsOf(trip).find(i => i.id === id) : null;
  if (!item) return;
  // 출국·귀국편이 둘 다 걸리면 편명(KE706 등)이 일정 글에 나오는 쪽을 먼저 — 엉뚱한 편을 내밀지 않게.
  const itemText = `${item.title} ${item.memo || ""} ${item.route || ""}`.toUpperCase().replace(/\s/g, "");
  const mentions = l => (`${l.title} ${l.detail || ""} ${l.code || ""}`.toUpperCase().match(/[A-Z0-9]{2}\s?\d{2,4}/g) || [])
    .some(f => itemText.includes(f.replace(/\s/g, "")));
  // shortcut: 편명이 없으면 여행 뒤쪽 날은 뒤 티켓(귀국편)부터 — 티켓에 날짜가 붙으면 날짜로 고르기.
  const lastDay = Math.max(1, ...itemsOf(trip).map(i => Number(i.day) || 1));
  const late = Number(item.day) > lastDay / 2;
  const ranked = ticketMatcherRelated(item, ticketsOf(trip), trip.reservations || [])
    .map((l, i) => ({ l, i, m: mentions(l) }))
    .sort((a, b) => (b.m - a.m) || (late ? b.i - a.i : a.i - b.i));
  // 편명이 맞는 편이 있으면 그 편만 본다 — 반대편 사진·번호를 내밀지 않게.
  const links = (ranked.some(x => x.m) ? ranked.filter(x => x.m) : ranked).map(x => x.l);
  for (const link of links) {
    if (!voucherCache[link.ownerId]) {
      try { voucherCache[link.ownerId] = await voucherFiles(link.ownerId); } catch { voucherCache[link.ownerId] = []; }
    }
    if ((voucherCache[link.ownerId] || []).length) {
      closeSheet();
      openVoucherViewer(link.ownerId, link.title);
      return;
    }
  }
  const memo = String(item.memo || "");
  const memoCode = memo.startsWith("예약 완료: ") ? memo.slice("예약 완료: ".length).split(".")[0].trim() : "";
  const code = links.map(l => String(l.code || "").trim()).find(Boolean) || memoCode;
  if (code) {
    openBigCard({ title: item.title, japanese: code, korean: "예약번호", noSpeak: true });
    return;
  }
  detailId = null;
  openPhrases(item.id);
}

function renderItemDetail() {
  const trip = activeTrip();
  const item = itemsOf(trip).find(i => i.id === detailId);
  if (!item) { closeSheet(); return; }
  const done = effectiveDone(trip).has(item.id);
  const lang = model.languageOf(trip);
  const showCost = item.cost != null && (item.cost > 0 || !isMovementStop(item));
  const links = ticketMatcherRelated(item, ticketsOf(trip), trip.reservations || []);
  const wishes = relatedWishes(item, wishOf(trip));
  // 이 카드에서 담은 살 것(id 가 wish_s_<item.id>_ 로 시작) — 쇼핑 화면으로 잇는 버튼.
  const cardWishes = wishOf(trip).filter(w => w && String(w.id || "").startsWith("wish_s_" + item.id + "_"));
  const cardShop = String(((cardWishes.find(w => String(w.shop || "").trim()) || {}).shop) || "").trim() || SHOP_UNASSIGNED;
  const mates = state.mates || [];
  const addr = item.address || localPlaceOf(item) || item.mapQuery || item.title || "";
  const localPlace = [String(item.nameLocal || "").trim(), String(item.address || "").trim()].filter(Boolean).join(" · ");
  const cat = catLabel(trip, item.cat);
  const refundIds = taxRefundDepartureIds(trip);

  $("#sheet-body").innerHTML = `
    <div class="sheet-head">
      <span class="kicker accent">일정 · ${item.day}일차</span>
      <div class="sheet-title-row">
        <h2 id="sheet-title">${escape(item.title)}</h2>
        <button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">${icon("close")}</button>
      </div>
      ${localPlace ? `<p class="detail-local" style="display:flex;gap:6px;align-items:baseline;flex-wrap:wrap;margin:4px 0 0"><span class="meta">현지어</span><span lang="${escape(lang)}">${escape(localPlace)}</span></p>` : ""}
    </div>
    <div class="detail-body">
      <div class="detail-head">
        <span class="detail-time">${escape(item.time || "—")}</span>
        <span class="detail-meta">${item.durationMinutes}분 · ${escape(cat)}${item.isFixedTime ? " · 고정 시간" : ""}</span>
        ${statusTagHtml(item) || `<button type="button" class="status-empty" data-action="item-status" data-id="${escape(item.id)}" aria-label="상태 넣기">상태 넣기</button>`}
      </div>
      <div class="detail-actions">
        <a class="button" href="${escape(directionsUrl(item))}" target="_blank" rel="noopener">${icon("place")}구글 지도 길찾기</a>
        <div class="detail-row">
          <a class="button--outline" href="${escape(model.mapUrl(item))}" target="_blank" rel="noopener">지도</a>
          <button type="button" class="button--outline" data-action="detail-phrases">${icon("translate")}회화</button>
          <button type="button" class="button--outline" data-action="detail-edit" data-id="${escape(item.id)}">${icon("edit")}편집</button>
        </div>
        <button type="button" class="button" data-action="show-staff" data-id="${escape(item.id)}">${icon("confirmation_number")}직원에게 보여주기</button>
      </div>
      ${String(item.flag || "").trim() ? `<div class="flag-box">
        <span class="pill flag">확인 필요</span>
        <p class="flag-reason">${escape(item.flag)}</p>
        ${item.sourceUrl ? `<a class="maplink" href="${escape(item.sourceUrl)}" target="_blank" rel="noopener">출처 보기</a>` : ""}
        <button type="button" class="button--outline" data-action="flag-clear" data-id="${escape(item.id)}">확인했어요</button>
      </div>` : ""}
      ${showCost ? `<div class="detail-cost"><span class="amount">${escape(money(item.cost, trip))}</span>${krw(item.cost, trip) ? `<span class="meta">${escape(krw(item.cost, trip))}</span>` : ""}</div>` : ""}
      ${item.route ? `<div class="detail-kicker">이동</div>${String(item.route).split("\n").filter(l => l.trim()).map(l => `<div class="detail-route-line"><span class="meta">·</span><span>${escape(stripEmojiLocal(l))}</span></div>`).join("")}` : ""}
      ${item.memo ? `<div class="detail-kicker">메모</div><div class="detail-block">${escape(stripEmojiLocal(item.memo))}</div>` : ""}
      <div class="detail-kicker">함께하는 일정</div>
      <div class="together-row">
        <span class="switch-label">${item.together ? "일행과 함께하는 일정" : "나만 보는 일정"}</span>
        <button type="button" class="filter-pill ${item.together ? "on" : ""}" data-action="together-toggle" data-id="${escape(item.id)}" data-on="${!item.together}" aria-pressed="${item.together}">${item.together ? "함께" : "나만"}</button>
      </div>
      ${item.together && mates.length > 1 ? `<div class="mate-pills">${mates.map(m => {
        const all = !item.togetherMates || item.togetherMates.length === 0;
        const sel = all || item.togetherMates.includes(m);
        return `<button type="button" class="filter-pill ${sel ? "on" : ""}" data-action="together-mate" data-id="${escape(item.id)}" data-mate="${escape(m)}" aria-pressed="${sel}">${escape(m)}</button>`;
      }).join("")}</div>` : ""}
      <div class="detail-kicker">바우처 · 티켓 · 쿠폰</div>
      ${links.length ? links.map(l => linkedTicketHtml(l)).join("") : `<p class="meta detail-block">이 일정에 연결된 티켓·쿠폰이 없어요. 하단 패스의 티켓·예약 탭에서 추가하면 여기에도 보여요.</p>`}
      <div class="detail-kicker">이곳에서 살 것</div>
      ${wishes.length ? wishes.map(w => wishInlineHtml(w, trip)).join("") : `<p class="meta detail-block">이곳에서 살 것이 없어요.</p>`}
      ${cardWishes.length ? `<button type="button" class="detail-addwish" data-action="detail-open-shop" data-store="${escape(cardShop)}">살 것 ${cardWishes.length}개${cardWishes.filter(w => w.purchased).length ? ` (${cardWishes.filter(w => w.purchased).length}개 삼)` : ""} · 쇼핑에서 보기</button>` : ""}
      <button type="button" class="detail-addwish" data-action="detail-add-wish" data-id="${escape(item.id)}">+ 이곳에서 살 것 추가</button>
      ${taxRefundBlockHtml(trip, item, refundIds)}
      <div class="detail-actions">
        <button type="button" class="button--outline" data-action="detail-done" data-id="${escape(item.id)}">${icon("check")}${done ? "완료 취소" : "완료 표시"}</button>
        <a class="button--outline" href="${escape(taxiUrl(item))}" target="_blank" rel="noopener">택시 호출 · Uber</a>
      </div>
      <div class="detail-linkrow">
        <button type="button" data-action="copy" data-copy="${escape(addr)}">주소 복사</button>
        <span class="dot">·</span>
        ${lang === "ja" ? `<button type="button" data-action="copy" data-copy="${escape(japaneseNameOf(item))}">일어명 복사</button>` : ""}
      </div>
      <div class="detail-foot">
        <button type="button" data-action="detail-move" data-id="${escape(item.id)}">다른 날로 옮기기</button>
        <span class="dot">·</span>
        <button type="button" class="danger" data-action="detail-delete" data-id="${escape(item.id)}">삭제</button>
      </div>
    </div>`;
  openSheet();
}

// ---- 티켓/예약 매칭 (TicketMatcher.kt) --------------------------------------

const TICKET_STOPWORDS = new Set(["할인", "쿠폰", "본점", "예약", "수령", "진료", "온라인", "운수", "정보", "확인", "호텔", "공항", "면세점", "숙소", "저녁", "점심", "아침", "항공", "인터넷", "확정", "이자카야"]);
const AIRPORT_KEYS = ["공항", "출국", "귀국", "입국", "김포", "하네다", "나리타", "인천", "비행기", "탑승", "면세"];
const HOTEL_KEYS = ["프린스", "호텔", "체크인", "체크아웃", "숙소"];
const CLINIC_KEYS = ["ub클리닉", "마운자로", "야마토 운수", "클리닉"];
const SHOP_ALIASES = [["드럭", "츠루하"], ["약국", "츠루하"], ["돈키", "돈키호테"]];
const FLIGHT_NO_RE = /[A-Za-z]{2}\s?\d{2,4}/g;

function ticketTone(type) {
  return { flight: "info", booking: "positive", internet: "warn", coupon: "alert" }[type] || "muted";
}
function ticketTokens(source) {
  return String(source || "").toLowerCase()
    .split(/[^0-9a-z가-힣]+/)
    .filter(t => t.length >= 2 && !TICKET_STOPWORDS.has(t));
}
function ticketNameScore(source, text) {
  const tokens = ticketTokens(source);
  if (!tokens.length) return 0;
  const hits = tokens.filter(t => text.includes(t)).length;
  if (hits >= 2) return 4 + hits;
  if (tokens.some(t => t.length >= 4 && text.includes(t))) return 3;
  return 0;
}
function isTravelDocument(title) {
  const t = String(title || "").toLowerCase();
  return t.includes("visit japan") || t.includes("여행자보험") || t.includes("esim");
}

function ticketMatcherRelated(item, tickets, reservations) {
  const headline = stripEmojiLocal(item.title).toLowerCase();
  const text = stripEmojiLocal([item.title, item.memo].join(" ")).toLowerCase();
  const shopText = text + " " + SHOP_ALIASES
    .filter(([alias]) => text.includes(alias))
    .map(([, brand]) => brand.toLowerCase())
    .join(" ");
  const airport = AIRPORT_KEYS.some(k => headline.includes(k));
  const hotel = !airport && HOTEL_KEYS.some(k => headline.includes(k));
  const clinic = CLINIC_KEYS.some(k => headline.includes(k));
  const flightNos = new Set((headline.match(FLIGHT_NO_RE) || []).map(v => v.replace(/ /g, "").toLowerCase()));
  FLIGHT_NO_RE.lastIndex = 0;
  const best = new Map();
  function put(link, score) {
    if (score <= 0) return;
    const prev = best.get(link.ownerId);
    if (!prev || prev.score < score) best.set(link.ownerId, { score, link });
  }
  (tickets || []).forEach(ticket => {
    let score = ticketNameScore(ticket.title, ticket.type === "coupon" ? shopText : text);
    if (ticket.type === "flight" && airport) {
      const m = /[A-Za-z]{2}\s?\d{2,4}/.exec(ticket.title);
      const flightNo = m ? m[0].replace(/ /g, "").toLowerCase() : null;
      const flightScore = flightNo == null ? 5 : (flightNos.size === 0 ? 5 : (flightNos.has(flightNo) ? 9 : 0));
      score = Math.max(score, flightScore);
    }
    if (airport && isTravelDocument(ticket.title)) score = Math.max(score, 6);
    if (airport && ticket.type === "coupon" && (ticket.title || "").includes("면세")) score = Math.max(score, 5);
    if (hotel && (ticket.title || "").includes("호텔")) score = Math.max(score, 7);
    if (clinic && ((ticket.title || "").includes("클리닉") || (ticket.title || "").includes("야마토"))) score = Math.max(score, 7);
    put({
      ownerId: ticket.id,
      kind: (typeof TYPE_LABEL !== "undefined" && TYPE_LABEL[ticket.type]) || "기타",
      tone: ticketTone(ticket.type),
      title: ticket.title || "티켓",
      detail: ticket.subtitle || "",
      code: ticket.code || "",
      url: ticket.url || "",
    }, score);
  });
  (reservations || []).forEach(reservation => {
    let score = ticketNameScore(reservation.title, text);
    if (hotel && (reservation.title || "").includes("호텔")) score = Math.max(score, 6);
    if (airport && (reservation.title || "").includes("항공")) score = Math.max(score, 6);
    if (clinic && ((reservation.title || "").includes("클리닉") || (reservation.title || "").includes("야마토"))) score = Math.max(score, 6);
    put({
      ownerId: "res-" + reservation.title,
      kind: "확정 예약",
      tone: reservation.tone || "info",
      title: reservation.title || "예약",
      detail: (reservation.lines || [])[0] || "",
      code: reservation.code || "",
      url: "",
    }, score);
  });
  return Array.from(best.values()).sort((a, b) => b.score - a.score).map(v => v.link).slice(0, 8);
}

function linkedTicketHtml(link) {
  return `<div class="linked-ticket">
    <div class="linked-ticket-head">
      <span class="tag ${escape(link.tone)}">${escape(link.kind)}</span>
      ${link.url ? `<a class="maplink" href="${escape(link.url)}" target="_blank" rel="noopener">열기</a>` : ""}
    </div>
    <p class="title">${escape(link.title)}</p>
    ${link.detail ? `<p class="detail">${escape(stripEmojiLocal(link.detail))}</p>` : ""}
    ${link.code ? `<button type="button" class="code" data-action="copy" data-copy="${escape(link.code)}"><span>${escape(link.code)}</span><span class="meta">복사</span></button>` : ""}
  </div>`;
}

// ---- 살 것 매칭 (WishMatcher.kt) -------------------------------------------

const WISH_KEYWORDS = [
  { korean: "돈키호테", aliases: ["ドンキ", "ドン・キホーテ", "donki", "don quijote"], specific: true },
  { korean: "빔즈", aliases: ["빔즈", "빔스", "beams", "ビームス"], specific: true },
  { korean: "카메라", aliases: ["카메라", "カメラ", "map camera", "맵카메라", "camera"], specific: true },
  { korean: "중고", aliases: ["중고", "古着", "빈티지", "vintage", "リサイクル", "used"], specific: true },
  { korean: "마츠모토키요시", aliases: ["マツモトキヨシ", "matsumoto"], specific: true },
  { korean: "드럭스토어", aliases: ["ドラッグ", "drug", "약국"], specific: true },
  { korean: "편의점", aliases: ["コンビニ", "편의점", "セブン", "ローソン", "ファミリーマート", "lawson"], specific: true },
  { korean: "백화점", aliases: ["百貨店", "백화점", "이세탄", "미츠코시"], specific: true },
  { korean: "서점", aliases: ["書店", "서점", "tsutaya", "쓰타야"], specific: true },
  { korean: "신주쿠", aliases: ["新宿", "shinjuku"], specific: false },
  { korean: "시부야", aliases: ["渋谷", "shibuya"], specific: false },
  { korean: "하라주쿠", aliases: ["原宿", "harajuku"], specific: false },
  { korean: "이케부쿠로", aliases: ["池袋", "ikebukuro"], specific: false },
  { korean: "긴자", aliases: ["銀座", "ginza"], specific: false },
  { korean: "아키하바라", aliases: ["秋葉原", "akihabara"], specific: false },
  { korean: "우에노", aliases: ["上野", "ueno"], specific: false },
  { korean: "아오야마", aliases: ["青山", "aoyama"], specific: false },
  { korean: "시모키타자와", aliases: ["下北沢", "shimokitazawa"], specific: false },
];
const SHOPPING_CATS = new Set(["CAMERA", "CLOTHES", "MISC", "PHOTO"]);
const DISTRICT_KEYS = new Set(WISH_KEYWORDS.filter(k => !k.specific).map(k => wishNormalise(k.korean)));

function wishNormalise(s) {
  return String(s || "").toLowerCase().replace(/[·・\-_/]/g, "").replace(/\n/g, " ").replace(/\s+/g, " ").trim();
}
function wishTokens(s) {
  return String(s || "").split(/[ ·・,\/]/).map(wishNormalise).filter(t => t.length >= 2);
}
function relatedWishes(item, wishes) {
  if (item.cat === "MOVE") return [];
  const haystack = wishNormalise([item.title, item.memo, item.route, item.mapQuery].join(" "));
  if (!haystack) return [];
  const result = wishes.filter(w => wishMatches(item, w, haystack));
  return result.sort((a, b) => (a.purchased ? 1 : 0) - (b.purchased ? 1 : 0));
}
function wishMatches(item, w, haystack) {
  // 일정 카드에서 뽑아 온 품목은 그 카드에만 붙는다 (로프트의 "쇼핑"이 칼디 카드에 끼지 않게).
  const wid = String(w.id || "");
  if (wid.startsWith("wish_s_")) return wid.startsWith("wish_s_" + item.id + "_");
  const wishText = wishNormalise((w.shop || "") + " " + (w.name || ""));
  const direct = wishTokens(w.shop).concat(wishTokens(w.name));
  if (direct.some(t => t.length >= 2 && !DISTRICT_KEYS.has(t) && haystack.includes(t))) return true;
  const matched = WISH_KEYWORDS.filter(k => wishText.includes(wishNormalise(k.korean)) && k.aliases.some(a => haystack.includes(wishNormalise(a))));
  if (matched.some(k => k.specific)) return true;
  const hasSpecific = WISH_KEYWORDS.some(k => k.specific && wishText.includes(wishNormalise(k.korean)));
  if (hasSpecific) return false;
  return matched.length > 0 && SHOPPING_CATS.has(item.cat);
}

function wishInlineHtml(w, trip) {
  const bought = w.purchased;
  const amount = bought && w.paidYen > 0 ? w.paidYen : w.yen;
  return `<div class="wish-inline">
    <button type="button" class="stop-check" data-action="detail-buy" data-id="${escape(w.id)}" aria-pressed="${bought}" aria-label="구매"><span aria-hidden="true">${bought ? "✓" : ""}</span></button>
    <div class="name">
      <div style="${bought ? "text-decoration:line-through;color:var(--on-surface-variant)" : ""}">${escape(w.name || "이름 없음")}</div>
      ${w.nameLocal ? `<div class="wish-inline-local">${escape(w.nameLocal)}</div>` : ""}
      <div class="meta">${bought && w.paidYen > 0 ? "실제 " : "예상 "}${escape(moneySign(amount, trip))}${w.shop ? " · " + escape(w.shop) : ""}</div>
    </div>
    <span class="price" style="${bought ? "color:var(--on-surface-variant)" : ""}">${escape(moneySign(amount, trip))}</span>
  </div>`;
}

// ---- 면세 환급 (출국 카드) -------------------------------------------------

// 나라별 면세 환급 안내. 최소액·환급률은 ShopRules.taxFreeRule 과 같은 값.
const TAX_REFUND_GUIDES = {
  JPY: {
    country: "일본", minimum: 5000, percent: 10,
    steps: [
      "2026.11.1부터 리펀드 방식 — 가게에서는 세금 포함 값으로 결제",
      "체크인 전에 세관 확인 (출국장 면세 키오스크 또는 Visit Japan Web) — 산 물건은 부치지 말고 들고 가기",
      "여권 필수 · 구입 후 90일 이내 · 일본에서 쓰거나 먹은 소모품은 환급 안 됨",
      "세관 확인 뒤 환급은 가게가 정한 방식(카드·간편결제·계좌·현금)으로",
      "절차 때문에 비행기를 놓쳐도 보상 없음 — 공항에 일찍 도착",
    ],
  },
  EUR: {
    country: "유럽", minimum: 100, percent: 12,
    steps: [
      "체크인 전에 세관 확인 (프랑스 PABLO 같은 전자 키오스크) — 물건·면세 서류·여권",
      "유럽연합을 마지막으로 떠나는 나라 공항에서 한 번에",
      "확인 뒤 환급 창구 또는 서류에 적힌 방식으로 환급",
    ],
  },
  THB: {
    country: "태국", minimum: 2000, percent: 7,
    steps: [
      "체크인 전에 세관 VAT Refund 창구에서 확인 도장 — 물건·서류·여권",
      "출국 심사 뒤 환급 창구에서 돈 받기",
      "같은 가게 하루 2,000밧 이상 · 구입 후 60일 이내",
    ],
  },
  SGD: {
    country: "싱가포르", minimum: 100, percent: 9,
    steps: [
      "체크인 전에 eTRS 셀프 키오스크에서 확인 — 물건 보여 줄 수 있게 들고 가기",
      "구입 후 2개월 이내 · 여권",
    ],
  },
  TWD: {
    country: "대만", minimum: 2000, percent: 5,
    steps: [
      "체크인 전에 세관 확인 → 환급 창구",
      "구입 후 90일 이내 · 여권",
    ],
  },
  AUD: {
    country: "호주", minimum: 300, percent: 10,
    steps: [
      "TRS — 출국 심사 뒤 TRS 창구, 출발 30분 전까지",
      "구입 후 60일 이내 · 앱에 미리 입력하면 빠름",
    ],
  },
};

const TAX_REFUND_FLIGHT_RE = /[A-Za-z]{2}\s?\d{2,4}/;

function taxRefundCurrency(trip) {
  const code = typeof tripCurrencyCode === "function" ? tripCurrencyCode(trip) : "";
  return String(code || "").trim().toUpperCase() || "JPY";
}

function taxRefundGuide(currency) {
  const code = String(currency || "").trim().toUpperCase();
  return TAX_REFUND_GUIDES[code] || null;
}

// 마지막 날의 마지막 출국 비행기와, 그 앞의 공항·출국 수속·면세 카드.
function taxRefundDepartureIds(trip) {
  const ids = new Set();
  if (!trip || !taxRefundGuide(taxRefundCurrency(trip))) return ids;
  const items = itemsOf(trip);
  if (!items.length) return ids;
  const lastDay = items.reduce((max, item) => Math.max(max, Number(item.day) || 0), 0);
  const dayItems = items.filter(item => (Number(item.day) || 0) === lastDay);
  let flight = null;
  dayItems.forEach(item => {
    if (item.cat !== "MOVE") return;
    const title = String(item.title || "");
    if (TAX_REFUND_FLIGHT_RE.test(title) || /항공|비행기|출국편|귀국편/.test(title)) flight = item;
  });
  if (!flight) return ids;
  dayItems.slice(0, dayItems.indexOf(flight)).forEach(item => {
    if (/공항|출국 수속|면세/.test(String(item.title || ""))) ids.add(item.id);
  });
  ids.add(flight.id);
  return ids;
}

// 지출 장부(state.duty) 중 여행 통화 행의 면세 대상 건수·예상 환급·남은 건수.
function taxRefundSummary(trip) {
  const currency = taxRefundCurrency(trip);
  const guide = taxRefundGuide(currency);
  const empty = { guide, currency, count: 0, refund: 0, pending: 0, text: "" };
  if (!guide) return empty;
  const rows = (typeof state !== "undefined" && state.duty && Array.isArray(state.duty[trip.id])) ? state.duty[trip.id] : [];
  const mine = rows.filter(row => String((row && row.currency) || "JPY").toUpperCase() === currency);
  const eligible = mine.filter(row => Number(row.yen) >= guide.minimum);
  const refund = eligible.reduce((sum, row) => sum + Math.floor(Number(row.yen) * guide.percent / 100), 0);
  const pending = eligible.filter(row => row.refunded !== true).length;
  const text = eligible.length
    ? `면세 대상 ${eligible.length}건 · 예상 환급 ${moneySign(refund, trip)} · 남은 ${pending}건`
    : "아직 면세 대상 구매 없음";
  return { guide, currency, count: eligible.length, refund, pending, text };
}

function taxRefundBlockHtml(trip, item, ids) {
  if (!ids.has(item.id)) return "";
  const summary = taxRefundSummary(trip);
  if (!summary.guide) return "";
  return `<div class="detail-kicker">면세 환급 · ${escape(summary.guide.country)}</div>
      <p class="detail-block" style="color:var(--primary);font-weight:600">${escape(summary.text)}</p>
      <ol class="locate-steps" style="margin-top:10px">${summary.guide.steps.map(step => `<li><span>${escape(step)}</span></li>`).join("")}</ol>`;
}

// ---- 스팟 시트 (SpotsScreen.kt) --------------------------------------------

function openSpots() {
  spotsQuery = "";
  spotsFilterIndex = 0;
  spotsNearby = false;
  renderSpotsSheet();
  openSheet();
}
function renderSpotsSheet() {
  const trip = activeTrip();
  const spots = trip.spots || [];
  $("#sheet-body").innerHTML = `
    ${sheetHeadHtml("추천 장소", `추천 장소 ${spots.length}곳`, "")}
    ${spots.length ? `<div class="sheet-pad">
      <input class="spots-search" type="search" placeholder="장소 · 주소 · 메모 검색" value="${escape(spotsQuery)}" data-spots-query>
    </div>
    <div id="spots-results">${spotsResultsHtml(trip)}</div>` : `<p class="sheet-pad empty">이 여행에 저장된 추천 장소가 아직 없어요. AI로 일정을 만들 때 추천 장소도 함께 요청해 보세요.</p>`}`;
  openSheet();
}
function spotPoint(s) {
  return (s.lat != null && s.lon != null) ? { lat: s.lat, lon: s.lon } : null;
}
function spotsAnchor(trip) {
  const items = itemsOf(trip);
  const next = model.nextStop(trip, items, Array.from(effectiveDone(trip)));
  const candidates = [next, ...items];
  for (const it of candidates) {
    if (it && it.lat != null && it.lon != null) return { lat: it.lat, lon: it.lon };
  }
  return null;
}
function spotsResultsHtml(trip) {
  const spots = trip.spots || [];
  const filters = (trip.filters && trip.filters.length) ? trip.filters : [{ label: "전체", cats: [] }];
  const filter = filters[Math.min(spotsFilterIndex, filters.length - 1)] || filters[0];
  const anchor = spotsAnchor(trip);
  const distances = {};
  if (anchor) spots.forEach(s => { const p = spotPoint(s); if (p) distances[s.name] = Math.round(haversineMeters(anchor, p)); });
  const needle = spotsQuery.trim().toLowerCase();
  const results = spots.filter(s => {
    const matchFilter = !filter.cats || !filter.cats.length || filter.cats.includes(s.cat);
    const matchQuery = !needle || [s.name, s.place, s.route, s.memo, s.whenText].some(v => String(v || "").toLowerCase().includes(needle));
    return matchFilter && matchQuery;
  });
  if (spotsNearby && anchor) {
    results.sort((a, b) => ((distances[a.name] ?? Infinity) - (distances[b.name] ?? Infinity)) || String(a.name).localeCompare(String(b.name)));
  }
  const countText = spotsNearby && anchor
    ? `지금 일정에서 가까운 순 · ${results.length}곳`
    : `${spots.length}곳 중 ${results.length}곳`;
  return `<div class="spots-filter-row">
    ${anchor ? `<button type="button" class="filter-pill ${spotsNearby ? "on" : ""}" data-action="spots-nearby" aria-pressed="${spotsNearby}">가까운 순</button>` : ""}
    ${filters.map((f, i) => `<button type="button" class="filter-pill ${i === spotsFilterIndex ? "on" : ""}" data-action="spots-filter" data-index="${i}" aria-pressed="${i === spotsFilterIndex}">${escape(f.label)}</button>`).join("")}
  </div>
  <div class="spots-count">${escape(countText)}</div>
  ${results.length ? `<div class="spots-list">${results.map(s => spotCardHtml(trip, s, spotsNearby && anchor ? distances[s.name] : null)).join("")}</div>` : `<p class="empty" style="padding:0 22px">검색 조건에 맞는 장소가 없어요.</p>`}`;
}
function spotCardHtml(trip, s, distance) {
  const kicker = [catLabel(trip, s.cat), s.whenText].filter(Boolean).join("  ·  ");
  return `<div class="spot-card">
    ${kicker ? `<span class="eyebrow">${escape(kicker)}</span>` : ""}
    <p class="spot-name">${escape(s.name)}</p>
    ${s.route ? `<p class="spot-route">${escape(s.route)}</p>` : ""}
    ${s.memo ? `<p class="spot-memo">${escape(s.memo)}</p>` : ""}
    <div class="spot-foot">
      <button type="button" class="spot-add" data-action="spot-add" data-name="${escape(s.name)}">${icon("add")}일정에 추가</button>
      <span class="spot-grow"></span>
      ${distance != null ? `<span class="spot-dist">약 ${distance >= 1000 ? (distance / 1000).toFixed(1) + "km" : distance + "m"}</span>` : ""}
      ${s.cost != null ? `<span class="spot-cost">${escape(money(s.cost, trip))}</span>` : ""}
      ${s.place ? `<a class="spot-maplink" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.place)}" target="_blank" rel="noopener">지도</a>` : ""}
    </div>
  </div>`;
}
function updateSpotsList() {
  const trip = activeTrip();
  const target = $("#spots-results");
  if (target && trip) target.innerHTML = spotsResultsHtml(trip);
}
function openSpotDayPicker(name) {
  const trip = activeTrip();
  showDialog("어느 날에 넣을까요?", `<div class="manage-actions">
    <p class="meta">${escape(name)}</p>
    ${trip.days.map(d => `<button type="button" class="button button--outline" data-action="spot-add-day" data-name="${escape(name)}" data-day="${d.index}">${String(d.index).padStart(2, "0")} · ${escape([d.date, d.weekday].filter(Boolean).join(" "))}${d.headline ? ` · ${escape(d.headline)}` : ""}</button>`).join("")}
  </div>`);
}
function addSpotToDay(spotName, nd) {
  const trip = activeTrip();
  const spot = (trip.spots || []).find(s => s.name === spotName);
  if (!spot) return;
  const cat = spot.cat || "MISC";
  const item = {
    id: "spot_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
    day: nd,
    time: suggestedTime(nd),
    cat,
    title: spot.name,
    route: spot.route || "",
    cost: spot.cost != null ? spot.cost : null,
    status: "", statusTone: "none",
    memo: spot.memo || "",
    mapQuery: spot.place || "",
    durationMinutes: model.itemDefaultDuration({ cat, title: spot.name }),
    isFixedTime: false,
    lat: spot.lat ?? null, lon: spot.lon ?? null,
    together: false, togetherMates: [],
  };
  setItems(trip, model.addItem(itemsOf(trip), item));
  closeDialog();
  closeSheet();
  toast(`${nd}일차 맨 뒤에 추가했어요`);
  render();
}

// ---- 출국 준비 · 동선 지도 · 시간 재정리 -----------------------------------

function openOfflinePrep() {
  const trip = activeTrip();
  const t = ticketsOf(trip).length;
  const r = (trip.reservations || []).length;
  $("#sheet-body").innerHTML = `
    ${sheetHeadHtml("오프라인 준비", "출국 준비", "인터넷에 연결한 상태로 한 번 열어 두면 오프라인에서도 쓸 수 있어요")}
    <div class="sheet-pad">
      <p>웹 앱은 한 번 열면 이후 오프라인에서도 동작해요.</p>
      <p class="meta detail-block">이 기기에 저장된 티켓 ${t}건 · 예약 ${r}건. 일정·쇼핑·체크리스트도 함께 저장돼요.</p>
    </div>`;
  openSheet();
}

// 일정 카드의 좌표. 항목에 lat/lon 이 있으면 그대로, 없으면 제목·검색어로 추천 장소의 좌표를 찾는다.
// (동선 거리 계산이 쓰는 것과 같은 장소 좌표 규칙 — 못 찾으면 null.)
function itemPointOf(trip) {
  const spots = (trip && Array.isArray(trip.spots)) ? trip.spots : [];
  return item => {
    if (!item) return null;
    if (item.lat != null && item.lon != null) return { lat: item.lat, lon: item.lon };
    const title = String(item.title || "").trim();
    const query = String(item.mapQuery || "").trim();
    const spot = spots.find(s => {
      if (!s || !s.name) return false;
      const point = spotPoint(s);
      return Boolean(point) && (title.includes(s.name) || query.includes(s.name) || (title.length >= 4 && s.name.includes(title.slice(0, 8))));
    });
    return spot ? spotPoint(spot) : null;
  };
}

// 길안내(5곳씩)와 같은 동선을 KML 한 장으로도 낸다. 구글 지도 경유지 제한이 없다.
// KML 버튼은 아래 openDayRoute 시트 안에 있다.
function openDayRoute(dayIndex) {
  const trip = activeTrip();
  const place = String(trip.place || "").trim();
  const routeItems = itemsOf(trip).filter(item => item.day === dayIndex).map(item => {
    const title = String(item.title || "").trim();
    const mapQuery = String(item.mapQuery || "").trim() || (title ? [title, place].filter(Boolean).join(" ") : "");
    return { ...item, mapQuery };
  });
  const { stops, segments } = model.daySegments(routeItems, dayIndex);
  if (stops.length < 2) {
    toast("동선을 보려면 지도에서 찾을 수 있는 장소가 2곳 이상 필요해요. 일정 제목을 장소 이름으로 쓰거나 지도 검색어를 입력해 주세요.");
    return;
  }
  if (segments.length === 1) { openExternal(segments[0].url); return; }
  const segmentHtml = `<p class="meta">구글 지도 길안내는 한 번에 5곳까지라 나눠서 열어요. 지금 갈 곳 하나만 보려면 일정 카드의 길찾기를 쓰세요.</p>
    ${segments.map(s => `<button type="button" class="button button--outline" data-action="route-open" data-url="${escape(s.url)}">${s.from}–${s.to}번 일정 길안내</button>`).join("")}`;
  // KML 은 폰 구글 지도에서 못 연다 — 터치 화면(폰)에서는 버튼을 내지 않는다.
  if (matchMedia("(pointer: coarse)").matches) {
    showDialog("그날 동선 지도", `<div class="manage-actions">${segmentHtml}</div>`);
    return;
  }
  const dayKml = model.buildTripKml(trip, itemsOf(trip), itemPointOf(trip), dayIndex);
  showDialog("그날 동선 지도", `<div class="manage-actions">
    ${segmentHtml}
    <button type="button" class="button button--outline" data-action="kml-download" data-day="${dayIndex}">지도 한 장으로 (KML)</button>
    <button type="button" class="button button--outline" data-action="kml-download" data-day="">전체 동선 KML</button>
    <p class="meta">${dayKml.placed
      ? `${dayKml.placed}곳을 한 장에 담아요.${dayKml.skipped ? ` 좌표를 못 찾은 ${dayKml.skipped}곳은 빠져요.` : ""}`
      : dayKml.skipped
        ? `좌표를 못 찾은 ${dayKml.skipped}곳은 담지 못해요. 일정 제목을 장소 이름으로 쓰거나 지도 검색어를 넣어 주세요.`
        : "이 날은 담을 일정이 없어요."} 구글 내 지도(PC)에서 가져오기 하면 지도 한 장에 다 보여요.</p>
  </div>`);
}

function openMatesLocate() {
  let helpSeen = false;
  try { helpSeen = localStorage.getItem("xo.matesLocateHelpSeen") === "1"; } catch {}
  try { localStorage.setItem("xo.matesLocateHelpSeen", "1"); } catch {}
  const steps = `<ol class="locate-steps">
        <li><span>구글 지도 오른쪽 위 <b>내 프로필 사진</b> → <b>위치 공유</b></span></li>
        <li><span>처음 한 번: <b>새로 공유</b> → 일행 고르기 → 기간 <b>여행 끝날 때까지</b></span></li>
        <li><span>다음부터는 위치 공유 화면에서 일행 위치를 바로 볼 수 있어요.</span></li>
      </ol>`;
  $("#sheet-body").innerHTML = `
    ${sheetHeadHtml("일행", "일행", "")}
    <div class="sheet-pad">
      <div class="manage-actions">
        <a class="button" href="https://www.google.com/maps" target="_blank" rel="noopener">${icon("map")}일행 위치 보기</a>
        <button type="button" class="button button--outline" data-action="mates-manage">일정 보내기 · 함께 편집</button>
      </div>
    </div>
    ${helpSeen
      ? `<details class="fold"><summary><span><strong>처음 켜는 방법 보기</strong></span><span class="fold-sign" aria-hidden="true"></span></summary><div class="fold-body">${steps}</div></details>`
      : `<div class="locate-guide">${steps}</div>`}`;
  openSheet();
}

// AI에게 시간 정리를 더 정확히 맡길 때의 요청 — 카드 순서는 그대로, 시작 시각만 다시.
const RECALC_AI_REQUEST = "이 날 카드 순서는 그대로 두고, 실제 이동 시간과 영업시간을 확인해 시작 시각을 다시 정리해 줘. 고정 시간 일정은 그대로, 점심은 11~14시·저녁은 17~21시 안에 두고, 맞출 수 없으면 무엇이 안 맞는지 memo 에 적어 줘.";
const ROUTE_FIX_AI_REQUEST = "이 날 카드 순서와 시간은 그대로 두고, 지금 순서에 맞게 각 일정의 route(어디서 출발하는지·이동 방법·걸리는 시간)만 다시 써 줘.";

function openRecalcPreview() {
  const trip = activeTrip();
  if (!trip) return;
  const items = itemsOf(trip);
  const before = new Map(items.map(item => [item.id, item.time]));
  const plan = model.recalculatePreview(items, day);
  const changes = plan.entries
    .map(entry => ({
      id: entry.id,
      from: before.get(entry.id) || "",
      to: model.formatTime(entry.start),
      title: entry.title,
      entry,
    }))
    .filter(change => change.from !== change.to);
  const warningLines = plan.dayWarnings.slice();
  plan.entries.forEach(entry => entry.warnings.forEach(warning => warningLines.push(`${entry.title} · ${warning}`)));
  const warnings = warningLines.length
    ? `<ul class="recalc-warnings">${warningLines.map(line => `<li class="meta">${escape(line)}</li>`).join("")}</ul>`
    : "";
  const list = changes.length
    ? `<ul class="recalc-list">${changes.map(c => {
        const travel = c.entry.travelMinutes > 0
          ? `<span class="recalc-travel meta">+이동 약 ${c.entry.travelMinutes}분</span>` : "";
        return `<li>
        <span class="recalc-from">${escape(c.from || "미정")}</span>
        <span class="recalc-arrow" aria-hidden="true">→</span>
        <span class="recalc-to">${escape(c.to)}</span>
        <span class="recalc-title">${escape(c.title)}</span>${travel}</li>`;
      }).join("")}</ul>`
    : `<p class="meta">바뀌는 일정이 없어요</p>`;
  $("#sheet-body").innerHTML = `
    ${sheetHeadHtml("일정", "시간 정리 미리보기", day + "일차 · 앞 일정 시간과 이동 시간에 맞춰 다시 계산해요")}
    <div class="sheet-pad">${warnings}${list}</div>
    <div class="ai-bottom">
      <div class="ai-bottom-row">
        <button type="button" class="text-button" data-action="recalc-cancel">취소</button>
        <button type="button" class="button--outline" data-action="recalc-ai-ask" data-day="${day}">AI에게 더 정확히 맡기기</button>
        <button type="button" class="button--primary" data-action="recalc-apply">적용</button>
      </div>
    </div>`;
  openSheet();
}

function applyRecalcPreview() {
  const trip = activeTrip();
  if (!trip) return;
  const previous = itemsOf(trip).filter(item => item.day === day).map(item => ({ id: item.id, time: item.time }));
  setItems(trip, model.recalculate(itemsOf(trip), day));
  closeSheet();
  render();
  showUndoSnackbar("시간을 정리했어요", "되돌리기", () => {
    const current = activeTrip();
    if (!current) return;
    const before = new Map(previous.map(p => [p.id, p.time]));
    setItems(current, itemsOf(current).map(item => before.has(item.id) ? { ...item, time: before.get(item.id) } : item));
    render();
    toast("시간을 되돌렸어요");
  });
}

// ---- 원본 복구 · 다른 날로 옮기기 ------------------------------------------

function confirmRestoreDay(dayIndex) {
  showDialog("원본 일정 복구", `<div class="manage-actions">
    <p class="meta">${dayIndex}일차 일정을 처음 받은 원본으로 되돌립니다. 이 날의 편집 내용은 사라집니다.</p>
    <button type="button" class="button" data-action="restore-day-confirm" data-day="${dayIndex}">복구</button>
    <button type="button" class="text-button" data-action="dialog-close">취소</button>
  </div>`);
}
function restoreDay(dayIndex) {
  const trip = activeTrip();
  const current = itemsOf(trip);
  const originalDay = (trip.items || []).filter(i => i.day === dayIndex);
  const without = current.filter(i => i.day !== dayIndex);
  const firstIndex = current.findIndex(i => i.day === dayIndex);
  let insertAt = without.length;
  if (firstIndex >= 0) insertAt = current.slice(0, firstIndex).filter(i => i.day !== dayIndex).length;
  const merged = without.slice();
  merged.splice(insertAt, 0, ...originalDay);
  setItems(trip, merged);
  closeDialog();
  render();
  toast(`${dayIndex}일차를 원본으로 되돌렸어요`);
}

function openMoveDay(item) {
  const trip = activeTrip();
  showDialog("다른 날로 옮기기", `<div class="manage-actions">
    <p class="meta">${escape(item.title)}</p>
    ${trip.days.map(d => `<button type="button" class="button button--outline" data-action="move-day-confirm" data-id="${escape(item.id)}" data-day="${d.index}">${d.index}일차 · ${escape([d.date, d.weekday].filter(Boolean).join(" "))}</button>`).join("")}
  </div>`);
}
function moveItemToDay(id, nd) {
  const trip = activeTrip();
  setItems(trip, model.moveToDay(itemsOf(trip), id, nd));
  closeDialog();
  toast(`${nd}일차로 옮겼어요`);
  render();
}

// '이곳에서 살 것 추가' — 가게 이름을 미리 채운 새 위시 편집기.
function openPrefillWishEditor(shop) {
  const trip = activeTrip();
  showDialog("살 것 추가", `<form class="editor" data-form="wish" data-id="">
    <label>품목<input name="name" maxlength="80" required></label>
    <label>예상 금액 (${escape(trip.currencyUnit || trip.currency || "")})<input name="yen" type="number" min="0" max="10000000" value=""></label>
    <label>가게<input name="shop" maxlength="80" value="${escape(shop)}"></label>
    <button class="button">추가</button></form>`);
}

// ---- 함께 / 완료 -----------------------------------------------------------

function setTogether(id, on) {
  const trip = activeTrip();
  const items = itemsOf(trip);
  const it = items.find(i => i.id === id);
  if (!it) return;
  const updated = { ...it, together: on, togetherMates: on ? (it.togetherMates || []) : [] };
  setItems(trip, model.updateItem(items, updated));
  render();
  renderItemDetail();
}
function toggleTogetherMate(id, mate) {
  const trip = activeTrip();
  const items = itemsOf(trip);
  const it = items.find(i => i.id === id);
  if (!it) return;
  const all = !it.togetherMates || it.togetherMates.length === 0;
  const current = all ? new Set(state.mates || []) : new Set(it.togetherMates);
  const next = new Set(current);
  if (next.has(mate)) next.delete(mate); else next.add(mate);
  let updated;
  if (next.size === 0) {
    updated = { ...it, together: false, togetherMates: [] };
  } else {
    const allMates = new Set(state.mates || []);
    updated = { ...it, together: true, togetherMates: next.size === allMates.size ? [] : Array.from(next) };
  }
  setItems(trip, model.updateItem(items, updated));
  render();
  renderItemDetail();
}
function toggleItemDoneState(id) {
  const trip = activeTrip();
  if (!trip) return;
  const items = itemsOf(trip);
  const item = items.find(i => i.id === id);
  if (!item) return;
  const set = doneSet(trip);
  if (item.status === "완료") {
    // 상태 자체가 완료 표시였으니, 체크를 풀면 상태도 지운다.
    set.delete(id);
    setItems(trip, model.updateItem(items, { ...item, status: "", statusTone: "none" }));
  } else {
    if (set.has(id)) set.delete(id); else set.add(id);
  }
  state.done[trip.id] = Array.from(set);
  save();
}

function detailToggleDone(id) {
  toggleItemDoneState(id);
  render();
  renderItemDetail();
}

// ---- 공용 시트 헤더 --------------------------------------------------------

function sheetHeadHtml(kicker, title, sub) {
  return `<div class="sheet-head">
    <span class="kicker accent" style="letter-spacing:2px">${escape(kicker)}</span>
    <div class="sheet-title-row">
      <h2 id="sheet-title">${escape(title)}</h2>
      <button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">${icon("close")}</button>
    </div>
    ${sub ? `<p class="sheet-sub">${escape(sub)}</p>` : ""}
  </div>`;
}

// ---- 편집기 (기존) ---------------------------------------------------------

function suggestedTime(dayIndex) {
  const trip = activeTrip();
  const dayItems = itemsOf(trip).filter(i => i.day === dayIndex);
  const last = dayItems[dayItems.length - 1];
  if (!last) return "09:00";
  const start = model.parseTime(last.time);
  if (start == null) return "09:00";
  const gap = (last.durationMinutes || model.itemDefaultDuration(last)) + model.bufferAfter(last.cat);
  // 심야(00:00–04:59)에 시작하는 일정은 자정을 넘겨도 그대로 감는다.
  if (start < 300) return model.formatTime(start + gap);
  // 자정을 넘기면 23:30과 마지막 일정의 시작 시각 중 늦은 쪽으로 멈춘다.
  if (start + gap >= 24 * 60) {
    const clamped = Math.max(23 * 60 + 30, start);
    return model.formatTime(clamped);
  }
  return model.formatTime(start + gap);
}

function openItemEditor(item) {
  const trip = activeTrip();
  const isNew = !item;
  const value = item || {
    day, time: suggestedTime(day), cat: (categoriesOf(trip).find(c => c.key === "MISC") || categoriesOf(trip)[0] || {}).key || "MISC", title: "", route: "",
    memo: "", mapQuery: "", nameLocal: "", address: "", cost: null, durationMinutes: 30, isFixedTime: false, together: false,
  };
  showDialog(isNew ? "일정 추가" : "일정 수정", `<form class="editor item-editor" data-form="item" data-id="${escape(item?.id || "")}">
    <div class="item-editor-fields">
      <label>제목<input name="title" maxlength="150" value="${escape(value.title)}" placeholder="예: 센소지 구경" required></label>
      <div class="editor-columns">
        <label>시간<input name="time" type="time" value="${escape(value.time || "")}"></label>
        <label>일차<select name="day">${(trip.days.length ? trip.days : [{ index: 1 }]).map(d => `<option value="${d.index}" ${d.index === value.day ? "selected" : ""}>${d.index}일차</option>`).join("")}</select></label>
      </div>
      <label>카테고리<select name="cat">${categoriesOf(trip).map(c => `<option value="${escape(c.key)}" ${c.key === value.cat ? "selected" : ""}>${escape(c.label)}</option>`).join("")}</select></label>
      <label>메모<textarea name="memo" rows="2" maxlength="1000" placeholder="예: 입구에서 만나기">${escape(value.memo)}</textarea></label>
      <label class="inline"><input type="checkbox" name="together" ${value.together ? "checked" : ""}> 일행과 함께하는 일정</label>
      <details class="item-editor-more">
        <summary>더 보기</summary>
        <div class="item-editor-options">
          <label>이동 경로<input name="route" maxlength="300" value="${escape(value.route)}" placeholder="예: 아사쿠사역에서 도보 5분"></label>
          <label>지도 검색어<input name="mapQuery" maxlength="300" value="${escape(value.mapQuery)}" placeholder="예: 센소지 또는 주소"></label>
          <label>현지어 이름 (택시·점원에게 보여 줄 이름)<input name="nameLocal" maxlength="300" value="${escape(value.nameLocal || "")}" placeholder="예: 伏見稲荷大社"></label>
          <label>현지 주소<input name="address" maxlength="300" value="${escape(value.address || "")}" placeholder="예: 京都市伏見区深草藪之内町68"></label>
          <div class="editor-columns">
            <label>비용<input name="cost" type="number" min="0" max="100000000" value="${value.cost != null ? value.cost : ""}" placeholder="예: 1500"></label>
            <label>소요 시간(분)<input name="duration" type="number" min="1" max="1440" value="${value.durationMinutes || model.defaultDuration(value.cat)}"></label>
          </div>
          <label class="inline"><input type="checkbox" name="fixed" ${value.isFixedTime ? "checked" : ""}> 고정 시간</label>
          <p class="meta">시간을 자동으로 정리할 때 이 일정의 시간은 그대로 유지돼요.</p>
        </div>
      </details>
      ${isNew ? "" : `<button type="button" class="remove" data-action="item-delete" data-id="${escape(item.id)}">일정 삭제</button>`}
    </div>
    <footer class="item-editor-footer">
      <button type="button" class="button--outline" data-action="dialog-close">취소</button>
      <button type="submit" class="button">${isNew ? "추가" : "저장"}</button>
    </footer>
  </form>`);
  $(".item-editor").addEventListener("invalid", event => {
    const details = event.target.closest("details");
    if (details) details.open = true;
  }, true);
}

function deleteItem(id) {
  const trip = activeTrip();
  const unsold = trip ? wishOf(trip).filter(w => w && !w.purchased && String(w.id || "").startsWith("wish_s_" + id + "_")) : [];
  const ask = "이 일정을 삭제할까요?" + (unsold.length ? `\n이 일정의 살 것 ${unsold.length}개도 함께 지워요.` : "");
  if (!window.confirm(ask)) return;
  setItems(trip, model.removeItem(itemsOf(trip), id));
  if (unsold.length) {
    const gone = new Set(unsold.map(w => w.id));
    state.wishlist[trip.id] = wishOf(trip).filter(w => !gone.has(w.id));
    save();
  }
  closeDialog();
  render();
}
function moveItem(id, dir) {
  const trip = activeTrip();
  const items = itemsOf(trip);
  const dayItems = items.filter(i => i.day === day);
  const from = dayItems.findIndex(i => i.id === id);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= dayItems.length) return;
  setItems(trip, model.reorder(items, day, from, to));
  timeOrderDismissed.delete(`${trip.id}:${day}`);
  render();
  autoRouteFix(trip.id, day);
}
function toggleDone(id) {
  toggleItemDoneState(id);
  closeDialog();
  render();
}

// ---- 끌어서 순서 바꾸기 -----------------------------------------------------
// render() 마다 카드 DOM 이 새로 그려지므로 document 위임으로 pointer 이벤트를 받는다.

function startDragPress() {
  const d = dragPress;
  if (!d || d.active) return;
  d.active = true;
  d.li.classList.add("dragging");
  d.li.style.transform = "translateY(0px)";
  try { d.li.setPointerCapture(d.pointerId); } catch {}
  navigator.vibrate?.(20);
}

function cancelDragPress() {
  if (!dragPress) return;
  clearTimeout(dragPress.timer);
  dragPress = null;
}

// 끈 직후 따라오는 click 한 번만 삼킨다(카드 열기·완료 체크 방지).
function blockNextClick() {
  const swallow = event => {
    if (!event.target.closest?.(".timeline")) return; // 일정 밖 버튼(되돌리기·날짜 탭)은 막지 않는다.
    event.preventDefault(); event.stopPropagation();
  };
  document.addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(() => document.removeEventListener("click", swallow, true), 350);
}

// 방금 놓기 전 그날 순서(previousIds)로 그날 카드만 되돌린다.
// 추가·삭제·시간·다른 날 편집은 그대로. 되돌리면 경로 문구 제안도 닫는다.
function restoreDayOrder(tripId, dayIndex, previousIds) {
  const current = activeTrip();
  if (!current || current.id !== tripId) return;
  const rank = new Map(previousIds.map((id, i) => [id, i]));
  const all = itemsOf(current);
  const dayItems = all.filter(i => i.day === dayIndex)
    .sort((a, b) => (rank.get(a.id) ?? previousIds.length) - (rank.get(b.id) ?? previousIds.length));
  let k = 0;
  setItems(current, all.map(i => i.day === dayIndex ? dayItems[k++] : i));
  routeFixKey = null;
  routeFixToken++;
  routeFixBusyKey = null;
  render();
  toast("이전 순서로 되돌렸어요");
}

// 짧은 문자열 해시 — 같은 상태로 두 번 부르지 않게 하는 기기 저장 키용.
function shortHash(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
}

// 그날 옛 순서 기준 출발지 문구가 남았고 아직 안 맞춰 본 상태면 그 키, 아니면 "".
function staleRouteKey(trip, dayIndex) {
  if (routeFixBusyKey || model.dayOutOfTimeOrder(itemsOf(trip), dayIndex)) return "";
  const key = staleRouteSignature(trip, dayIndex);
  return key && !routeCheckSeen(key) ? key : "";
}
// 그날 어긋난 카드=문구 로 만든 키(없으면 "").
function staleRouteSignature(trip, dayIndex) {
  if (!trip) return "";
  const items = itemsOf(trip);
  const stale = model.staleRouteIds(items, dayIndex);
  if (!stale.length) return "";
  const text = stale.map(id => {
    const item = items.find(entry => entry.id === id);
    return id + "=" + ((item && item.route) || "");
  }).join("|");
  return `${trip.id}:${dayIndex}:` + shortHash(text);
}

// 이미 출발지 문구를 맞추기 시작한 날 키. 기기에 최근 100개만 남긴다.
function routeCheckSeen(key) {
  try {
    const saved = JSON.parse(localStorage.getItem("xo-trip-route-checked") || "[]");
    return Array.isArray(saved) && saved.includes(key);
  } catch { return false; }
}
function markRouteChecked(key) {
  try {
    const saved = JSON.parse(localStorage.getItem("xo-trip-route-checked") || "[]");
    const list = (Array.isArray(saved) ? saved : []).filter(old => old !== key);
    list.push(key);
    localStorage.setItem("xo-trip-route-checked", JSON.stringify(list.slice(-100)));
  } catch {}
}

// 순서가 바뀐 날의 출발지·이동 문구(route)만 AI 가 다시 쓰게 하고 그것만 적용한다.
// 로그인 안 됨·오프라인·실패·그 사이 순서가 또 바뀜 → 손으로 누르는 안내(routeFixKey)로 돌아간다.
async function autoRouteFix(tripId, dayIndex) {
  const key = `${tripId}:${dayIndex}`;
  // shortcut: 요청은 한 번에 한 날만 — 3초 안에 다른 날을 옮기면 앞 날은 안내 없이 건너뛴다. 불편하면 날별 토큰으로.
  const token = ++routeFixToken;
  if (!(globalThis.XO_CLOUD && XO_CLOUD.session()) || !navigator.onLine) { routeFixBusyKey = null; routeFixKey = key; render(); return; }
  routeFixKey = null; routeFixBusyKey = key; render();
  const snapshot = list => list.filter(i => i.day === dayIndex).map(i => i.id + "@" + i.time + "@" + (i.route || "")).join(); // 기다리는 사이 손으로 고친 문구도 덮어쓰지 않게 route 까지 본다
  let fallback = false;
  try {
    await new Promise(resolve => setTimeout(resolve, 3000)); // 잇따라 옮기면 마지막 것만 보낸다
    if (token !== routeFixToken) return;
    const trip = activeTrip();
    if (!trip || trip.id !== tripId) return;
    const sent = snapshot(itemsOf(trip));
    const answer = await XO_AI_CALL.call("patch", XO_AI_PATCH.promptData(trip, itemsOf(trip), [], dayIndex), model.routeFixRequest(itemsOf(trip), dayIndex));
    if (token !== routeFixToken) return;
    const current = activeTrip();
    if (!current || current.id !== tripId) return;
    if (snapshot(itemsOf(current)) !== sent) { fallback = true; return; }
    const changes = XO_AI_PATCH.routeChanges(answer, current, itemsOf(current), dayIndex);
    if (!changes) { fallback = true; return; }
    // AI 가 안 고쳤는데 어긋난 문구가 남았으면 손으로 누르는 안내를 띄운다.
    if (!changes.size) { fallback = !!staleRouteSignature(current, dayIndex); return; }
    const before = new Map(itemsOf(current).filter(i => changes.has(i.id)).map(i => [i.id, String(i.route || "")]));
    setItems(current, itemsOf(current).map(i => changes.has(i.id) ? { ...i, route: changes.get(i.id) } : i));
    // AI 가 고친 뒤에도 어긋나 보이는 상태는 맞춰 본 것으로 남긴다 — 같은 날을 되풀이해 부르지 않게.
    const leftKey = staleRouteSignature(activeTrip(), dayIndex);
    if (leftKey) { markRouteChecked(leftKey); fallback = true; }
    render();
    showUndoSnackbar(`출발지 문구 ${changes.size}곳을 맞췄어요`, "되돌리기", () => {
      const now = activeTrip();
      if (!now || now.id !== tripId) return;
      // AI 가 쓴 문구 그대로인 것만 되돌린다 — 그 뒤 손으로 고친 문구는 둔다.
      setItems(now, itemsOf(now).map(i => before.has(i.id) && i.route === changes.get(i.id) ? { ...i, route: before.get(i.id) } : i));
      render();
      toast("출발지 문구를 되돌렸어요");
    }, 10000);
  } catch (error) {
    fallback = token === routeFixToken;
  } finally {
    if (token === routeFixToken) { routeFixBusyKey = null; if (fallback) routeFixKey = key; render(); }
  }
}

function finishDrag(commit) {
  const d = dragPress;
  if (!d) return;
  clearTimeout(d.timer);
  dragPress = null;
  d.li.classList.remove("dragging");
  d.li.style.transform = "";
  if (!commit) return;
  blockNextClick();
  if (d.to === d.from) return;
  const trip = activeTrip();
  // 끄는 사이 화면이 다시 그려졌거나 여행·날짜가 바뀌었으면 시작 때 index 가 틀릴 수 있어 버린다.
  if (!trip || !d.li.isConnected || trip.id !== d.tripId || day !== d.day) return;
  const tripId = trip.id, dragDay = day;
  const previous = itemsOf(trip).filter(i => i.day === dragDay).map(i => i.id);
  setItems(trip, model.reorder(itemsOf(trip), dragDay, d.from, d.to));
  timeOrderDismissed.delete(`${tripId}:${dragDay}`);
  render();
  showUndoSnackbar("순서 바꿨어요", "되돌리기", () => restoreDayOrder(tripId, dragDay, previous), 10000);
  autoRouteFix(tripId, dragDay);
}

// ---- 이벤트 (새 동작) ------------------------------------------------------

document.addEventListener("pointerdown", event => {
  if (editing || event.button > 0 || !event.isPrimary || dragPress) return;
  const li = event.target.closest(".timeline li");
  if (!li) return;
  const lis = Array.from(li.parentNode.children);
  dragPress = {
    li, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
    tripId: activeTrip()?.id, day,
    from: lis.indexOf(li), to: lis.indexOf(li), active: false, dy: 0,
    centers: lis.map(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; }),
    timer: setTimeout(startDragPress, 450),
  };
});

document.addEventListener("pointermove", event => {
  const d = dragPress;
  if (!d || event.pointerId !== d.pointerId) return;
  if (!d.active) {
    // 누른 뒤 450ms 안에 8px 넘게 움직이면 스크롤로 보고 끌기를 포기한다.
    if (Math.hypot(event.clientX - d.startX, event.clientY - d.startY) > 8) cancelDragPress();
    return;
  }
  d.dy = event.clientY - d.startY;
  d.li.style.transform = `translateY(${d.dy}px)`;
  const center = d.centers[d.from] + d.dy;
  let to = 0;
  d.centers.forEach((c, i) => { if (i !== d.from && c < center) to++; });
  d.to = to;
});

document.addEventListener("pointerup", event => {
  if (!dragPress || event.pointerId !== dragPress.pointerId) return;
  if (dragPress.active) finishDrag(true);
  else cancelDragPress();
});

document.addEventListener("pointercancel", event => {
  if (!dragPress || event.pointerId !== dragPress.pointerId) return;
  if (dragPress.active) finishDrag(false);
  else cancelDragPress();
});

// 끄는 동안만 페이지 스크롤을 막는다.
document.addEventListener("touchmove", event => {
  if (dragPress?.active) event.preventDefault();
}, { passive: false });

document.addEventListener("contextmenu", event => {
  if (dragPress?.active) event.preventDefault();
});

document.addEventListener("click", event => {
  const btn = event.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  const trip = activeTrip();
  switch (action) {
    case "status-toggle": statusOpen = !statusOpen; render(); break;
    case "more-menu": openMoreMenu(); break;
    case "spots-open": closeDialog(); openSpots(); break;
    case "day-route": openDayRoute(day); break;
    case "mates-locate": closeDialog(); openMatesLocate(); break;
    case "mates-manage": managerPanel = "people"; openManage(); $("#sheet-body [data-panel='people']")?.scrollIntoView({ block: "start" }); break;
    case "offline-prep": closeDialog(); openOfflinePrep(); break;
    case "print-pdf": {
      closeDialog();
      if (!trip) break;
      const frame = document.createElement("iframe");
      frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
      // 60초 타이머는 afterprint 가 오지 않는 브라우저에서 iframe 이 남지 않게 한다.
      const remove = () => frame.remove();
      frame.addEventListener("load", () => {
        frame.contentWindow.addEventListener("afterprint", remove, { once: true });
        frame.contentWindow.print();
      }, { once: true });
      frame.srcdoc = model.buildPrintHtml(trip, itemsOf(trip));
      document.body.appendChild(frame);
      setTimeout(remove, 60000);
      toast("인쇄 화면에서 'PDF로 저장'을 고르세요");
      break;
    }
    case "flag-toggle":
      flagOpenDay = flagOpenDay === Number(btn.dataset.day) ? null : Number(btn.dataset.day);
      render();
      break;
    case "flag-clear": clearItemFlag(btn.dataset.id); break;
    case "recalc-day": closeDialog(); openRecalcPreview(); break;
    case "recalc-apply": applyRecalcPreview(); break;
    case "recalc-cancel": closeSheet(); break;
    case "recalc-ai-ask":
      closeSheet();
      XO_AI_ASK.open(Number(btn.dataset.day), RECALC_AI_REQUEST);
      break;
    case "time-order-dismiss":
      timeOrderDismissed.add(`${trip.id}:${day}`);
      render();
      break;
    case "time-order-sort": {
      if (!trip) break;
      const tripId = trip.id, sortDay = day;
      const previous = itemsOf(trip).filter(i => i.day === sortDay).map(i => i.id);
      setItems(trip, model.sortDayByTime(itemsOf(trip), sortDay));
      render();
      showUndoSnackbar("순서 바꿨어요", "되돌리기", () => restoreDayOrder(tripId, sortDay, previous), 10000);
      autoRouteFix(tripId, sortDay);
      break;
    }
    case "route-fix-ai":
      routeFixKey = null;
      render();
      { const t = activeTrip(); XO_AI_ASK.open(day, t ? model.routeFixRequest(itemsOf(t), day) : ROUTE_FIX_AI_REQUEST); }
      break;
    case "route-fix-dismiss":
      routeFixKey = null;
      render();
      break;
    case "restore-day": confirmRestoreDay(day); break;
    case "restore-day-confirm": restoreDay(Number(btn.dataset.day)); break;
    case "spots-filter": spotsFilterIndex = Number(btn.dataset.index); updateSpotsList(); break;
    case "spots-nearby": spotsNearby = !spotsNearby; updateSpotsList(); break;
    case "spot-add": openSpotDayPicker(btn.dataset.name); break;
    case "spot-add-day": addSpotToDay(btn.dataset.name, Number(btn.dataset.day)); break;
    case "detail-edit": {
      closeSheet();
      const it = trip ? itemsOf(trip).find(i => i.id === btn.dataset.id) : null;
      if (it) openItemEditor(it);
      break;
    }
    case "detail-delete": { closeSheet(); deleteItem(btn.dataset.id); break; }
    case "detail-done": detailToggleDone(btn.dataset.id); break;
    case "detail-move": {
      const it = trip ? itemsOf(trip).find(i => i.id === btn.dataset.id) : null;
      closeSheet();
      if (it) openMoveDay(it);
      break;
    }
    case "move-day-confirm": moveItemToDay(btn.dataset.id, Number(btn.dataset.day)); break;
    case "together-toggle": setTogether(btn.dataset.id, btn.dataset.on === "true"); break;
    case "together-mate": toggleTogetherMate(btn.dataset.id, btn.dataset.mate); break;
    case "detail-phrases": {
      const focusId = detailId;
      detailId = null;
      openPhrases(focusId);
      break;
    }
    case "show-staff": showStaffFor(btn.dataset.id); break;
    case "detail-add-wish": {
      const it = trip ? itemsOf(trip).find(i => i.id === btn.dataset.id) : null;
      detailId = null;
      closeSheet();
      if (it) openPrefillWishEditor(placeLabelOf(it));
      break;
    }
    case "detail-buy": {
      const w = trip ? wishOf(trip).find(x => x.id === btn.dataset.id) : null;
      closeSheet();
      if (w) openPurchase(w);
      break;
    }
    case "summary-card": toast("웹 버전에서는 아직 요약 카드를 만들 수 없어요."); break;
  }
});

document.addEventListener("input", event => {
  const control = event.target;
  if (control.matches("[data-spots-query]")) {
    spotsQuery = control.value;
    updateSpotsList();
  }
});

// 일정 저장은 app.js가 폼에서 읽을 필드를 정해 두고 처리한다. 여기서 추가한
// 현지어 이름·주소도 함께 저장되도록, 제출 직전에 그 값을 현재 일정에 실어 둔다.
// app.js는 기존 일정 값을 펼쳐 쓰므로 두 필드가 그대로 남는다. 새 일정은 같은 id로
// 자리를 하나 만들어 두어 app.js가 '기존 일정'으로 보고 채우게 한다(저장은 app.js가 한 번만).
document.addEventListener("submit", event => {
  const form = event.target;
  if (!form || form.dataset.form !== "item") return;
  const trip = activeTrip();
  if (!trip) return;
  const values = new FormData(form);
  const nameLocal = String(values.get("nameLocal") || "").trim();
  const address = String(values.get("address") || "").trim();
  const items = itemsOf(trip);
  const id = form.dataset.id;
  const existing = id ? items.find(item => item.id === id) : null;
  if (existing) {
    state.items[trip.id] = model.updateItem(items, { ...existing, nameLocal, address });
    return;
  }
  const newId = "web_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  form.dataset.id = newId;
  state.items[trip.id] = model.addItem(items, {
    id: newId, day: Number(values.get("day")) || 1, nameLocal, address,
  });
}, true);

document.querySelector("#sheet").addEventListener("close", () => { detailId = null; });
