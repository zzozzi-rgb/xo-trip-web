"use strict";

// ---- 패스 (InfoScreen.kt · Vouchers.kt · SummaryCard.kt) ------------------

// 스프라이트에 없는 아이콘 몇 개를 런타임에 추가한다 (index.html 을 건드리지 않기 위해).
(function injectPassIcons() {
  const sprite = document.querySelector(".svg-sprite");
  if (!sprite) return;
  const defs = {
    content_copy: "M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z",
    chevron_left: "M15.41 16.59 10.83 12l4.58-4.59L14 6l-6 6 6 6z",
  };
  Object.entries(defs).forEach(([id, d]) => {
    if (document.getElementById("i-" + id)) return;
    const sym = document.createElementNS("http://www.w3.org/2000/svg", "symbol");
    sym.setAttribute("id", "i-" + id);
    sym.setAttribute("viewBox", "0 0 24 24");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    sym.appendChild(path);
    sprite.appendChild(sym);
  });
})();

// 패스 탭은 항상 첫 칸 '티켓'으로 연다.
function defaultPassSection(trip) {
  return "pass";
}

// ---- 공항 / 항공권 구간 파싱 (InfoScreen.kt parseFlight · airportOf) --------

const KNOWN_AIRPORTS = [
  ["김포", "GMP", "김포"], ["인천", "ICN", "인천"], ["하네다", "HND", "하네다"],
  ["나리타", "NRT", "나리타"], ["간사이", "KIX", "간사이"], ["오사카", "KIX", "오사카"],
  ["후쿠오카", "FUK", "후쿠오카"], ["삿포로", "CTS", "삿포로"], ["오키나와", "OKA", "오키나와"],
  ["나고야", "NGO", "나고야"], ["방콕", "BKK", "방콕"], ["수완나품", "BKK", "방콕"],
  ["돈므앙", "DMK", "방콕"], ["파리", "CDG", "파리"], ["샤를 드골", "CDG", "파리"],
  ["오를리", "ORY", "파리"], ["런던", "LHR", "런던"], ["히드로", "LHR", "런던"],
  ["개트윅", "LGW", "런던"], ["뉴욕", "JFK", "뉴욕"], ["케네디", "JFK", "뉴욕"],
  ["로스앤젤레스", "LAX", "LA"], ["샌프란시스코", "SFO", "샌프란시스코"], ["타이베이", "TPE", "타이베이"],
  ["홍콩", "HKG", "홍콩"], ["싱가포르", "SIN", "싱가포르"], ["하노이", "HAN", "하노이"],
  ["호치민", "SGN", "호치민"], ["다낭", "DAD", "다낭"], ["세부", "CEB", "세부"],
  ["괌", "GUM", "괌"], ["사이판", "SPN", "사이판"], ["상하이", "PVG", "상하이"],
  ["베이징", "PEK", "베이징"], ["프랑크푸르트", "FRA", "프랑크푸르트"], ["뮌헨", "MUC", "뮌헨"],
  ["암스테르담", "AMS", "암스테르담"], ["이스탄불", "IST", "이스탄불"], ["두바이", "DXB", "두바이"],
  ["타슈켄트", "TAS", "타슈켄트"], ["블라디보스토크", "VVO", "블라디보스토크"],
  ["羽田", "HND", "하네다"], ["成田", "NRT", "나리타"], ["関西", "KIX", "간사이"],
  ["金浦", "GMP", "김포"], ["仁川", "ICN", "인천"], ["新千歳", "CTS", "삿포로"],
  ["那覇", "OKA", "오키나와"], ["福岡", "FUK", "후쿠오카"], ["中部", "NGO", "나고야"],
];
const CITY_BY_CODE = {};
KNOWN_AIRPORTS.forEach(([_, code, city]) => { CITY_BY_CODE[code] = city; });

function airportOf(raw) {
  if (!raw || !raw.trim()) return { code: "", city: "" };
  for (const [name, code, city] of KNOWN_AIRPORTS) {
    if (raw.includes(name)) return { code, city };
  }
  const m = /\b[A-Z]{3}\b/.exec(raw);
  if (m) return { code: m[0], city: CITY_BY_CODE[m[0]] || "" };
  const text = raw
    .replace(/\d{1,2}:\d{2}/g, " ")
    .replace(/\d{1,2}\/\d{1,2}(\([^)]*\))?/g, " ")
    .replace(/T\d/g, " ")
    .replace(/[()\[\]]/g, " ")
    .replace(/\s+/g, " ").trim();
  return { code: "", city: text.slice(0, 20) };
}

// 편명: 제목에서 먼저 찾고, 없으면 부제·메모에서 찾는다. 좌석(32A)·시각(09:30)은 편명으로 보지 않는다.
function flightNumberOf(ticket) {
  const haystack = [ticket.subtitle, ticket.note].filter(Boolean).join(" ");
  const m = /\b([A-Z]{2}|[0-9][A-Z]|[A-Z][0-9])\s?(\d{2,4})\b/.exec(haystack);
  return m ? m[1] + m[2] : "";
}

function parseFlight(ticket) {
  const subtitle = ticket.subtitle || "";
  const times = [...subtitle.matchAll(/(\d{1,2}:\d{2})/g)].map(m => m[1]);
  if (!times.length) return null;
  const segments = subtitle.split("→");
  const from = airportOf(segments[0] || "");
  const to = airportOf(segments[1] || "");
  const fromTitle = (/[A-Z]{2}\s?\d{3,4}/.exec(ticket.title) || [""])[0];
  const flightNo = (fromTitle || flightNumberOf(ticket)).replace(/\s/g, "");
  const airline = fromTitle ? ticket.title.split(fromTitle)[0].replace(/[-·\s]+$/, "").trim() : (flightNo ? "" : ticket.title);
  const cabin = subtitle.includes("이코노미") ? "이코노미" : subtitle.includes("비즈니스") ? "비즈니스" : subtitle.includes("퍼스트") ? "퍼스트" : "";
  const seatClass = (/\(([A-Z])\)/.exec(subtitle) || [])[1] || "";
  const terminal = (/T\d/.exec(subtitle) || [""])[0] || "";
  const terminalSide = terminal ? segments.findIndex(s => s.includes(terminal)) : -1;
  const dateLabel = (/(\d{1,2}\/\d{1,2}(\([^)]+\))?)/.exec(subtitle) || [""])[0] || "";
  const passengers = (/(\d+명)/.exec((ticket.note || "") + " " + subtitle) || [])[1] || "";
  return {
    airline, flightNo,
    fromCode: from.code, fromCity: from.city, fromTerminal: terminalSide === 0 ? terminal : "",
    toCode: to.code, toCity: to.city, toTerminal: terminalSide === 1 ? terminal : "",
    depTime: times[0] || "", arrTime: times[1] || "",
    dateLabel, cabin: [cabin, seatClass ? "(" + seatClass + ")" : ""].filter(Boolean).join(" "),
    seat: seatOfFlight(ticket), passengers,
  };
}

// ---- 탑승권 바로 열기 -------------------------------------------------------

function allFlights(trip) {
  return ticketsOf(trip)
    .filter(t => t.type === "flight")
    .map(t => ({ t, pass: parseFlight(t) }))
    .filter(entry => entry.pass);
}

// 탑승권의 날짜(12/8)와 출발 시각을 실제 시각으로. 연도는 시작·끝 연도 중 여행 기간에 가까운 쪽
// (12/30 출발 → 1/3 귀국이면 1/3 은 이듬해). 앱 flightMoment 와 같은 규칙.
function flightDateTime(trip, pass) {
  const dateMatch = /(\d{1,2})\/(\d{1,2})/.exec((pass && pass.dateLabel) || "");
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec((pass && pass.depTime) || "");
  if (!dateMatch || !timeMatch) return null;
  const ymd = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const start = ymd(trip.startDate) || new Date();
  const end = ymd(trip.endDate) || start;
  const month = Number(dateMatch[1]) - 1, day = Number(dateMatch[2]);
  let best = null, bestGap = Infinity;
  for (const y of new Set([start.getFullYear(), end.getFullYear()])) {
    const d = new Date(y, month, day);
    if (d.getMonth() !== month) continue; // 평년의 2/29
    const gap = d < start ? start - d : d > end ? d - end : 0;
    if (gap < bestGap) { best = d; bestGap = gap; }
  }
  if (!best) return null;
  best.setHours(Number(timeMatch[1]), Number(timeMatch[2]));
  return best;
}

// 지금과 가장 가까운 탑승권: 다가오는 것 우선, 없으면 마지막 것.
function closestPassIndex(trip, list) {
  const now = Date.now();
  let upcoming = -1;
  let upcomingDiff = Infinity;
  let past = -1;
  let pastDiff = Infinity;
  list.forEach(({ pass }, index) => {
    const at = flightDateTime(trip, pass);
    if (!at) return;
    const diff = at.getTime() - now;
    if (diff >= 0 && diff < upcomingDiff) { upcoming = index; upcomingDiff = diff; }
    if (diff < 0 && -diff < pastDiff) { past = index; pastDiff = -diff; }
  });
  if (upcoming >= 0) return upcoming;
  if (past >= 0) return past;
  return list.length - 1;
}

