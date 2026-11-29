"use strict";

// ---- 쇼핑 (ShoppingScreen.kt · Shop.kt · RateStore.kt) --------------------

// 매장 필터 — 여행이 바뀌면 초기화.
let shopFilter = "";
let shopFilterTripId = null;

// 환율 저장소: 원 per 1 unit(여행 통화), 달러 환율(면세 한도 환산).
// Android 의 RateStore(trip_rate) · ShopStore(usd_krw) 와 별개로 웹 localStorage 에 둔다.
const SHOP_RATE_KEY = "xo-trip-rates";
function shopRates() {
  try { return JSON.parse(localStorage.getItem(SHOP_RATE_KEY)) || {}; } catch { return {}; }
}
function persistShopRates(all) {
  try { localStorage.setItem(SHOP_RATE_KEY, JSON.stringify(all)); } catch {}
}
function manualRateOf(tripId) {
  const rec = shopRates()[tripId] || {};
  return (typeof rec.rate === "number" && rec.rate > 0) ? rec.rate : null;
}
function manualUsdOf(tripId) {
  const rec = shopRates()[tripId] || {};
  return (typeof rec.usdKrw === "number" && rec.usdKrw > 0) ? rec.usdKrw : null;
}
// Many trip files carry only the unit word ("엔") and no ISO code — map it.
const UNIT_TO_CODE = { "엔": "JPY", "달러": "USD", "유로": "EUR", "바트": "THB", "위안": "CNY", "동": "VND",
  "페소": "PHP", "링깃": "MYR", "루피아": "IDR", "파운드": "GBP", "프랑": "CHF", "대만달러": "TWD",
  "홍콩달러": "HKD", "싱가포르달러": "SGD", "호주달러": "AUD", "캐나다달러": "CAD", "원": "KRW" };
function tripCurrencyCode(trip) {
  if (!trip) return "";
  const code = String(trip.currency || "").trim().toUpperCase();
  return code || UNIT_TO_CODE[String(trip.currencyUnit || "").trim()] || "";
}
// 자동 환율을 못 받았을 때 쓰는 통화별 기준값(원 per 1 단위). 쇼핑·패스가 같은 값을 쓴다.
const FX_BASELINE = { JPY: 9, USD: 1380, EUR: 1500, GBP: 1750, CNY: 190, TWD: 43, HKD: 177, THB: 40,
  VND: 0.055, PHP: 24, MYR: 300, SGD: 1030, IDR: 0.085, AUD: 900, CAD: 1000, CHF: 1550, KRW: 1 };
function baselineRate(currency, tripFallback) {
  if (tripFallback > 0) return tripFallback;
  return FX_BASELINE[String(currency || "").toUpperCase()] || 1;
}
function xoRate(tripId, fallback, currency) {
  const manual = manualRateOf(tripId);
  if (manual != null) return manual;
  if (!currency && typeof activeTrip === "function") {
    const t = activeTrip();
    if (t && t.id === tripId) currency = tripCurrencyCode(t);
  }
  const auto = fxKrwPer(currency);
  return auto != null ? auto : baselineRate(currency, fallback);
}
function xoSetRate(tripId, value) {
  if (!(value > 0)) return;
  const all = shopRates();
  all[tripId] = Object.assign({}, all[tripId], { rate: value });
  persistShopRates(all);
}
function xoUsdKrw(tripId) {
  const manual = manualUsdOf(tripId);
  if (manual != null) return manual;
  const auto = fxKrwPer("USD");
  return auto != null ? auto : 1380;
}
function xoSetUsdKrw(tripId, value) {
  if (!(value > 0)) return;
  const all = shopRates();
  all[tripId] = Object.assign({}, all[tripId], { usdKrw: value });
  persistShopRates(all);
}

// ---- 자동 환율 (ExchangeRate-API, 1시간에 한 번) ----------------------------
const FX_CACHE_KEY = "xo-trip-fx-latest";
const FX_ATTEMPT_KEY = "xo-trip-fx-attempt";
const FX_ENDPOINT = "https://open.er-api.com/v6/latest/KRW";
const FX_TTL = 60 * 60 * 1000;
let fxLoading = null;

