"use strict";

// ---- 쇼핑 (ShoppingScreen.kt · Shop.kt · RateStore.kt) --------------------

// 매장 필터 — 여행이 바뀌면 초기화.
let shopFilter = "";
let shopFilterTripId = null;

// 예산 — 여행 id 별로 따로 저장한다. {tripId: 원 단위 숫자}
const BUDGET_KEY = "xo-trip-budget";
let budgetEditTripId = null;
function tripBudgets() {
  try { const v = JSON.parse(localStorage.getItem(BUDGET_KEY)); return v && typeof v === "object" ? v : {}; } catch { return {}; }
}
function budgetOf(tripId) {
  const v = tripBudgets()[tripId];
  return (typeof v === "number" && v > 0) ? v : 0;
}
function setBudget(tripId, value) {
  const all = tripBudgets();
  if (value > 0) all[tripId] = Math.round(value);
  else delete all[tripId];
  try { localStorage.setItem(BUDGET_KEY, JSON.stringify(all)); } catch {}
}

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
  return { manual: false, sub: label + " 기준 · 환율 제공처" };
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
      <span>지출 내역</span>${duty.length ? `<span class="count-badge">${duty.length}</span>` : ""}
    </button></div>`);
  if (shopTab === "duty") parts.push(budgetCard(trip, duty));
  parts.push(spendDashboard(trip, duty));
  parts.push(shopTab === "wish" ? wishSection(trip, wish) : dutySection(trip, duty));
  if (shopTab === "wish") parts.push(`<button type="button" class="shop-fab" data-action="wish-new" aria-label="살 것 추가">${icon("add")}</button>`);
  refreshFx();
  return parts.join("");
}

// ---- 예산 카드 -------------------------------------------------------------

// 장부 날짜("M/D")를 여행 일차(1..N)로 바꾼다. 못 읽으면 0.
function dutyDayIndex(trip, dateText) {
  const m = /^(\d{1,2})\s*[\/.\-]\s*(\d{1,2})$/.exec(String(dateText || "").trim());
  const start = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(trip.startDate || ""));
  if (!m || !start) return 0;
  const startMs = Date.UTC(+start[1], +start[2] - 1, +start[3]);
  let target = Date.UTC(+start[1], +m[1] - 1, +m[2]);
  if (target < startMs) target = Date.UTC(+start[1] + 1, +m[1] - 1, +m[2]);
  return Math.round((target - startMs) / 86400000) + 1;
}

function budgetRow(label, value, muted) {
  return `<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:4px 0">
    <span style="font-size:12.5px;line-height:17px;color:var(--on-surface-variant)">${escape(label)}</span>
    <span class="num" style="font-size:13px;line-height:17px;font-weight:600;${muted ? "color:var(--on-surface-variant);font-weight:500" : ""}">${escape(value)}</span>
  </div>`;
}

function budgetCard(trip, duty) {
  const budget = budgetOf(trip.id);
  const rate = xoRate(trip.id, trip.krwPerUnit > 0 ? trip.krwPerUnit : 0, tripCurrencyCode(trip));
  const krwOf = d => d.currency === "KRW" ? d.yen : d.yen * rate;
  const totalKrw = duty.reduce((s, d) => s + krwOf(d), 0);

  const items = typeof itemsOf === "function" ? itemsOf(trip) : [];
  const planned = items.filter(it => typeof it.cost === "number" && it.cost > 0);
  const plannedLocal = planned.reduce((s, it) => s + it.cost, 0);
  const plannedKrw = plannedLocal * rate;

  // 일자별 — 여행 기간 안 날짜는 일차로, 그 밖/빈 날짜는 따로 모은다.
  const dayTotals = {};
  const otherTotals = {};
  const dayCount = Array.isArray(trip.days) ? trip.days.length : 0;
  duty.forEach(d => {
    const won = krwOf(d);
    const idx = dutyDayIndex(trip, d.date);
    if (dayCount > 0 && idx >= 1 && idx <= dayCount) {
      dayTotals[idx] = (dayTotals[idx] || 0) + won;
    } else {
      const date = String(d.date || "").trim();
      const label = date ? "여행 밖 " + date : "날짜 없음";
      otherTotals[label] = (otherTotals[label] || 0) + won;
    }
  });
  const datedDays = Object.keys(dayTotals).map(Number).sort((a, b) => a - b);
  const shownDays = dayCount > 0 && dayCount <= 21 && datedDays.length
    ? Array.from({ length: dayCount }, (_, i) => i + 1)
    : datedDays;

  // 항목별 — 장부 품목 이름을 기존 쇼핑 카테고리로 묶는다.
  const catTotals = {};
  duty.forEach(d => {
    const cat = shopCategoryOf(d.name, "");
    if (!catTotals[cat.key]) catTotals[cat.key] = { label: cat.label, glyph: cat.glyph, won: 0 };
    catTotals[cat.key].won += krwOf(d);
  });
  const cats = Object.values(catTotals).sort((a, b) => b.won - a.won);

  const editing = budgetEditTripId === trip.id;
  const pct = budget > 0 ? totalKrw / budget : 0;
  const over = budget > 0 && totalKrw > budget;
  const remain = budget - totalKrw;

  const parts = [];
  parts.push(`<section class="spend-card" style="padding:16px 18px;margin-bottom:0">
    <div class="spend-top">
      <span class="kicker accent">예산</span>
      ${editing ? "" : `<button type="button" data-action="budget-edit" style="background:none;border:0;padding:4px 0;color:var(--secondary);font-size:11.5px;line-height:16px;font-weight:600;cursor:pointer">${budget > 0 ? "예산 수정" : "예산 정하기"}</button>`}
    </div>`);

  if (editing) {
    parts.push(`<form data-form="budget" style="display:flex;gap:8px;margin-top:10px;align-items:center">
      <input name="budget" type="number" min="0" max="1000000000" inputmode="numeric" placeholder="예: 800000" value="${budget > 0 ? budget : ""}" style="flex:1;min-width:0;padding:9px 10px;border-radius:10px;border:1px solid var(--outline);background:var(--surface);color:var(--on-surface);font:inherit">
      <button class="small-action filled">저장</button>
      <button type="button" class="small-action" data-action="budget-cancel">취소</button>
    </form>
    <p class="spend-limit-note">원 단위로 적어 주세요. 비워 두고 저장하면 예산이 지워져요.</p>`);
  } else {
    parts.push(`<p class="num-caption" style="margin-top:9px">총 지출 / 예산</p>
      <p class="spend-total" style="font-size:21px;line-height:27px;margin-top:2px">${wonLabel(totalKrw)}<span style="font-size:13px;line-height:18px;font-weight:500;color:var(--on-surface-variant)"> / ${budget > 0 ? wonLabel(budget) : "예산 없음"}</span></p>`);
    if (budget > 0) {
      parts.push(`<div class="spend-track" style="margin-top:9px"><span class="spend-fill ${over ? "over" : ""}" style="width:${(Math.min(1, pct) * 100).toFixed(1)}%"></span></div>
        <div class="spend-limit-row" style="margin-top:6px">
          <span class="spend-limit-note ${over ? "over" : ""}">${over ? "예산보다 " + wonLabel(-remain) + " 더 썼어요" : "남은 예산 " + wonLabel(remain)}</span>
          <span class="num-caption ${over ? "over" : ""}">${Math.round(pct * 100)}%</span>
        </div>`);
    } else {
      parts.push(`<p class="spend-sub">예산을 정하면 남은 돈과 진행률이 보여요.</p>`);
    }
  }

  parts.push(`<div class="hairline" style="margin:12px 0 6px;opacity:.6"></div>`);
  parts.push(budgetRow("실제 지출", wonLabel(totalKrw)));
  parts.push(budgetRow("일정 비용 (예정)", plannedLocal > 0 ? wonLabel(plannedKrw) : "없음", plannedLocal <= 0));
  if (plannedLocal > 0) {
    parts.push(`<p class="spend-limit-note">${escape(model.moneySign(plannedLocal, trip))} · ${planned.length}건 · 아직 쓰지 않은 예정 금액이라 위 지출에 더하지 않아요.</p>`);
  }

  if (duty.length) {
    parts.push(`<p class="kicker" style="margin:14px 0 2px">일자별 지출</p>`);
    if (shownDays.length) {
      shownDays.forEach(idx => {
        const won = dayTotals[idx] || 0;
        const date = dayCount >= idx && trip.days[idx - 1] ? String(trip.days[idx - 1].date || "") : "";
        const md = /^\d{4}-(\d{2})-(\d{2})$/.exec(date);
        const dayLabel = `${idx}일차` + (md ? ` (${Number(md[1])}/${Number(md[2])})` : "");
        parts.push(budgetRow(dayLabel, wonLabel(won), won <= 0));
      });
    }
    Object.keys(otherTotals).sort().forEach(label => {
      parts.push(budgetRow(label, wonLabel(otherTotals[label])));
    });

    parts.push(`<p class="kicker" style="margin:14px 0 2px">항목별 지출</p>`);
    cats.forEach(cat => parts.push(budgetRow(cat.glyph + " " + cat.label, wonLabel(cat.won))));
  } else {
    parts.push(`<p class="spend-limit-note" style="margin-top:12px">지출 내역을 추가하면 일자별·항목별로 볼 수 있어요.</p>`);
  }
  parts.push(`</section>`);
  return parts.join("");
}

// ---- TOTAL SPEND 카드 (SpendDashboardCard) ---------------------------------

function spendDashboard(trip, duty) {
  const local = duty.filter(d => d.currency !== "KRW");
  const krwRows = duty.filter(d => d.currency === "KRW");
  const krwDirect = krwRows.reduce((s, d) => s + d.yen, 0);
  const totalLocal = local.reduce((s, d) => s + d.yen, 0);
  const refundLocal = local.reduce((s, d) => s + model.refundOf(d.yen, d.currency), 0);
  const refundedCount = local.filter(d => d.refunded && model.isTaxFree(d.yen, d.currency)).length;
  const taxFreeCount = local.filter(d => model.isTaxFree(d.yen, d.currency)).length;
  const rule = model.taxFreeRule(trip.currency || "JPY");
  const yenKrw = xoRate(trip.id, trip.krwPerUnit > 0 ? trip.krwPerUnit : 0, tripCurrencyCode(trip));
  const totalKrw = totalLocal * yenKrw + krwDirect;
  const usdKrw = xoUsdKrw(trip.id);
  const fx = fxStatus(trip);
  const usedUsd = usdKrw > 0 ? totalKrw / usdKrw : 0;
  const overLimit = usedUsd > 800;
  const progress = Math.max(0, Math.min(1, usedUsd / 800));
  const remainingUsd = Math.max(0, 800 - usedUsd);
  const unit = trip.currencyUnit || trip.currency || "엔";
  const sub = totalKrw > 0 ? "원화로 약 " + wonLabel(totalKrw) : "";
  const limitNote = overLimit
    ? "면세 한도 초과 $" + Math.round(usedUsd - 800) + (usdKrw > 0 ? " (약 " + wonLabel((usedUsd - 800) * usdKrw) + ")" : "")
    : "남은 면세 한도 $" + Math.round(remainingUsd) + (usdKrw > 0 ? " (약 " + wonLabel(remainingUsd * usdKrw) + ")" : "");
  const countNote = "면세 " + taxFreeCount + "건 · 환급 " + refundedCount + "건" + (krwRows.length > 0 ? " · 원화 " + krwRows.length + "건 포함" : "");
  const localRateText = (Number(yenKrw) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `<section class="spend-card">
    <div class="spend-top">
      <span class="kicker accent">총 지출</span>
      <span class="num-caption">${todayLabel()} 기준</span>
    </div>
    <p class="spend-total">${escape(model.moneySign(totalLocal, trip))}</p>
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
      ${fx.manual ? `<button type="button" class="link-button" data-action="shop-rate-auto">자동으로 되돌리기</button> · ` : ""}<a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">환율 제공처</a></p>
    <div class="spend-refund-row">
      <span class="spend-refund-label">예상 환급(받기 전) · ${rule.percent}%</span>
      <span class="num-strong">${escape(model.moneySign(refundLocal, trip))}</span>
      <span class="spend-refund-count">${escape(countNote)}</span>
    </div>
    <p class="spend-limit-note">아직 받기 전이라 총 지출에서 빼지 않았어요.</p>
    <div class="spend-refund-row">
      <span class="spend-refund-label">환급 받으면 실지출</span>
      <span class="num-strong">${escape(wonLabel(Math.max(0, totalKrw - refundLocal * yenKrw)))}</span>
    </div>
  </section>`;
}

// ---- 일정 → 살 것 후보 -----------------------------------------------------

// 일정 항목에서 쇼핑 후보를 뽑는 규칙 (_shop-extract-spec.md).
const SHOP_IMPORT_CATS = ["CAMERA", "CLOTHES", "SHOP", "SHOPPING"];
const SHOP_TITLE_WORDS = /쇼핑|구입|구매|기념품|선물|면세점|살 것/;
const SHOP_MEMO_WORDS = /쇼핑 예산|구입비|살 것/;
const SHOP_GOODS_REJECT = /\d+\/\d+|[~〜]|시간|마감|없음|다른 날|영업/;

// 메모의 "살 것 — …" 목록 (_shop-memo-spec.md).
const SHOP_MEMO_HEAD = /살\s*것\s*[—:\-]?\s*/;
const SHOP_MEMO_PRICE = /\s*(?:약\s*)?([\d,]+)(\s*~\s*[\d,]+)?\s*엔(대)?$/;

// 품목 이름: 괄호 묶음 삭제 후 공백 여러 개를 한 칸으로.
function shopItemName(text) {
  return String(text || "")
    .replace(/\([^)]*\)/g, "").replace(/（[^）]*）/g, "")
    .replace(/\s+/g, " ").trim();
}

// 메모 목록의 〔현지어〕 — 이름에서 떼어 nameLocal 로 들고 온다. id 는 〔〕 뺀 이름으로 만든다.
function shopLocalSplit(value) {
  const locals = [];
  const plain = String(value || "")
    .replace(/〔\s*([^〕]*?)\s*〕/g, (match, local) => {
      const picked = String(local || "").replace(/\s+/g, " ").trim();
      if (picked) locals.push(picked);
      return " ";
    })
    .replace(/\s+/g, " ").trim();
  return { name: plain, nameLocal: locals.join(" ") };
}

// 메모에서 살 것 목록을 꺼낸다 → [{name, yen, nameLocal}].
function memoGoods(memo) {
  const text = String(memo || "");
  const head = SHOP_MEMO_HEAD.exec(text);
  if (!head) return [];
  let rest = text.slice(head.index + head[0].length);
  rest = rest.replace(/\([^)]*\)/g, "").replace(/（[^）]*）/g, "");
  // 〔현지어〕 안의 구분자(·, /)는 품목을 쪼개지 않게 잠시 감춘다.
  rest = rest.replace(/〔[^〕]*〕/g, m => m.replace(/·/g, "\u0001").replace(/\//g, "\u0002"));
  // 끝 자르기: 첫 "제외" 또는 ". " 또는 문자열 끝.
  const stops = [rest.indexOf("제외"), rest.indexOf(". ")].filter(i => i >= 0);
  if (stops.length) rest = rest.slice(0, Math.min(...stops));
  // 메모 끝이 "… 350엔." 처럼 마침표로 끝나면 떼어 낸다 (그래야 가격·이름 key 가 같다).
  rest = rest.trimEnd().replace(/\.$/, "");
  const out = [];
  // " / " 만 쪼갠다 ("위스키/우디향" 처럼 공백 없는 슬래시는 그대로).
  rest.split(" / ").forEach(chunk => {
    let body = chunk;
    const colon = body.search(/[:：]/);
    if (colon >= 0 && body.slice(0, colon).trim().length <= 12) body = body.slice(colon + 1);
    body.split("·").forEach(piece => {
      let name = piece.trim().replace(/\u0001/g, "·").replace(/\u0002/g, "/");
      const local = shopLocalSplit(name);
      name = local.name;
      let yen = 0;
      const price = name.match(SHOP_MEMO_PRICE);
      if (price) {
        name = name.slice(0, price.index);
        // 범위(~)나 "엔대"는 가격을 모르는 것으로 본다.
        if (!price[2] && !price[3]) yen = Number(price[1].replace(/,/g, "")) || 0;
      }
      name = shopItemName(name);
      if (name) out.push({ name, yen, nameLocal: local.nameLocal });
    });
  });
  return out;
}

// 메모에서 살 것 목록만 지운다. 파싱(memoGoods)과 같은 범위 — "제외" 문장은 남긴다.
function stripMemoGoods(memo) {
  const text = String(memo || "");
  if (!memoGoods(text).length) return memo;
  const head = SHOP_MEMO_HEAD.exec(text);
  if (!head) return memo;
  const rest = text.slice(head.index + head[0].length);
  let end = rest.length;
  let depth = 0;
  for (let i = 0; i < rest.length; i += 1) {
    const ch = rest[i];
    if (ch === "(" || ch === "（") depth += 1;
    else if (ch === ")" || ch === "）") { if (depth > 0) depth -= 1; }
    else if (depth === 0) {
      if (rest.startsWith("제외", i)) { end = i; break; }
      if (ch === "." && i + 1 < rest.length && /\s/.test(rest[i + 1])) {
        end = i + 1;
        while (end < rest.length && /\s/.test(rest[end])) end += 1;
        break;
      }
    }
  }
  const before = text.slice(0, head.index).replace(/\s+$/, "");
  const after = rest.slice(end).replace(/^\s+/, "");
  let out = before && after ? before + " " + after : before + after;
  out = out.replace(/^[\s/]+/, "").replace(/[\s/]+$/, "");
  return out;
}

// 괄호·시각·소요 시간을 지우고 공백과 끝 punctuation 을 다듬는다.
function shopClean(text) {
  let s = String(text || "");
  s = s.replace(/\([^)]*\)/g, "").replace(/（[^）]*）/g, "");
  s = s.replace(/\d{1,2}:\d{2}/g, "");
  s = s.replace(/\d+\s*(분|시간)/g, "");
  s = s.replace(/\s+/g, " ").trim();
  return s.replace(/^[—\-:→·\s]+/, "").replace(/[—\-:→·\s]+$/, "");
}

// 제목 하나를 {store, names[]} 로 나눈다.
function shopParseItem(item) {
  const title = String(item?.title || "");
  const dash = title.indexOf("—");
  const left = shopClean(dash >= 0 ? title.slice(0, dash) : title);
  const right = dash >= 0 ? title.slice(dash + 1) : "";

  let store = left;
  let goodsHint = "";
  const colon = left.search(/[:：]/);
  if (colon >= 0) {
    const before = left.slice(0, colon).trim();
    const after = left.slice(colon + 1).trim();
    if (before.includes("쇼핑")) store = after;
    else if (before && !/\s/.test(before) && before.length <= 6) { goodsHint = before; store = after; }
    else store = before;
  }
  store = store.trim().slice(0, 40);

  let goods = shopClean(right).replace(/\s*(비교|구경|확인|둘러보기)$/, "").trim();
  if (!goods || goods.length > 40 || SHOP_GOODS_REJECT.test(goods)) goods = goodsHint;
  // 품목 이름이 없으면 후보도 없다 — "옷"·"쇼핑" 같은 카테고리 이름은 살 것이 아니다.
  const names = String(goods || "").split(/[·、]|, /).map(s => s.trim()).filter(s => s && !isShopPlaceholder(s));
  return { store, names };
}

// 앱에서 고친 일정(state.items)이 먼저 — 묶음 파일의 원래 일정이 아니다.
function shopItemList(trip) {
  if (typeof itemsOf === "function") { try { return itemsOf(trip) || []; } catch { /* state 없음 */ } }
  return Array.isArray(trip?.items) ? trip.items : [];
}

// 카테고리 이름·일정 표시일 뿐 품목이 아닌 말 — 후보로 뽑지 않고, 예전에 담긴 것은 지운다.
const SHOP_PLACEHOLDERS = new Set([
  "옷", "의류", "잡화", "과자", "간식", "디저트", "화장품", "약", "상비약", "식품", "음식",
  "기념품", "선물", "굿즈", "소품", "생활용품", "요리템", "고정템", "카메라 용품",
  "쇼핑", "필수", "구경",
]);
function isShopPlaceholder(name) { return SHOP_PLACEHOLDERS.has(String(name || "").trim()); }

// 일정 카드 → 살 것 후보. 품목 하나가 후보 하나.
function shopCandidates(trip) {
  const out = [];
  const seen = new Set();
  shopItemList(trip).forEach((item, index) => {
    if (!item) return;
    const cat = String(item.cat || "").toUpperCase();
    const title = String(item.title || "");
    const memo = String(item.memo || "");
    // 메모에 "살 것 —" 목록이 있으면 MOVE 여도 후보.
    // "과자"·"잡화" 같은 분류 이름은 품목이 아니다.
    const memoList = memoGoods(memo).filter(g => !isShopPlaceholder(g.name));
    if (cat === "MOVE" && !memoList.length) return;
    const picked = memoList.length > 0 || SHOP_IMPORT_CATS.includes(cat) || SHOP_TITLE_WORDS.test(title) || SHOP_MEMO_WORDS.test(memo);
    if (!picked) return;
    const parsed = shopParseItem(item);
    // 메모 목록이 있으면 그것이 카드의 품목들, 없으면 제목 규칙.
    const names = memoList.length ? memoList.map(g => g.name) : parsed.names;
    const locals = memoList.length ? memoList.map(g => g.nameLocal || "") : parsed.names.map(() => "");
    const itemId = item.id || ("item" + index);
    // id 는 순번 대신 품목 이름에서 만든 key — 메모를 고쳐도 같은 품목은 같은 id.
    const keyCount = {};
    names.forEach((name, n) => {
      // 같은 매장·같은 품목이 두 일정에 나오면 한 번만 (고엔지 북쪽·남쪽 골목).
      const dupKey = name + "|" + parsed.store;
      if (seen.has(dupKey)) return;
      seen.add(dupKey);
      const base = "wish_s_" + itemId + "_" + String(name).replace(/\s+/g, "").toLowerCase();
      keyCount[base] = (keyCount[base] || 0) + 1;
      out.push({
        id: keyCount[base] > 1 ? base + "_" + keyCount[base] : base,
        itemId,
        fromMemo: memoList.length > 0,
        day: item.day,
        time: item.time || "",
        name,
        nameLocal: locals[n] || (memoList.length ? "" : String(item.nameLocal || "")),
        shop: parsed.store,
        yen: memoList.length
          ? (memoList[n] ? memoList[n].yen : 0)
          : (parsed.names.length === 1 && Number(item.cost) > 0 ? Number(item.cost) : 0),
      });
    });
  });
  return out;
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
  if (wish.length && wish.some(w => !String(w.nameLocal || "").trim() || !String(w.note || "").trim())) {
    parts.push(`<div class="wish-fill-row"><button type="button" class="small-action" data-action="wish-local-ai">${icon("translate")}<span>현지어·설명 채우기</span></button></div>`);
  }
  if (wish.length && stores.length > 1) {
    const pills = [["", "전체"]].concat(stores.map(s => [s, s]));
    parts.push(`<div class="store-strip">${pills.map(([val, label]) => `<button type="button" class="filter-pill ${activeFilter === val ? "on" : ""}" data-action="shop-filter" data-store="${escape(val)}" aria-pressed="${activeFilter === val}">${escape(label)}</button>`).join("")}</div>`);
  }
  if (!wish.length) parts.push(`<p class="shop-empty">살 것이 없어요. 오른쪽 아래 + 버튼으로 추가하세요.</p>`);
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
    <span class="store-total num-strong">${escape(model.moneySign(expected, trip))}</span>
  </div>`;
}