// 좌석: "좌석 32A" · "seat 12C" · "32A석" · 그냥 "32A" 순으로 찾는다.
// 시각(09:30)이나 편명(7C101)과 헷갈리지 않게 숫자 1~2자리 + 알파벳 1자 + 단어 경계만 본다.
function seatOfFlight(ticket, pass) {
  const haystack = [ticket.subtitle, ticket.note, pass && pass.seat].filter(Boolean).join(" ");
  const labeled = /(?:좌석|seat)\s*[:：]?\s*([1-9][0-9]?[A-K])\b/i.exec(haystack);
  const suffixed = /([1-9][0-9]?\s?[A-K])\s*(?:석|번)/i.exec(haystack);
  const bare = /(?:^|[^0-9A-Za-z])([1-9][0-9]?[A-K])\b/i.exec(haystack);
  const match = labeled || suffixed || bare;
  return match ? match[1].replace(/\s/g, "").toUpperCase() : "미지정";
}

let bpView = null;

function ensureBpOverlay() {
  if (document.getElementById("bp-full")) return;
  const root = document.createElement("div");
  root.id = "bp-full";
  root.className = "bp-full";
  root.hidden = true;
  document.body.appendChild(root);
  let startX = 0;
  let startY = 0;
  root.addEventListener("pointerdown", event => { startX = event.clientX; startY = event.clientY; });
  root.addEventListener("pointerup", event => {
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!bpView || Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) return;
    bpSlide(dx < 0 ? 1 : -1);
  });
}

function renderBpOverlay() {
  const root = document.getElementById("bp-full");
  if (!root) return;
  if (!bpView || !bpView.list.length) { root.hidden = true; return; }
  const { t, pass } = bpView.list[bpView.index];
  // 바코드는 장식이라 바우처를 붙였을 때만 보이고, 평소엔 예약번호를 크게 보여 준다.
  const hasVoucher = (voucherCache[t.id] || []).length > 0;
  const seat = pass.seat || "미지정";
  root.innerHTML = `
    <div class="bp-full-top">
      <span class="kicker">탑승권</span>
      <button type="button" class="vv-btn" data-action="bp-close" aria-label="닫기">${icon("close")}</button>
    </div>
    <div class="bp-full-body">
      <p class="bp-full-airline">${escape([pass.airline || "항공편", pass.flightNo].filter(Boolean).join("  "))}</p>
      <p class="bp-full-date">${escape([pass.cabin, pass.dateLabel].filter(Boolean).join("  ·  "))}</p>
      <div class="bp-full-route">
        <div class="bp-full-airport">
          <span class="bp-full-code">${escape(pass.fromCode || "—")}</span>
          <span class="bp-full-city">${escape([pass.fromCity, pass.fromTerminal].filter(Boolean).join(" ").trim() || "—")}</span>
          <span class="bp-full-time">${escape(pass.depTime || "—")}</span>
        </div>
        <div class="bp-full-flight">${icon("flight")}</div>
        <div class="bp-full-airport end">
          <span class="bp-full-code">${escape(pass.toCode || "—")}</span>
          <span class="bp-full-city">${escape([pass.toCity, pass.toTerminal].filter(Boolean).join(" ").trim() || "—")}</span>
          <span class="bp-full-time">${escape(pass.arrTime || "—")}</span>
        </div>
      </div>
      <div class="bp-full-fields">
        <div><span>예약 번호</span><b>${escape(t.code || "—")}</b></div>
        <div><span>좌석</span><b>${escape(seat)}</b></div>
        <div><span>탑승</span><b>${escape(pass.passengers || "—")}</b></div>
      </div>
      <div class="perforated-rule" aria-hidden="true"><i class="perf-notch left"></i><i class="perf-line"></i><i class="perf-notch right"></i></div>
      ${t.code || hasVoucher ? `<div class="bp-full-barcode">
        ${hasVoucher ? `<div class="ticket-barcode">${barcodeBars(t.code || pass.flightNo || t.title)}</div>` : ""}
        ${t.code ? `<span class="bp-code">${escape(t.code.toUpperCase())}</span>` : ""}
      </div>` : ""}
    </div>
    <div class="bp-full-nav">
      <button type="button" class="vv-btn" data-action="bp-prev" aria-label="이전 탑승권" ${bpView.index === 0 ? "disabled" : ""}>${icon("chevron_left")}</button>
      <span class="vv-pos">${bpView.index + 1} / ${bpView.list.length}</span>
      <button type="button" class="vv-btn" data-action="bp-next" aria-label="다음 탑승권" ${bpView.index >= bpView.list.length - 1 ? "disabled" : ""}>${icon("chevron_right")}</button>
    </div>`;
  root.hidden = false;
}

function openQuickPass() {
  const trip = activeTrip();
  if (!trip) return;
  const list = allFlights(trip);
  if (!list.length) { toast("저장된 항공권이 없어요"); return; }
  ensureBpOverlay();
  bpView = { list, index: closestPassIndex(trip, list) };
  renderBpOverlay();
}

function bpSlide(delta) {
  if (!bpView) return;
  const next = bpView.index + delta;
  if (next < 0 || next >= bpView.list.length) return;
  bpView.index = next;
  renderBpOverlay();
}

// ---- 톤 (Ticket.kt typeTone · Components.kt toneColors) ---------------------

function typeTone(type) {
  return { flight: "info", booking: "positive", internet: "warn", coupon: "alert" }[type] || "muted";
}
function toneColor(tone) {
  const dark = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
  switch (tone) {
    case "positive": return dark ? "#6FD3A0" : "#1F7A4C";
    case "info": return dark ? "#8CCBEE" : "#2A6F9E";
    case "alert": return dark ? "#FF9E80" : "#B3341A";
    case "warn": return dark ? "#F2C86B" : "#8A6208";
    default: return "var(--on-surface-variant)";
  }
}

// ---- 바우처 사진 (IndexedDB) -----------------------------------------------

const voucherCache = {};
let pendingVoucher = null;
let viewerState = null;

function voucherDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("xo-trip-vouchers", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("images")) {
        const store = db.createObjectStore("images", { keyPath: "id" });
        store.createIndex("owner", "ownerId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function voucherFiles(ownerId) {
  const db = await voucherDb();
  const records = await new Promise((resolve, reject) => {
    const req = db.transaction("images", "readonly").objectStore("images").index("owner").getAll(ownerId);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
  const prev = voucherCache[ownerId] || [];
  const byId = {};
  prev.forEach(p => { byId[p.id] = p; });
  return records.map(r => byId[r.id] ? byId[r.id] : { id: r.id, name: r.name, blob: r.blob, url: URL.createObjectURL(r.blob) });
}
async function addVoucher(ownerId, file) {
  const db = await voucherDb();
  const record = { id: ownerId + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8), ownerId, name: file.name || "image", blob: file };
  return new Promise((resolve, reject) => {
    const tx = db.transaction("images", "readwrite");
    tx.objectStore("images").put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function removeVoucher(recordId) {
  const db = await voucherDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("images", "readwrite");
    tx.objectStore("images").delete(recordId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function refreshVouchers(trip) {
  if (!trip) return;
  const owners = new Set();
  ticketsOf(trip).forEach(t => owners.add(t.id));
  trip.reservations.forEach(r => owners.add(reservationVoucherId(r.title)));
  for (const owner of owners) {
    try { voucherCache[owner] = await voucherFiles(owner); } catch { voucherCache[owner] = []; }
  }
  document.querySelectorAll("[data-voucher-owner]").forEach(el => {
    el.innerHTML = voucherChipHtml(el.dataset.voucherOwner, el.dataset.voucherTitle);
  });
}

function voucherChipHtml(ownerId, title) {
  const files = voucherCache[ownerId] || [];
  if (!files.length) {
    return `<button type="button" class="voucher-chip" data-action="voucher-attach" data-owner="${escape(ownerId)}" data-title="${escape(title)}">${icon("add")}<span>바우처 첨부</span></button>`;
  }
  const label = files.length === 1 ? "바우처 1장" : "바우처 " + files.length + "장";
  return `<button type="button" class="voucher-chip" data-action="voucher-open" data-owner="${escape(ownerId)}" data-title="${escape(title)}"><span class="voucher-thumb" style="background-image:url('${files[0].url}')"></span><span>${label}</span></button>
    <button type="button" class="voucher-chip" data-action="voucher-attach" data-owner="${escape(ownerId)}" data-title="${escape(title)}">${icon("add")}<span>추가</span></button>`;
}
function voucherStripHtml(ownerId, title) {
  return `<div class="voucher-strip" data-voucher-owner="${escape(ownerId)}" data-voucher-title="${escape(title)}">${voucherChipHtml(ownerId, title)}</div>`;
}
function voucherFileInput() {
  let el = document.getElementById("voucher-file");
  if (!el) {
    el = document.createElement("input");
    el.type = "file"; el.accept = "image/*"; el.id = "voucher-file"; el.style.display = "none";
    document.body.appendChild(el);
    el.addEventListener("change", async () => {
      const target = pendingVoucher;
      pendingVoucher = null;
      const file = el.files && el.files[0];
      el.value = "";
      if (!file || !target) return;
      try {
        await addVoucher(target.ownerId, file);
        toast("바우처를 저장했어요");
      } catch {
        toast("이미지로 열 수 없는 파일이에요");
        return;
      }
      try { voucherCache[target.ownerId] = await voucherFiles(target.ownerId); } catch { voucherCache[target.ownerId] = []; }
      const trip = activeTrip();
      document.querySelectorAll("[data-voucher-owner]").forEach(node => {
        node.innerHTML = voucherChipHtml(node.dataset.voucherOwner, node.dataset.voucherTitle);
      });
      if (viewerState && viewerState.ownerId === target.ownerId) {
        viewerState.files = voucherCache[target.ownerId] || [];
        viewerState.index = viewerState.files.length - 1;
        renderVoucherViewer();
      }
      if (trip) void refreshVouchers(trip);
    });
  }
  return el;
}

// ---- 바우처 뷰어 (전체 화면 · 확대) ----------------------------------------

function ensureVoucherViewer() {
  if (document.getElementById("voucher-viewer")) return;
  const root = document.createElement("div");
  root.id = "voucher-viewer";
  root.hidden = true;
  root.innerHTML = `
    <div class="vv-top">
      <button type="button" class="vv-btn" data-action="vv-close" aria-label="닫기">${icon("close")}</button>
      <div class="vv-heading">
        <div class="vv-title" id="vv-title"></div>
        <div class="vv-count" id="vv-count"></div>
      </div>
      <button type="button" class="vv-btn" data-action="vv-delete" aria-label="삭제">${icon("delete")}</button>
      <button type="button" class="vv-btn" data-action="vv-add" aria-label="바우처 추가">${icon("add")}</button>
    </div>
    <div class="vv-stage" id="vv-stage"><img id="vv-img" alt="바우처" draggable="false"></div>
    <div class="vv-bottom">
      <div class="vv-nav" id="vv-nav">
        <button type="button" class="vv-btn" data-action="vv-prev" aria-label="이전 바우처">${icon("chevron_left")}</button>
        <span class="vv-pos" id="vv-pos"></span>
        <button type="button" class="vv-btn" data-action="vv-next" aria-label="다음 바우처">${icon("chevron_right")}</button>
      </div>
      <div class="vv-hint">두 손가락으로 확대 · 두 번 탭하면 원래 크기</div>
    </div>`;
  document.body.appendChild(root);
  setupVoucherViewer(root);
}

function renderVoucherViewer() {
  const root = document.getElementById("voucher-viewer");
  if (!root) return;
  if (!viewerState || !viewerState.files.length) { root.hidden = true; viewerState = null; return; }
  const files = viewerState.files;
  const idx = Math.max(0, Math.min(viewerState.index, files.length - 1));
  viewerState.index = idx;
  const f = files[idx];
  root.querySelector("#vv-title").textContent = viewerState.title || "바우처";
  root.querySelector("#vv-count").textContent = files.length > 1 ? "바우처 " + (idx + 1) + " / " + files.length : "바우처";
  root.querySelector("#vv-pos").textContent = (idx + 1) + " / " + files.length;
  root.querySelector("#vv-nav").style.display = files.length > 1 ? "" : "none";
  root.querySelector("#vv-prev").disabled = idx === 0;
  root.querySelector("#vv-next").disabled = idx >= files.length - 1;
  const img = root.querySelector("#vv-img");
  img.src = f.url;
  viewerState.scale = 1; viewerState.tx = 0; viewerState.ty = 0;
  img.style.transform = "";
  root.hidden = false;
}

function openVoucherViewer(ownerId, title) {
  const files = voucherCache[ownerId] || [];
  if (!files.length) return;
  viewerState = { ownerId, title, files, index: 0, scale: 1, tx: 0, ty: 0 };
  renderVoucherViewer();
}

function setupVoucherViewer(root) {
  const stage = root.querySelector("#vv-stage");
  const img = root.querySelector("#vv-img");
  const pointers = new Map();
  let pinchDist = 0, pinchScale = 1, pinchTx = 0, pinchTy = 0;
  let dragMoved = false, multiTouch = false, lastTap = 0;

  const apply = () => {
    if (!viewerState) return;
    img.style.transform = "translate(" + viewerState.tx + "px," + viewerState.ty + "px) scale(" + viewerState.scale + ")";
  };
  const resetView = () => { if (viewerState) { viewerState.scale = 1; viewerState.tx = 0; viewerState.ty = 0; apply(); } };

  stage.addEventListener("pointerdown", e => {
    try { stage.setPointerCapture(e.pointerId); } catch {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      multiTouch = true;
      const pts = [...pointers.values()];
      pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      pinchScale = viewerState.scale; pinchTx = viewerState.tx; pinchTy = viewerState.ty;
    } else {
      dragMoved = false;
    }
  });
  stage.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
      if (viewerState.scale > 1.01) { viewerState.tx += dx; viewerState.ty += dy; apply(); }
    } else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const next = Math.max(1, Math.min(6, pinchScale * dist / pinchDist));
      viewerState.scale = next;
      viewerState.tx = next > 1.01 ? pinchTx : 0;
      viewerState.ty = next > 1.01 ? pinchTy : 0;
      apply();
    }
  });
  const endPointer = e => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      if (multiTouch) { multiTouch = false; }
      else if (!dragMoved) {
        const now = Date.now();
        if (now - lastTap < 300) {
          if (viewerState.scale > 1.01) resetView();
          else { viewerState.scale = 2.6; viewerState.tx = 0; viewerState.ty = 0; apply(); }
          lastTap = 0;
        } else lastTap = now;
      }
    }
  };
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);
  stage.addEventListener("wheel", e => {
    if (!viewerState) return;
    e.preventDefault();
    const next = Math.max(1, Math.min(6, viewerState.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
    viewerState.scale = next;
    if (next <= 1.01) { viewerState.tx = 0; viewerState.ty = 0; }
    apply();
  }, { passive: false });
}

// ---- 페이지 ----------------------------------------------------------------

function passesPage(trip) {
  if (passTripId !== trip.id) { passSection = defaultPassSection(trip); passTripId = trip.id; }
  const tickets = ticketsOf(trip);
  const flights = tickets.map(t => { const p = t.type === "flight" ? parseFlight(t) : null; return p ? { t, pass: p } : null; }).filter(Boolean);
  const onPass = new Set(flights.map(f => f.t.id));
  const others = tickets.filter(t => !onPass.has(t.id));
  const passCount = flights.length + others.length + trip.reservations.length;
  const tabs = [
    { key: "pass", label: "티켓·예약", icon: "confirmation_number", count: passCount ? String(passCount) : "" },
    { key: "info", label: "안내", icon: "explore", count: "" },
    { key: "prepare", label: "준비", icon: "checklist", count: "" },
  ];
  const parts = [];
  parts.push(`<div class="section-tabs" role="tablist" aria-label="티켓·예약, 안내, 준비">${tabs.map(t => `
    <button type="button" id="pass-tab-${t.key}" class="section-tab ${passSection === t.key ? "on" : ""}" role="tab" aria-label="${escape(t.label)}" aria-selected="${passSection === t.key}" aria-controls="pass-panel-${t.key}" data-action="pass-tab" data-tab="${t.key}">
      ${icon(t.icon)}
      <span>${escape(t.label)}</span>
      ${t.count ? `<span class="count-badge">${escape(t.count)}</span>` : ""}
    </button>`).join("")}</div>`);
  const body = passSection === "pass" ? passBody(trip, flights, others) : passSection === "info" ? infoBody(trip) : prepareBody(trip, flights);
  parts.push(tabs.map(({ key }) => `<div id="pass-panel-${key}" role="tabpanel" aria-labelledby="pass-tab-${key}" ${passSection === key ? "" : "hidden"}>${passSection === key ? body : ""}</div>`).join(""));
  setTimeout(() => { refreshVouchers(trip).catch(() => {}); }, 0);
  return parts.join("");
}

function quickPassButton(extra = "") {
  return `<div class="quick-pass-row ${extra}">
    <button type="button" class="button--primary quick-pass-btn" data-action="quick-pass">${icon("flight")}<span>탑승권 바로 열기</span></button>
  </div>`;
}

function passBody(trip, flights, others) {
  const parts = [];
  if (flights.length) {
    parts.push(quickPassButton());
    parts.push(`<div class="pass-gap"></div>`);
    flights.forEach(({ t, pass }) => parts.push(boardingPassCard(t, pass)));
  }
  if (trip.stay) parts.push(stayTicketCard(trip));
  parts.push(sectionHeader("티켓·예약", others.length ? others.length + "건" : ""));
  parts.push(`<div class="tab-actions"><button type="button" class="icon-square" data-action="ticket-new" aria-label="티켓·예약 추가">${icon("add")}</button></div>`);
  parts.push(others.length
    ? `<div class="pass-tickets">${others.map(t => ticketRow(trip, t)).join("")}</div>`
    : `<p class="shop-empty">${flights.length ? "탑승권 외에 저장한 티켓·예약이 없어요." : "저장한 티켓·예약이 없어요."}</p>`);
  if (trip.reservations.length) {
    parts.push(sectionHeader("확정 예약 상세", trip.reservations.length + "건"));
    parts.push(`<div class="pass-tickets">${trip.reservations.map(reservationRow).join("")}</div>`);
  }
  return parts.join("");
}

function infoBody(trip) {
  const parts = [];
  parts.push(archiveCard(trip));
  if (trip.guides.length) parts.push(guideSection(trip));
  if (trip.emergency.length) parts.push(emergencyCard(trip));
  if (trip.sections.length) parts.push(researchSection(trip));
  if (trip.costs.length || trip.costHeadline || trip.costNotes.length) parts.push(costCard(trip));
  if (trip.sources) parts.push(`<p class="meta sources">${escape(trip.sources)}</p>`);
  return parts.join("");
}

function prepareBody(trip, flights) {
  const parts = [];
  parts.push(sectionHeader("출발 전 체크리스트", prepDepartureLabel(trip)));
  parts.push(`<div class="checklist-card prep-card" id="prep-checklist">${prepChecklistHtml(trip)}</div>`);
  parts.push(sectionHeader("비상 연락 카드"));
  parts.push(`<div class="emergency-card prep-card" id="prep-emergency">${prepEmergencyCard(trip)}</div>`);
  if (flights.length) parts.push(quickPassButton("prepare-link"));
  if (trip.packing.length) parts.push(checklistCard(trip, "짐 · 반입 체크리스트", trip.packing, "pack:"));
  if (trip.currencyUnit || trip.currency) parts.push(rateCardSection(trip));
  return parts.join("");
}

// ---- 여행 기록 (TripArchiveCard · SummaryCard · TripBlog) -------------------

function archiveSpend(trip) {
  const duty = dutyOf(trip);
  const yen = duty.filter(d => d.currency === "JPY").reduce((s, d) => s + d.yen, 0);
  const rate = xoRate(trip.id, trip.krwPerUnit > 0 ? trip.krwPerUnit : 0, tripCurrencyCode(trip));
  return { yen, krw: yen * rate };
}

function archiveCard(trip) {
  return `<div class="archive-card">
    <div class="archive-head">
      <span class="archive-icon">${icon("photo_camera")}</span>
      <span class="archive-title">여행 기록</span>
    </div>
    <div class="archive-actions">
      <button type="button" class="small-action filled" data-action="insta-card">${icon("photo_camera")}<span>인스타 카드</span></button>
      <button type="button" class="small-action" data-action="blog-copy">${icon("content_copy")}<span>블로그 글 복사</span></button>
    </div>
  </div>`;
}

function isMovement(item) {
  return item.cat === "MOVE" || item.cat === "WALK" || /항공|비행기|출국|귀국|체크인|이동/.test(item.title);
}
function highlights(trip, items, count = 5) {
  const candidates = items.filter(i => i.status !== "취소" && !isMovement(i) && i.title);
  const fixed = candidates.filter(i => i.isFixedTime).slice().sort((a, b) => a.day - b.day);
  const rest = candidates.slice().sort((a, b) => a.day - b.day || ((model.parseTime(a.time) ?? Infinity) - (model.parseTime(b.time) ?? Infinity)));
  const seen = new Set();
  const result = [];
  for (const i of fixed.concat(rest)) {
    if (seen.has(i.id)) continue;
    seen.add(i.id);
    result.push(i);
    if (result.length >= count) break;
  }
  return result;
}
function cleanSpotTitle(title) {
  return String(title || "").split(" — ")[0].split("(")[0].trim();
}

function blogText(trip, items, spendYen, spendKrw) {
  const out = [];
  out.push("[" + trip.title + "] 여행 기록");
  out.push("");
  const spots = highlights(trip, items, 5).map(i => cleanSpotTitle(i.title));
  if (spots.length) { out.push("대표 스팟: " + spots.join(" · ")); out.push(""); }
  trip.days.forEach(day => {
    const dayItems = items.filter(i => i.day === day.index && i.status !== "취소");
    if (!dayItems.length) return;
    const label = [day.date, day.weekday].filter(Boolean).join(" ").trim() || (day.index + "일차");
    const places = dayItems.filter(i => i.cat !== "MOVE").length;
    out.push("📍 " + label + " · " + places + "곳");
    dayItems.forEach(i => {
      out.push("· " + (i.time || "--:--") + " " + i.title.replace(/\n/g, " ").trim());
    });
    out.push("");
  });
  if (spendYen > 0) {
    const krw = spendKrw > 0 ? " (약 " + wonLabel(spendKrw).replace("원", "") + "원)" : "";
    out.push("총 지출: ¥" + Math.round(spendYen).toLocaleString("en-US") + krw);
    out.push("");
  }
  out.push("✍️ 한 줄 후기");
  out.push("- ");
  out.push("- ");
  out.push("");
  out.push("#" + (trip.place || "여행") + "여행 #여행기록");
  return out.join("\n").trim();
}

function openSummaryCard() {
  const trip = activeTrip();
  const items = itemsOf(trip);
  const spend = archiveSpend(trip);
  showDialog("여행 요약 카드", `<div class="insta-wrap">
    <canvas class="insta-canvas" width="1080" height="1350"></canvas>
    <div class="manage-actions insta-actions">
      <button type="button" class="button--outline" data-action="insta-save">이미지 저장</button>
      <button type="button" class="button--primary" data-action="insta-share">공유</button>
    </div>
  </div>`);
  drawSummaryCard($(".insta-canvas"), trip, items, spend.yen, spend.krw);
}

function drawSummaryCard(canvas, trip, items, spendYen, spendKrw) {
  if (!canvas) return;
  const W = 1080, H = 1350, M = 96;
  const ctx = canvas.getContext("2d");
  canvas.width = W; canvas.height = H;
  const PAPER = "#F5F7FA", INK = "#0F172A", MUTED = "#5B6472", ACCENT = "#2563EB", HAIRLINE = "#E2E8F0";
  const SERIF = '"Noto Serif KR", Georgia, serif';
  const SANS = '"Pretendard", "Noto Sans KR", system-ui, sans-serif';
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);

  function draw(str, x, y, size, color, family, weight, align) {
    ctx.fillStyle = color;
    ctx.font = (weight || "normal") + " " + size + "px " + family;
    ctx.textAlign = align || "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(str, x, y);
  }
  function wrap(str, maxWidth, maxLines) {
    const words = String(str || "").split(" ");
    const lines = [];
    let line = "";
    const flush = () => { lines.push(line); line = ""; };
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (!line || ctx.measureText(test).width <= maxWidth) line = test;
      else { flush(); line = word; }
      while (ctx.measureText(line).width > maxWidth && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxWidth) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    if (line) flush();
    if (lines.length > maxLines) {
      lines.length = maxLines;
      lines[maxLines - 1] = lines[maxLines - 1].replace(/\s+$/, "") + "…";
    }
    return lines;
  }

  let y = 150;
  draw("XO TRIP · 여행 요약", M, y, 26, ACCENT, SANS, "bold");
  y += 30;
  ctx.fillStyle = ACCENT; ctx.fillRect(M, y, 64, 3);
  y += 92;
  const title = trip.title || trip.place;
  wrap(title, W - M * 2, 3).forEach(ln => { draw(ln, M, y, 84, INK, SERIF, "bold"); y += 100; });
  y += 40;
  const subLine = [model.shortDateRange(trip), trip.place].filter(Boolean).join("   ·   ");
  draw(subLine, M, y, 30, MUTED, SANS);
  y += 46;
  const currencyLabel = trip.currency ? trip.currency.toUpperCase() : trip.currencyUnit;
  const counts = [trip.days.length + "일", "일정 " + items.filter(i => i.status !== "취소").length + "건", currencyLabel].filter(Boolean).join("   ·   ");
  draw(counts, M, y, 30, MUTED, SANS);
  y += 40;
  const perDay = trip.days.map(day => {
    const places = items.filter(i => i.day === day.index && i.cat !== "MOVE" && i.status !== "취소").length;
    return places > 0 ? (day.date || (day.index + "일차")) + " " + places + "곳" : null;
  }).filter(Boolean);
  if (perDay.length) { draw(perDay.join("   ·   "), M, y, 26, MUTED, SANS); y += 40; }
  if (spendYen > 0) {
    const krw = spendKrw > 0 ? "  (≈" + wonLabel(spendKrw).replace("원", "") + "원)" : "";
    draw("지출 ¥" + Math.round(spendYen).toLocaleString("en-US") + krw, M, y, 30, MUTED, SANS);
    y += 40;
  }
  y += 4;
  ctx.fillStyle = HAIRLINE; ctx.fillRect(M, y, W - M * 2, 2);
  y += 74;
  draw("주요 장소", M, y, 24, ACCENT, SANS, "bold");
  y += 26;
  const spots = highlights(trip, items, 5);
  spots.forEach((item, i) => {
    y += 62;
    draw(String(i + 1).padStart(2, "0"), M, y, 24, ACCENT, SANS, "bold");
    const nameY = y;
    const nameLines = wrap(cleanSpotTitle(item.title), W - M * 2 - 120, 1);
    draw(nameLines[0] || "", M + 62, nameY, 44, INK, SERIF, "normal");
    draw(item.day + "일차", W - M, nameY, 26, MUTED, SANS, "normal", "right");
    y = nameY + 44;
  });
  if (!spots.length) { y += 50; draw("일정을 넣으면 이곳에 여행의 장면이 모입니다", M, y, 26, MUTED, SANS); }
  const today = new Date();
  const todayText = today.getFullYear() + "." + String(today.getMonth() + 1).padStart(2, "0") + "." + String(today.getDate()).padStart(2, "0");
  draw("XO TRIP에서 만들었어요", M, H - 84, 24, MUTED, SANS);
  draw(todayText, W - M, H - 84, 24, MUTED, SANS, "normal", "right");
}

async function instaCardBlob() {
  const canvas = $(".insta-canvas");
  if (!canvas) return null;
  return new Promise(res => canvas.toBlob(res, "image/png"));
}
function instaFileName(trip) {
  const safe = (trip.title || "trip").replace(/[\\/:*?"<>|\s]/g, "_").slice(0, 24) || "trip";
  const d = new Date();
  const stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
  return "xo-trip-" + safe + "-" + stamp + ".png";
}
async function saveInstaCard() {
  const trip = activeTrip();
  const blob = await instaCardBlob();
  if (!blob) { toast("카드를 만들지 못했어요"); return; }
  download(instaFileName(trip), blob, "image/png");
  toast("이미지를 저장했어요");
}
async function shareInstaCard() {
  const trip = activeTrip();
  const blob = await instaCardBlob();
  if (!blob) { toast("카드를 만들지 못했어요"); return; }
  const file = new File([blob], instaFileName(trip), { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "여행 요약 카드" }); return; } catch {}
  }
  download(instaFileName(trip), blob, "image/png");
}

// ---- 보딩패스 · 숙소 · 티켓 카드 -------------------------------------------

function barcodeBars(code) {
  let seed = 7;
  for (const ch of String(code || "XO TRIP")) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  let rnd = seed || 1;
  const rand = () => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd / 0x7fffffff; };
  let bars = "";
  for (let i = 0; i < 64; i++) {
    const r = rand();
    const w = r < 0.45 ? 2 : r < 0.8 ? 3 : (r < 0.9 ? 5 : 1);
    bars += `<i style="width:${w}px"></i>`;
  }
  return bars;
}

