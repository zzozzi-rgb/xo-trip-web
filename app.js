"use strict";

const model = globalThis.XO_MODEL;
const STORAGE_KEY = "xo-trip-web-v2";
const PAGES = ["explore", "schedule", "shopping", "passes"];
const STORE_SUGGESTIONS = ["돈키호테", "빔즈", "신주쿠 카메라샵", "마츠모토키요시", "편의점"];

const CAT_FALLBACK = {
  MEAL: "식사", COFFEE: "커피", CAFE: "카페", DRINK: "술", MOVE: "이동", SHOP: "쇼핑",
  SEE: "명소", ART: "미술", WALK: "산책", STAY: "숙소", CAMERA: "카메라", PHOTO: "사진",
  CLOTHES: "옷", ARCH: "건축", JAZZ: "째즈", TEMPLE: "사원", MARKET: "시장", MASSAGE: "마사지",
};
const DEFAULT_CATEGORIES = [
  { key: "MEAL", label: "식사" }, { key: "COFFEE", label: "커피" }, { key: "SEE", label: "명소" },
  { key: "MOVE", label: "이동" }, { key: "STAY", label: "숙소" }, { key: "SHOP", label: "쇼핑" },
  { key: "MISC", label: "기타" },
];

const CURRENCY_SIGN = { JPY: "¥", EUR: "€", THB: "฿", USD: "$", GBP: "£", CNY: "¥", TWD: "NT$", VND: "₫", KRW: "₩", AUD: "A$", SGD: "S$", HKD: "HK$" };
const TYPE_LABEL = { flight: "항공", booking: "예약", internet: "인터넷", coupon: "쿠폰", other: "기타" };

function $(selector, root = document) { return root.querySelector(selector); }

// ---- 상태 ---------------------------------------------------------------

function obj(value) { return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
function arr(value) { return Array.isArray(value) ? value : []; }

function readState() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; }
}
function normalizeState(raw) {
  return {
    activeTripId: typeof raw.activeTripId === "string" ? raw.activeTripId : null,
    trips: obj(raw.trips),
    items: obj(raw.items),
    tickets: obj(raw.tickets),
    done: obj(raw.done),
    checklist: obj(raw.checklist),
    wishlist: obj(raw.wishlist),
    duty: obj(raw.duty),
    mates: arr(raw.mates).filter(m => typeof m === "string" && m.trim()),
  };
}

let state = normalizeState(readState());
let day = 1;
let editing = false;
let shopTab = "wish";
let spotFilter = 0;
let helpQuery = "";
let currentMate = "";
let mateSelected = new Set();
let currentCard = null;

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    window.alert("브라우저 저장 공간이 부족하거나 사용할 수 없습니다. 여행 관리에서 JSON 파일로 백업해 주세요.");
    return false;
  }
}

// ---- 여행 · 데이터 -------------------------------------------------------

function trips() {
  return Object.keys(state.trips).map(id => {
    try { return model.parseTrip(state.trips[id]); } catch { return null; }
  }).filter(Boolean);
}
function activeTrip() {
  if (state.activeTripId && state.trips[state.activeTripId]) {
    try { return model.parseTrip(state.trips[state.activeTripId]); } catch {}
  }
  return trips()[0] || null;
}
function itemsOf(trip) { return Object.hasOwn(state.items, trip.id) ? arr(state.items[trip.id]) : arr(trip.items); }
function ticketsOf(trip) { return Object.hasOwn(state.tickets, trip.id) ? arr(state.tickets[trip.id]) : arr(trip.tickets); }
function wishOf(trip) { return arr(state.wishlist[trip.id]).map(model.normalizeWish); }
function dutyOf(trip) { return arr(state.duty[trip.id]).map(model.normalizeDuty); }
function doneSet(trip) { return new Set(arr(state.done[trip.id])); }
function checklistMap(trip) { return obj(state.checklist[trip.id]); }
function setItems(trip, items) { state.items[trip.id] = items; save(); }

function catLabel(trip, key) {
  const found = trip.categories.find(c => c.key === key);
  if (found) return found.label;
  return CAT_FALLBACK[String(key).toUpperCase()] || key;
}
function categoriesOf(trip) { return trip.categories.length ? trip.categories : DEFAULT_CATEGORIES; }

// ---- 도우미 -------------------------------------------------------------

function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));
}
function safeUrl(value) {
  const url = String(value || "").trim();
  return /^https?:\/\//i.test(url) ? url : "";
}
function openExternal(url) {
  const safe = safeUrl(url);
  if (safe) window.open(safe, "_blank", "noopener");
}
function download(name, data, type = "application/json") {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function fileSafe(value) {
  return String(value).replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 40);
}
function moneySign(amount, trip) {
  if (amount == null) return "";
  const sign = trip.currencySymbol || CURRENCY_SIGN[trip.currency || ""] || "";
  const num = Number(amount).toLocaleString("en-US", { maximumFractionDigits: 0 });
  return sign ? sign + num : (trip.currencyUnit ? num + trip.currencyUnit : num);
}
function money(amount, trip) { return model.money(amount, trip); }
function krw(amount, trip) { return model.krw(amount, trip); }
function bold(text) { return escape(text).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); }
function langMap(code) {
  switch (String(code || "").toLowerCase()) {
    case "ja": return "ja-JP";
    case "fr": return "fr-FR";
    case "th": return "th-TH";
    case "en": return "en-US";
    case "zh": return "zh-CN";
    case "vi": return "vi-VN";
    case "es": return "es-ES";
    case "de": return "de-DE";
    default: return code;
  }
}
function pinColor(key) {
  const u = String(key).toUpperCase();
  if (["MEAL", "COFFEE", "CAFE", "DRINK", "JAZZ"].includes(u)) return "#c96a2e";
  if (u === "MOVE") return "#4a6fa5";
  if (u === "STAY") return "#5b4a8a";
  return "#315f61";
}
function suggestedTime(dayIndex) {
  const trip = activeTrip();
  const dayItems = itemsOf(trip).filter(i => i.day === dayIndex);
  const last = dayItems[dayItems.length - 1];
  if (!last) return "09:00";
  const start = model.parseTime(last.time);
  if (start == null) return "09:00";
  return model.formatTime(start + (last.durationMinutes || model.defaultDuration(last.cat)) + model.bufferAfter(last.cat));
}

// ---- 라우팅 · 렌더 -------------------------------------------------------

function route() {
  const name = location.hash.slice(1);
  return PAGES.includes(name) ? name : (trips().length ? "schedule" : "explore");
}
function navigate(name) {
  if (location.hash === "#" + name) render();
  else location.hash = name;
}