function wishRow(trip, w) {
  const cat = shopCategoryOf(w.name, w.shop);
  const amount = w.purchased && w.paidYen > 0 ? w.paidYen : w.yen;
  const code = tripCurrencyCode(trip);
  const rate = xoRate(trip.id, trip.krwPerUnit > 0 ? trip.krwPerUnit : 0, code);
  const krwText = amount > 0 && code !== "KRW" && rate > 0 ? "약 " + wonLabel(amount * rate) : "";
  const note = [w.purchased ? "지출 기록" : "예상", krwText].filter(Boolean).join(" · ");
  return `<div class="shop-wish ${w.purchased ? "done" : ""}">
    <button type="button" class="soft-check" data-action="wish-buy" data-id="${escape(w.id)}" aria-pressed="${w.purchased}" aria-label="${w.purchased ? "지출 내역에 기록한 품목" : "구매 완료"}">${icon("check")}</button>
    <span class="shop-cat" aria-hidden="true">${cat.glyph}</span>
    <button type="button" class="shop-wish-main" data-action="wish-edit" data-id="${escape(w.id)}">
      <span class="shop-wish-name">${escape(w.name || "이름 없음")}</span>
      ${w.nameLocal ? `<span class="shop-wish-local">${escape(w.nameLocal)}</span>` : ""}
      ${w.note ? `<span class="shop-wish-note">${escape(w.note)}</span>` : ""}
      <span class="shop-wish-cat">${escape(cat.label)}</span>
    </button>
    <span class="shop-wish-price">${escape(moneySign(amount, trip))}<small>${escape(note)}</small></span>
    <button type="button" class="shop-wish-del" data-action="wish-row-delete" data-id="${escape(w.id)}" aria-label="지우기">${icon("delete")}</button>
  </div>`;
}