function bpAirport(code, city, terminal, time, alignEnd) {
  return `<div class="bp-airport ${alignEnd ? "end" : ""}">
    <span class="bp-code">${escape(code || "—")}</span>
    <span class="bp-city">${escape([city, terminal].filter(Boolean).join(" ").trim() || "—")}</span>
    <span class="bp-time">${escape(time || "—")}</span>
  </div>`;
}
function miniField(label, value, copyValue) {
  if (copyValue) return `<button type="button" class="bp-field" data-action="copy" data-copy="${escape(copyValue)}"><span class="bp-field-label">${escape(label)}</span><span class="bp-field-value accent">${escape(value)}</span></button>`;
  return `<div class="bp-field"><span class="bp-field-label">${escape(label)}</span><span class="bp-field-value">${escape(value)}</span></div>`;
}

function boardingPassCard(t, pass) {
  return `<div class="pass-card boarding">
    <div class="bp-head">
      <div class="bp-head-main">
        <span class="bp-airline">${escape([pass.airline || "항공편", pass.flightNo].filter(Boolean).join("  "))}</span>
        <span class="bp-sub">${escape([pass.cabin, pass.dateLabel].filter(Boolean).join("  ·  "))}</span>
      </div>
      <button type="button" class="bp-edit" data-action="ticket-edit" data-id="${escape(t.id)}" aria-label="항공권 수정">${icon("edit")}</button>
    </div>
    <div class="perforated-rule" aria-hidden="true"><i class="perf-notch left"></i><i class="perf-line"></i><i class="perf-notch right"></i></div>
    <div class="bp-airports">
      ${bpAirport(pass.fromCode, pass.fromCity, pass.fromTerminal, pass.depTime)}
      <div class="bp-flight"><span class="hairline"></span><span class="bp-flight-glyph">${icon("flight")}</span><span class="hairline"></span></div>
      ${bpAirport(pass.toCode, pass.toCity, pass.toTerminal, pass.arrTime, true)}
    </div>
    <div class="hairline bp-hr"></div>
    <div class="bp-fields">
      ${miniField("예약 번호", t.code || "—", t.code)}
      ${miniField("좌석", pass.seat || "미지정", "")}
      ${pass.passengers ? miniField("탑승", pass.passengers, "") : ""}
    </div>
    ${voucherStripHtml(t.id, t.title || "항공권")}
    <div class="bp-barcode">
      <div class="ticket-barcode">${barcodeBars(t.code || pass.flightNo || t.title)}</div>
      ${t.code ? `<span class="bp-code">${escape(t.code.toUpperCase())}</span>` : ""}
    </div>
  </div>`;
}