function render() {
  const name = route();
  const trip = activeTrip();
  document.querySelectorAll("nav a").forEach(a => {
    if (a.getAttribute("href") === "#" + name) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const picker = $("#trip");
  picker.innerHTML = '<option value="">여행 선택</option>' +
    trips().map(t => `<option value="${escape(t.id)}">${escape(t.title)}</option>`).join("");
  picker.value = trip ? trip.id : "";
  $("#topbar-trip").innerHTML = trip
    ? `<span class="eyebrow">${escape(trip.place || trip.dateRange || "")}</span><strong>${escape(trip.title)}</strong>`
    : "";
  let html;
  if (!trip) html = emptyState();
  else if (name === "explore") html = explorePage(trip);
  else if (name === "schedule") html = schedulePage(trip);
  else if (name === "shopping") html = shoppingPage(trip);
  else html = passesPage(trip);
  $("#content").innerHTML = html;
}

function emptyState() {
  return `<section class="hero empty-state"><div class="hero-content">
    <span class="eyebrow">XO TRIP</span>
    <h1>열린 여행이 없어요</h1>
    <p>여행 JSON 파일을 불러오거나 붙여넣고, 새 여행을 만들 수 있어요.</p>
    <div class="empty-actions">
      <label class="button file-button">여행 JSON 불러오기<input type="file" accept=".json,application/json" data-import hidden></label>
      <button type="button" class="button" data-action="paste-json">JSON 붙여넣기</button>
      <button type="button" class="button" data-action="new-trip">새 여행 만들기</button>
    </div></div></section>`;
}

// ---- 탐색(안내) ---------------------------------------------------------

function explorePage(trip) {
  const parts = [];
  parts.push(`<header class="pagehead"><div><span class="eyebrow">${escape(trip.place || "여행 안내")}</span><h1>${escape(trip.title)}</h1></div></header>`);
  parts.push(summaryCard(trip));
  if (safeUrl(trip.mapUrl)) {
    parts.push(`<a class="card map-card" href="${escape(safeUrl(trip.mapUrl))}" target="_blank" rel="noopener">
      <div><span class="eyebrow">구글 내 지도</span><strong>${escape(trip.mapTitle || "내 지도")}</strong>${trip.mapNote ? `<p class="meta">${escape(trip.mapNote)}</p>` : ""}</div>
      <span class="arrow" aria-hidden="true">→</span></a>`);
  }
  if (trip.guides.length) parts.push(`<section class="section"><h2>현지 필수 가이드</h2>${trip.guides.map(g => sectionCard(g, true)).join("")}</section>`);
  if (trip.sections.length) parts.push(`<section class="section"><h2>조사 자료</h2>${trip.sections.map(s => sectionCard(s, false)).join("")}</section>`);
  if (trip.checklist.length) parts.push(checklistCard(trip, "출발 전 체크리스트", trip.checklist, "chk:"));
  if (trip.packing.length) parts.push(checklistCard(trip, "짐 · 반입 체크리스트", trip.packing, "pack:"));
  if (trip.costs.length || trip.costHeadline || trip.costNotes.length) parts.push(costCard(trip));
  if (trip.emergency.length) parts.push(emergencyCard(trip));
  if (trip.spots.length) parts.push(spotsCard(trip));
  if (trip.sources) parts.push(`<section class="section"><p class="meta sources">${escape(trip.sources)}</p></section>`);
  return parts.join("");
}

function summaryCard(trip) {
  const rows = [];
  if (trip.dateRange) rows.push(`<div><span class="k">일정</span><span class="v">${escape(trip.dateRange)}</span></div>`);
  if (trip.stay) rows.push(`<div><span class="k">숙소</span><span class="v">${escape(trip.stay)}</span></div>`);
  let currency = trip.currency || "";
  if (trip.currencyUnit && trip.currencyUnit !== currency) currency += (currency ? " · " : "") + trip.currencyUnit;
  if (trip.krwPerUnit > 0) currency += ` · 1${trip.currencyUnit || trip.currency || "단위"}≈${trip.krwPerUnit}원`;
  if (currency) rows.push(`<div><span class="k">통화</span><span class="v">${escape(currency)}</span></div>`);
  return `<section class="hero summary"><div class="hero-content">
    <span class="eyebrow">여행 요약</span><h2>${escape(trip.title)}</h2>
    ${rows.length ? `<div class="summary-rows">${rows.join("")}</div>` : ""}</div></section>`;
}

function sectionCard(section, open) {
  return `<details class="fold" ${open ? "open" : ""}>
    <summary><span><strong>${escape(section.title)}</strong>${section.kicker ? `<small class="meta">${escape(section.kicker)}</small>` : ""}</span><span class="fold-sign" aria-hidden="true"></span></summary>
    <div class="fold-body">
      ${section.bullets.length ? `<ul class="bullets">${section.bullets.map(b => `<li>${escape(b)}</li>`).join("")}</ul>` : ""}
      ${actionButton(section)}</div></details>`;
}
function actionButton(section) {
  const url = safeUrl(section.actionUrl);
  if (!url) return "";
  return `<a class="button small" href="${escape(url)}" target="_blank" rel="noopener">${escape(section.actionLabel || "열기")}</a>`;
}

function checklistCard(trip, title, list, prefix) {
  const map = checklistMap(trip);
  const done = list.filter(i => map[prefix + i.key]).length;
  return `<section class="section"><h2>${escape(title)} <span class="count">${done}/${list.length}</span></h2>
    <div class="card"><ul class="checks">${list.map(i => {
      const key = prefix + i.key;
      const on = !!map[key];
      return `<li><button type="button" class="checkrow" data-action="checklist" data-key="${escape(key)}" role="checkbox" aria-checked="${on}">
        <span class="box" aria-hidden="true">${on ? "✓" : ""}</span><span class="txt">${escape(i.text)}</span>${i.due ? `<small class="meta due">${escape(i.due)}</small>` : ""}</button></li>`;
    }).join("")}</ul></div></section>`;
}

function costCard(trip) {
  return `<section class="section"><h2>비용 요약</h2><div class="card cost-card">
    ${trip.costHeadline ? `<h3 class="cost-headline">${escape(trip.costHeadline)}</h3>` : ""}
    ${trip.costNotes.map(n => `<p class="meta">${escape(n)}</p>`).join("")}
    <table class="costs"><tbody>${trip.costs.map(r => {
      const amount = r.amount == null ? "" : (r.amount === 0 ? "미정" : Number(r.amount).toLocaleString() + (r.unit || ""));
      return `<tr><td>${escape(r.label)}${r.note ? `<small class="meta">${escape(r.note)}</small>` : ""}</td><td class="num">${escape(amount)}</td></tr>`;
    }).join("")}</tbody></table></div></section>`;
}

function emergencyCard(trip) {
  return `<section class="section"><h2>긴급 연락처</h2><div class="card"><ul class="emergency">${trip.emergency.map(c => `<li>
    <div class="em-info"><strong>${escape(c.label)}</strong>${c.number ? `<button type="button" class="num" data-action="copy" data-copy="${escape(c.number)}">${escape(c.number)}</button>` : ""}${c.note ? `<small class="meta">${escape(c.note)}</small>` : ""}</div>
    ${c.number ? `<a class="call" href="tel:${escape(encodeURIComponent(c.number))}">전화</a>` : ""}</li>`).join("")}</ul></div></section>`;
}

function spotsCard(trip) {
  const filters = trip.filters.length ? trip.filters : [{ label: "전체", cats: [] }];
  if (spotFilter >= filters.length) spotFilter = 0;
  const filter = filters[spotFilter];
  const results = trip.spots.filter(s => !filter.cats.length || filter.cats.includes(s.cat));
  return `<section class="section"><h2>가 볼 곳 <span class="count">${results.length}</span></h2>
    <div class="chips">${filters.map((f, i) => `<button type="button" class="chip ${i === spotFilter ? "on" : ""}" data-action="spot-filter" data-index="${i}">${escape(f.label)}</button>`).join("")}</div>
    ${results.length ? `<ul class="spots">${results.map(s => spotCard(trip, s)).join("")}</ul>` : `<p class="empty">해당하는 스팟이 없습니다.</p>`}</section>`;
}
function spotCard(trip, s) {
  return `<li class="card spot">
    <span class="eyebrow">${escape([catLabel(trip, s.cat), s.whenText].filter(Boolean).join(" · "))}</span>
    <strong>${escape(s.name)}</strong>
    ${s.route ? `<p class="meta">${escape(s.route)}</p>` : ""}${s.memo ? `<p class="meta">${escape(s.memo)}</p>` : ""}
    <div class="spot-foot">${s.cost != null ? `<span class="num">${escape(money(s.cost, trip))}</span>` : ""}${s.place ? `<a class="maplink" href="${escape("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(s.place))}" target="_blank" rel="noopener">지도</a>` : ""}</div></li>`;
}

// ---- 일정 ----------------------------------------------------------------