// ---- 쓴 돈 ----------------------------------------------------------------

function dutySection(trip, duty) {
  const parts = [];
  parts.push(`<div class="ledger-actions"><span class="spacer"></span><button type="button" class="small-action filled" data-action="duty-new">${icon("add")}<span>직접 입력</span></button></div>`);
  if (!duty.length) parts.push(`<p class="shop-empty">지출 내역이 없어요.</p>`);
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
  const value = w || { id: "", name: "", nameLocal: "", note: "", yen: 0, shop: "" };
  const unit = trip.currencyUnit || trip.currency || "";
  showDialog(w ? "살 것 수정" : "살 것 추가", `<form class="editor" data-form="wish" data-id="${escape(w?.id || "")}">
    <label>품목<input name="name" maxlength="80" value="${escape(value.name)}" required></label>
    <label>현지어 이름<input name="nameLocal" maxlength="120" value="${escape(value.nameLocal)}" placeholder="예: セキ孫六 三徳包丁 165mm"></label>
    <label>설명<input name="note" maxlength="120" value="${escape(value.note)}" placeholder="예: 위장약 · 노란 상자"></label>
    <label>예상 금액 (${escape(unit)})<input name="yen" type="number" min="0" max="10000000" value="${value.yen || ""}"></label>
    <label>매장 · 장소<input name="shop" maxlength="80" value="${escape(value.shop)}"></label>
    <div class="chips" style="margin:0">${STORE_SUGGESTIONS.map(s => `<button type="button" class="chip" data-action="wish-store" data-store="${escape(s)}">${escape(s)}</button>`).join("")}</div>
    <p class="meta">같은 매장의 품목을 한데 모아 보여 줘요. 매장을 비워 두면 '미지정'으로 표시해요.</p>
    <button class="button">${w ? "저장" : "추가"}</button>
    ${w ? `<button type="button" class="remove" data-action="wish-delete" data-id="${escape(w.id)}">이 품목 삭제</button>` : ""}</form>`);
}