function readFxCache() {
  try { const v = JSON.parse(localStorage.getItem(FX_CACHE_KEY)); return v && typeof v === "object" ? v : null; } catch { return null; }
}
function writeFxCache(v) {
  try { localStorage.setItem(FX_CACHE_KEY, JSON.stringify(v)); } catch {}
}
function fxAttemptAt() {
  try { return Number(localStorage.getItem(FX_ATTEMPT_KEY)) || 0; } catch { return 0; }
}
function markFxAttempt() {
  try { localStorage.setItem(FX_ATTEMPT_KEY, String(Date.now())); } catch {}
}
function fxKrwPer(code) {
  const key = String(code || "").toUpperCase();
  if (!key) return null;
  const cache = readFxCache();
  const value = cache && cache.rates ? cache.rates[key] : null;
  return (typeof value === "number" && value > 0) ? value : null;
}
function fxTimeLabel(ms) {
  const d = new Date(Number(ms) || 0);
  if (!Number.isFinite(d.getTime()) || !ms) return "";
  return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}
// 받은 값은 1시간 동안 쓰고, 실패(또는 화면을 닫아 끊긴 시도)는 30초 뒤에 다시 시도한다.
const FX_RETRY = 30 * 1000;
function refreshFx(force = false) {
  const now = Date.now();
  const fetchedAt = (readFxCache() || {}).fetchedAt || 0;
  if (!force && now - fetchedAt < FX_TTL) return Promise.resolve();
  if (!force && now - fxAttemptAt() < FX_RETRY) return Promise.resolve();
  if (fxLoading) return fxLoading;
  markFxAttempt();
  fxLoading = fetch(FX_ENDPOINT, { cache: "no-store" })
    .then(res => { if (!res.ok) throw new Error("fx"); return res.json(); })
    .then(json => {
      if (!json || json.result !== "success" || !json.rates) throw new Error("fx");
      const rates = {};
      Object.keys(json.rates).forEach(code => {
        const perKrw = Number(json.rates[code]);
        if (perKrw > 0) rates[code] = Math.round((1 / perKrw) * 10000) / 10000;
      });
      writeFxCache({
        fetchedAt: Date.now(),
        updatedAt: Number(json.time_last_update_unix) > 0 ? Number(json.time_last_update_unix) * 1000 : Date.now(),
        rates,
      });
      if (typeof route === "function" && (route() === "shopping" || route() === "passes")) render();
    })
    .catch(() => {
      const cache = readFxCache();
      if (cache) { cache.failedAt = Date.now(); writeFxCache(cache); }
    })
    .finally(() => {
      fxLoading = null;
      // '불러오는 중'이던 화면을 실패 안내(기준값)로 바꿔 준다.
      if (typeof route === "function" && (route() === "shopping" || route() === "passes")) render();
    });
  return fxLoading;
}

function fxStatus(trip) {
  const manual = manualRateOf(trip.id) != null || manualUsdOf(trip.id) != null;
  if (manual) return { manual: true, sub: "직접 입력한 값 · 자동 환율을 쓰지 않아요" };
  const cache = readFxCache();
  if (!cache || !cache.rates) {
    if (fxLoading) return { manual: false, sub: "환율 불러오는 중…" };
    return { manual: false, sub: "환율을 불러오지 못했어요 · 기준값으로 계산 중(실제와 다를 수 있어요)" };
  }
  const label = fxTimeLabel(cache.updatedAt || cache.fetchedAt);
  if (cache.failedAt && cache.failedAt > (cache.fetchedAt || 0)) {
    return { manual: false, sub: "오프라인 · " + label + " 값" };
  }
  return { manual: false, sub: label + " 기준 · ExchangeRate-API" };
}

function clearManualFx(tripId) {
  const all = shopRates();
  const rec = Object.assign({}, all[tripId]);
  delete rec.rate;
  delete rec.usdKrw;
  all[tripId] = rec;
  persistShopRates(all);
}
function wonLabel(n) { return Math.round(Number(n) || 0).toLocaleString("en-US") + "원"; }
function todayLabel() { const d = new Date(); return (d.getMonth() + 1) + "/" + d.getDate(); }