function stayTicketCard(trip) {
  const stay = trip.stay;
  return `<div class="pass-card stay">
    <div class="bp-head stay-head">
      <span class="bp-airline">숙소</span>
      <span class="bp-sub">숙소 · 체크인 정보</span>
    </div>
    <div class="perforated-rule" aria-hidden="true"><i class="perf-notch left"></i><i class="perf-line"></i><i class="perf-notch right"></i></div>
    <div class="stay-body">
      <p>${escape(stay)}</p>
    </div>
  </div>`;
}

function ticketRow(trip, t) {
  const url = safeUrl(t.url);
  const tone = typeTone(t.type);
  return `<div class="pass-ticket">
    <div class="pt-head">
      <span class="tone-dot ${tone}" aria-hidden="true"></span>
      <span class="pt-kicker" style="color:${toneColor(tone)}">${escape(TYPE_LABEL[t.type] || "기타")}</span>
    </div>
    <div class="pt-title">${escape(t.title)}</div>
    ${t.subtitle ? `<div class="pt-subtitle">${escape(t.subtitle)}</div>` : ""}
    ${t.code ? `<button type="button" class="code-chip" data-action="copy" data-copy="${escape(t.code)}"><code>${escape(t.code)}</code><span class="meta">복사</span></button>` : ""}
    ${t.note ? `<div class="pt-note">${escape(t.note)}</div>` : ""}
    <div class="pt-links">
      ${url ? `<a class="button small" href="${escape(url)}" target="_blank" rel="noopener">열기</a>` : ""}
      ${t.phone ? `<a class="text-button" href="tel:${escape(encodeURIComponent(t.phone))}">전화</a>` : ""}
      <span class="spacer"></span>
      <button type="button" class="text-button" data-action="ticket-edit" data-id="${escape(t.id)}">수정</button>
      <button type="button" class="text-button danger" data-action="ticket-delete" data-id="${escape(t.id)}">삭제</button>
    </div>
    ${voucherStripHtml(t.id, t.title || "예약")}
  </div>`;
}

function reservationVoucherId(title) {
  let h = 0;
  for (const ch of String(title || "")) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return "resv-" + (h >>> 0).toString(16);
}

function reservationRow(r) {
  const tone = ["info", "positive", "warn", "alert", "muted"].includes(r.tone) ? r.tone : "info";
  return `<div class="pass-ticket">
    <div class="pt-head">
      <span class="tone-dot ${tone}" aria-hidden="true"></span>
      <span class="pt-kicker" style="color:${toneColor(tone)}">${escape(r.badge || "예약")}</span>
    </div>
    <div class="pt-title">${escape(r.title)}</div>
    ${r.code ? `<button type="button" class="code-chip" data-action="copy" data-copy="${escape(r.code)}"><code>${escape(r.code)}</code><span class="meta">복사</span></button>` : ""}
    ${r.lines.length ? `<ul class="bullets pt-lines">${r.lines.map(l => `<li>${escape(l)}</li>`).join("")}</ul>` : ""}
    ${r.phone ? `<div class="pt-links"><a class="text-button" href="tel:${escape(encodeURIComponent(r.phone))}">전화 걸기</a></div>` : ""}
    ${voucherStripHtml(reservationVoucherId(r.title), r.title)}
  </div>`;
}

// ---- 안내 · 준비 카드 ------------------------------------------------------