// 살 것의 현지어 이름·설명을 채운다. 로그인했으면 서버 AI(patch)가 바로 채우고,
// 아니면(또는 서버가 안 되면) 요청 문구를 복사해 붙여넣기로 받는다.
let wishLocalFilling = false;

function wishLocalFillPrompt(trip) {
  const targets = wishOf(trip).filter(w => !String(w.nameLocal || "").trim() || !String(w.note || "").trim());
  const lang = typeof model.languageLabel === "function" ? model.languageLabel(trip) : "현지어";
  return [
    `여행지: ${trip.place} (${lang}). 아래 쇼핑 목록 각 품목의 현지어 상품명(가게 점원에게 보여 줄 이름)과`,
    "한국어 한 줄 설명(무엇인지·찾는 법, 20자 안팎)을 채워 JSON 하나로만 돌려줘. id 는 그대로.",
    JSON.stringify(targets.map(w => ({ id: w.id, nameLocal: "", note: "" }))),
    "품목: " + JSON.stringify(targets.map(w => ({ id: w.id, name: w.name, shop: w.shop }))),
  ].join("\n");
}

function fillWishBlanks(trip, rows) {
  const byId = new Map();
  (Array.isArray(rows) ? rows : []).forEach(row => {
    if (!row || typeof row !== "object") return;
    const id = String(row.id || "").trim();
    if (!id) return;
    byId.set(id, {
      nameLocal: String(row.nameLocal || "").replace(/\s+/g, " ").trim(),
      note: String(row.note || "").replace(/\s+/g, " ").trim(),
    });
  });
  let filled = 0;
  const next = wishOf(trip).map(w => {
    const row = byId.get(w.id);
    if (!row) return w;
    let changed = false;
    const out = { ...w };
    if (!String(w.nameLocal || "").trim() && row.nameLocal) { out.nameLocal = row.nameLocal; changed = true; }
    if (!String(w.note || "").trim() && row.note) { out.note = row.note; changed = true; }
    if (changed) filled += 1;
    return out;
  });
  if (!filled) { toast("새로 채울 칸이 없어요"); return 0; }
  state.wishlist[trip.id] = next;
  save(); render();
  toast(`${filled}개 채웠어요`);
  return filled;
}