// 품목·매장에서 읽는 쇼핑 카테고리 (ShoppingScreen.kt ShopCategory).
const SHOP_CATEGORIES = [
  { key: "SNACK", label: "간식", glyph: "🍪", words: ["과자", "초콜릿", "쿠키", "스낵", "간식", "사탕", "젤리", "빵"] },
  { key: "BEAUTY", label: "뷰티", glyph: "🧴", words: ["화장", "스킨", "로션", "립", "파운", "선크림", "향수", "마스크팩"] },
  { key: "CAMERA", label: "카메라", glyph: "📷", words: ["카메라", "렌즈", "필름", "삼각대", "스트랩"] },
  { key: "ELECTRONICS", label: "전자", glyph: "🎧", words: ["이어폰", "헤드폰", "충전", "케이블", "배터리", "전자"] },
  { key: "CLOTHES", label: "의류", glyph: "👕", words: ["옷", "셔츠", "가방", "신발", "양말", "모자"] },
  { key: "MEDICINE", label: "약", glyph: "💊", words: ["약", "영양", "비타민", "연고", "패치", "의약"] },
  { key: "DRINK", label: "주류", glyph: "🍶", words: ["술", "사케", "위스키", "맥주", "와인", "주류"] },
  { key: "SOUVENIR", label: "기념품", glyph: "🎁", words: ["기념", "선물", "엽서", "마그넷", "인형", "키링", "오미야게"] },
];
const SHOP_CATEGORY_ETC = { key: "ETC", label: "잡화", glyph: "🛍" };
function shopCategoryOf(name, shop) {
  const text = ((name || "") + " " + (shop || "")).toLowerCase();
  for (const c of SHOP_CATEGORIES) if (c.words.some(w => text.includes(w))) return c;
  return SHOP_CATEGORY_ETC;
}
const SHOP_UNASSIGNED = "미지정";
function storeLabel(w) { return (w.shop || "").trim() ? w.shop.trim() : SHOP_UNASSIGNED; }

function shoppingPage(trip) {
  const wish = wishOf(trip);
  const duty = dutyOf(trip);
  if (shopFilterTripId !== trip.id) { shopFilter = ""; shopFilterTripId = trip.id; }
  const parts = [];
  parts.push(`<div class="section-tabs shop-tabs" role="tablist" aria-label="쇼핑 구역">
    <button type="button" class="section-tab ${shopTab === "wish" ? "on" : ""}" role="tab" aria-selected="${shopTab === "wish"}" data-action="shop-tab" data-tab="wish">
      <span>살 것</span>${wish.length ? `<span class="count-badge">${wish.length}</span>` : ""}
    </button>
    <button type="button" class="section-tab ${shopTab === "duty" ? "on" : ""}" role="tab" aria-selected="${shopTab === "duty"}" data-action="shop-tab" data-tab="duty">
      <span>쓴 돈</span>${duty.length ? `<span class="count-badge">${duty.length}</span>` : ""}
    </button></div>`);
  parts.push(spendDashboard(trip, duty));
  parts.push(shopTab === "wish" ? wishSection(trip, wish) : dutySection(trip, duty));
  if (shopTab === "wish") parts.push(`<button type="button" class="shop-fab" data-action="wish-new" aria-label="사고 싶은 것 추가">${icon("add")}</button>`);
  refreshFx();
  return parts.join("");
}

// ---- TOTAL SPEND 카드 (SpendDashboardCard) ---------------------------------