function schedulePage(trip) {
  const items = itemsOf(trip);
  const done = doneSet(trip);
  if (!trip.days.length) day = 1;
  else if (!trip.days.some(d => d.index === day)) day = trip.days[0].index;
  const dayIndex = day;
  const dayItems = items.filter(i => i.day === dayIndex);
  const next = model.nextStop(trip, items, Array.from(done));
  const parts = [];
  parts.push(`<header class="pagehead"><div><span class="eyebrow">여행 일정</span><h1>${escape(trip.title)}</h1></div></header>`);
  if (next) parts.push(nextHero(trip, next));
  parts.push(dayTabs(trip, items, dayIndex));
  parts.push(dayTools(trip, dayIndex, dayItems));
  parts.push(routeMapCard(items, dayIndex));
  parts.push(timeline(trip, dayItems, done, next, dayIndex));
  return parts.join("");
}

function nextHero(trip, next) {
  return `<section class="hero next-hero"><div class="hero-content">
    <span class="eyebrow">다음 일정 · ${escape(next.time || "시간 미정")}</span>
    <h2>${escape(next.title.replace(/\s+\([^)]*\)$/, ""))}</h2>
    <p>${escape(catLabel(trip, next.cat))} · ${next.day}일차</p>
    <button type="button" class="button" data-action="next-open" data-id="${escape(next.id)}">일정 열기</button></div></section>`;
}

function dayTabs(trip, items, current) {
  return `<div class="days" role="group" aria-label="일차 선택">${trip.days.map(d => {
    const count = items.filter(i => i.day === d.index).length;
    return `<button type="button" class="daytab ${d.index === current ? "on" : ""}" data-action="day" data-day="${d.index}">
      <strong>DAY ${d.index}</strong><small>${escape([d.date, d.weekday].filter(Boolean).join(" "))}${count ? ` · ${count}곳` : ""}</small></button>`;
  }).join("")}</div>`;
}

function dayTools(trip, dayIndex, dayItems) {
  const plan = trip.days.find(d => d.index === dayIndex);
  const title = plan ? (plan.headline || plan.summary || `${dayIndex}일차`) : `${dayIndex}일차`;
  const doneCount = dayItems.filter(i => doneSet(trip).has(i.id)).length;
  return `<div class="day-tools">
    <div><h2 class="day-title">${escape(title)}</h2><p class="meta">${doneCount}/${dayItems.length} 완료</p></div>
    <button type="button" class="text-button" data-action="edit-toggle">${editing ? "편집 완료" : "일정 편집"}</button></div>
    ${editing ? `<div class="editor-tools">
      <button type="button" class="button" data-action="new-item">일정 추가</button>
      <button type="button" class="text-button" data-action="recalc">시간 다시 계산</button></div>` : ""}`;
}

function routeMapCard(items, dayIndex) {
  const { stops, segments } = model.daySegments(items, dayIndex);
  if (segments.length) {
    return `<section class="card route-map">
      <div class="route-map-head"><span class="eyebrow">그날 동선 지도</span><p class="meta">구글 지도로 ${stops.length}곳을 이어 엽니다 (새 창).</p></div>
      <div class="chips">${segments.map(s => `<button type="button" class="chip on" data-action="route-open" data-url="${escape(s.url)}">${s.from}–${s.to}번 경로 열기</button>`).join("")}</div></section>`;
  }
  return `<section class="card route-map muted-card"><p class="meta">동선 지도: 지도에 표시할 장소가 2곳 이상 필요합니다. 주소·좌표가 있는 일정이 시간순으로 이어집니다.</p></section>`;
}

function timeline(trip, dayItems, done, next, dayIndex) {
  if (!dayItems.length) return `<p class="empty">이 날에는 일정이 없습니다. 편집 → 일정 추가로 넣을 수 있습니다.</p>`;
  return `<ol class="timeline">${dayItems.map((item, index) => {
    const checked = done.has(item.id);
    const cancelled = item.statusTone === "muted" && item.status === "취소";
    const isNext = next && next.id === item.id;
    const status = item.status && item.status !== "-" ? item.status : "";
    const summary = [item.route, item.memo].map(v => v ? v.split("\n")[0] : "").find(Boolean);
    return `<li class="${isNext ? "next" : ""}">
      <div class="tl-rail"><span class="pin" style="background:${pinColor(item.cat)}">${String(index + 1).padStart(2, "0")}</span></div>
      <article class="stop ${checked || cancelled ? "done" : ""}">
        <div class="stop-top">
          <time>${escape(item.time || "—")}</time>
          <span class="cat">${escape(catLabel(trip, item.cat))}</span>
          ${item.isFixedTime ? `<span class="tag-pin" title="고정 시간">📌</span>` : ""}
          ${item.together ? `<span class="tag-pin" title="메이트와 함께">함께</span>` : ""}
          ${status ? `<span class="tag ${escape(item.statusTone || "none")}">${escape(status)}</span>` : ""}
          ${editing ? "" : `<button type="button" class="check" data-action="done" data-id="${escape(item.id)}" aria-pressed="${checked}" aria-label="완료"><span aria-hidden="true">${checked ? "✓" : ""}</span></button>`}
        </div>
        <button type="button" class="stop-title" data-action="item-detail" data-id="${escape(item.id)}">${escape(item.title)}</button>
        ${summary ? `<p class="meta stop-note">${escape(summary)}</p>` : ""}
        ${item.cost > 0 ? `<span class="cost">${escape(money(item.cost, trip))}${krw(item.cost, trip) ? `<small class="meta">${escape(krw(item.cost, trip))}</small>` : ""}</span>` : ""}
        <div class="stop-links">
          <a class="maplink" href="${escape(model.mapUrl(item))}" target="_blank" rel="noopener">지도</a>
          ${editing ? `
            <button type="button" class="text-button" data-action="item-up" data-id="${escape(item.id)}" ${index === 0 ? "disabled" : ""}>↑</button>
            <button type="button" class="text-button" data-action="item-down" data-id="${escape(item.id)}" ${index === dayItems.length - 1 ? "disabled" : ""}>↓</button>
            <button type="button" class="text-button" data-action="item-edit" data-id="${escape(item.id)}">수정</button>
            <button type="button" class="text-button danger" data-action="item-delete" data-id="${escape(item.id)}">삭제</button>` : ""}
        </div></article></li>`;
  }).join("")}</ol>`;
}

// ---- 쇼핑 ----------------------------------------------------------------

function shoppingPage(trip) {
  const wish = wishOf(trip);
  const duty = dutyOf(trip);
  const local = duty.filter(d => d.currency !== "KRW");
  const totalLocal = local.reduce((sum, d) => sum + d.yen, 0);
  const refundLocal = local.reduce((sum, d) => sum + model.refundOf(d.yen, d.currency), 0);
  const taxFreeCount = local.filter(d => model.isTaxFree(d.yen, d.currency)).length;
  const scheduleCost = itemsOf(trip).reduce((sum, i) => sum + (i.cost || 0), 0);
  const parts = [];
  parts.push(`<header class="pagehead"><div><span class="eyebrow">쇼핑</span><h1>사고 · 쓴 돈</h1></div></header>`);
  parts.push(spendSummary(trip, totalLocal, refundLocal, taxFreeCount, scheduleCost));
  parts.push(`<div class="days seg" role="group" aria-label="쇼핑 구역">
    <button type="button" class="daytab ${shopTab === "wish" ? "on" : ""}" data-action="shop-tab" data-tab="wish">사고 싶은 것${wish.length ? ` ${wish.length}` : ""}</button>
    <button type="button" class="daytab ${shopTab === "duty" ? "on" : ""}" data-action="shop-tab" data-tab="duty">쓴 돈${duty.length ? ` ${duty.length}` : ""}</button></div>`);
  parts.push(shopTab === "wish" ? wishSection(trip, wish) : dutySection(trip, duty));
  return parts.join("");
}

