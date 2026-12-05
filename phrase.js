"use strict";

// ---- 회화 시트 (PhraseSheet.kt · TranslationSheet.kt · PhraseSpeech.kt) -----
// 문장 데이터는 phrases.js(globalThis.XO_PHRASES)에 있다.
// 이 파일은 app.js 보다 먼저 읽히므로 app.js 함수(icon·render·toast…)는
// 함수 안에서만, DOMContentLoaded 이후에만 부른다.

const TRAVELER_KEY = "xo-trip-traveler-name";
const CUSTOM_KEY = "xo-trip-custom-phrases";
const CUSTOM_MAX = 12;

let phraseFocusId = null;
let phraseAllOpen = false;
let phraseOpenCards = [];

// ---- 이모지 제거 (Kotlin stripEmoji) --------------------------------------

function stripPhraseEmoji(value) {
  const s = String(value ?? "");
  if (!s) return "";
  let out = "";
  for (let i = 0; i < s.length;) {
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

// ---- 저장: 예약자명 · 내 문장 ---------------------------------------------

function readTravelerName() {
  try { return localStorage.getItem(TRAVELER_KEY) || ""; } catch { return ""; }
}
function saveTravelerName(value) {
  try { localStorage.setItem(TRAVELER_KEY, String(value).trim().slice(0, 24)); } catch {}
}
function readCustom() {
  try {
    const d = JSON.parse(localStorage.getItem(CUSTOM_KEY));
    return {
      phrases: Array.isArray(d && d.phrases) ? d.phrases : [],
      tags: (d && d.tags && typeof d.tags === "object") ? d.tags : {},
    };
  } catch { return { phrases: [], tags: {} }; }
}
function saveCustom(data) {
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(data)); } catch {}
}
function customPhrasesFor(lang) {
  const data = readCustom();
  const key = String(lang || "").toLowerCase();
  if (!key) return data.phrases;
  return data.phrases.filter(c => {
    const tag = data.tags[c.japanese] || "";
    return !tag || tag === key;
  });
}
function addCustomPhrase(text, lang) {
  const jp = String(text || "").trim();
  if (!jp) return null;
  const data = readCustom();
  const existing = data.phrases.find(c => c.japanese === jp);
  if (existing) return existing;
  const newCard = { title: "내 문장", japanese: jp, korean: "", reading: "" };
  data.phrases = [newCard, ...data.phrases].slice(0, CUSTOM_MAX);
  data.tags[jp] = String(lang || "").toLowerCase();
  saveCustom(data);
  return newCard;
}
function removeCustomPhrase(jp) {
  const data = readCustom();
  const next = data.phrases.filter(c => c.japanese !== jp);
  if (next.length === data.phrases.length) return;
  delete data.tags[jp];
  data.phrases = next;
  saveCustom(data);
}

// ---- 말하기 (PhraseSpeech.kt: ja 는 0.92, 그 외 0.9) ----------------------