function spendDashboard(trip, duty) {
  const local = duty.filter(d => d.currency !== "KRW");
  const krwCount = duty.length - local.length;
  const totalLocal = local.reduce((s, d) => s + d.yen, 0);
  const refundLocal = local.reduce((s, d) => s + model.refundOf(d.yen, d.currency), 0);
  const refundedCount = local.filter(d => d.refunded && model.isTaxFree(d.yen, d.currency)).length;
  const taxFreeCount = local.filter(d => model.isTaxFree(d.yen, d.currency)).length;
  const rule = model.taxFreeRule(trip.currency || "JPY");
  const yenKrw = xoRate(trip.id, trip.krwPerUnit > 0 ? trip.krwPerUnit : 0, tripCurrencyCode(trip));
  const totalKrw = totalLocal * yenKrw;
  const usdKrw = xoUsdKrw(trip.id);
  const fx = fxStatus(trip);
  const usedUsd = usdKrw > 0 ? totalKrw / usdKrw : 0;
  const overLimit = usedUsd > 800;
  const progress = Math.max(0, Math.min(1, usedUsd / 800));
  const remainingUsd = Math.max(0, 800 - usedUsd);
  const unit = trip.currencyUnit || trip.currency || "엔";
  const sub = [totalKrw > 0 ? "≈ " + wonLabel(totalKrw) : "", "실지출 " + moneySign(Math.max(0, totalLocal - refundLocal), trip)].filter(Boolean).join("  ·  ");
  const limitNote = overLimit
    ? "면세 한도 초과 $" + Math.round(usedUsd - 800) + (usdKrw > 0 ? " (약 " + wonLabel((usedUsd - 800) * usdKrw) + ")" : "")
    : "남은 면세 한도 $" + Math.round(remainingUsd) + (usdKrw > 0 ? " (약 " + wonLabel(remainingUsd * usdKrw) + ")" : "");
  const countNote = "면세 " + taxFreeCount + "건 · 환급 " + refundedCount + "건" + (krwCount > 0 ? " · 원화 " + krwCount + "건 제외" : "");
  const localRateText = (Number(yenKrw) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `<section class="spend-card">
    <div class="spend-top">
      <span class="kicker accent">총 지출</span>
      <span class="num-caption">${todayLabel()} 기준</span>
    </div>
    <p class="spend-total">${escape(moneySign(totalLocal, trip))}</p>
    <p class="spend-sub">${escape(sub)}</p>
    <div class="spend-limit-row">
      <span class="spend-limit-label">한국 입국 때 면세 한도</span>
      <span class="num-caption ${overLimit ? "over" : ""}">$${Math.round(usedUsd)} / $800</span>
    </div>
    <div class="spend-track"><span class="spend-fill ${overLimit ? "over" : ""}" style="width:${(progress * 100).toFixed(1)}%"></span></div>
    <p class="spend-limit-note ${overLimit ? "over" : ""}">${escape(limitNote)}</p>
    <button type="button" class="spend-rate" data-action="shop-rate">
      <span class="spend-rate-main">
        <span class="spend-rate-kicker">${fx.manual ? "환율 (수동 입력)" : "환율 (자동)"}</span>
        <span class="spend-rate-value">1$ = ${wonLabel(usdKrw)}  ·  1 ${escape(unit)} = ${localRateText}원</span>
        <span class="spend-rate-sub">${escape(fx.sub)}</span>
      </span>
      <span class="spend-rate-edit">수정</span>
    </button>
    <p class="spend-rate-note">카드 결제 환율과 조금 다를 수 있어요.
      ${fx.manual ? `<button type="button" class="link-button" data-action="shop-rate-auto">자동으로 되돌리기</button> · ` : ""}<a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a></p>
    <div class="spend-refund-row">
      <span class="spend-refund-label">환급 예상 (${rule.percent}%)</span>
      <span class="num-strong">${escape(moneySign(refundLocal, trip))}</span>
      <span class="spend-refund-count">${escape(countNote)}</span>
    </div>
  </section>`;
}

// ---- 살 것 ----------------------------------------------------------------

function wishSection(trip, wish) {
  const stores = [];
  wish.forEach(w => { const s = storeLabel(w); if (!stores.includes(s)) stores.push(s); });
  stores.sort((a, b) => (a === SHOP_UNASSIGNED ? 1 : 0) - (b === SHOP_UNASSIGNED ? 1 : 0));
  const activeFilter = shopFilter && stores.includes(shopFilter) ? shopFilter : "";
  const visible = activeFilter ? wish.filter(w => storeLabel(w) === activeFilter) : wish;
  const groups = [];
  visible.forEach(w => {
    const s = storeLabel(w);
    let g = groups.find(x => x.store === s);
    if (!g) { g = { store: s, items: [] }; groups.push(g); }
    g.items.push(w);
  });
  groups.sort((a, b) => (a.store === SHOP_UNASSIGNED ? 1 : 0) - (b.store === SHOP_UNASSIGNED ? 1 : 0));

  const parts = [];
  if (wish.length && stores.length > 1) {
    const pills = [["", "전체"]].concat(stores.map(s => [s, s]));
    parts.push(`<div class="store-strip">${pills.map(([val, label]) => `<button type="button" class="filter-pill ${activeFilter === val ? "on" : ""}" data-action="shop-filter" data-store="${escape(val)}" aria-pressed="${activeFilter === val}">${escape(label)}</button>`).join("")}</div>`);
  }
  if (!wish.length) parts.push(`<p class="shop-empty">위시리스트 없음 · 오른쪽 아래 + 로 추가</p>`);
  groups.forEach(g => {
    parts.push(`<div class="shop-group">${storeGroupHeader(trip, g.store, g.items)}<div class="shop-list">${g.items.map(w => wishRow(trip, w)).join("")}</div></div>`);
  });
  return parts.join("");
}

function storeGroupHeader(trip, store, items) {
  const expected = items.reduce((s, i) => s + (i.purchased && i.paidYen > 0 ? i.paidYen : i.yen), 0);
  const left = items.filter(i => !i.purchased).length;
  return `<div class="store-head">
    <span class="store-dot" aria-hidden="true"></span>
    <span class="store-name">${escape(store)}</span>
    <span class="store-count">${items.length}개 중 ${left > 0 ? left + "개 남음" : "모두 구매"}</span>
    <span class="store-total num-strong">${escape(moneySign(expected, trip))}</span>
  </div>`;
}

function wishRow(trip, w) {
  const cat = shopCategoryOf(w.name, w.shop);
  const amount = w.purchased && w.paidYen > 0 ? w.paidYen : w.yen;
  const code = tripCurrencyCode(trip);
  const rate = xoRate(trip.id, trip.krwPerUnit > 0 ? trip.krwPerUnit : 0, code);
  const krwText = amount > 0 && code !== "KRW" && rate > 0 ? "약 " + wonLabel(amount * rate) : "";
  const note = [w.purchased ? "장부" : "예상", krwText].filter(Boolean).join(" · ");
  return `<div class="shop-wish ${w.purchased ? "done" : ""}">
    <button type="button" class="soft-check" data-action="wish-buy" data-id="${escape(w.id)}" aria-pressed="${w.purchased}" aria-label="${w.purchased ? "이미 장부에 기록됨" : "구매 완료"}">${icon("check")}</button>
    <span class="shop-cat" aria-hidden="true">${cat.glyph}</span>
    <button type="button" class="shop-wish-main" data-action="wish-edit" data-id="${escape(w.id)}">
      <span class="shop-wish-name">${escape(w.name || "이름 없음")}</span>
      <span class="shop-wish-cat">${escape(cat.label)}</span>
    </button>
    <span class="shop-wish-price">${escape(moneySign(amount, trip))}<small>${escape(note)}</small></span>
  </div>`;
}

// ---- 쓴 돈 ----------------------------------------------------------------

function dutySection(trip, duty) {
  const parts = [];
  parts.push(`<div class="ledger-actions"><span class="spacer"></span><button type="button" class="small-action filled" data-action="duty-new">${icon("add")}<span>직접 입력</span></button></div>`);
  if (!duty.length) parts.push(`<p class="shop-empty">지출 없음</p>`);
  else parts.push(`<div class="shop-list">${duty.map(d => dutyRow(trip, d)).join("")}</div>`);
  return parts.join("");
}

function dutyRow(trip, d) {
  const cat = shopCategoryOf(d.name, "");
  const taxFree = model.isTaxFree(d.yen, d.currency);
  const refund = model.refundOf(d.yen, d.currency);
  const amount = d.currency === "KRW" ? "₩" + Number(d.yen).toLocaleString() : moneySign(d.yen, trip);
  return `<div class="shop-duty">
    <div class="shop-duty-top">
      <span class="shop-cat" aria-hidden="true">${cat.glyph}</span>
      <button type="button" class="shop-duty-main" data-action="duty-edit" data-id="${escape(d.id)}">
        <span class="shop-duty-name">${escape(d.name || "이름 없음")}${taxFree ? `<span class="kicker accent">면세</span>` : ""}</span>
        <span class="shop-duty-meta">${escape(cat.label)} · ${d.payment === "cash" ? "현금" : "카드"}</span>
        ${taxFree ? `<span class="shop-duty-refund">환급 ${escape(moneySign(refund, trip))}</span>` : ""}
      </button>
      <span class="shop-duty-amount">${escape(amount)}${d.date ? `<small>${escape(d.date)}</small>` : ""}</span>
      <button type="button" class="shop-duty-edit" data-action="duty-edit" data-id="${escape(d.id)}" aria-label="수정">${icon("edit")}</button>
    </div>
    <div class="shop-duty-foot">
      <button type="button" class="mini-toggle ${d.cabin ? "on" : ""}" data-action="duty-baggage" data-id="${escape(d.id)}" data-cabin="true">기내</button>
      <button type="button" class="mini-toggle ${!d.cabin ? "on" : ""}" data-action="duty-baggage" data-id="${escape(d.id)}" data-cabin="false">위탁</button>
      <span class="spacer"></span>
      ${taxFree ? `<button type="button" class="refund-toggle" data-action="duty-refund" data-id="${escape(d.id)}" aria-pressed="${d.refunded}"><span class="soft-check small" aria-hidden="true">${icon("check")}</span>공항 환급</button>` : ""}
    </div>
  </div>`;
}

// ---- 편집 다이얼로그 -------------------------------------------------------

function openWishEditor(w) {
  const trip = activeTrip();
  const value = w || { id: "", name: "", yen: 0, shop: "" };
  const unit = trip.currencyUnit || trip.currency || "";
  showDialog(w ? "위시리스트 수정" : "위시리스트 추가", `<form class="editor" data-form="wish" data-id="${escape(w?.id || "")}">
    <label>품목<input name="name" maxlength="80" value="${escape(value.name)}" required></label>
    <label>예상 금액 (${escape(unit)})<input name="yen" type="number" min="0" max="10000000" value="${value.yen || ""}"></label>
    <label>매장 · 장소<input name="shop" maxlength="80" value="${escape(value.shop)}"></label>
    <div class="chips" style="margin:0">${STORE_SUGGESTIONS.map(s => `<button type="button" class="chip" data-action="wish-store" data-store="${escape(s)}">${escape(s)}</button>`).join("")}</div>
    <p class="meta">같은 매장 품목끼리 묶여 보입니다. 비워두면 '미지정'이 됩니다.</p>
    <button class="button">${w ? "저장" : "추가"}</button>
    ${w ? `<button type="button" class="remove" data-action="wish-delete" data-id="${escape(w.id)}">이 품목 삭제</button>` : ""}</form>`);
}

function purchasePreviewText(paid) {
  const trip = activeTrip();
  if (!(paid > 0)) return "";
  const yenKrw = xoRate(trip.id, trip.krwPerUnit > 0 ? trip.krwPerUnit : 0);
  const rule = model.taxFreeRule(trip.currency || "JPY");
  const taxFree = paid >= rule.minimum && rule.percent > 0;
  return "= " + wonLabel(paid * yenKrw) + (taxFree ? " · 면세 (환급 " + moneySign(Math.floor(paid * rule.percent / 100), trip) + ")" : "");
}
globalThis.xoPurchasePreview = function (input) {
  const el = document.getElementById("purchase-preview");
  if (el) el.textContent = purchasePreviewText(Number(input.value) || 0);
};

function openPurchase(w) {
  const trip = activeTrip();
  const unit = trip.currencyUnit || trip.currency || "";
  showDialog("구매 완료", `<form class="editor" data-form="purchase" data-id="${escape(w.id)}">
    <p class="pt-title">${escape(w.name)}</p>
    <p class="meta">예상 ${escape(moneySign(w.yen, trip))}${w.shop ? ` · ${escape(w.shop)}` : ""}</p>
    <label>실제 구매 금액 (${escape(unit)})<input name="paid" type="number" min="1" max="10000000" value="${w.yen || ""}" required oninput="xoPurchasePreview(this)"></label>
    <p class="meta" id="purchase-preview">${escape(purchasePreviewText(w.yen))}</p>
    <button class="button">장부에 기록</button></form>`);
}

function openDutyEditor(d) {
  const trip = activeTrip();
  const currency = /^[A-Z]{3}$/.test(trip.currency || "") ? trip.currency : "JPY";
  const value = d || { id: "", name: "", yen: 0, currency, payment: "card", date: "", cabin: true, refunded: false };
  showDialog(d ? "장부 수정" : "장부에 추가", `<form class="editor" data-form="duty" data-id="${escape(d?.id || "")}">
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
    ${d ? `<button type="button" class="remove" data-action="duty-delete" data-id="${escape(d.id)}">이 항목 삭제</button>` : ""}</form>`);
}

function openUsdRateDialog() {
  const trip = activeTrip();
  const current = Math.round(xoUsdKrw(trip.id));
  showDialog("달러 환율", `<form class="editor" data-form="usd-rate">
    <label>1$ = ? 원<input name="usd" type="number" min="1" max="1000000" inputmode="numeric" value="${current}" required></label>
    <p class="meta">면세 한도 $800을 원화로 환산해 누적 게이지에 반영합니다.</p>
    <button class="button">저장</button></form>`);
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

// ---- 쇼핑 전용 이벤트 (앱 전역 핸들러에 없는 동작) -------------------------

document.addEventListener("click", event => {
  const btn = event.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === "shop-filter") {
    shopFilter = btn.dataset.store || "";
    render();
  } else if (action === "shop-rate") {
    openUsdRateDialog();
  } else if (action === "shop-rate-auto") {
    const trip = activeTrip();
    if (trip) { clearManualFx(trip.id); refreshFx(true); render(); }
  }
});

document.addEventListener("submit", event => {
  if (event.target.dataset.form !== "usd-rate") return;
  event.preventDefault();
  const trip = activeTrip();
  const value = Number(new FormData(event.target).get("usd"));
  if (!(value > 0)) return;
  xoSetUsdKrw(trip.id, value);
  closeDialog(); render();
});