function spendSummary(trip, totalLocal, refundLocal, taxFreeCount, scheduleCost) {
  const krwText = trip.krwPerUnit > 0 ? krw(totalLocal, trip) : "";
  const lines = [`실지출 ${moneySign(Math.max(0, totalLocal - refundLocal), trip)}`, krwText].filter(Boolean).join(" · ");
  return `<section class="hero spend-hero"><div class="hero-content">
    <span class="eyebrow">쓴 돈 합계</span>
    <p class="total">${escape(moneySign(totalLocal, trip))}</p>
    <p>${escape(lines)}</p>
    <p>면세 ${taxFreeCount}건 · 예상 환급 ${escape(moneySign(refundLocal, trip))} · 일정 비용 합계 ${escape(moneySign(scheduleCost, trip))}</p>
  </div></section>`;
}

function wishSection(trip, wish) {
  return `<div class="section-actions"><button type="button" class="button" data-action="wish-new">+ 사고 싶은 것</button></div>
    ${wish.length ? `<ul class="records">${wish.map(w => wishRow(trip, w)).join("")}</ul>` : `<p class="empty">위시리스트가 없습니다. + 사고 싶은 것 으로 추가하세요.</p>`}`;
}
function wishRow(trip, w) {
  const bought = w.purchased;
  const amount = bought && w.paidYen > 0 ? w.paidYen : w.yen;
  return `<li class="record ${bought ? "done" : ""}">
    <button type="button" class="check" data-action="wish-buy" data-id="${escape(w.id)}" aria-pressed="${bought}" aria-label="샀음"><span aria-hidden="true">${bought ? "✓" : ""}</span></button>
    <div class="record-main"><strong>${escape(w.name || "이름 없음")}</strong><small class="meta">${escape(w.shop || "미지정")} · ${bought ? "장부" : "예상"}</small></div>
    <div class="record-amount">${escape(moneySign(amount, trip))}</div>
    <button type="button" class="text-button" data-action="wish-edit" data-id="${escape(w.id)}">수정</button>
    <button type="button" class="text-button danger" data-action="wish-delete" data-id="${escape(w.id)}">삭제</button></li>`;
}

function dutySection(trip, duty) {
  return `<div class="section-actions"><button type="button" class="button" data-action="duty-new">+ 쓴 돈</button></div>
    ${duty.length ? `<ul class="records">${duty.map(d => dutyRow(trip, d)).join("")}</ul>` : `<p class="empty">지출 기록이 없습니다.</p>`}`;
}
function dutyRow(trip, d) {
  const taxFree = model.isTaxFree(d.yen, d.currency);
  const refund = model.refundOf(d.yen, d.currency);
  const amount = d.currency === "KRW" ? "₩" + Number(d.yen).toLocaleString() : moneySign(d.yen, trip);
  return `<li class="record duty">
    <div class="record-main">
      <strong>${escape(d.name || "이름 없음")}${taxFree ? `<span class="tag warn">면세</span>` : ""}</strong>
      <small class="meta">${d.payment === "cash" ? "현금" : "카드"}${d.date ? ` · ${escape(d.date)}` : ""}${taxFree ? ` · 환급 ${escape(moneySign(refund, trip))}` : ""}</small>
    </div>
    <div class="record-amount">${escape(amount)}</div>
    ${taxFree ? `<button type="button" class="text-button" data-action="duty-refund" data-id="${escape(d.id)}" aria-pressed="${d.refunded}">환급 ${d.refunded ? "완료" : "대기"}</button>` : ""}
    <button type="button" class="text-button" data-action="duty-baggage" data-id="${escape(d.id)}" data-cabin="${!d.cabin}">${d.cabin ? "기내" : "위탁"}</button>
    <button type="button" class="text-button" data-action="duty-edit" data-id="${escape(d.id)}">수정</button>
    <button type="button" class="text-button danger" data-action="duty-delete" data-id="${escape(d.id)}">삭제</button></li>`;
}

// ---- 패스 ----------------------------------------------------------------

function passesPage(trip) {
  const tickets = ticketsOf(trip);
  const parts = [];
  parts.push(`<header class="pagehead"><div><span class="eyebrow">패스</span><h1>티켓 · 예약</h1></div></header>`);
  parts.push(`<div class="section-actions"><button type="button" class="button" data-action="ticket-new">+ 티켓·예약</button></div>`);
  parts.push(tickets.length
    ? `<section class="section"><h2>티켓 <span class="count">${tickets.length}</span></h2><ul class="records">${tickets.map(ticketRow).join("")}</ul></section>`
    : `<p class="empty">저장한 티켓·예약이 없습니다.</p>`);
  if (trip.reservations.length) parts.push(`<section class="section"><h2>확정 예약 상세 <span class="count">${trip.reservations.length}</span></h2><ul class="records">${trip.reservations.map(reservationRow).join("")}</ul></section>`);
  return parts.join("");
}
function ticketRow(t) {
  const url = safeUrl(t.url);
  return `<li class="record ticket">
    <div class="ticket-head"><span class="eyebrow">${escape(TYPE_LABEL[t.type] || "기타")}</span><strong>${escape(t.title)}</strong></div>
    ${t.subtitle ? `<p class="meta">${escape(t.subtitle)}</p>` : ""}
    ${t.code ? `<div class="code-row"><code>${escape(t.code)}</code><button type="button" class="text-button" data-action="copy" data-copy="${escape(t.code)}">복사</button></div>` : ""}
    ${t.note ? `<p class="meta">${escape(t.note)}</p>` : ""}
    <div class="ticket-links">
      ${url ? `<a class="button small" href="${escape(url)}" target="_blank" rel="noopener">열기</a>` : ""}
      ${t.phone ? `<a class="button small" href="tel:${escape(encodeURIComponent(t.phone))}">전화</a>` : ""}
      <button type="button" class="text-button" data-action="ticket-edit" data-id="${escape(t.id)}">수정</button>
      <button type="button" class="text-button danger" data-action="ticket-delete" data-id="${escape(t.id)}">삭제</button></div></li>`;
}
function reservationRow(r) {
  return `<li class="record ticket">
    <div class="ticket-head"><span class="eyebrow">${escape(r.badge || "예약")}</span><strong>${escape(r.title)}</strong></div>
    ${r.code ? `<div class="code-row"><code>${escape(r.code)}</code><button type="button" class="text-button" data-action="copy" data-copy="${escape(r.code)}">복사</button></div>` : ""}
    ${r.lines.length ? `<ul class="bullets" style="margin:0 16px 12px">${r.lines.map(l => `<li>${escape(l)}</li>`).join("")}</ul>` : ""}
    ${r.phone ? `<div class="ticket-links"><a class="button small" href="tel:${escape(encodeURIComponent(r.phone))}">전화</a></div>` : ""}</li>`;
}

// ---- 다이얼로그 ----------------------------------------------------------

function showDialog(title, body) {
  $("#dialog-title").textContent = title;
  $("#dialog-body").innerHTML = body;
  const d = $("#dialog");
  if (!d.open) d.showModal();
}
function closeDialog() {
  const d = $("#dialog");
  if (d.open) d.close();
}

function openPhrases() {
  const trip = activeTrip();
  if (!trip) return;
  const cards = trip.showCards || [];
  if (!cards.length) { showDialog("회화", `<p class="meta">이 여행에는 회화 카드가 없습니다.</p>`); return; }
  showDialog("회화", `<ul class="records">${cards.map((c, i) => `<li class="record"><button type="button" class="phrase-open" data-action="phrase-card" data-index="${i}">
    <span class="phrase-main"><small class="meta">${escape(c.title || "")}</small><strong class="jp">${escape(c.japanese)}</strong>${c.reading ? `<small class="reading">${escape(c.reading)}</small>` : ""}</span>
    <span class="arrow" aria-hidden="true">→</span></button></li>`).join("")}</ul>`);
}