function currentPhrasePack() {
  const trip = activeTrip();
  if (!trip) return null;
  return globalThis.XO_PHRASES ? globalThis.XO_PHRASES.of(model.languageOf(trip)) : null;
}
function speakPhrase(text) {
  if (!("speechSynthesis" in window)) return;
  const line = stripPhraseEmoji(text).replace(/\n/g, " ").trim();
  if (!line) return;
  const pack = currentPhrasePack();
  const utterance = new SpeechSynthesisUtterance(line);
  utterance.lang = pack ? pack.locale : "en-US";
  utterance.rate = (pack && pack.code === "ja") ? 0.92 : 0.9;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

function phraseSpeakLabel(card) {
  return `${card.title || "문장"} 소리로 읽기`;
}

// ---- 큰 회화 카드 (BigPhraseDialog.kt) ------------------------------------

function openBigCard(card) {
  if (!card) return;
  currentCard = card;
  const language = currentPhrasePack()?.code;
  const localText = stripPhraseEmoji(card.japanese);
  const length = [...localText].length;
  const size = length <= 12 ? " short" : length <= 36 ? "" : " long";
  $("#bigcard-body").innerHTML = `
    ${card.title ? `<span class="eyebrow">${escape(card.title)}</span>` : ""}
    <p class="big-jp${size}"${language ? ` lang="${escape(language)}"` : ""}>${escape(localText)}</p>
    ${card.address ? `<p class="big-reading">${escape(card.address)}</p>` : ""}
    ${card.reading ? `<p class="big-reading">${escape(card.reading)}</p>` : ""}
    ${card.korean ? `<p class="big-kr">${escape(card.korean)}</p>` : ""}
    ${"speechSynthesis" in window && !card.noSpeak ? `<button type="button" class="bigcard-speak" data-action="speak" aria-label="${escape(phraseSpeakLabel(card))}">${icon("volume_up")}소리로 읽기</button>` : ""}
    <span class="bigcard-hint">화면을 눌러 닫기</span>`;
  const el = $("#bigcard");
  el.hidden = false;
  // 회화 시트가 모달(top layer)이라 그 위에 보이려면 이 카드도 모달로 연다.
  if (typeof el.showModal === "function" && !el.open) el.showModal();
  if (!el.dataset.closeHooked) {
    el.dataset.closeHooked = "1";
    el.addEventListener("close", () => { if (!el.hidden) closeBigCard(); });
  }
}
function closeBigCard() {
  const el = $("#bigcard");
  el.hidden = true;
  if (el.open && typeof el.close === "function") el.close();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  currentCard = null;
}
function speakNow() {
  if (currentCard) speakPhrase(currentCard.japanese);
}
function speakCard(index) {
  const c = phraseOpenCards[Number(index)];
  if (c) speakPhrase(c.japanese);
}

// ---- 시트 열기 ------------------------------------------------------------

function openPhrases(focusItemId) {
  const trip = activeTrip();
  if (!trip) return;
  phraseFocusId = focusItemId || null;
  phraseBuildError = "";
  phraseAllOpen = false;
  const pack = globalThis.XO_PHRASES ? globalThis.XO_PHRASES.of(model.languageOf(trip)) : null;
  if (!pack) {
    // 아직 안 만들었으면 지금 만들기 시작한다(실패한 지 하루가 안 됐으면 버튼으로 다시).
    if (typeof ensurePhrasePack === "function") ensurePhrasePack(trip);
    renderTranslationSheet(trip);
  } else {
    renderPhraseSheet(trip, pack);
  }
  openSheet();
}

function phraseSection(title, hint, anchor) {
  return `<div class="phrase-section"${anchor ? ` id="${escape(anchor)}"` : ""}>
    <span class="phrase-section-title">${escape(title)}</span>
    ${hint ? `<span class="phrase-section-hint">${escape(hint)}</span>` : ""}
  </div>`;
}

// 목차 — 한 줄 가로 스크롤. 누르면 그 묶음 머리글로 내려간다.
function phraseJumpRow(items) {
  if (!items.length) return "";
  return `<div class="phrase-jumps" role="navigation" aria-label="회화 목차" style="display:flex;gap:8px;overflow-x:auto;overflow-y:hidden;padding:12px 20px 0;scrollbar-width:none">${
    items.map(it => `<button type="button" class="phrase-jump" data-action="phrase-jump" data-target="${escape(it.anchor)}" style="flex:none;min-height:44px;padding:0 14px;font-size:13px;line-height:16px;font-weight:600;border:1px solid var(--outline-variant);border-radius:999px;background:var(--surface-variant);color:var(--on-surface);white-space:nowrap">${escape(it.label)}</button>`).join("")
  }</div>`;
}

function phraseRowHtml(card, language, removable = false) {
  const i = phraseOpenCards.length;
  phraseOpenCards.push(card);
  const jp = stripPhraseEmoji(card.japanese).replace(/\n/g, " / ");
  return `<div class="phrase-row">
    <button type="button" class="phrase-row-text" data-action="phrase-open" data-index="${i}">
      ${card.title ? `<span class="phrase-kicker">${escape(card.title)}</span>` : ""}
      <span class="phrase-jp" lang="${escape(language)}">${escape(jp)}</span>
      ${card.address ? `<span class="phrase-reading">${escape(card.address)}</span>` : ""}
      ${card.reading ? `<span class="phrase-reading">${escape(card.reading)}</span>` : ""}
      ${card.korean ? `<span class="phrase-kr">${escape(card.korean)}</span>` : ""}
    </button>
    <button type="button" class="phrase-speak" data-action="phrase-play" data-index="${i}" aria-label="${escape(phraseSpeakLabel(card))}">${icon("volume_up")}</button>
    ${removable
      ? `<button type="button" class="phrase-remove" data-action="phrase-remove" data-index="${i}" aria-label="지우기">${icon("close")}</button>`
      : `<span class="phrase-chevron" aria-hidden="true">${icon("chevron_right")}</span>`}
  </div>`;
}

function renderPhraseSheet(trip, pack) {
  const P = globalThis.XO_PHRASES;
  const name = readTravelerName();
  const custom = customPhrasesFor(pack.code);
  const items = itemsOf(trip);
  const order = P.situationOrder(items);

  const focusItem = phraseFocusId ? items.find(i => i.id === phraseFocusId) : null;
  let focus = [];
  if (focusItem) {
    focus = P.situationsFor(focusItem)
      .filter(s => order.includes(s))
      .filter(s => (pack.groups[s] || []).length);
  }
  const focusedCards = P.focused(pack.code, focus, name, P.hasNoReservation(focusItem));
  // 일정에서 열었을 때도 긴급은 접지 않고 따로 펼쳐 둔다(목차에서 바로 가게).
  const focusEmergency = focus.length && !focus.includes("emergency") && (pack.groups.emergency || []).length;
  const restGroups = order.filter(s =>
    s !== "basic" && !focus.includes(s) && !(focusEmergency && s === "emergency") && (pack.groups[s] || []).length);
  const restCount = restGroups.reduce((n, s) => n + pack.groups[s].length, 0);
  const tripCards = trip.showCards || [];

  // 일정이 어느 정도 채워지면 장소 카드가 자동으로 생긴다(택시 기사에게 보여 주기 좋게).
  const placeCards = P.tripPlaceCards ? P.tripPlaceCards(items, pack.code) : [];
  // 일정에서 열었으면 그 일정의 장소 카드 — 앱 placeCardsFor 와 같은 규칙('제목' 또는 '제목 · …').
  const focusTitle = focusItem ? String(focusItem.title || "").trim() : "";
  // 이동 일정('시내 → 하네다 공항')은 카드 제목이 도착지라 제목으로는 못 찾는다 — 일정 id 로 먼저.
  const byId = focusItem ? placeCards.filter(c => (c.itemIds || []).includes(focusItem.id)) : [];
  const focusPlace = byId.length || !focusTitle ? byId
    : placeCards.filter(c => c.title === focusTitle || c.title.startsWith(focusTitle + " · "));

  // 목차 — 이 시트에 실제로 그리는 묶음만 칩으로 세운다. 긴급은 팩에 문장이 있으면 늘 들어간다.
  const jump = [];
  if (placeCards.length && !focus.length) jump.push({ label: "이 여행 장소", anchor: "phrase-places" });
  if (!focus.length) {
    order.forEach(s => {
      if ((pack.groups[s] || []).length) jump.push({ label: P.labelOf(pack, s), anchor: "phrase-" + s });
    });
  }
  // 병원처럼 긴급이 지금 상황이면 '지금 상황에 맞는 문장' 머리글로 보낸다.
  if (focus.includes("emergency") && focusedCards.length) jump.push({ label: P.labelOf(pack, "emergency"), anchor: "phrase-focus" });
  if (focusEmergency) jump.push({ label: P.labelOf(pack, "emergency"), anchor: "phrase-emergency" });
  if (custom.length) jump.push({ label: "내 문장", anchor: "phrase-custom" });

  phraseOpenCards = [];
  const sub = focus.length
    ? "지금 상황에 맞는 문장부터 골랐어요"
    : pack.native + " · 상대에게 화면째로 보여주는 카드입니다";

  const parts = [];
  parts.push(`<div class="phrase-head">
    <div class="phrase-head-text">
      <h2 id="sheet-title">큰 글씨 ${escape(pack.label)}</h2>
      <p class="meta">${escape(sub)}</p>
    </div>
    <a class="small-action" href="https://lens.google.com/" target="_blank" rel="noopener">${icon("photo_camera")}카메라 번역</a>
    <button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">${icon("close")}</button>
  </div>`);

  // 직접 입력·번역 — 긴 시트 맨 위에 둔다(일정에서 열었으면 그 상황 문장 다음). 없는 말은 여기서 바로.
  const inputHtml = (`<div class="sheet-pad">
    <textarea class="phrase-input" data-phrase-input rows="2" maxlength="120" aria-label="번역할 문장" placeholder="${escape(pack.label)}·영어·한국어 아무거나"></textarea>
    <div class="phrase-input-actions">
      <button type="button" class="text-button" data-action="phrase-clear">지우기</button>
      <button type="button" class="button--outline" data-action="phrase-translate" data-target="${escape(pack.code)}">${icon("translate")}번역</button>
      <button type="button" class="button--primary" data-action="phrase-add">${icon("add")}크게 보기</button>
    </div>
    <p class="meta">회화에 없는 말은 한국어로 쓰고 '번역'을 누르세요. 파파고가 열려요. 번역된 문장을 복사해 여기에 붙여넣고 '크게 보기'를 누르면 카드로 보여 줄 수 있어요.</p>
    <a class="button button--outline phrase-voice" href="https://papago.naver.com/" target="_blank" rel="noopener">말로 통역하기 · 파파고</a>
  </div>`);
  if (!focus.length) parts.push(inputHtml);

  parts.push(phraseJumpRow(jump));

  parts.push(`<button type="button" class="phrase-name" data-action="phrase-name">
    <span class="phrase-name-label${name ? " filled" : ""}">${name ? "예약자명 · " + escape(name) : "예약자명 설정"}</span>
  </button>`);

  if (focusPlace.length) {
    parts.push(phraseSection("이 일정 장소", "일정에서 자동으로 만들었어요"));
    focusPlace.forEach(c => parts.push(phraseRowHtml(c, pack.code)));
  }
  if (focusedCards.length) {
    parts.push(phraseSection("지금 상황에 맞는 문장", focus.map(s => P.labelOf(pack, s)).join(" · "), "phrase-focus"));
    focusedCards.forEach(c => parts.push(phraseRowHtml(c, pack.code)));
  }
  if (focus.length) parts.push(inputHtml);

  // '이번 여행' 묶음은 뺐다 — 숙소·수령처는 '이 여행 장소'에, 나머지 문장은 상황별 묶음에 이미 있다.

  if (placeCards.length && !focus.length) {
    parts.push(phraseSection("이 여행 장소", placeCards.length + "곳 · 일정에서 자동으로 만들었어요", "phrase-places"));
    placeCards.forEach(c => parts.push(phraseRowHtml(c, pack.code)));
  }

  if (!focus.length) {
    order.forEach(s => {
      if (!(pack.groups[s] || []).length) return;
      parts.push(phraseSection(P.labelOf(pack, s), "", "phrase-" + s));
      P.cards(pack, s, name).forEach(c => parts.push(phraseRowHtml(c, pack.code)));
    });
  } else if (restGroups.length) {
    parts.push(phraseSection("다른 상황 문장", restCount + "개"));
    parts.push(`<button type="button" class="phrase-fold" data-action="phrase-toggle" aria-expanded="${phraseAllOpen}">
      <span>${phraseAllOpen ? "접기" : "펼쳐서 모두 보기"}</span>
      <span class="phrase-fold-labels">${escape(restGroups.map(s => P.labelOf(pack, s)).join(" · "))}</span>
      <span class="phrase-fold-sign">${phraseAllOpen ? "−" : "+"}</span>
    </button>`);
    if (phraseAllOpen) {
      restGroups.forEach(s => {
        parts.push(phraseSection(P.labelOf(pack, s), ""));
        P.cards(pack, s, name).forEach(c => parts.push(phraseRowHtml(c, pack.code)));
      });
    }
  }
  if (focusEmergency) {
    parts.push(phraseSection(P.labelOf(pack, "emergency"), "", "phrase-emergency"));
    P.cards(pack, "emergency", name).forEach(c => parts.push(phraseRowHtml(c, pack.code)));
  }

  if (custom.length) {
    parts.push(phraseSection("내 문장", "✕ 로 지우기", "phrase-custom"));
    custom.forEach(c => parts.push(phraseRowHtml(c, pack.code, true)));
  }

  $("#sheet-body").innerHTML = parts.join("");
}

// ---- 번역 시트 (TranslationSheet.kt — 팩이 없는 언어) ---------------------

function translateUrl(text, target) {
  return "https://translate.google.com/?sl=ko&tl=" + encodeURIComponent(target) +
    "&op=translate&text=" + encodeURIComponent(text);
}

let phraseBuildError = "";


function phraseLoggedIn() {
  const cloud = globalThis.XO_CLOUD;
  try {
    return !!(cloud && typeof cloud.session === "function" && cloud.session());
  } catch (error) {
    return false;
  }
}

// 팩이 없는 여행의 번역 시트. 제목은 "{언어이름} · 번역", 대상 언어는 여행 언어(비면 en).
function renderTranslationSheet(trip) {
  const code = model.languageOf(trip);
  const target = code || "en";
  const label = code ? model.languageLabel(trip) : "영어";
  // 한국어(none)는 만들 카드가 없다 — 버튼을 내면 눌러도 아무 일이 없다.
  const canBuild = !!code && !!globalThis.XO_PHRASES && XO_PHRASES.source(code) === "generated" && !XO_PHRASES.of(code);
  const loggedIn = phraseLoggedIn();
  let build = "";
  const building = canBuild && typeof phraseBuilding === "function" && phraseBuilding(code);
  if (building) {
    build = `<div class="sheet-pad" data-phrase-wait>
      <button type="button" class="button button--primary" disabled>${escape(label)} 회화 카드 만드는 중… (1분쯤)</button>
    </div>`;
  } else if (canBuild && loggedIn) {
    build = `<div class="sheet-pad">
      <button type="button" class="button button--primary" data-action="phrase-build">${phraseBuildError ? "다시 시도" : `${escape(label)} 회화 카드 만들기`}</button>
      ${phraseBuildError ? `<p class="meta" role="alert" style="color:var(--error)">${escape(phraseBuildError)}</p>` : ""}
    </div>`;
  } else if (canBuild) {
    build = `<p class="meta sheet-pad">로그인하면 ${escape(label)} 회화 카드를 만들어 드려요</p>`;
  }
  const hints = [
    "이 주소로 가 주세요",
    "예약한 이름으로 왔습니다",
    "카드로 결제할 수 있나요?",
    "이거 얼마예요?",
    "화장실이 어디예요?",
  ];
  $("#sheet-body").innerHTML = `
    <div class="phrase-head">
      <div class="phrase-head-text">
        <h2 id="sheet-title">${escape(label)} · 번역</h2>
        <p class="meta">한국어로 적으면 ${escape(label)}로 번역할 수 있어요.</p>
      </div>
      <button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">${icon("close")}</button>
    </div>
    ${build}
    <div class="sheet-pad">
      <textarea class="phrase-input" data-translation-input rows="3" maxlength="180" aria-label="번역할 문장" placeholder="예: 이 주소로 가 주세요"></textarea>
      <div class="phrase-input-actions">
        <button type="button" class="button--primary" data-action="translation-open" data-target="${escape(target)}">${icon("translate")}번역 열기</button>
        <button type="button" class="button--outline" data-action="translation-copy">복사</button>
      </div>
    </div>
    ${phraseSection("자주 쓰는 한 줄", "")}
    <div class="phrase-hints">${hints.map(h => `<button type="button" class="phrase-hint" data-action="translation-hint" data-text="${escape(h)}">${escape(h)}</button>`).join("")}</div>
    <p class="meta sheet-pad">오프라인에서는 복사한 문장을 번역 앱에 붙여넣으세요.</p>`;
}

// ---- 예약자명 대화상자 -----------------------------------------------------

function openPhraseName() {
  const name = readTravelerName();
  showDialog("예약자명", `<form class="editor" data-form="traveler-name">
    <label>영문 이름 (예: SEO TAESIK)<input name="name" maxlength="24" value="${escape(name)}"></label>
    <p class="meta">예약자 카드에만 쓰입니다. 비워 두면 이름 없이 그 언어의 기본 문장으로 보입니다.</p>
    <div class="manage-actions"><button class="button">저장</button></div>
  </form>`);
}

function reRenderPhraseSheet() {
  const trip = activeTrip();
  const pack = trip ? (globalThis.XO_PHRASES ? globalThis.XO_PHRASES.of(model.languageOf(trip)) : null) : null;
  if (trip && pack) renderPhraseSheet(trip, pack);
}

// ---- 이벤트 ---------------------------------------------------------------

document.addEventListener("click", event => {
  const btn = event.target.closest("[data-action]");
  if (!btn) return;
  switch (btn.dataset.action) {
    case "phrase-open": openBigCard(phraseOpenCards[Number(btn.dataset.index)]); break;
    case "phrase-play": speakPhrase(phraseOpenCards[Number(btn.dataset.index)]?.japanese); break;
    case "phrase-remove": {
      const c = phraseOpenCards[Number(btn.dataset.index)];
      if (c) removeCustomPhrase(c.japanese);
      reRenderPhraseSheet();
      break;
    }
    case "phrase-toggle":
      phraseAllOpen = !phraseAllOpen;
      reRenderPhraseSheet();
      break;
    case "phrase-jump": {
      const target = document.getElementById(btn.dataset.target);
      if (target) target.scrollIntoView({ block: "start" });
      break;
    }
    case "phrase-add": {
      const input = $("[data-phrase-input]");
      const trip = activeTrip();
      const pack = trip ? (globalThis.XO_PHRASES ? globalThis.XO_PHRASES.of(model.languageOf(trip)) : null) : null;
      const added = addCustomPhrase(input ? input.value : "", pack ? pack.code : "");
      if (!added) { toast("문장을 입력해 주세요."); break; }
      if (input) input.value = "";
      openBigCard(added);
      break;
    }
    case "phrase-clear": {
      const input = $("[data-phrase-input]");
      if (input) input.value = "";
      break;
    }
    case "phrase-translate": {
      const input = $("[data-phrase-input]");
      const text = (input ? input.value : "").trim();
      if (!text) { toast("번역할 문장을 입력해 주세요."); break; }
      const code = btn.dataset.target || "ja";
      const tk = code.startsWith("zh") ? "zh-CN" : code;
      window.open("https://papago.naver.com/?sk=auto&tk=" + encodeURIComponent(tk) + "&st=" + encodeURIComponent(text), "_blank", "noopener");
      break;
    }
    case "phrase-name": openPhraseName(); break;
    case "translation-hint": {
      const input = $("[data-translation-input]");
      if (input) input.value = btn.dataset.text;
      break;
    }
    case "translation-open": {
      const input = $("[data-translation-input]");
      const text = (input ? input.value : "").trim();
      if (!text) { toast("한국어 문장을 입력해 주세요."); break; }
      openExternal(translateUrl(text, btn.dataset.target));
      break;
    }
    case "translation-copy": {
      const input = $("[data-translation-input]");
      const text = (input ? input.value : "").trim();
      if (!text) { toast("복사할 문장이 없어요."); break; }
      copyToClipboard(text);
      toast("복사했어요. 번역 앱에 붙여넣으세요");
      break;
    }
  }
});

document.addEventListener("submit", event => {
  if (event.target.dataset.form !== "traveler-name") return;
  event.preventDefault();
  const name = new FormData(event.target).get("name");
  saveTravelerName(String(name || ""));
  closeDialog();
  reRenderPhraseSheet();
});