function openWishLocalPaste(trip) {
  sendToAi(wishLocalFillPrompt(trip), "현지어·설명 요청을");
  showDialog("현지어·설명 채우기", `<form class="editor" data-form="wish-local">
    <p class="meta">위 요청을 AI 에 붙여 넣고, 받은 답(JSON)을 아래에 붙여 넣어 주세요. 이미 적은 값은 그대로 두고 빈 칸만 채워요.</p>
    <textarea name="answer" rows="8" placeholder='[{"id":"...","nameLocal":"...","note":"..."}]'></textarea>
    <button type="button" class="button" data-action="wish-local-fill">채우기</button></form>`);
}

async function startWishLocalFill(trip) {
  const targets = wishOf(trip).filter(w => !String(w.nameLocal || "").trim() || !String(w.note || "").trim());
  if (!targets.length) { toast("이미 다 채워져 있어요"); return; }
  if (globalThis.XO_CLOUD && XO_CLOUD.session()) {
    if (wishLocalFilling) return;
    wishLocalFilling = true;
    toast("AI가 채우는 중이에요");
    try {
      const data = XO_AI_PATCH.promptData(trip, [], targets, null);
      const request = "일정은 바꾸지 말고, 살 것(wishes) 중 nameLocal(현지어 상품명, 가게 점원에게 보여 줄 이름)이나 note(한국어 한 줄 설명, 무엇인지·찾는 법 20자 안팎)가 빈 품목만 wish 로 채워 줘. 확인 못 한 건 비워 둬.";
      const answer = await XO_AI_CALL.call("patch", data, request);
      const result = XO_AI_PATCH.apply(answer, trip, [], wishOf(trip));
      if (result) {
        fillWishBlanks(trip, result.wishes);
      } else {
        toast("AI 연결이 안 돼요. 요청 문구로 할게요");
        openWishLocalPaste(trip);
      }
    } catch {
      toast("AI 연결이 안 돼요. 요청 문구로 할게요");
      openWishLocalPaste(trip);
    } finally {
      wishLocalFilling = false;
    }
    return;
  }
  openWishLocalPaste(trip);
}