function openHelp() {
  showDialog("도움말", `<div class="help">
    <input type="search" class="help-search" placeholder="도움말 검색" value="${escape(helpQuery)}" data-help-query>
    <div class="help-list">${helpTopicsHtml(globalThis.XO_HELP || [])}</div></div>`);
}
function helpSearchText(t) {
  return [t.title, t.short, ...(t.steps || []), ...((t.notes || []).flatMap(n => [n.label, n.text]))].join(" ").replace(/\*\*/g, "").toLowerCase();
}
function helpTopicsHtml(topics) {
  const words = helpQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = words.length ? topics.filter(t => words.every(w => helpSearchText(t).includes(w))) : topics;
  if (!list.length) return `<p class="empty">검색 결과가 없습니다.</p>`;
  return list.map(t => `<details class="fold"><summary><span><strong>${escape(t.title)}</strong><small class="meta">${escape(t.short)}</small></span><span class="fold-sign" aria-hidden="true"></span></summary>
    <div class="fold-body"><ol class="steps">${t.steps.map(s => `<li>${bold(s)}</li>`).join("")}</ol>
    ${(t.notes || []).map(n => `<p class="note"><b>${escape(n.label)}</b> ${bold(n.text)}</p>`).join("")}</div></details>`).join("");
}

function openManage() {
  const trip = activeTrip();
  const list = trips();
  showDialog("여행 관리", `<div class="manage-actions">
    <section class="manage-block"><h3>여행 목록</h3>
      ${list.length ? `<ul class="records">${list.map(t => `<li class="record ${t.id === trip?.id ? "active" : ""}">
        <button type="button" class="manage-trip-name" data-action="pick-trip" data-id="${escape(t.id)}">${escape(t.title)}</button>
        <button type="button" class="text-button danger" data-action="delete-trip" data-id="${escape(t.id)}">삭제</button></li>`).join("")}</ul>` : `<p class="meta">열린 여행이 없습니다.</p>`}
    </section>
    <label class="button file-button">JSON 파일 불러오기<input type="file" accept=".json,application/json" data-import hidden></label>
    <button type="button" class="button" data-action="paste-json">JSON 붙여넣기</button>
    <button type="button" class="button" data-action="new-trip">새 여행 만들기</button>
    ${trip ? `<button type="button" class="button" data-action="export-trip">현재 여행 JSON 내보내기</button>` : ""}</div>`);
}

function openNewTrip() {
  showDialog("새 여행 만들기", `<form class="editor" data-form="trip">
    <label>제목<input name="title" maxlength="80" placeholder="예: 도쿄"></label>
    <label>장소<input name="place" maxlength="80" placeholder="예: 도쿄"></label>
    <div class="editor-columns">
      <label>시작일<input name="startDate" type="date" required></label>
      <label>종료일<input name="endDate" type="date"></label>
    </div>
    <div class="editor-columns">
      <label>통화<input name="currency" maxlength="3" placeholder="JPY" value="JPY"></label>
      <label>시간대<input name="timezone" maxlength="40" placeholder="Asia/Tokyo" value="Asia/Tokyo"></label>
    </div>
    <button class="button">만들기</button></form>`);
}

function openPaste() {
  showDialog("JSON 붙여넣기", `<form class="editor" data-form="paste">
    <label>여행 JSON<textarea name="json" rows="8" placeholder='{ "title": "도쿄" }' required></textarea></label>
    <button class="button">가져오기</button></form>`);
}

function openItemEditor(item) {
  const trip = activeTrip();
  const isNew = !item;
  const value = item || {
    day, time: suggestedTime(day), cat: categoriesOf(trip)[0]?.key || "MISC", title: "", route: "",
    memo: "", mapQuery: "", cost: null, durationMinutes: 30, isFixedTime: false, together: false,
  };
  showDialog(isNew ? "일정 추가" : "일정 수정", `<form class="editor" data-form="item" data-id="${escape(item?.id || "")}">
    <label>제목<input name="title" maxlength="150" value="${escape(value.title)}" required></label>
    <div class="editor-columns">
      <label>시간<input name="time" type="time" value="${escape(value.time || "")}"></label>
      <label>일차<select name="day">${(trip.days.length ? trip.days : [{ index: 1 }]).map(d => `<option value="${d.index}" ${d.index === value.day ? "selected" : ""}>${d.index}일차</option>`).join("")}</select></label>
    </div>
    <label>카테고리<select name="cat">${categoriesOf(trip).map(c => `<option value="${escape(c.key)}" ${c.key === value.cat ? "selected" : ""}>${escape(c.label)}</option>`).join("")}</select></label>
    <label>이동 경로<input name="route" maxlength="300" value="${escape(value.route)}"></label>
    <label>지도 검색어<input name="mapQuery" maxlength="300" value="${escape(value.mapQuery)}" placeholder="구글 지도 검색어·주소"></label>
    <label>메모<textarea name="memo" rows="3" maxlength="1000">${escape(value.memo)}</textarea></label>
    <div class="editor-columns">
      <label>비용<input name="cost" type="number" min="0" max="100000000" value="${value.cost != null ? value.cost : ""}"></label>
      <label>소요(분)<input name="duration" type="number" min="1" max="1440" value="${value.durationMinutes || model.defaultDuration(value.cat)}"></label>
    </div>
    <label class="inline"><input type="checkbox" name="fixed" ${value.isFixedTime ? "checked" : ""}> 고정 시간</label>
    <label class="inline"><input type="checkbox" name="together" ${value.together ? "checked" : ""}> 메이트와 함께하는 일정</label>
    <button class="button">${isNew ? "추가" : "저장"}</button>
    ${!isNew ? `<button type="button" class="remove" data-action="item-delete" data-id="${escape(item.id)}">일정 삭제</button>` : ""}</form>`);
}

function openItemDetail(item) {
  const trip = activeTrip();
  showDialog(item.title, `<div>
    <p class="meta">${item.day}일차 · ${escape(item.time || "시간 미정")} · ${escape(catLabel(trip, item.cat))} · ${item.durationMinutes}분${item.isFixedTime ? " · 고정 시간" : ""}</p>
    ${item.status ? `<p class="meta">상태 · ${escape(item.status)}</p>` : ""}
    ${item.cost > 0 ? `<p><strong>${escape(money(item.cost, trip))}</strong>${krw(item.cost, trip) ? ` <span class="meta">${escape(krw(item.cost, trip))}</span>` : ""}</p>` : ""}
    ${item.route ? `<p class="detail-copy" style="white-space:pre-wrap;margin-top:12px"><strong>이동 경로</strong><br>${escape(item.route)}</p>` : ""}
    ${item.memo ? `<p class="detail-copy" style="white-space:pre-wrap;margin-top:12px"><strong>메모</strong><br>${escape(item.memo)}</p>` : ""}
    <div class="manage-actions">
      <a class="button" href="${escape(model.mapUrl(item))}" target="_blank" rel="noopener">지도 열기</a>
      <button type="button" class="text-button" data-action="item-edit" data-id="${escape(item.id)}">수정</button>
      <button type="button" class="text-button" data-action="done" data-id="${escape(item.id)}">${doneSet(trip).has(item.id) ? "완료 취소" : "완료 표시"}</button>
    </div></div>`);
}

function openWishEditor(w) {
  const trip = activeTrip();
  const value = w || { id: "", name: "", yen: 0, shop: "" };
  showDialog(w ? "사고 싶은 것 수정" : "사고 싶은 것 추가", `<form class="editor" data-form="wish" data-id="${escape(w?.id || "")}">
    <label>품목<input name="name" maxlength="80" value="${escape(value.name)}" required></label>
    <label>예상 금액 (${escape(trip.currencyUnit || trip.currency || "")})<input name="yen" type="number" min="0" max="10000000" value="${value.yen || ""}"></label>
    <label>가게<input name="shop" maxlength="80" value="${escape(value.shop)}"></label>
    <div class="chips">${STORE_SUGGESTIONS.map(s => `<button type="button" class="chip" data-action="wish-store" data-store="${escape(s)}">${escape(s)}</button>`).join("")}</div>
    <button class="button">${w ? "저장" : "추가"}</button>
    ${w ? `<button type="button" class="remove" data-action="wish-delete" data-id="${escape(w.id)}">삭제</button>` : ""}</form>`);
}