function guideSection(trip) {
  return sectionHeader("현지 필수 가이드", "인터넷 · 교통") + trip.guides.map(g => sectionCard(g, true)).join("");
}
function researchSection(trip) {
  return sectionHeader("조사 자료") + trip.sections.map(s => sectionCard(s, false)).join("");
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

const PREP_CHECKS_KEY = "xo-trip-prep";
const PREP_ITEMS_KEY = "xo-trip-prep-items";
const PREP_EMERGENCY_KEY = "xo-trip-emergency";
const PREP_DEFAULT_GROUPS = [
  ["서류", [
    ["passport", "여권 유효기간 6개월 이상 남았는지 확인"],
    ["entry", "입국 신고 준비 (일본은 Visit Japan Web)"],
    ["insurance", "여행자보험 가입"],
    ["bookings", "항공권·숙소 예약 확인"],
  ]],
  ["현지 준비", [
    ["money", "환전 및 해외 결제 카드 준비"],
    ["internet", "eSIM·유심·로밍 준비"],
    ["transport", "공항에서 숙소까지 가는 방법 확인"],
  ]],
  ["짐", [
    ["battery", "보조배터리 챙기기 (기내 휴대)"],
    ["adapter", "충전기와 어댑터 챙기기 (일본은 100V A형)"],
    ["medicine", "상비약 챙기기 (현지 반입 규정 확인)"],
  ]],
  ["출발 직전", [
    ["check-in", "온라인 체크인"],
    ["weather", "현지 날씨 확인"],
    ["offline", "지도와 예약 내역 오프라인 저장"],
  ]],
];

function prepStore(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function prepTripData(store, trip) {
  return Object.hasOwn(store, trip.id) ? store[trip.id] || {} : {};
}

function savePrepTripData(key, trip, value) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...prepStore(key), [trip.id]: value }));
    return true;
  } catch {
    toast("저장할 수 없어요. 브라우저 저장 공간을 확인해 주세요.");
    return false;
  }
}

function prepDepartureLabel(trip, today = new Date()) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(trip.startDate) ? Date.parse(trip.startDate) : NaN;
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== trip.startDate) {
    return "출발일 미정";
  }
  const localDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const days = (date - localDay) / 86400000;
  if (days === 0) return "오늘 출발";
  return days > 0 ? `출발까지 ${days}일` : `출발 후 ${-days}일`;
}

function prepGroups(trip) {
  const groups = trip.checklist.length
    ? [["여행 체크리스트", trip.checklist.map(item => ({ ...item, key: "chk:" + item.key }))]]
    : PREP_DEFAULT_GROUPS.map(([title, rows]) => [title, rows.map(([key, text]) => ({ key, text }))]);
  const custom = Object.entries(prepTripData(prepStore(PREP_ITEMS_KEY), trip))
    .filter(([key, text]) => key.startsWith("custom:") && typeof text === "string")
    .map(([key, text]) => ({ key, text, custom: true }));
  if (custom.length) groups.push(["내가 추가한 항목", custom]);
  return groups;
}

function prepChecks(trip) {
  return trip.checklist.length ? checklistMap(trip) : prepTripData(prepStore(PREP_CHECKS_KEY), trip);
}

function setPrepCheck(trip, key, checked) {
  const previous = prepChecks(trip);
  const next = { ...previous };
  if (checked) next[key] = true;
  else delete next[key];
  if (!trip.checklist.length) return savePrepTripData(PREP_CHECKS_KEY, trip, next);

  const hadChecks = Object.hasOwn(state.checklist, trip.id);
  state.checklist[trip.id] = next;
  if (save()) return true;
  if (hadChecks) state.checklist[trip.id] = previous;
  else delete state.checklist[trip.id];
  return false;
}

function prepChecklistHtml(trip) {
  const groups = prepGroups(trip);
  const checked = prepChecks(trip);
  const progress = prepProgress(groups, checked);
  return `<div class="checklist-progress">
    <span class="num-caption" data-prep-progress aria-live="polite">${progress.label}</span>
    <span class="checklist-track" aria-hidden="true"><span class="checklist-fill" style="width:${progress.percent}%"></span></span>
  </div>
  ${groups.map(([title, items]) => `<div class="prep-group">
    <h3>${escape(title)}</h3>
    <ul class="checks">${items.map(item => `<li class="prep-check-line">
      <label class="checkrow prep-check">
        <input type="checkbox" data-prep-check value="${escape(item.key)}" ${checked[item.key] ? "checked" : ""}>
        <span class="txt">${escape(item.text)}${item.due ? `<small class="meta">${escape(item.due)}</small>` : ""}</span>
      </label>
      ${item.custom ? `<button type="button" class="text-button danger prep-delete" data-action="prep-delete" data-key="${escape(item.key)}" aria-label="${escape(item.text)} 삭제">삭제</button>` : ""}
    </li>`).join("")}</ul>
  </div>`).join("")}
  <form class="editor prep-add" data-prep-form="item">
    <label for="prep-item-text">새 체크 항목</label>
    <input id="prep-item-text" name="text" maxlength="100" placeholder="추가할 항목" required>
    <button class="button" type="submit">추가</button>
  </form>`;
}

function prepProgress(groups, checked) {
  const keys = groups.flatMap(([, items]) => items.map(item => item.key));
  const done = keys.filter(key => checked[key]).length;
  return {
    label: `${keys.length}개 중 ${done}개 완료`,
    percent: keys.length ? done / keys.length * 100 : 0,
  };
}

function refreshPrepChecks(trip) {
  const card = document.getElementById("prep-checklist");
  if (!card) return;
  card.innerHTML = prepChecklistHtml(trip);
  card.querySelector("#prep-item-text").focus();
}

// 어느 나라에서나 걸 수 있는 외교부 24시간 영사콜센터를 기본 추천으로 둔다.
const MOFA_CONSULAR_PHONE = "+82-2-3210-0404";
const MOFA_CONSULAR_NAME = "외교부 영사콜센터(24시간)";
const JAPAN_CONSULATE_HINT = "오사카·교토·고베는 주오사카 총영사관, 후쿠오카는 주후쿠오카 총영사관이 가까워요 (번호 확인 필요)";
const PREP_EMERGENCY_FIELDS = [
  ["name", "내 이름"],
  ["bloodType", "혈액형"],
  ["contactName", "한국 비상 연락처 이름"],
  ["contactPhone", "한국 비상 연락처 전화번호", "tel"],
  ["consulatePhone", "영사콜센터·대사관 전화번호", "tel"],
  ["localPhone", "현지 긴급 번호 직접 지정", "tel"],
  ["stayAddress", "숙소 주소"],
  ["memo", "메모 (알레르기 등)", "textarea"],
];
const PREP_MEMO_WARNING = "여권번호 등 민감정보는 적지 마세요.";

function prepEmergencyRegion(trip) {
  const language = model.languageOf(trip).split(/[-_]/)[0];
  const currency = tripCurrencyCode(trip);
  if (currency === "JPY" || (!currency && language === "ja")) return "japan";
  if (currency === "THB" || (!currency && language === "th")) return "thailand";
  if (["EUR", "BGN", "CZK", "DKK", "HUF", "PLN", "RON", "SEK"].includes(currency)
      || (!currency && ["fr", "de", "it", "es", "pt", "nl", "el", "pl", "sv"].includes(language))) return "eu";
  return "";
}

function prepEmergencyData(trip) {
  const saved = prepTripData(prepStore(PREP_EMERGENCY_KEY), trip);
  return {
    consulatePhone: MOFA_CONSULAR_PHONE,
    ...saved,
  };
}

function prepEmergencyNumbers(region) {
  if (region === "japan") return [["경찰", "110"], ["소방·구급", "119"]];
  if (region === "thailand") return [["경찰", "191"], ["구급", "1669"]];
  return [[region === "eu" ? "유럽연합 공통 긴급 번호" : "기본값 · 현지 번호 확인 필요", "112"]];
}

function prepDialNumber(value) {
  const number = String(value || "").replace(/[\s().-]/g, "");
  return /^\+?\d+$/.test(number) ? number : "";
}

function prepPhoneLink(value) {
  const number = prepDialNumber(value);
  return number ? `<a href="tel:${number}">${escape(value)}</a>` : escape(value || "미입력");
}

function prepConsulateHint(region, phone) {
  const number = prepDialNumber(phone);
  if (!number || number !== prepDialNumber(MOFA_CONSULAR_PHONE)) return "";
  return `<small class="meta">${MOFA_CONSULAR_NAME} · 어느 나라에서나 걸 수 있어요</small>`;
}

// 카드에는 "외교부 영사콜센터(24시간) +82-2-3210-0404"처럼 이름과 번호를 한 줄로 보여 준다.
function prepConsulateValue(region, phone) {
  const isDefault = prepDialNumber(phone) === prepDialNumber(MOFA_CONSULAR_PHONE);
  const line = isDefault ? `<span>${MOFA_CONSULAR_NAME} ${prepPhoneLink(phone)}</span>` : prepPhoneLink(phone);
  return line + (region === "japan" ? `<small class="meta">${JAPAN_CONSULATE_HINT}</small>` : "");
}