function applyWishLocalAnswer() {
  const trip = activeTrip();
  if (!trip) return;
  const box = document.querySelector('#dialog-body textarea[name="answer"]');
  const raw = String(box?.value || "");
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start < 0 || end <= start) { toast("답에서 JSON 을 찾지 못했어요"); return; }
  let rows;
  try { rows = JSON.parse(raw.slice(start, end + 1)); } catch { toast("JSON 을 읽지 못했어요"); return; }
  if (!Array.isArray(rows)) { toast("JSON 을 읽지 못했어요"); return; }
  if (fillWishBlanks(trip, rows)) closeDialog();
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
    <label>실제 구매 금액 (${escape(unit)})<input name="paid" type="number" min="1" max="10000000" value="${w.yen || ""}" required data-input-action="purchase-preview"></label>
    <p class="meta" id="purchase-preview">${escape(purchasePreviewText(w.yen))}</p>
    <button class="button">지출 내역에 기록</button></form>`);
}

function openDutyEditor(d) {
  const trip = activeTrip();
  const currency = /^[A-Z]{3}$/.test(trip.currency || "") ? trip.currency : "JPY";
  const value = d || { id: "", name: "", yen: 0, currency, payment: "card", date: "", cabin: true, refunded: false };
  showDialog(d ? "지출 내역 수정" : "지출 내역 추가", `<form class="editor" data-form="duty" data-id="${escape(d?.id || "")}">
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
    <p class="meta">면세 한도 800달러를 원화로 바꿔 사용한 금액과 함께 보여 줘요.</p>
    <button class="button">저장</button></form>`);
}

function deleteWish(id) {
  const trip = activeTrip();
  if (!window.confirm("이 품목을 삭제할까요?")) return;
  state.wishlist[trip.id] = wishOf(trip).filter(w => w.id !== id);
  save(); closeDialog(); render();
}
// "구매 완료"가 만든 장부 항목이 어떤 살 것 항목에서 왔는지 기억한다.
// dutyOf()는 모르는 필드를 버리므로 state 에 있는 원본 행을 그대로 읽고 쓴다.
function rawDuty(trip) {
  return Array.isArray(state.duty[trip.id]) ? state.duty[trip.id] : [];
}

function linkPurchaseDuty(wishId) {
  const trip = activeTrip();
  if (!trip || !wishId) return;
  const wish = wishOf(trip).find(w => w.id === wishId);
  if (!wish || !wish.purchased || !(wish.paidYen > 0)) return;
  const list = rawDuty(trip);
  const entry = [...list].reverse().find(d => d && !d.wishId && d.name === wish.name && Number(d.yen) === wish.paidYen);
  if (!entry) return;
  entry.wishId = wishId;
  state.duty[trip.id] = list;
  save();
}

// 장부 항목과 살 것 항목을 잇는다. 예전에 만든 항목은 wishId 가 없어 이름·금액으로 찾는다.
function wishIdOfDuty(trip, duty) {
  if (!duty) return "";
  if (duty.wishId) return duty.wishId;
  const code = tripCurrencyCode(trip);
  const sameCurrency = !code || !duty.currency || String(duty.currency).toUpperCase() === code;
  const matches = sameCurrency
    ? wishOf(trip).filter(w => w.purchased && w.name === duty.name && w.paidYen === Number(duty.yen))
    : [];
  return matches.length === 1 ? matches[0].id : "";
}

function resetWishPurchase(trip, wishId) {
  const list = wishOf(trip);
  if (!list.some(w => w.id === wishId)) return;
  state.wishlist[trip.id] = list.map(w => w.id === wishId ? { ...w, purchased: false, paidYen: 0 } : w);
}

function deleteDuty(id) {
  const trip = activeTrip();
  if (!window.confirm("이 항목을 삭제할까요?")) return;
  const raw = rawDuty(trip);
  const target = raw.find(d => d && d.id === id) || dutyOf(trip).find(d => d.id === id);
  const wishId = wishIdOfDuty(trip, target);
  state.duty[trip.id] = raw.length ? raw.filter(d => !d || d.id !== id) : dutyOf(trip).filter(d => d.id !== id);
  if (wishId) resetWishPurchase(trip, wishId);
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
  } else if (action === "budget-edit") {
    const trip = activeTrip();
    if (trip) { budgetEditTripId = trip.id; render(); }
  } else if (action === "budget-cancel") {
    budgetEditTripId = null;
    render();
  }
});

document.addEventListener("submit", event => {
  const kind = event.target.dataset.form;
  if (kind === "budget") {
    event.preventDefault();
    const trip = activeTrip();
    if (!trip) return;
    const value = Number(new FormData(event.target).get("budget"));
    setBudget(trip.id, value > 0 ? value : 0);
    budgetEditTripId = null;
    render();
    return;
  }
  if (kind === "purchase") {
    // app.js 핸들러가 장부 항목을 만든 뒤에 살 것 id 를 붙인다.
    const wishId = event.target.dataset.id;
    Promise.resolve().then(() => linkPurchaseDuty(wishId));
    return;
  }
  if (kind !== "usd-rate") return;
  event.preventDefault();
  const trip = activeTrip();
  const value = Number(new FormData(event.target).get("usd"));
  if (!(value > 0)) return;
  xoSetUsdKrw(trip.id, value);
  closeDialog(); render();
});