function openPurchase(w) {
  const trip = activeTrip();
  showDialog("구매 완료", `<form class="editor" data-form="purchase" data-id="${escape(w.id)}">
    <p><strong>${escape(w.name)}</strong></p>
    <p class="meta">예상 ${escape(moneySign(w.yen, trip))}${w.shop ? ` · ${escape(w.shop)}` : ""}</p>
    <label>실제 구매 금액 (${escape(trip.currencyUnit || trip.currency || "")})<input name="paid" type="number" min="1" max="10000000" value="${w.yen || ""}" required></label>
    <button class="button">장부에 기록</button></form>`);
}

function openDutyEditor(d) {
  const trip = activeTrip();
  const currency = /^[A-Z]{3}$/.test(trip.currency || "") ? trip.currency : "JPY";
  const value = d || { id: "", name: "", yen: 0, currency, payment: "card", date: "", cabin: true, refunded: false };
  showDialog(d ? "쓴 돈 수정" : "쓴 돈 추가", `<form class="editor" data-form="duty" data-id="${escape(d?.id || "")}">
    <label>품목<input name="name" maxlength="80" value="${escape(value.name)}" required></label>
    <div class="editor-columns">
      <label>금액<input name="yen" type="number" min="1" max="10000000" value="${value.yen || ""}" required></label>
      <label>날짜<input name="date" maxlength="5" placeholder="M/D" value="${escape(value.date)}"></label>
    </div>
    <label>통화<select name="currency"><option value="${escape(currency)}" ${value.currency !== "KRW" ? "selected" : ""}>${escape(currency)}</option><option value="KRW" ${value.currency === "KRW" ? "selected" : ""}>원 (KRW)</option></select></label>
    <label>결제<select name="payment"><option value="card" ${value.payment !== "cash" ? "selected" : ""}>카드</option><option value="cash" ${value.payment === "cash" ? "selected" : ""}>현금</option></select></label>
    <label>수하물<select name="cabin"><option value="true" ${value.cabin ? "selected" : ""}>기내</option><option value="false" ${!value.cabin ? "selected" : ""}>위탁</option></select></label>
    <label class="inline"><input type="checkbox" name="refunded" ${value.refunded ? "checked" : ""}> 공항 환급 받음</label>
    <button class="button">${d ? "저장" : "추가"}</button>
    ${d ? `<button type="button" class="remove" data-action="duty-delete" data-id="${escape(d.id)}">삭제</button>` : ""}</form>`);
}