function prepEmergencyDetails(trip) {
  const data = prepEmergencyData(trip);
  const region = prepEmergencyRegion(trip);
  const numbers = data.localPhone ? [["", data.localPhone]] : prepEmergencyNumbers(region);
  const fields = [
    ["이름 · 혈액형", escape([data.name, data.bloodType].filter(Boolean).join(" · ") || "미입력")],
    ["한국 비상 연락처", `${data.contactName ? `<span>${escape(data.contactName)}</span>` : ""}${data.contactPhone || !data.contactName ? prepPhoneLink(data.contactPhone) : ""}`],
    ["현지 영사콜센터·대사관", prepConsulateValue(region, data.consulatePhone)],
    ["현지 긴급 번호", numbers.map(([label, number]) => `<span>${label ? escape(label) + " " : ""}${prepPhoneLink(number)}</span>`).join("")],
    ["숙소 주소", escape(data.stayAddress || "미입력")],
  ];
  if (data.memo) fields.push(["메모", escape(data.memo)]);
  return `<dl class="prep-emergency-details">${fields.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
}

function prepEmergencyCard(trip) {
  return prepEmergencyDetails(trip) + `<div class="prep-emergency-actions">
    <button type="button" class="button--outline" aria-haspopup="dialog" data-action="prep-emergency-edit">카드 수정</button>
    <button type="button" class="button--primary" aria-haspopup="dialog" data-action="prep-emergency-open">전체 화면</button>
  </div>`;
}

function editPrepEmergency(trip) {
  const data = prepEmergencyData(trip);
  const region = prepEmergencyRegion(trip);
  showDialog("비상 연락 카드 수정", `<form class="editor prep-emergency-editor" data-prep-form="emergency">
    ${PREP_EMERGENCY_FIELDS.map(([key, label, type]) => {
      const value = escape(data[key] || "");
      if (type === "textarea") {
        return `<label>${label}<textarea name="${key}" rows="3" maxlength="300" aria-describedby="prep-memo-warning">${value}</textarea>
          <small class="prep-memo-warning" id="prep-memo-warning">${PREP_MEMO_WARNING}</small></label>`;
      }
      const hint = key === "consulatePhone" ? prepConsulateHint(region, data.consulatePhone) : "";
      const localHint = key === "localPhone" ? `<small class="meta">비워 두면 기본 긴급 번호를 표시해요.</small>` : "";
      return `<label>${label}<input type="${type || "text"}" name="${key}" maxlength="${type === "tel" ? 32 : 180}" value="${value}">${hint}${localHint}</label>`;
    }).join("")}
    <button type="submit" class="button--primary">저장</button>
  </form>`);
}

function openPrepEmergency(trip) {
  const dialog = document.createElement("dialog");
  dialog.className = "prep-emergency-full";
  dialog.setAttribute("aria-labelledby", "prep-emergency-title");
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.innerHTML = `<div class="prep-full-body">
    <header><h2 id="prep-emergency-title">비상 연락 카드</h2>
      <form method="dialog"><button type="submit" class="button--outline" autofocus>닫기</button></form></header>
    ${prepEmergencyDetails(trip)}
  </div>`;
  document.body.appendChild(dialog);
  dialog.showModal();
}

function checklistCard(trip, title, list, prefix) {
  const map = checklistMap(trip);
  const done = list.filter(i => map[prefix + i.key]).length;
  const ratio = list.length ? done / list.length : 0;
  return sectionHeader(title) + `<div class="checklist-card">
    <div class="checklist-progress">
      <span class="num-caption">${done} / ${list.length}</span>
      <span class="checklist-track"><span class="checklist-fill" style="width:${(ratio * 100).toFixed(1)}%"></span></span>
    </div>
    <ul class="checks">${list.map(i => {
      const key = prefix + i.key;
      const on = !!map[key];
      return `<li><button type="button" class="checkrow" data-action="checklist" data-key="${escape(key)}" role="checkbox" aria-checked="${on}">
        <span class="box" aria-hidden="true">${on ? icon("check") : ""}</span><span class="txt">${escape(i.text)}</span>${i.due ? `<span class="due">${escape(i.due)}</span>` : ""}</button></li>`;
    }).join("")}</ul>
  </div>`;
}

function costCard(trip) {
  return sectionHeader("비용 요약") + `<div class="cost-card">
    ${trip.costHeadline ? `<h3 class="cost-headline">${escape(trip.costHeadline)}</h3>` : ""}
    ${trip.costNotes.map(n => `<p class="meta">${escape(n)}</p>`).join("")}
    <table class="costs"><tbody>${trip.costs.map(r => {
      const amount = r.amount == null ? "" : (r.amount === 0 ? "미정" : Number(r.amount).toLocaleString() + (r.unit || ""));
      return `<tr><td>${escape(r.label)}${r.note ? `<small class="meta">${escape(r.note)}</small>` : ""}</td><td class="num">${escape(amount)}</td></tr>`;
    }).join("")}</tbody></table></div>`;
}

function emergencyCard(trip) {
  return sectionHeader("긴급 연락처") + `<div class="emergency-card"><ul class="emergency">${trip.emergency.map(c => `<li>
    <div class="em-info"><strong>${escape(c.label)}</strong>${c.number ? `<button type="button" class="num" data-action="copy" data-copy="${escape(c.number)}">${escape(c.number)}</button>` : ""}${c.note ? `<small class="meta">${escape(c.note)}</small>` : ""}</div>
    ${c.number ? `<a class="call" href="tel:${escape(encodeURIComponent(c.number))}">전화</a>` : ""}</li>`).join("")}</ul></div>`;
}

// ---- 환율 계산기 (RateCard) -------------------------------------------------

function rateTextOf(value) {
  const v = Number(value) || 0;
  return (v % 1 === 0) ? String(Math.round(v)) : v.toFixed(2);
}
function rateCardSection(trip) {
  const unit = trip.currencyUnit || trip.currency || "엔";
  const fallback = trip.krwPerUnit > 0 ? trip.krwPerUnit : 0;
  const rate = xoRate(trip.id, fallback, tripCurrencyCode(trip));
  const rateText = rateTextOf(rate);
  if (typeof refreshFx === "function") refreshFx();
  return sectionHeader("환율 계산기", "1" + unit + " = " + (rate > 0 ? rateText : "?") + "원") + `<div class="rate-card">
    <div class="rate-row">
      <label class="rate-amount"><span class="rate-label">${escape(unit)}</span><input id="rate-amount" inputmode="decimal" placeholder="금액" data-input-action="rate-calc"></label>
      <div class="rate-won"><span class="kicker">원화</span><span id="rate-won" class="num-display">—</span></div>
    </div>
    <div class="rate-chips">${[1000, 5000, 10000, 50000].map(v => `<button type="button" class="rate-chip" data-action="rate-set" data-value="${v}">${v.toLocaleString()}</button>`).join("")}</div>
    <div class="hairline"></div>
    <div class="rate-row rate-edit">
      <span class="num-caption">1${escape(unit)} =</span>
      <input id="rate-value" inputmode="decimal" value="${escape(rateText)}" data-input-action="rate-save">
      <span class="num-caption" id="rate-hundred"></span>
    </div>
    <p class="meta" id="rate-min"></p>
    <p class="meta rate-basis">${escape(typeof fxStatus === "function" ? fxStatus(trip).sub : "")}</p>
  </div>`;
}

globalThis.xoRateCalc = function () {
  const trip = activeTrip();
  if (!trip) return;
  const unit = trip.currencyUnit || trip.currency || "엔";
  const fallback = trip.krwPerUnit > 0 ? trip.krwPerUnit : 0;
  const rate = xoRate(trip.id, fallback, tripCurrencyCode(trip));
  const amount = Number($("#rate-amount")?.value) || 0;
  const wonEl = $("#rate-won");
  if (wonEl) {
    wonEl.textContent = (amount > 0 && rate > 0) ? wonLabel(amount * rate) : "—";
    wonEl.style.color = (amount > 0 && rate > 0) ? "" : "var(--outline)";
  }
  xoRateHints(unit, rate);
};
globalThis.xoRateSave = function () {
  const trip = activeTrip();
  if (!trip) return;
  const v = Number($("#rate-value")?.value) || 0;
  const unit = trip.currencyUnit || trip.currency || "엔";
  const fallback = trip.krwPerUnit > 0 ? trip.krwPerUnit : 0;
  if (v > 0) xoSetRate(trip.id, v);
  const rate = v > 0 ? v : xoRate(trip.id, fallback, tripCurrencyCode(trip));
  xoRateHints(unit, rate);
};
globalThis.xoRateSet = function (v) {
  const el = $("#rate-amount");
  if (el) { el.value = v; xoRateCalc(); }
};
function xoRateHints(unit, rate) {
  const hundred = $("#rate-hundred");
  if (hundred) hundred.textContent = "100" + unit + " ≈ " + wonLabel(rate * 100);
  const min = $("#rate-min");
  if (min) min.textContent = "사후면세 최소 5,000" + unit + " = " + wonLabel(5000 * rate);
}

// ---- 티켓 편집 · 체크리스트 · 삭제 ----------------------------------------

// 항공편처럼 보이는 제목·구간은 저장 시 구분을 '항공'으로 자동 전환한다.
const FLIGHT_CODE_RE = /\b(?:[A-Z]{2}|[0-9][A-Z]|[A-Z][0-9])\s?\d{2,4}\b/;
function looksLikeFlight(text) {
  const s = String(text || "");
  if (FLIGHT_CODE_RE.test(s)) return true;
  return /(?:→|->)/.test(s) && /\b\d{1,2}:\d{2}\b/.test(s);
}
document.addEventListener("submit", event => {
  const form = event.target;
  if (!form || form.dataset.form !== "ticket") return;
  const typeSel = form.querySelector('select[name="type"]');
  if (!typeSel || typeSel.value === "flight") return;
  const data = new FormData(form);
  const text = `${data.get("title") || ""} ${data.get("subtitle") || ""}`;
  if (looksLikeFlight(text)) typeSel.value = "flight";
}, true);

// 예약·티켓 코드를 복사하면 토스트로 알린다 (app.js 의 copy 핸들러보다 먼저 실행).
// 실제 마크업: 티켓 카드·예약 카드는 .code-chip, 탑승권 카드의 예약 번호는 .bp-field 다.
document.addEventListener("click", event => {
  const btn = event.target.closest('[data-action="copy"]');
  if (!btn || !btn.dataset.copy) return;
  if (!btn.classList.contains("code-chip") && !btn.classList.contains("bp-field")) return;
  if (typeof copyToClipboard !== "function" || typeof toast !== "function") return;
  if (!copyToClipboard(btn.dataset.copy)) return;
  // 여기서 복사했으니 app.js 의 copy 핸들러가 한 번 더 복사하며 버튼 글자를 "복사됨"으로
  // 바꿔 칩 모양을 망가뜨리지 않게 막는다. 토스트는 이 한 곳에서만 띄운다.
  event.stopImmediatePropagation();
  toast("예약번호를 복사했어요");
}, true);

function openTicketEditor(t) {
  const value = t || { id: "", type: "booking", title: "", subtitle: "", code: "", url: "", note: "", phone: "" };
  showDialog(t ? "티켓·예약 수정" : "티켓·예약 추가", `<form class="editor" data-form="ticket" data-id="${escape(t?.id || "")}">
    <label>구분<select name="type">${Object.entries(TYPE_LABEL).map(([k, l]) => `<option value="${k}" ${value.type === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label>제목<input name="title" maxlength="120" value="${escape(value.title)}" required></label>
    <label>시간·구간·좌석<input name="subtitle" maxlength="200" value="${escape(value.subtitle)}" placeholder="예: 1/10(일) 09:30 인천 → 13:30 도착공항 KE123 32A"></label>
    <label>예약 번호·코드<input name="code" maxlength="80" value="${escape(value.code)}"></label>
    <label>링크 URL<input name="url" maxlength="300" value="${escape(value.url)}"></label>
    <label>전화<input name="phone" maxlength="30" value="${escape(value.phone)}"></label>
    <label>메모<textarea name="note" rows="3" maxlength="500">${escape(value.note)}</textarea></label>
    <button class="button">${t ? "저장" : "추가"}</button>
    ${t ? `<button type="button" class="remove" data-action="ticket-delete" data-id="${escape(t.id)}">티켓·예약 삭제</button>` : ""}</form>`);
}

function toggleChecklist(key) {
  const trip = activeTrip();
  const map = { ...checklistMap(trip) };
  if (map[key]) delete map[key]; else map[key] = true;
  state.checklist[trip.id] = map;
  save();
  render();
}

function deleteTicket(id) {
  const trip = activeTrip();
  if (!window.confirm("이 티켓·예약을 삭제할까요?")) return;
  state.tickets[trip.id] = ticketsOf(trip).filter(t => t.id !== id);
  delete voucherCache[id];
  save(); closeDialog(); render();
}

// ---- 패스 전용 이벤트 ------------------------------------------------------

document.addEventListener("change", event => {
  const input = event.target;
  if (!input.matches("[data-prep-check]")) return;
  const trip = activeTrip();
  if (!trip || !setPrepCheck(trip, input.value, input.checked)) {
    input.checked = !input.checked;
    return;
  }
  const card = input.closest("#prep-checklist");
  const progress = prepProgress(prepGroups(trip), prepChecks(trip));
  card.querySelector("[data-prep-progress]").textContent = progress.label;
  card.querySelector(".checklist-fill").style.width = `${progress.percent}%`;
});

document.addEventListener("submit", event => {
  const form = event.target;
  const kind = form.dataset.prepForm;
  if (!kind) return;
  event.preventDefault();
  const trip = activeTrip();
  if (!trip) return;
  if (kind === "item") {
    const input = form.elements.text;
    const text = input.value.trim();
    if (!text) {
      toast("추가할 항목을 입력해 주세요.");
      input.focus();
      return;
    }
    const custom = prepTripData(prepStore(PREP_ITEMS_KEY), trip);
    const key = "custom:" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
    if (savePrepTripData(PREP_ITEMS_KEY, trip, { ...custom, [key]: text })) refreshPrepChecks(trip);
    return;
  }
  if (kind === "emergency") {
    const data = {};
    for (const [key, , type] of PREP_EMERGENCY_FIELDS) {
      const input = form.elements[key];
      data[key] = input.value.trim();
      if (type === "tel" && data[key] && !prepDialNumber(data[key])) {
        toast("전화번호 형식을 확인해 주세요.");
        input.focus();
        return;
      }
    }
    if (!savePrepTripData(PREP_EMERGENCY_KEY, trip, data)) return;
    closeDialog();
    const card = document.getElementById("prep-emergency");
    if (card) {
      card.innerHTML = prepEmergencyCard(trip);
      card.querySelector('[data-action="prep-emergency-edit"]').focus();
    }
    toast("비상 연락 카드를 저장했어요.");
  }
});

document.addEventListener("click", async event => {
  const btn = event.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  const trip = activeTrip();
  switch (action) {
    case "prep-delete": {
      if (!trip) break;
      const key = btn.dataset.key;
      const custom = { ...prepTripData(prepStore(PREP_ITEMS_KEY), trip) };
      if (!key.startsWith("custom:") || !Object.hasOwn(custom, key)) break;
      delete custom[key];
      if (savePrepTripData(PREP_ITEMS_KEY, trip, custom)) {
        if (prepChecks(trip)[key]) setPrepCheck(trip, key, false);
        refreshPrepChecks(trip);
      }
      break;
    }
    case "prep-emergency-edit":
      if (trip) editPrepEmergency(trip);
      break;
    case "prep-emergency-open":
      if (trip) openPrepEmergency(trip);
      break;
    case "quick-pass":
      openQuickPass();
      break;
    case "bp-close":
      bpView = null;
      {
        const root = document.getElementById("bp-full");
        if (root) root.hidden = true;
      }
      break;
    case "bp-prev":
      bpSlide(-1);
      break;
    case "bp-next":
      bpSlide(1);
      break;
    case "voucher-attach":
      pendingVoucher = { ownerId: btn.dataset.owner, title: btn.dataset.title };
      voucherFileInput().click();
      break;
    case "voucher-open":
      openVoucherViewer(btn.dataset.owner, btn.dataset.title);
      break;
    case "vv-close":
      viewerState = null;
      document.getElementById("voucher-viewer").hidden = true;
      break;
    case "vv-prev":
      if (viewerState) { viewerState.index -= 1; renderVoucherViewer(); }
      break;
    case "vv-next":
      if (viewerState) { viewerState.index += 1; renderVoucherViewer(); }
      break;
    case "vv-add":
      if (viewerState) {
        pendingVoucher = { ownerId: viewerState.ownerId, title: viewerState.title };
        voucherFileInput().click();
      }
      break;
    case "vv-delete": {
      if (!viewerState) break;
      const ownerId = viewerState.ownerId;
      const f = viewerState.files[viewerState.index];
      if (!f) break;
      if (!window.confirm("바우처를 삭제할까요? 이 사진은 웹앱 안에서 지워져요. 되돌리려면 다시 첨부해야 해요.")) break;
      try { await removeVoucher(f.id); } catch { break; }
      try { voucherCache[ownerId] = await voucherFiles(ownerId); } catch { voucherCache[ownerId] = []; }
      document.querySelectorAll("[data-voucher-owner]").forEach(node => {
        node.innerHTML = voucherChipHtml(node.dataset.voucherOwner, node.dataset.voucherTitle);
      });
      if (voucherCache[ownerId].length) {
        if (viewerState) {
          viewerState.files = voucherCache[ownerId];
          if (viewerState.index >= viewerState.files.length) viewerState.index = viewerState.files.length - 1;
          renderVoucherViewer();
        }
      } else if (viewerState) {
        document.getElementById("voucher-viewer").hidden = true;
        viewerState = null;
      }
      break;
    }
    case "insta-card":
      openSummaryCard();
      break;
    case "blog-copy": {
      const spend = archiveSpend(trip);
      const ok = copyToClipboard(blogText(trip, itemsOf(trip), spend.yen, spend.krw));
      toast(ok ? "블로그 글을 복사했어요" : "복사하지 못했어요");
      break;
    }
    case "insta-save":
      saveInstaCard();
      break;
    case "insta-share":
      shareInstaCard();
      break;
  }
});

document.addEventListener("DOMContentLoaded", ensureVoucherViewer);