function openTicketEditor(t) {
  const value = t || { id: "", type: "booking", title: "", subtitle: "", code: "", url: "", note: "", phone: "" };
  showDialog(t ? "티켓·예약 수정" : "티켓·예약 추가", `<form class="editor" data-form="ticket" data-id="${escape(t?.id || "")}">
    <label>구분<select name="type">${Object.entries(TYPE_LABEL).map(([k, l]) => `<option value="${k}" ${value.type === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label>제목<input name="title" maxlength="120" value="${escape(value.title)}" required></label>
    <label>시간·구간·좌석<input name="subtitle" maxlength="200" value="${escape(value.subtitle)}"></label>
    <label>예약번호·코드<input name="code" maxlength="80" value="${escape(value.code)}"></label>
    <label>링크 URL<input name="url" maxlength="300" value="${escape(value.url)}"></label>
    <label>전화<input name="phone" maxlength="30" value="${escape(value.phone)}"></label>
    <label>메모<textarea name="note" rows="3" maxlength="500">${escape(value.note)}</textarea></label>
    <button class="button">${t ? "저장" : "추가"}</button>
    ${t ? `<button type="button" class="remove" data-action="ticket-delete" data-id="${escape(t.id)}">삭제</button>` : ""}</form>`);
}

function openMates() {
  const trip = activeTrip();
  if (!trip) return;
  const mate = currentMate;
  const pickable = mate ? model.pickableItems(itemsOf(trip), mate) : [];
  mateSelected = new Set(pickable.filter(i => i.together && (!i.togetherMates || !i.togetherMates.length || i.togetherMates.includes(mate))).map(i => i.id));
  showDialog("메이트 공유", `<div class="editor">
    <label>메이트 이름<input id="mate-name" list="mate-list" value="${escape(mate)}" placeholder="이름 입력"></label>
    <datalist id="mate-list">${state.mates.map(m => `<option value="${escape(m)}"></option>`).join("")}</datalist>
    ${state.mates.length ? `<div class="chips">${state.mates.map(m => `<button type="button" class="chip ${m === mate ? "on" : ""}" data-action="mate-pick" data-mate="${escape(m)}">${escape(m)}</button>`).join("")}</div>` : ""}
    <p class="meta">개인 일정(병원·약국·정산 등)은 목록에 나오지 않습니다.</p>
    <div id="mate-picker">${mate ? matePickerHtml(trip, mate) : `<p class="meta">이름을 입력하거나 고르면 함께할 일정을 고를 수 있습니다.</p>`}</div>
    <div class="manage-actions">
      <button type="button" class="button" data-action="mate-link">링크 만들기</button>
      <button type="button" class="button" data-action="mate-json">JSON 내보내기</button></div></div>`);
}
function matePickerHtml(trip, mate) {
  const pickable = model.pickableItems(itemsOf(trip), mate);
  if (!pickable.length) return `<p class="meta">보낼 수 있는 일정이 없습니다.</p>`;
  const groups = trip.days.map(d => ({ d, items: pickable.filter(i => i.day === d.index) })).filter(g => g.items.length);
  return `<div class="mate-list">${groups.map(g => `<fieldset class="share-days"><legend>${g.d.index}일차</legend>
    ${g.items.map(i => `<label class="inline"><input type="checkbox" data-mate-item="${escape(i.id)}" ${mateSelected.has(i.id) ? "checked" : ""}> <span>${escape(i.time || "시간 미정")} · ${escape(i.title)}</span></label>`).join("")}</fieldset>`).join("")}</div>`;
}

// ---- 큰 회화 카드 --------------------------------------------------------

function openBigCard(card) {
  const trip = activeTrip();
  currentCard = card;
  const canSpeak = !!trip?.languageCode && "speechSynthesis" in window;
  $("#bigcard-body").innerHTML = `
    ${card.title ? `<span class="eyebrow">${escape(card.title)}</span>` : ""}
    <p class="big-jp">${escape(card.japanese)}</p>
    ${card.reading ? `<p class="big-reading">${escape(card.reading)}</p>` : ""}
    ${card.korean ? `<p class="big-kr">${escape(card.korean)}</p>` : ""}
    ${canSpeak ? `<button type="button" class="bigcard-speak" data-action="speak">소리로 읽기</button>` : ""}`;
  $("#bigcard").hidden = false;
}
function closeBigCard() {
  $("#bigcard").hidden = true;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  currentCard = null;
}
function speakNow() {
  const trip = activeTrip();
  if (!trip || !currentCard || !trip.languageCode || !("speechSynthesis" in window)) return;
  const utterance = new SpeechSynthesisUtterance(currentCard.japanese);
  utterance.lang = langMap(trip.languageCode);
  utterance.rate = 0.85;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

// ---- 동작 ---------------------------------------------------------------

function selectTrip(id) {
  if (!trips().some(t => t.id === id)) return;
  state.activeTripId = id;
  day = 1; editing = false; spotFilter = 0; shopTab = "wish";
  save();
  navigate("schedule");
}
function importTrip(raw) {
  let trip;
  try { trip = model.parseTrip(raw); } catch (error) { window.alert(error.message || "여행 JSON을 읽지 못했습니다."); return null; }
  if (Object.hasOwn(state.trips, trip.id) && !window.confirm("같은 여행이 있습니다. 가져온 일정으로 덮어쓸까요?")) return null;
  state.trips[trip.id] = raw;
  ["items", "tickets", "done", "checklist"].forEach(key => delete state[key][trip.id]);
  state.activeTripId = trip.id;
  day = 1; editing = false; spotFilter = 0; shopTab = "wish";
  save();
  return trip;
}
function deleteTrip(id) {
  const trip = trips().find(t => t.id === id);
  if (!trip) return;
  if (!window.confirm(`'${trip.title}' 여행을 삭제할까요?`)) return;
  delete state.trips[id];
  ["items", "tickets", "done", "checklist", "wishlist", "duty"].forEach(key => delete state[key][id]);
  if (state.activeTripId === id) state.activeTripId = trips()[0]?.id || null;
  save();
  closeDialog();
  render();
}
function exportTrip() {
  const trip = activeTrip();
  if (!trip) return;
  download(`${trip.id}.json`, JSON.stringify(model.exportTrip(trip, itemsOf(trip), ticketsOf(trip)), null, 2));
  closeDialog();
}

function deleteItem(id) {
  const trip = activeTrip();
  if (!window.confirm("이 일정을 삭제할까요?")) return;
  setItems(trip, model.removeItem(itemsOf(trip), id));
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
  render();
}
function toggleDone(id) {
  const trip = activeTrip();
  const set = doneSet(trip);
  if (set.has(id)) set.delete(id); else set.add(id);
  state.done[trip.id] = Array.from(set);
  save();
  closeDialog();
  render();
}
function toggleChecklist(key) {
  const trip = activeTrip();
  const map = { ...checklistMap(trip) };
  if (map[key]) delete map[key]; else map[key] = true;
  state.checklist[trip.id] = map;
  save();
  render();
}

function deleteWish(id) {
  const trip = activeTrip();
  if (!window.confirm("이 품목을 삭제할까요?")) return;
  state.wishlist[trip.id] = wishOf(trip).filter(w => w.id !== id);
  save(); closeDialog(); render();
}
function deleteDuty(id) {
  const trip = activeTrip();
  if (!window.confirm("이 항목을 삭제할까요?")) return;
  state.duty[trip.id] = dutyOf(trip).filter(d => d.id !== id);
  save(); closeDialog(); render();
}
function toggleDutyRefund(id) {
  const trip = activeTrip();
  state.duty[trip.id] = dutyOf(trip).map(d => d.id === id ? { ...d, refunded: !d.refunded } : d);
  save(); render();
}
function setDutyCabin(id, cabin) {
  const trip = activeTrip();
  state.duty[trip.id] = dutyOf(trip).map(d => d.id === id ? { ...d, cabin } : d);
  save(); render();
}
function deleteTicket(id) {
  const trip = activeTrip();
  if (!window.confirm("이 티켓·예약을 삭제할까요?")) return;
  state.tickets[trip.id] = ticketsOf(trip).filter(t => t.id !== id);
  save(); closeDialog(); render();
}

async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); } catch { window.prompt("복사", text); }
  if (btn) {
    const old = btn.textContent;
    btn.textContent = "복사됨";
    setTimeout(() => { btn.textContent = old; }, 1200);
  }
}
async function shareUrl(url) {
  if (navigator.share) { try { await navigator.share({ title: "XO Trip 공유", url }); } catch {} }
}

async function makeMateLink() {
  const trip = activeTrip();
  const mate = $("#mate-name")?.value.trim() || "";
  if (!mate) { window.alert("메이트 이름을 입력해 주세요."); return; }
  if (!state.mates.includes(mate)) { state.mates.push(mate); save(); }
  const result = await model.mateLink(trip, itemsOf(trip), ticketsOf(trip), mate, mateSelected);
  if (!result) { window.alert("보낼 일정이 없습니다. 함께할 일정을 한 개 이상 체크해 주세요."); return; }
  if (result.tooLong) window.alert("링크가 8,000자보다 깁니다. 링크 대신 JSON 내보내기를 사용하세요.");
  currentMate = mate;
  showDialog("공유 링크", `<p class="meta">${escape(result.title)} · 일정 ${result.itemCount}건 · ${result.dayCount}일차</p>
    <textarea class="link-box" readonly rows="3">${escape(result.url)}</textarea>
    <div class="manage-actions">
      <button type="button" class="button" data-action="copy" data-copy="${escape(result.url)}">링크 복사</button>
      ${navigator.share ? `<button type="button" class="button" data-action="share-link" data-url="${escape(result.url)}">공유</button>` : ""}</div>`);
}
function exportMateJson() {
  const trip = activeTrip();
  const mate = $("#mate-name")?.value.trim() || "";
  if (!mate) { window.alert("메이트 이름을 입력해 주세요."); return; }
  if (!state.mates.includes(mate)) { state.mates.push(mate); save(); }
  const json = model.mateJson(trip, itemsOf(trip), ticketsOf(trip), mate, mateSelected);
  if (!json) { window.alert("보낼 일정이 없습니다. 함께할 일정을 한 개 이상 체크해 주세요."); return; }
  download(`xo-trip-mate-${fileSafe(mate)}.json`, JSON.stringify(json, null, 2));
}

// ---- 폼 제출 -------------------------------------------------------------

function handleSubmit(kind, form) {
  const trip = activeTrip();
  if (kind === "trip") {
    const v = new FormData(form);
    const created = model.newTrip({
      title: v.get("title").trim(), place: v.get("place").trim(),
      startDate: v.get("startDate"), endDate: v.get("endDate"),
      currency: v.get("currency").trim(), timezone: v.get("timezone").trim(),
    });
    state.trips[created.id] = created;
    state.activeTripId = created.id;
    day = 1; editing = false; spotFilter = 0;
    save(); closeDialog(); navigate("schedule");
    return;
  }
  if (kind === "paste") {
    let raw;
    try { raw = JSON.parse(new FormData(form).get("json")); } catch { window.alert("올바른 JSON이 아닙니다."); return; }
    if (importTrip(raw)) { closeDialog(); navigate("schedule"); }
    return;
  }
  if (kind === "item") {
    const v = new FormData(form);
    const title = v.get("title").trim();
    if (!title) return;
    const targetDay = Number(v.get("day")) || 1;
    const cat = v.get("cat") || "MISC";
    const costRaw = v.get("cost");
    const cost = costRaw === "" || costRaw == null ? null : Number(costRaw);
    const duration = Number(v.get("duration")) || model.defaultDuration(cat);
    const id = form.dataset.id;
    const items = itemsOf(trip);
    const existing = items.find(i => i.id === id);
    const item = {
      ...(existing || {}),
      id: existing ? existing.id : ("web_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8)),
      day: targetDay, time: v.get("time") || "", cat, title,
      route: v.get("route") || "", memo: v.get("memo") || "", mapQuery: v.get("mapQuery") || "",
      cost, durationMinutes: duration,
      isFixedTime: v.has("fixed"), together: v.has("together"),
      status: existing?.status || "", statusTone: existing?.statusTone || "none",
      lat: existing?.lat ?? null, lon: existing?.lon ?? null,
      togetherMates: existing?.togetherMates || [],
    };
    setItems(trip, existing ? model.updateItem(items, item) : model.addItem(items, item));
    day = targetDay;
    editing = false;
    closeDialog(); render();
    return;
  }
  if (kind === "wish") {
    const v = new FormData(form);
    const name = v.get("name").trim();
    if (!name) return;
    const id = form.dataset.id;
    const list = wishOf(trip);
    const existing = list.find(w => w.id === id);
    const w = { id: existing ? existing.id : ("wish_" + Date.now()), name, yen: Number(v.get("yen")) || 0, shop: v.get("shop").trim(), purchased: existing?.purchased || false, paidYen: existing?.paidYen || 0 };
    state.wishlist[trip.id] = existing ? list.map(x => x.id === id ? w : x) : [...list, w];
    save(); closeDialog(); render();
    return;
  }
  if (kind === "purchase") {
    const id = form.dataset.id;
    const paid = Number(new FormData(form).get("paid"));
    if (!(paid > 0)) return;
    const list = wishOf(trip);
    const w = list.find(x => x.id === id);
    if (!w) return;
    state.wishlist[trip.id] = list.map(x => x.id === id ? { ...x, purchased: true, paidYen: paid } : x);
    const currency = /^[A-Z]{3}$/.test(trip.currency || "") ? trip.currency : "JPY";
    state.duty[trip.id] = [...dutyOf(trip), { id: "duty_" + Date.now(), name: w.name, yen: paid, refunded: false, cabin: true, payment: "card", date: "", currency }];
    save(); closeDialog(); render();
    return;
  }
  if (kind === "duty") {
    const v = new FormData(form);
    const name = v.get("name").trim();
    const yen = Number(v.get("yen"));
    if (!name || !(yen > 0)) return;
    const id = form.dataset.id;
    const list = dutyOf(trip);
    const existing = list.find(x => x.id === id);
    const d = {
      id: existing ? existing.id : ("duty_" + Date.now()), name, yen,
      refunded: v.has("refunded"), cabin: v.get("cabin") !== "false",
      payment: v.get("payment") === "cash" ? "cash" : "card",
      date: v.get("date").trim(),
      currency: /^[A-Z]{3}$/.test(v.get("currency") || "") ? v.get("currency").toUpperCase() : "JPY",
    };
    state.duty[trip.id] = existing ? list.map(x => x.id === id ? d : x) : [...list, d];
    save(); closeDialog(); render();
    return;
  }
  if (kind === "ticket") {
    const v = new FormData(form);
    const title = v.get("title").trim();
    if (!title) return;
    const id = form.dataset.id;
    const list = ticketsOf(trip);
    const existing = list.find(x => x.id === id);
    const t = {
      id: existing ? existing.id : ("ticket_" + Date.now()), type: v.get("type"), title,
      subtitle: v.get("subtitle").trim(), code: v.get("code").trim(),
      url: v.get("url").trim(), note: v.get("note").trim(), phone: v.get("phone").trim(),
    };
    state.tickets[trip.id] = existing ? list.map(x => x.id === id ? t : x) : [...list, t];
    save(); closeDialog(); render();
    return;
  }
}

// ---- 이벤트 --------------------------------------------------------------

document.addEventListener("click", async event => {
  const btn = event.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  const trip = activeTrip();
  switch (action) {
    case "phrases": openPhrases(); break;
    case "help": openHelp(); break;
    case "manage": openManage(); break;
    case "mates": openMates(); break;
    case "paste-json": openPaste(); break;
    case "new-trip": openNewTrip(); break;
    case "export-trip": exportTrip(); break;
    case "pick-trip": selectTrip(btn.dataset.id); closeDialog(); break;
    case "delete-trip": deleteTrip(btn.dataset.id); break;
    case "day": day = Number(btn.dataset.day); render(); break;
    case "edit-toggle": editing = !editing; render(); break;
    case "new-item": openItemEditor(null); break;
    case "recalc": if (trip) { setItems(trip, model.recalculate(itemsOf(trip), day)); render(); } break;
    case "route-open": openExternal(btn.dataset.url); break;
    case "next-open": { const it = trip ? itemsOf(trip).find(i => i.id === btn.dataset.id) : null; if (it) { day = it.day; openItemDetail(it); } break; }
    case "item-detail": { const it = trip ? itemsOf(trip).find(i => i.id === btn.dataset.id) : null; if (it) openItemDetail(it); break; }
    case "item-edit": { const it = trip ? itemsOf(trip).find(i => i.id === btn.dataset.id) : null; if (it) openItemEditor(it); break; }
    case "item-delete": deleteItem(btn.dataset.id); break;
    case "item-up": moveItem(btn.dataset.id, -1); break;
    case "item-down": moveItem(btn.dataset.id, 1); break;
    case "done": toggleDone(btn.dataset.id); break;
    case "checklist": toggleChecklist(btn.dataset.key); break;
    case "spot-filter": spotFilter = Number(btn.dataset.index); render(); break;
    case "shop-tab": shopTab = btn.dataset.tab; render(); break;
    case "wish-new": openWishEditor(null); break;
    case "wish-edit": { const w = trip ? wishOf(trip).find(x => x.id === btn.dataset.id) : null; if (w) openWishEditor(w); break; }
    case "wish-buy": { const w = trip ? wishOf(trip).find(x => x.id === btn.dataset.id) : null; if (w) openPurchase(w); break; }
    case "wish-delete": deleteWish(btn.dataset.id); break;
    case "wish-store": { const input = $("[name=shop]"); if (input) { input.value = btn.dataset.store; input.focus(); } break; }
    case "duty-new": openDutyEditor(null); break;
    case "duty-edit": { const d = trip ? dutyOf(trip).find(x => x.id === btn.dataset.id) : null; if (d) openDutyEditor(d); break; }
    case "duty-delete": deleteDuty(btn.dataset.id); break;
    case "duty-refund": toggleDutyRefund(btn.dataset.id); break;
    case "duty-baggage": setDutyCabin(btn.dataset.id, btn.dataset.cabin === "true"); break;
    case "ticket-new": openTicketEditor(null); break;
    case "ticket-edit": { const t = trip ? ticketsOf(trip).find(x => x.id === btn.dataset.id) : null; if (t) openTicketEditor(t); break; }
    case "ticket-delete": deleteTicket(btn.dataset.id); break;
    case "copy": copyText(btn.dataset.copy, btn); break;
    case "phrase-card": { const c = trip?.showCards?.[Number(btn.dataset.index)]; if (c) openBigCard(c); break; }
    case "speak": speakNow(); break;
    case "bigcard-close": closeBigCard(); break;
    case "mate-pick": currentMate = btn.dataset.mate; openMates(); break;
    case "mate-link": makeMateLink(); break;
    case "mate-json": exportMateJson(); break;
    case "share-link": shareUrl(btn.dataset.url); break;
  }
});

document.addEventListener("submit", event => {
  const kind = event.target.dataset.form;
  if (!kind) return;
  event.preventDefault();
  handleSubmit(kind, event.target);
});

document.addEventListener("change", async event => {
  const control = event.target;
  if (control.matches("[data-import]") && control.files[0]) {
    const file = control.files[0];
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error("4MB 이하 JSON 파일을 선택해 주세요.");
      const raw = JSON.parse(await file.text());
      if (importTrip(raw)) { closeDialog(); navigate("schedule"); }
    } catch (error) {
      window.alert(error instanceof SyntaxError ? "올바른 JSON 파일이 아닙니다." : error.message);
    } finally {
      control.value = "";
    }
  }
  if (control.matches("[data-mate-item]")) {
    const id = control.dataset.mateItem;
    if (control.checked) mateSelected.add(id); else mateSelected.delete(id);
  }
});

document.addEventListener("input", event => {
  const control = event.target;
  if (control.matches("[data-help-query]")) {
    helpQuery = control.value;
    const list = $(".help-list");
    if (list) list.innerHTML = helpTopicsHtml(globalThis.XO_HELP || []);
  }
  if (control.matches("#mate-name")) {
    const mate = control.value.trim();
    const trip = activeTrip();
    const picker = $("#mate-picker");
    if (picker && trip) {
      if (!currentMate && mate) {
        mateSelected = new Set(model.pickableItems(itemsOf(trip), mate)
          .filter(i => i.together && (!i.togetherMates || !i.togetherMates.length || i.togetherMates.includes(mate)))
          .map(i => i.id));
      }
      currentMate = mate;
      picker.innerHTML = mate ? matePickerHtml(trip, mate) : `<p class="meta">이름을 입력하거나 고르면 함께할 일정을 고를 수 있습니다.</p>`;
    }
  }
});

$("#trip").addEventListener("change", event => {
  if (event.target.value) selectTrip(event.target.value);
});
$(".skip").addEventListener("click", event => {
  event.preventDefault();
  $("#content").focus();
  $("#content").scrollIntoView();
});
$("#bigcard").addEventListener("click", event => {
  if (event.target.closest("[data-action=speak]") || event.target.closest("[data-action=bigcard-close]")) return;
  closeBigCard();
});
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

render();
