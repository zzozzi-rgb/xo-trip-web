"use strict";

const model = globalThis.XO_MODEL;
const STORAGE_KEY = "xo-trip-web-v2";
const UNDO_KEY = "xo-trip-undo";
const AI_TARGET_KEY = "xo-trip-ai-target";
const PAGES = ["explore", "schedule", "shopping", "passes"];
const STORE_SUGGESTIONS = ["편의점", "드럭스토어", "면세점", "백화점", "공항"];

// ---- 웹 링크 공유 · 백업 (data/TripWebLink.kt) ----------------------------
const SUPABASE_URL = "https://amwtfuzgovugwjgksevu.supabase.co";
const SUPABASE_KEY = "sb_publishable_CInwlHQFLWruU8YaOvhyew_Fe7SOhMJ";
const SHARE_BASE = "https://zzozzi-rgb.github.io/Xo-trip-share/";
const SHARE_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const SHARE_LINKS_KEY = "xo-trip-share-links";

const CAT_FALLBACK = {
  MEAL: "식사", COFFEE: "커피", CAFE: "카페", DRINK: "술", MOVE: "이동", SHOP: "쇼핑",
  SEE: "명소", ART: "미술", WALK: "산책", STAY: "숙소", CAMERA: "카메라", PHOTO: "사진",
  CLOTHES: "옷", ARCH: "건축", JAZZ: "재즈", TEMPLE: "사원", MARKET: "시장", MASSAGE: "마사지",
  MISC: "기타", ETC: "기타",
};
const DEFAULT_CATEGORIES = [
  { key: "MEAL", label: "식사" }, { key: "COFFEE", label: "커피" }, { key: "SEE", label: "명소" },
  { key: "MOVE", label: "이동" }, { key: "STAY", label: "숙소" }, { key: "SHOP", label: "쇼핑" },
  { key: "MISC", label: "기타" },
];

const CURRENCY_SIGN = { JPY: "¥", EUR: "€", THB: "฿", USD: "$", GBP: "£", CNY: "¥", TWD: "NT$", VND: "₫", KRW: "₩", AUD: "A$", SGD: "S$", HKD: "HK$" };
const TYPE_LABEL = { flight: "항공", booking: "예약", internet: "인터넷", coupon: "쿠폰", other: "기타" };

// ---- AI (data/TripPrompt.kt · data/AiTarget.kt · data/TripExchange.kt) ----

const AI_PROMPT_TEXT = [
  "너는 여행 일정 편집자다. 내가 여행지와 날짜(그리고 원하는 것)를 말하면, 아래 형식의 JSON 하나만 출력한다.",
  "",
  "[출력 규칙]",
  "1. JSON만 출력한다. 설명·인사·코드펜스(```) 금지. 첫 글자는 {, 마지막 글자는 }.",
  "2. 모든 items 에 address(현지어 정식 주소)와 lat·lon(소수 6자리 위도·경도)을 넣는다. 이동(MOVE)은 도착지 기준. 확인되지 않은 주소·좌표는 지어내지 말고 비워 두고, 그 일정의 status 를 \"확인 필요\", statusTone 을 \"alert\" 로 둔다.",
  "3. 시각은 24시간 HH:mm. 하루 안에서 앞 일정의 시작 + 소요 + 이동으로 자연스럽게 이어지게 하고, 예약·입장처럼 시각이 정해진 일정만 isFixedTime 을 true 로 둔다.",
  "4. 이동은 별도 일정(cat \"MOVE\")으로 넣지 말고, 다음 일정의 route 에 \"🚶 도보 약 12분\" / \"🚃 전철 약 15분\" 처럼 적는다(이모지는 🚶🚃🚌🚕 중).",
  "5. 일본어권이면 실제 상호와 주소를 쓰고, showCards 에 그 장소에서 쓸 일본어 문장(원문 japanese, 한국어 발음 reading, 뜻 korean)을 2~5개 넣는다. 일본어권이 아니면 showCards 는 빈 배열로 두고 languageCode 만 정확히 적는다(앱이 '현지어 번역'으로 연결한다).",
  "6. items 는 하루 8~14개, 너무 촘촘하지 않게. 식사·카페·이동 시간을 현실적으로.",
  "7. 결과는 XO Trip 앱에 그대로 붙여넣을 수 있어야 한다. trip id 는 영문 소문자·숫자·하이픈.",
  "8. 통화·시간대·언어를 반드시 채운다: currency 는 ISO 4217 세 글자(JPY·EUR·THB…), currencySymbol 은 그 기호(¥·€·฿…), currencyUnit 은 한국어 단위(엔·유로·바트…), timezone 은 IANA 이름(Asia/Tokyo·Europe/Paris…), languageCode 는 ISO 639-1 두 글자(ja·fr·th…).",
  "   cost·krwPerUnit 은 현지 통화 기준으로 적는다(예: 파리 1박 180 → 180 EUR).",
  "9. 지어내지 않는다: 실제로 있는 장소만 넣는다. 검색할 수 있으면 상호·지점·주소·좌표·영업시간·휴무일·가격을 검색으로 확인하고, 확인한 것만 쓴다. 체인점은 지점까지 확인된 경우에만 지점명을 쓴다. 영업시간·가격·좌표를 추측으로 채우지 않는다. 확인 못 한 일정은 status \"확인 필요\", statusTone \"alert\" 로 두고 memo 맨 앞에 무엇을 확인 못 했는지 적는다.",
  "",
  "[JSON 형식]",
  "{",
  "  \"schemaVersion\": 1,",
  "  \"id\": \"trip-도시-연도-월 (예: paris-2027-04)\",",
  "  \"title\": \"여행 제목 (예: 파리 4월)\",",
  "  \"place\": \"도시, 나라\",",
  "  \"dateRange\": \"2027.04.03 – 04.07\",",
  "  \"startDate\": \"2027-04-03\",",
  "  \"endDate\": \"2027-04-07\",",
  "  \"stay\": \"숙소 이름과 동네\",",
  "  \"currency\": \"EUR\",",
  "  \"currencySymbol\": \"€\",",
  "  \"currencyUnit\": \"유로\",",
  "  \"krwPerUnit\": 1480,",
  "  \"timezone\": \"Europe/Paris\",",
  "  \"languageCode\": \"fr\",",
  "  \"categories\": [",
  "    {\"key\": \"MEAL\", \"label\": \"식사\", \"glyph\": \"🍽\"},",
  "    {\"key\": \"CAFE\", \"label\": \"카페\", \"glyph\": \"☕\"},",
  "    {\"key\": \"ARCH\", \"label\": \"건축\", \"glyph\": \"🏛\"},",
  "    {\"key\": \"SHOP\", \"label\": \"쇼핑\", \"glyph\": \"🛍\"},",
  "    {\"key\": \"WALK\", \"label\": \"산책\", \"glyph\": \"🚶\"},",
  "    {\"key\": \"MOVE\", \"label\": \"이동\", \"glyph\": \"🚇\"},",
  "    {\"key\": \"ETC\", \"label\": \"기타\", \"glyph\": \"·\"}",
  "  ],",
  "  \"days\": [",
  "    {\"index\": 1, \"date\": \"2027-04-03\", \"weekday\": \"토\", \"headline\": \"그날의 한 줄 제목\", \"summary\": \"두 문장 요약\"}",
  "  ],",
  "  \"items\": [",
  "    {",
  "      \"id\": \"d1-01\",",
  "      \"day\": 1,",
  "      \"time\": \"09:30\",",
  "      \"cat\": \"ARCH\",",
  "      \"title\": \"장소 이름 — 무엇을 보는지 한 줄\",",
  "      \"route\": \"🚶 숙소에서 도보 약 12분\",",
  "      \"cost\": 12000,",
  "      \"status\": \"\",",
  "      \"statusTone\": \"none\",",
  "      \"memo\": \"운영시간·예약·현금 여부 등 실제로 필요한 것만\",",
  "      \"mapQuery\": \"장소 이름과 주소 (지도 검색용)\",",
  "      \"address\": \"현지어 정식 주소 (예: 5 Avenue Anatole France, 75007 Paris)\",",
  "      \"durationMinutes\": 60,",
  "      \"isFixedTime\": false,",
  "      \"lat\": 48.858370,",
  "      \"lon\": 2.294481",
  "    }",
  "  ],",
  "  \"spots\": [",
  "    {",
  "      \"name\": \"장소 이름\",",
  "      \"cat\": \"ARCH\",",
  "      \"day\": 1,",
  "      \"whenText\": \"4/3 09:30\",",
  "      \"place\": \"주소\",",
  "      \"route\": \"가는 법 한 줄\",",
  "      \"cost\": 12000,",
  "      \"memo\": \"메모\",",
  "      \"lat\": 48.858370,",
  "      \"lon\": 2.294481",
  "    }",
  "  ],",
  "  \"tickets\": [",
  "    {\"id\": \"t1\", \"type\": \"flight\", \"title\": \"항공권\", \"subtitle\": \"KE901 인천→파리\", \"code\": \"예약번호\", \"note\": \"\", \"url\": \"\", \"phone\": \"\"}",
  "  ],",
  "  \"wishlist\": [",
  "    {\"id\": \"w1\", \"name\": \"사고 싶은 것\", \"yen\": 45000, \"shop\": \"가게 이름\", \"purchased\": false, \"paidYen\": 0}",
  "  ],",
  "  \"showCards\": [",
  "    {\"title\": \"카페에서\", \"japanese\": \"これをお願いします\", \"korean\": \"이것 주세요\", \"reading\": \"고레오 오네가이시마스\"}",
  "  ],",
  "  \"checklist\": [{\"key\": \"c1\", \"text\": \"여권 유효기간 확인\", \"due\": \"출발 1개월 전\"}],",
  "  \"costs\": [{\"label\": \"항공\", \"amount\": 850000, \"unit\": \"원\", \"note\": \"왕복\"}],",
  "  \"emergency\": [{\"label\": \"주한 대사관\", \"number\": \"+33-1-0000-0000\", \"note\": \"\"}]",
  "}",
  "",
  "[내 요청]",
  "여행지: (여기에 입력)",
  "날짜: (여기에 입력)",
  "하고 싶은 것: (예: 건축 답사 위주, 카페 투어, 쇼핑 적게)",
  "",
  "위 규칙대로 JSON만 출력해 줘.",
].join("\n");

// 보내기 전에 보여 줄 한 줄 — 앱이 없거나 로그인이 안 됐을 때 무엇이 보이는지.
function aiLoginHint(key) {
  switch (key) {
    case "CHATGPT": return "ChatGPT는 로그인 없이도 바로 쓸 수 있어요. 요청 문구가 자동으로 들어가요. 안 들어가 있으면 붙여넣으세요.";
    case "CLAUDE": return "Claude는 먼저 로그인해야 해요. 요청 문구가 입력창에 들어가 있으면 보내기만 누르세요. 비어 있으면 붙여넣으세요.";
    case "GEMINI": return "Gemini는 구글 계정 로그인이 필요해요. 로그인한 뒤 대화창에 붙여넣으세요. 앱이 없으면 브라우저로 열립니다.";
    default: return "복사만 해요. 쓰시는 AI 채팅을 직접 열고 붙여넣으세요.";
  }
}
const AI_TARGETS = [
  { key: "CHATGPT", label: "ChatGPT", url: "https://chatgpt.com/" },
  { key: "CLAUDE", label: "Claude", url: "https://claude.ai/" },
  { key: "GEMINI", label: "Gemini", url: "https://gemini.google.com/" },
  { key: "COPY_ONLY", label: "복사만", url: null },
];
// 문구를 미리 채워 여는 주소 — ChatGPT(?q=)는 바로 보내고, Claude(/new?q=)는 입력창에 채운다.
// Gemini 는 지원하지 않아 그냥 연다(문구는 이미 클립보드에 있다). 너무 길면 미리 채우기를 포기한다.
function aiChatUrl(target, prompt) {
  if (!target?.url) return null;
  const base = target.key === "CHATGPT" ? "https://chatgpt.com/?q=" : target.key === "CLAUDE" ? "https://claude.ai/new?q=" : null;
  if (!base || !prompt) return target.url;
  const url = base + encodeURIComponent(prompt);
  return url.length <= 30000 ? url : target.url;
}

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
    shopSeen: obj(raw.shopSeen),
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
let mateSelectedFor = "";
let currentCard = null;
let passSection = "pass";
let passTripId = null;
let managerPanel = "";
let pendingImportRaw = null;
let pendingRestore = null;
let mateReactionsCache = {};

// 이 탭에서 지운 여행 id — 저장 직전 병합에서 되살아나지 않게 한다.
const deletedTripIds = new Set();

// 다른 탭(또는 설치된 앱)이 저장해 둔 여행 중 이 탭 메모리에 없는 것을 합친다.
// 통째로 덮어써서 다른 탭에서 만든 여행이 사라지는 것을 막는다.
function mergeStoredTrips() {
  const stored = normalizeState(readState());
  for (const id of Object.keys(stored.trips)) {
    if (Object.hasOwn(state.trips, id) || deletedTripIds.has(id)) continue;
    state.trips[id] = stored.trips[id];
    for (const key of ["items", "tickets", "done", "checklist", "wishlist", "shopSeen", "duty"]) {
      if (!Object.hasOwn(state[key], id) && Object.hasOwn(stored[key], id)) state[key][id] = stored[key][id];
    }
  }
}

function save({ quiet = false } = {}) {
  try {
    mergeStoredTrips();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    if (!quiet) toast("브라우저 저장 공간을 사용할 수 없어요. 여행 관리에서 일정 파일로 백업해 주세요.");
    return false;
  }
}
function resetView() {
  day = 1; editing = false; spotFilter = 0; shopTab = "wish"; passTripId = null;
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
// AI 에게 보내는 JSON 에는 메모에서 옮긴 "살 것 —" 목록을 다시 붙인다 (_export-spec.md).
// 원본 일정은 바꾸지 않고, 목록이 붙는 항목만 복사한다.
function withMemoGoods(trip, items) {
  const wishes = wishOf(trip);
  return arr(items).map((item, index) => {
    if (!item) return item;
    const itemId = item.id || ("item" + index);
    const goods = wishes.filter(w => w && String(w.id || "").startsWith("wish_s_" + itemId + "_"));
    if (!goods.length) return item;
    const listed = goods.map(w => {
      let line = String(w.name || "");
      if (w.nameLocal) line += " 〔" + w.nameLocal + "〕";
      if (Number(w.yen) > 0) line += " " + Number(w.yen) + "엔";
      if (w.purchased) line += "(삼)";
      return line;
    }).join(" / ");
    const memo = String(item.memo || "").trim();
    return { ...item, memo: "살 것 — " + listed + (memo ? ". " + memo : ".") };
  });
}
function dutyOf(trip) { return arr(state.duty[trip.id]).map(model.normalizeDuty); }
function doneSet(trip) { return new Set(arr(state.done[trip.id])); }
function checklistMap(trip) { return obj(state.checklist[trip.id]); }
function setItems(trip, items) {
  state.items[trip.id] = items;
  save();
  globalThis.XO_CLOUD_UI?.onItemsSaved(trip, items);
}

// 일정에서 뽑은 살 것 후보를 버튼 없이 자동으로 담는다.
// 한 번 담은 후보 id 는 shopSeen 에 남겨, 지운 품목이 다시 들어오지 않게 한다.
// 메모의 "살 것 — …" 목록은 담은 뒤 메모에서 지운다(다시 담기지 않게).
function syncWishFromSchedule(trip) {
  if (!trip) return;
  let candidates = [];
  // 예전 규칙이 넣은 "옷"·"쇼핑" 같은 빈 품목(아직 안 산 것)은 지운다.
  const before = arr(state.wishlist[trip.id]);
  const cleaned = before.filter(w => !(w && String(w.id || "").startsWith("wish_s_") && !w.purchased && isShopPlaceholder(w.name)));
  if (cleaned.length !== before.length) { state.wishlist[trip.id] = cleaned; save(); }
  try { candidates = arr(shopCandidates(trip)); } catch { return; }
  if (!candidates.length) return;
  const items = itemsOf(trip);
  const seen = arr(state.shopSeen[trip.id]);
  const known = new Set(seen);
  const nextSeen = [...seen];
  const list = wishOf(trip);
  // 후보가 들고 온 현지어 이름으로 기존 품목의 빈 칸을 채운다.
  const localById = new Map(candidates.filter(c => c && c.id && c.nameLocal).map(c => [c.id, c.nameLocal]));
  let filled = 0;
  const base = list.map(w => {
    if (!w || String(w.nameLocal || "").trim()) return w;
    const local = localById.get(w.id);
    if (!local) return w;
    filled += 1;
    return { ...w, nameLocal: local };
  });
  const have = new Set(list.map(w => w.id));
  const added = [];
  const remember = id => { if (!known.has(id)) { known.add(id); nextSeen.push(id); } };
  const add = c => {
    if (!c || !c.id) return;
    // 한 번 담았던 후보는 사용자가 지웠어도 다시 넣지 않는다.
    if (known.has(c.id) || have.has(c.id)) { remember(c.id); return; }
    // 예전 순번 id(wish_s_<id>_<n>)로 이미 들어와 있는 같은 품목은 또 넣지 않는다.
    const legacy = list.some(w => w && w.name === c.name && String(w.shop || "") === String(c.shop || "")
      && String(w.id || "").startsWith("wish_s_" + c.itemId + "_"));
    if (legacy) { remember(c.id); return; }
    have.add(c.id);
    remember(c.id);
    added.push({ id: c.id, name: c.name, nameLocal: c.nameLocal || "", note: "", yen: c.yen, shop: c.shop, purchased: false, paidYen: 0 });
  };

  const byItem = new Map();
  candidates.forEach(c => {
    if (!c || !c.id) return;
    const key = String(c.itemId || "");
    if (!byItem.has(key)) byItem.set(key, []);
    byItem.get(key).push(c);
  });

  let itemsChanged = false;
  const nextItems = items.map((item, index) => {
    if (!item) return item;
    const itemId = item.id || ("item" + index);
    const memo = String(item.memo || "");
    const memoList = memoGoods(memo);
    const mine = byItem.get(String(itemId)) || [];
    // 1. 메모 목록 후보 — seen 에 없는 것만 담는다.
    if (memoList.length) mine.filter(c => c.fromMemo).forEach(add);
    // 3. 제목 규칙 후보는 이 항목으로 담긴 id 가 하나도 없을 때만 (메모를 지운 뒤 엉뚱한 품목 방지).
    else if (!nextSeen.some(id => String(id).startsWith("wish_s_" + itemId + "_"))) mine.filter(c => !c.fromMemo).forEach(add);
    // 2. 메모 목록이 있었으면 지운 메모로 일정을 고친다.
    if (memoList.length) {
      const stripped = stripMemoGoods(memo);
      if (stripped !== memo) { itemsChanged = true; return { ...item, memo: stripped }; }
    }
    return item;
  });

  const seenChanged = nextSeen.length !== seen.length;
  state.shopSeen[trip.id] = nextSeen;
  if (added.length || filled) state.wishlist[trip.id] = [...base, ...added];
  if (itemsChanged) setItems(trip, nextItems);
  else if (added.length || filled || seenChanged) save();
}

function catLabel(trip, key) {
  const found = trip.categories.find(c => c.key === key);
  if (found) return found.label;
  return CAT_FALLBACK[String(key).toUpperCase()] || key;
}
function categoriesOf(trip) { return trip.categories.length ? trip.categories : DEFAULT_CATEGORIES; }
function tripMeta(trip) {
  return [model.headerLine(trip), "일정 " + itemsOf(trip).length + "건"].filter(Boolean).join(" · ");
}
// 새 여행에서 적은 인원·동행을 "2명 · 친구"처럼 보여 준다.
function tripPartyLine(trip) {
  const party = obj(trip.extra).party || trip.party;
  if (!party || typeof party !== "object") return "";
  const parts = [];
  const size = Number(party.size);
  if (Number.isFinite(size) && size > 0) parts.push(size + "명");
  if (party.with) parts.push(String(party.with));
  return parts.join(" · ");
}
// 목록 동그라미에 넣을 한 글자 — "[", "(", "#", 공백, 이모지 같은 앞머리 기호는 건너뛴다.
function firstLetterOf(value) {
  const match = String(value || "").match(/\p{L}/u);
  return match ? match[0] : "";
}
function tripInitial(trip) {
  return firstLetterOf(trip.title) || firstLetterOf(trip.place) || "여";
}

// ---- 도우미 -------------------------------------------------------------

function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));
}
function icon(name, cls = "") {
  return `<svg class="icon ${cls}" aria-hidden="true" fill="currentColor"><use href="#i-${name}"/></svg>`;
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
  const cents = ["USD", "EUR", "GBP", "AUD", "CAD", "SGD", "CHF", "MYR"].includes(String(trip.currency || "").toUpperCase()) && !Number.isInteger(Number(amount));
  const num = Number(amount).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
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
// toast
let toastTimer = null;
function toast(message) {
  let el = $("#toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

// clipboard (synchronous, gesture-friendly)
function copyToClipboard(text, parent = document.activeElement?.closest("dialog") || document.body, allowAsyncFallback = true) {
  const focused = document.activeElement;
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.readOnly = true;
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  parent.appendChild(ta);
  const selection = document.getSelection();
  const prevRange = selection.rangeCount ? selection.getRangeAt(0) : null;
  ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  ta.remove();
  focused?.focus({ preventScroll: true });
  if (prevRange && selection.rangeCount) { selection.removeAllRanges(); selection.addRange(prevRange); }
  if (ok) return true;
  if (allowAsyncFallback && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
    return true;
  }
  return false;
}
async function copyText(text, btn) {
  if (!copyToClipboard(text)) window.prompt("복사", text);
  if (btn) {
    const old = btn.textContent;
    btn.textContent = "복사됨";
    setTimeout(() => { btn.textContent = old; }, 1200);
  }
}
async function shareUrl(url) {
  if (navigator.share) { try { await navigator.share({ title: "XO Trip 공유", url }); } catch {} }
}

function sectionHeader(title, trailing = "", top = 28) {
  return `<div class="section-header" style="--top:${top}px">
    <div class="section-header-row">
      <h2 class="section-title">${escape(title)}</h2>
      ${trailing ? `<span class="num-caption">${escape(trailing)}</span>` : ""}
    </div>
    <div class="hairline"></div>
  </div>`;
}
function hairline() { return `<div class="hairline"></div>`; }

// ---- 라우팅 · 렌더 -------------------------------------------------------

function route() {
  const name = location.hash.slice(1);
  return PAGES.includes(name) ? name : (trips().length ? "schedule" : "explore");
}
function navigate(name) {
  if (location.hash === "#" + name) render();
  else location.hash = name;
}

function updateNav(name) {
  const noTrip = !activeTrip();
  document.querySelectorAll(".bottomnav a").forEach(a => {
    if (a.getAttribute("href") === "#" + name) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
    // 여행이 없으면 일정·쇼핑·패스는 흐리게 — 눌러도 '먼저 여행을 만들어 주세요' 안내만 나온다.
    const needsTrip = a.getAttribute("href") !== "#explore";
    a.classList.toggle("nav-needs-trip", noTrip && needsTrip);
    if (noTrip && needsTrip) a.setAttribute("aria-disabled", "true"); else a.removeAttribute("aria-disabled");
  });
}
function updateTopbar(name, trip) {
  $("#topbar-title").textContent = (!trip || name === "explore") ? "XO TRIP" : trip.title;
  const pill = $("#language-pill");
  if (trip) {
    pill.hidden = false;
    $("#language-label").textContent = model.languageButtonLabel(trip);
  } else {
    pill.hidden = true;
  }
  globalThis.XO_CLOUD_UI?.refreshAccount?.();
}

function render() {
  const trip = activeTrip();
  // 일정이 바뀌면 다음 render 때 살 것 후보가 자동으로 따라온다.
  if (trip) syncWishFromSchedule(trip);
  let name = route();
  if (!trip && name !== "explore") {
    name = "explore";
    if (location.hash && location.hash !== "#explore") {
      toast("먼저 여행을 만들어 주세요. AI에게 맡기기나 직접 만들기로 시작할 수 있어요.");
      history.replaceState(null, "", "#explore");
    }
  }
  if (name !== "schedule") $("#ai-success")?.remove();
  // 환율은 어느 탭에서든 미리 받아 둔다(1시간 캐시, 실패하면 30초 뒤 다시).
  if (trip && typeof refreshFx === "function") refreshFx();
  updateNav(name);
  updateTopbar(name, trip);
  let html;
  if (name === "explore") html = explorePage(trip);
  else if (name === "schedule") html = schedulePage(trip);
  else if (name === "shopping") html = shoppingPage(trip);
  else html = passesPage(trip);
  $("#content").innerHTML = html;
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
  globalThis.XO_CLOUD_UI?.onDialogClosed();
}

function openHelp() {
  showDialog("도움말", `<div class="help">
    <input type="search" class="help-search" placeholder="도움말 검색" value="${escape(helpQuery)}" data-help-query>
    <div class="help-list">${helpTopicsHtml(globalThis.XO_HELP || [])}</div>
    <p class="help-feedback"><a class="small-action" href="https://docs.google.com/forms/d/e/1FAIpQLScRO-FbRRqQ7SbLTb9bNx7x2O80rkqv8z0SvOSzTXsPL9ydWQ/viewform" target="_blank" rel="noopener">문의·의견 보내기</a> <small class="meta">불편한 점·버그·바라는 기능을 알려 주세요.</small></p></div>`);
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

// 여행지 이름 → 통화·시간대·회화 언어. 새 여행을 만들 때 여행지를 쓰면 자동으로 채운다.
const DESTINATIONS = [
  [/도쿄|오사카|교토|후쿠오카|삿포로|오키나와|나고야|요코하마|고베|나라|홋카이도|일본|tokyo|osaka|kyoto|japan/i, "JPY", "Asia/Tokyo", "ja"],
  [/방콕|치앙마이|푸켓|파타야|끄라비|태국|bangkok|thailand|phuket/i, "THB", "Asia/Bangkok", "th"],
  [/다낭|하노이|호치민|나트랑|푸꾸옥|베트남|danang|hanoi|vietnam/i, "VND", "Asia/Ho_Chi_Minh", "vi"],
  [/타이베이|타이완|대만|가오슝|taipei|taiwan/i, "TWD", "Asia/Taipei", "zh"],
  [/마카오|macau/i, "MOP", "Asia/Macau", "zh"],
  [/홍콩|hong ?kong/i, "HKD", "Asia/Hong_Kong", "zh"],
  [/상하이|베이징|칭다오|중국|shanghai|beijing|china/i, "CNY", "Asia/Shanghai", "zh"],
  [/싱가포르|singapore/i, "SGD", "Asia/Singapore", "en"],
  [/세부|마닐라|보라카이|보홀|필리핀|cebu|manila|philippines/i, "PHP", "Asia/Manila", "en"],
  [/쿠알라룸푸르|코타키나발루|말레이시아|kuala lumpur|malaysia/i, "MYR", "Asia/Kuala_Lumpur", "en"],
  [/발리|bali/i, "IDR", "Asia/Makassar", "en"],
  [/자카르타|인도네시아|jakarta|indonesia/i, "IDR", "Asia/Jakarta", "en"],
  [/파리|니스|프랑스|paris|france/i, "EUR", "Europe/Paris", "fr"],
  [/로마|밀라노|피렌체|베네치아|이탈리아|rome|italy/i, "EUR", "Europe/Rome", "en"],
  [/바르셀로나|마드리드|스페인|barcelona|madrid|spain/i, "EUR", "Europe/Madrid", "en"],
  [/베를린|뮌헨|독일|berlin|germany/i, "EUR", "Europe/Berlin", "en"],
  [/런던|영국|london|england|uk\b/i, "GBP", "Europe/London", "en"],
  [/취리히|인터라켄|스위스|zurich|switzerland/i, "CHF", "Europe/Zurich", "en"],
  [/하와이|호놀룰루|hawaii|honolulu/i, "USD", "Pacific/Honolulu", "en"],
  [/괌|사이판|guam|saipan/i, "USD", "Pacific/Guam", "en"],
  [/뉴욕|보스턴|워싱턴|new york/i, "USD", "America/New_York", "en"],
  [/엘에이|LA\b|로스앤젤레스|샌프란시스코|라스베이거스|시애틀|los angeles|san francisco|las vegas/i, "USD", "America/Los_Angeles", "en"],
  [/시드니|멜버른|호주|sydney|melbourne|australia/i, "AUD", "Australia/Sydney", "en"],
  [/토론토|toronto/i, "CAD", "America/Toronto", "en"],
  [/밴쿠버|캐나다|vancouver|canada/i, "CAD", "America/Vancouver", "en"],
  [/제주|서울|부산|강릉|경주|여수|한국|korea|seoul/i, "KRW", "Asia/Seoul", "ko"],
];
function destinationOf(place) {
  const p = String(place || "").trim();
  if (!p) return null;
  const hit = DESTINATIONS.find(([re]) => re.test(p));
  return hit ? { currency: hit[1], timezone: hit[2], languageCode: hit[3] } : null;
}

function openNewTrip() {
  showDialog("새 여행 만들기", `<form class="editor" data-form="trip">
    <label>여행지 <small class="meta">필수</small><input name="place" maxlength="80" placeholder="예: 오사카, 방콕, 파리" required data-trip-place></label>
    <label>여행 이름<input name="title" maxlength="80" placeholder="비우면 여행지 이름으로"></label>
    <div class="editor-columns">
      <label>출발 <small class="meta">필수</small><input name="startDate" type="date" required></label>
      <label>도착<input name="endDate" type="date"></label>
    </div>
    <p class="meta" data-trip-error style="color:var(--error)" hidden>도착일이 출발일보다 빨라요. 날짜를 다시 골라 주세요.</p>
    <div class="editor-columns">
      <label>인원 <small class="meta">선택</small><input name="partySize" type="number" min="1" max="20" step="1" value="2" inputmode="numeric"></label>
      <label>누구와 <small class="meta">선택</small>
        <select name="partyWith">
          <option value="">아직 안 정했어요</option>
          <option value="혼자">혼자</option>
          <option value="연인">연인</option>
          <option value="친구">친구</option>
          <option value="가족(아이 동반)">가족(아이 동반)</option>
          <option value="부모님과">부모님과</option>
          <option value="단체">단체</option>
        </select>
      </label>
    </div>
    <p class="meta" data-trip-auto>여행지를 쓰면 통화·시간대·회화 언어가 자동으로 맞춰져요.</p>
    <details class="fold" data-trip-advanced><summary><span>통화·시간대 직접 고르기</span><span class="fold-sign" aria-hidden="true"></span></summary>
      <div class="fold-body editor-columns">
        <label>통화<input name="currency" maxlength="3" placeholder="예: JPY"></label>
        <label>시간대<input name="timezone" maxlength="40" placeholder="예: Asia/Tokyo"></label>
        <input type="hidden" name="languageCode">
      </div>
    </details>
    <button class="button">여행 만들기</button></form>`);
  const form = document.querySelector("form[data-form=trip]");
  const place = form?.querySelector("[data-trip-place]");
  // 도착일은 출발일보다 앞설 수 없다 — 날짜 고르는 창의 최소값을 맞춰 준다.
  const startInput = form?.querySelector("[name=startDate]");
  const endInput = form?.querySelector("[name=endDate]");
  const dateError = form?.querySelector("[data-trip-error]");
  const syncEndMin = () => {
    if (!startInput || !endInput) return;
    if (startInput.value) endInput.min = startInput.value;
    else endInput.removeAttribute("min");
    if (dateError) dateError.hidden = true;
  };
  startInput?.addEventListener("change", syncEndMin);
  endInput?.addEventListener("change", () => { if (dateError) dateError.hidden = true; });
  place?.addEventListener("input", () => {
    const d = destinationOf(place.value);
    const note = form.querySelector("[data-trip-auto]");
    if (d) {
      form.currency.value = d.currency;
      form.timezone.value = d.timezone;
      form.languageCode.value = d.languageCode;
      note.textContent = `통화 ${d.currency} · 시간대 ${d.timezone} 로 맞췄어요. 다르면 아래에서 고치세요.`;
    } else if (place.value.trim()) {
      note.textContent = "이 여행지는 자동으로 못 맞췄어요. 아래 '통화·시간대 직접 고르기'에서 넣어 주세요(비워도 만들 수 있어요).";
    }
  });
}

// ---- 여행 관리 시트 (TripManagerSheet.kt) --------------------------------

function openManage(startWithAi = false) {
  if (!activeTrip()) {
    showDialog("여행 관리", `
      <p class="meta">아직 열린 여행이 없습니다.</p>
      ${globalThis.XO_CLOUD_UI?.sectionHtml(null) || ""}
      <div class="manage-actions">
        <button type="button" class="button" data-action="new-trip-ai">AI로 여행 만들기 · 수정</button>
        <label class="button button--outline file-button">받은 일정 열기<input type="file" accept=".json,application/json" data-import hidden></label>
        <button type="button" class="button button--outline" data-action="ai-apply-clipboard">AI가 만든 일정 붙여넣기</button>
        <button type="button" class="button button--outline" data-action="new-trip">새 여행 만들기(직접 입력)</button>
      </div>`);
    return;
  }
  managerPanel = startWithAi ? "ai" : (managerPanel || "");
  renderManagerSheet();
  openSheet();
}
function renderManagerSheet() {
  const trip = activeTrip();
  const body = $("#sheet-body");
  if (!trip) { closeSheet(); return; }
  const list = trips();
  body.innerHTML = `
    <div class="sheet-head">
      <div class="sheet-title-row">
        <h2 id="sheet-title">여행 관리</h2>
        <button type="button" class="small-action" data-action="help">도움말</button>
        <button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">${icon("close")}</button>
      </div>
      <p class="sheet-sub">${escape([trip.title, "일정 " + itemsOf(trip).length + "건", tripPartyLine(trip)].filter(Boolean).join("  ·  "))}</p>
    </div>
    ${sectionHeader("내 여행", list.length + "개", 16)}
    ${list.map(t => managerTripRow(t, t.id === trip.id, list.length > 1)).join("")}
    <div class="sheet-row-action">
      <label class="small-action file-button">받은 일정 열기<input type="file" accept=".json,application/json" data-import hidden></label>
      <button type="button" class="small-action" data-action="new-trip">+ 새 여행</button>
    </div>
    ${sectionHeader("여행 도구", "", 16)}
    ${managerEntry("auto_awesome", "AI로 여행 만들기 · 수정", "ai", () => aiPanelHtml(trip))}
    ${hairline()}
    ${managerEntry("group", "일행", "people", () => peoplePanelHtml(trip))}
    ${hairline()}
    ${managerEntry("settings", "설정", "settings", () => settingsPanelHtml(trip))}
  `;
}

function managerTripRow(trip, current, canDelete) {
  return `<div class="trip-row manager ${current ? "current" : ""}">
    <button type="button" class="trip-row-main" data-action="pick-trip" data-id="${escape(trip.id)}">
      <span class="trip-avatar">${escape(tripInitial(trip))}</span>
      <span class="trip-meta"><strong>${escape(trip.title)}</strong><small>${escape(tripMeta(trip))}</small></span>
      ${current ? `<span class="pill positive">보는 중</span>` : ""}
    </button>
    ${canDelete
      ? `<button type="button" class="trip-row-delete" data-action="delete-trip" data-id="${escape(trip.id)}" aria-label="${escape(trip.title)} 지우기">${icon("delete")}</button>`
      : icon("chevron_down", "trip-row-tail")}
  </div>`;
}

function managerEntry(iconName, title, panel, renderContent) {
  const open = managerPanel === panel;
  return `<div class="manager-entry ${open ? "open" : ""}">
    <button type="button" class="manager-entry-head" data-action="manager-toggle" data-panel="${panel}" aria-expanded="${open}">
      ${icon(iconName)}
      <span class="manager-entry-title">${escape(title)}</span>
      ${icon("chevron_down", "manager-chev")}
    </button>
    ${open ? `<div class="manager-entry-body">${renderContent()}</div>` : ""}
  </div>`;
}

function aiPanelHtml(trip) {
  const target = currentAiTarget();
  const undo = undoAvailable();
  return `<div class="manager-panel">
    <div class="step-heading"><span class="step-num">1</span><span class="step-title">AI에게 보내기</span></div>
    <div class="filter-strip">${AI_TARGETS.map(t => `
      <button type="button" class="filter-pill ${t.key === target.key ? "on" : ""}" data-action="ai-target" data-key="${t.key}" aria-pressed="${t.key === target.key}">${escape(t.label)}</button>`).join("")}</div>
    <p class="meta ai-login-hint">${escape(aiLoginHint(target.key))}</p>
    <button type="button" class="button--primary manager-btn" data-action="new-trip-ai">새 여행</button>
    <button type="button" class="button--outline manager-btn" data-action="ai-send-current">현재 일정 수정 보내기</button>
    <p class="meta">지금 일정 ${itemsOf(trip).length}건을 복사해 위에서 고른 AI를 엽니다. 붙여넣고 "둘째 날 오후를 쇼핑으로 바꿔 줘"처럼 고칠 점을 말하세요. AI가 고친 일정을 복사해 아래 ‘AI가 만든 일정 붙여넣기’를 누르면 이 여행 일정이 바뀝니다. 마음에 안 들면 ‘방금 수정 되돌리기’로 돌아갑니다.</p>
    <div class="hairline panel-hairline"></div>
    <button type="button" class="button--primary manager-btn" data-action="ai-apply-clipboard">AI가 만든 일정 붙여넣기</button>
    ${undo ? `<button type="button" class="undo-button" data-action="ai-undo">방금 수정 되돌리기</button>` : ""}
  </div>`;
}

function settingsPanelHtml(trip) {
  const countText = ["일정 " + itemsOf(trip).length, "티켓·예약 " + ticketsOf(trip).length, "살 것 " + wishOf(trip).length, "지출 내역 " + dutyOf(trip).length, "체크 " + doneSet(trip).size].join(" · ");
  return `<div class="manager-panel">
    <div class="step-heading"><span class="step-title">웹 링크로 공유</span></div>
    <button type="button" class="button--primary manager-btn" data-action="web-link">웹 링크 공유</button>
    <p class="meta">받는 사람이 앱 없이 브라우저에서 열 수 있는 링크입니다.</p>
    <div class="hairline panel-hairline"></div>
    <div class="step-heading"><span class="step-title">백업</span></div>
    <button type="button" class="button--outline manager-btn" data-action="backup-save">백업 파일로 저장</button>
    <label class="button--outline manager-btn file-button">백업 불러오기<input type="file" accept=".json,application/json" data-backup-import hidden></label>
    <button type="button" class="button--outline manager-btn" data-action="export-trip">현재 일정 파일 내보내기</button>
    <p class="meta">${escape(countText)}</p>
  </div>`;
}

// ---- 같이 가는 사람 -----------------------------------------------------

function peoplePanelHtml(trip) {
  const collaboration = globalThis.XO_CLOUD_UI?.sectionHtml(trip);
  const together = collaboration ? `<section class="people-section">
      <header class="people-heading">
        <h3>함께 편집</h3>
        <p class="meta">초대 링크로 참여한 일행과 일정을 함께 편집할 수 있어요. 둘 다 로그인이 필요해요.</p>
      </header>
      ${collaboration}
    </section>` : "";
  const viewOnly = `<section class="people-section">
      <header class="people-heading">
        <h3>일정 보기 링크</h3>
        <p class="meta">앱이나 로그인이 없어도 돼요. 일행 이름을 넣고 함께하는 일정만 골라 링크로 보내세요. 개인 일정은 자동으로 빠져요. 일행이 여러 명이면 한 명씩 이름을 넣어 각자 링크를 만드세요.</p>
      </header>
      <div data-mates-panel>${matesPanelHtml(trip)}</div>
    </section>`;
  // 로그인 전에는 로그인 없이 바로 쓰는 '일정만 보여 주기'를 위에 둔다.
  const signedIn = !!globalThis.XO_CLOUD?.session?.();
  return signedIn ? together + viewOnly : viewOnly + together;
}

function initMateSelection(mate) {
  if (mateSelectedFor === mate) return;
  const trip = activeTrip();
  const pickable = mate ? model.pickableItems(itemsOf(trip), mate) : [];
  mateSelected = new Set(pickable
    .filter(i => i.together && (!i.togetherMates || !i.togetherMates.length || i.togetherMates.includes(mate)))
    .map(i => i.id));
  // '함께' 표시한 일정이 하나도 없으면 고를 수 있는 일정을 모두 체크해 두고, 빼고 싶은 것만 끄게 한다.
  if (!mateSelected.size) mateSelected = new Set(pickable.map(i => i.id));
  mateSelectedFor = mate;
}

function mateNamesHtml(mate) {
  return `
    <datalist id="mate-list">${state.mates.map(m => `<option value="${escape(m)}"></option>`).join("")}</datalist>
    ${state.mates.length ? `<div class="filter-strip">${state.mates.map(m => `<button type="button" class="filter-pill ${m === mate ? "on" : ""}" data-action="mate-pick" data-mate="${escape(m)}">${escape(m)}</button>`).join("")}</div>` : ""}`;
}

function addCloudMateNames(names) {
  const count = state.mates.length;
  const known = new Set(state.mates.map(name => name.trim()));
  for (const name of names) {
    if (!name || known.has(name)) continue;
    known.add(name);
    state.mates.push(name);
  }
  if (state.mates.length === count) return;
  save();
  const choices = $("#sheet-body [data-mate-names]");
  if (choices) choices.innerHTML = mateNamesHtml(currentMate);
}

function renderMatesPanel(trip) {
  const panel = $("#sheet-body [data-mates-panel]");
  if (panel) panel.innerHTML = matesPanelHtml(trip);
}

function matesPanelHtml(trip) {
  const mate = currentMate;
  initMateSelection(mate);
  return `<div class="manager-panel">
    <label class="meta" for="mate-name">이름</label>
    <input id="mate-name" class="mate-name-input" list="mate-list" value="${escape(mate)}" placeholder="이름 입력" style="border:1px solid var(--outline);border-radius:10px;padding:10px;background:var(--surface-container-lowest)">
    <div class="mate-names" data-mate-names>${mateNamesHtml(mate)}</div>
    <div class="manager-panel-row">
      <button type="button" class="small-action" data-action="mate-meal-flight">식사·항공 한 번에 함께</button>
      <button type="button" class="small-action" data-action="mate-unshare-all">함께 모두 해제</button>
    </div>
    <p class="meta">개인 일정(병원·약국·정산 등)은 목록에 나오지 않아요.</p>
    <div id="mate-picker">${mate ? matePickerHtml(trip, mate) : `<p class="meta">일행 이름을 입력하거나 고르면 함께할 일정을 선택할 수 있어요.</p>`}</div>
    <div class="manage-actions">
      <button type="button" class="button--primary" data-action="mate-short-link">짧은 링크 만들기</button>
      <button type="button" class="button--outline" data-action="mate-link">보기 링크 만들기</button>
      <button type="button" class="button--outline" data-action="mate-json">일정 파일 내보내기</button>
    </div>
    <p class="meta">짧은 링크는 카카오톡으로 보내기 좋아요. 인터넷에 연결하면 일행이 남긴 좋아요와 메모도 볼 수 있어요. 보기 링크는 주소에 일정을 담아서 길지만 서버 없이 열 수 있어요.</p>
    ${mate ? reactionsHtml(mate) : ""}
  </div>`;
}
function matePickerHtml(trip, mate) {
  const pickable = model.pickableItems(itemsOf(trip), mate);
  if (!pickable.length) return `<p class="meta">보낼 수 있는 일정이 없어요.</p>`;
  const groups = trip.days.map(d => ({ d, items: pickable.filter(i => i.day === d.index) })).filter(g => g.items.length);
  return `<div class="mate-list">${groups.map(g => `<fieldset class="share-days"><legend>${g.d.index}일차</legend>
    ${g.items.map(i => `<label class="inline"><input type="checkbox" data-mate-item="${escape(i.id)}" ${mateSelected.has(i.id) ? "checked" : ""}> <span>${escape(i.time || "시간 미정")} · ${escape(i.title)}</span></label>`).join("")}</fieldset>`).join("")}</div>`;
}

// ---- 시트 열기/닫기 ------------------------------------------------------

function openSheet() {
  const s = $("#sheet");
  if (s.open) return;
  s.showModal();
  // 시트를 열 때마다 뒤로 가기 한 칸을 쌓아, 뒤로 가기를 누르면 화면(경로)이 아니라 시트가 닫히게 한다.
  try { history.pushState({ sheet: 1 }, ""); } catch {}
}
function closeSheet({ fromHistory = false, skipHistoryBack = false } = {}) {
  const s = $("#sheet");
  const wasOpen = !!s.open;
  if (wasOpen) s.close();
  currentMate = ""; mateSelected = new Set(); mateSelectedFor = "";
  managerPanel = "";
  if (!wasOpen) return;
  const onSheetEntry = !!(history.state && history.state.sheet);
  if (skipHistoryBack) {
    // 곧바로 다른 경로로 이동하는 경우 — 쌓아 둔 시트 칸의 표시만 지운다.
    if (onSheetEntry) { try { history.replaceState(null, ""); } catch {} }
  } else if (!fromHistory && onSheetEntry) {
    history.back();
  }
}

// ---- 동작 ---------------------------------------------------------------

function selectTrip(id) {
  if (!trips().some(t => t.id === id)) return;
  state.activeTripId = id;
  resetView();
  save();
  navigate("schedule");
  globalThis.XO_CLOUD_UI?.onTripSelected(trips().find(t => t.id === id));
}

function saveTripObject(id, rawObj, { clearAll = true, quiet = false } = {}) {
  const previous = state;
  state = { ...previous, activeTripId: id, trips: { ...previous.trips, [id]: rawObj } };
  const keys = clearAll ? ["items", "tickets", "done", "checklist", "wishlist", "shopSeen", "duty"] : ["items"];
  for (const key of keys) {
    if (!Object.hasOwn(previous[key], id)) continue;
    state[key] = { ...previous[key] };
    delete state[key][id];
  }
  if (!save({ quiet })) {
    state = previous;
    return false;
  }
  resetView();
  return true;
}

function importTripAsNew(rawObj, { quiet = false } = {}) {
  const base = "trip_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1296).toString(36);
  let id = base;
  for (let suffix = 1; Object.hasOwn(state.trips, id) || id === rawObj.id; suffix++) id = base + "_" + suffix;
  const copy = { ...rawObj, id };
  const trip = model.parseTrip(copy);
  return saveTripObject(id, copy, { quiet }) ? trip : null;
}

function importTripObject(rawObj) {
  let trip;
  try { trip = model.parseTrip(rawObj); } catch { toast("일정 파일을 읽지 못했어요."); return; }
  if (Object.hasOwn(state.trips, trip.id)) {
    openImportChoice(rawObj, trip);
  } else {
    if (!saveTripObject(trip.id, rawObj)) return;
    closeSheet({ skipHistoryBack: true });
    navigate("schedule");
    toast(`"${trip.title}" 여행을 추가했어요`);
  }
}

function openImportChoice(rawObj, trip) {
  pendingImportRaw = rawObj;
  showDialog("같은 여행이 이미 있습니다", `
    <p class="dialog-trip-title">${escape(trip.title)}</p>
    <p class="meta">${escape([trip.place, trip.dateRange, "일정 " + trip.items.length + "건"].filter(Boolean).join(" · "))}</p>
    <p class="meta">이 기기에 같은 여행 ID(${escape(trip.id)})가 있어요. 덮어쓰면 수정한 일정과 순서가 사라져요. 새 여행으로 추가하면 두 여행을 모두 볼 수 있어요.</p>
    <div class="manage-actions">
      <button type="button" class="button--primary" data-action="import-overwrite">기존 여행 덮어쓰기</button>
      <button type="button" class="button--outline" data-action="import-addnew">새 여행으로 추가</button>
      <button type="button" class="text-button" data-action="dialog-close">취소</button>
    </div>`);
}

function importChoice(kind) {
  const rawObj = pendingImportRaw;
  pendingImportRaw = null;
  if (!rawObj) return;
  closeDialog();
  if (kind === "overwrite") {
    const trip = model.parseTrip(rawObj);
    if (!saveTripObject(trip.id, rawObj)) return;
    closeSheet({ skipHistoryBack: true });
    navigate("schedule");
    toast(`"${trip.title}" 여행을 새 일정으로 바꿨어요`);
  } else {
    const trip = importTripAsNew(rawObj);
    if (!trip) return;
    closeSheet({ skipHistoryBack: true });
    navigate("schedule");
    toast(`"${trip.title}" 여행을 추가했어요`);
  }
}

// 여행별로 따로 저장하는 localStorage 키 — 모두 {여행 id: 값} 꼴이다.
const TRIP_SCOPED_KEYS = [
  "xo-trip-emergency", "xo-trip-budget", "xo-trip-prep", "xo-trip-prep-items", "xo-trip-rates",
];
function removeTripLocalData(id) {
  TRIP_SCOPED_KEYS.forEach(key => {
    try {
      const all = JSON.parse(localStorage.getItem(key));
      if (!all || typeof all !== "object" || Array.isArray(all) || !Object.hasOwn(all, id)) return;
      delete all[id];
      localStorage.setItem(key, JSON.stringify(all));
    } catch {}
  });
  // 일행별 짧은 링크는 "여행id + \0 + 일행" 형태의 키를 쓴다.
  try {
    const links = JSON.parse(localStorage.getItem(SHARE_LINKS_KEY));
    if (links && typeof links === "object" && !Array.isArray(links)) {
      const prefix = id + "\u0000";
      let changed = false;
      Object.keys(links).forEach(key => {
        if (!key.startsWith(prefix)) return;
        delete links[key];
        changed = true;
      });
      if (changed) localStorage.setItem(SHARE_LINKS_KEY, JSON.stringify(links));
    }
  } catch {}
  // 함께 편집 연결·동기화 상태도 여행 id 로 저장된다.
  try {
    const cloudStore = JSON.parse(localStorage.getItem("xo-trip-cloud"));
    if (cloudStore && typeof cloudStore === "object" && !Array.isArray(cloudStore)) {
      let changed = false;
      ["links", "sync"].forEach(part => {
        const values = cloudStore[part];
        if (!values || typeof values !== "object" || Array.isArray(values) || !Object.hasOwn(values, id)) return;
        delete values[id];
        changed = true;
      });
      if (changed) localStorage.setItem("xo-trip-cloud", JSON.stringify(cloudStore));
    }
  } catch {}
  // 덮어쓰기 전 되돌리기용 스냅샷.
  try {
    const undo = JSON.parse(localStorage.getItem(UNDO_KEY));
    if (undo && undo.tripId === id) localStorage.removeItem(UNDO_KEY);
  } catch {}
}

function deleteTrip(id) {
  const trip = trips().find(t => t.id === id);
  if (!trip) return;
  showDialog("여행을 지울까요?", `
    <p class="dialog-trip-title">${escape(trip.title)}</p>
    <p class="meta">저장된 일정 편집·체크가 함께 사라집니다. 되돌릴 수 없습니다. 백업 파일이 있으면 나중에 다시 불러올 수 있습니다.</p>
    <div class="manage-actions">
      <button type="button" class="text-button danger" data-action="delete-trip-confirm" data-id="${escape(id)}">지우기</button>
      <button type="button" class="text-button" data-action="dialog-close">취소</button>
    </div>`);
}
function deleteTripConfirmed(id) {
  const trip = trips().find(t => t.id === id);
  if (!trip) return;
  deletedTripIds.add(id);
  delete state.trips[id];
  ["items", "tickets", "done", "checklist", "wishlist", "shopSeen", "duty"].forEach(key => delete state[key][id]);
  if (state.activeTripId === id) state.activeTripId = trips()[0]?.id || null;
  removeTripLocalData(id);
  save();
  closeDialog();
  render();
  if (!activeTrip()) closeSheet();
  else renderManagerSheet();
  toast(`"${trip.title}" 여행을 지웠어요`);
}

function exportTrip() {
  const trip = activeTrip();
  if (!trip) return;
  download(`${trip.id}.json`, JSON.stringify(model.exportTrip(trip, withMemoGoods(trip, itemsOf(trip)), ticketsOf(trip)), null, 2));
}

// ---- 웹 링크 공유 (TripWebLink.kt) -----------------------------------------

function round2(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
function shareSymbol(trip) {
  if (trip.currencySymbol) return trip.currencySymbol;
  switch ((trip.currency || "").toUpperCase()) {
    case "JPY": return "¥"; case "EUR": return "€"; case "THB": return "฿"; case "USD": return "$";
    case "GBP": return "£"; case "CNY": return "¥"; case "TWD": return "NT$"; case "VND": return "₫";
    case "KRW": return "₩"; case "AUD": return "A$"; case "SGD": return "S$"; case "HKD": return "HK$";
    default: return "";
  }
}
const SHARE_SENSITIVE_MEMO = /(여권|passport|예약번호|booking|pnr|처방|처방전|병원|클리닉|의원|진료|주사|마운자로|약국|복용|카드|visa|mastercard|잔액|승인|결제|수령)/i;
function shareSanitizeMemo(value) {
  return String(value ?? "").split("\n").filter(line => !SHARE_SENSITIVE_MEMO.test(line)).join("\n").trim();
}
function shareRedact(value) {
  let out = String(value ?? "");
  out = out.replace(/(여권\s*(?:번호)?\s*[:：]?\s*)[A-Z0-9-]{5,}/gi, (m, h) => h + "••••");
  out = out.replace(/((?:예약|booking)\s*(?:번호|코드|ref)?\s*[:：]?\s*)[A-Z0-9-]{5,}/gi, (m, h) => h + "••••");
  out = out.replace(/(PNR\s*[:：]?\s*)[A-Z0-9]{5,}/gi, (m, h) => h + "••••");
  out = out.replace(/\b[A-Z]\d{3}[A-Z]\d{4}\b/g, "••••");
  out = out.replace(/\b[A-Z]{1,2}\d{7,9}\b/g, "••••");
  return out;
}
function sharePut(target, key, value) {
  const out = shareRedact(String(value ?? "").trim());
  if (out) target[key] = out;
}
// 뷰어(Xo-trip-share)가 읽는 필드만 담은 문서 — 짧은 링크 서버 업로드에 쓴다.
function viewerDoc(trip, items, tickets, title) {
  const root = {};
  sharePut(root, "id", trip.id);
  sharePut(root, "title", title);
  sharePut(root, "place", trip.place);
  sharePut(root, "dateRange", trip.dateRange);
  sharePut(root, "startDate", trip.startDate);
  sharePut(root, "endDate", trip.endDate);
  sharePut(root, "stay", trip.stay);
  sharePut(root, "currency", trip.currency);
  sharePut(root, "currencySymbol", shareSymbol(trip));
  sharePut(root, "currencyUnit", trip.currencyUnit);
  if (trip.krwPerUnit > 0) root.krwPerUnit = round2(trip.krwPerUnit);

  const days = trip.days.filter(day => items.some(item => item.day === day.index)).map(day => {
    const json = { index: day.index };
    sharePut(json, "date", day.date);
    sharePut(json, "weekday", day.weekday);
    sharePut(json, "headline", day.headline);
    sharePut(json, "summary", day.summary);
    return json;
  });
  if (days.length) root.days = days;

  root.items = items.map(item => {
    const json = {};
    sharePut(json, "id", item.id);
    json.day = item.day;
    sharePut(json, "time", item.time);
    sharePut(json, "cat", item.cat);
    sharePut(json, "title", item.title);
    sharePut(json, "route", item.route);
    sharePut(json, "memo", shareSanitizeMemo(item.memo));
    if (item.cost != null && item.cost > 0) json.cost = item.cost;
    sharePut(json, "status", item.status);
    if (item.statusTone && item.statusTone !== "none") json.statusTone = item.statusTone;
    if (item.lat != null && item.lon != null) { json.lat = item.lat; json.lon = item.lon; }
    else sharePut(json, "mapQuery", item.mapQuery);
    if (item.together) json.together = true;
    return json;
  });

  if (tickets.length) {
    root.tickets = tickets.map(ticket => {
      const json = {};
      sharePut(json, "type", ticket.type);
      sharePut(json, "title", ticket.title);
      sharePut(json, "subtitle", ticket.subtitle);
      if (/^https?:\/\//i.test(String(ticket.url || ""))) json.url = String(ticket.url);
      return json;
    });
  }
  return root;
}

function newShareId() {
  let id = "";
  for (let i = 0; i < 8; i++) id += SHARE_ALPHABET[Math.floor(Math.random() * SHARE_ALPHABET.length)];
  return id;
}
async function supabaseCall(path, method, body, extraHeaders = {}) {
  const res = await fetch(SUPABASE_URL + "/rest/v1/" + path, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: "Bearer " + SUPABASE_KEY,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: body == null ? undefined : JSON.stringify(body),
  });
  return { code: res.status, body: await res.text() };
}
async function uploadShared(title, payload) {
  let lastError = "서버가 응답하지 않습니다";
  for (let attempt = 0; attempt < 3; attempt++) {
    const id = newShareId();
    const res = await supabaseCall("shared_trips", "POST", { id, title: String(title || "").slice(0, 120), payload }, { Prefer: "return=minimal" });
    if (res.code >= 200 && res.code < 300) return { id, url: SHARE_BASE + "?id=" + id };
    if (res.code === 409) { lastError = "링크 번호가 겹쳤습니다"; continue; }
    throw new Error("서버가 거절했습니다 (" + res.code + ")");
  }
  throw new Error(lastError);
}
async function fetchSharedPayload(shareId) {
  const res = await supabaseCall("shared_trips?id=eq." + encodeURIComponent(shareId) + "&select=payload&limit=1", "GET", null);
  if (res.code < 200 || res.code >= 300) throw new Error("공유 여행을 찾지 못했습니다 (" + res.code + ")");
  let arr;
  try { arr = JSON.parse(res.body); } catch { throw new Error("공유 여행을 읽지 못했습니다"); }
  const row = Array.isArray(arr) ? arr[0] : null;
  if (!row) throw new Error("공유 여행이 없습니다");
  const payload = row.payload;
  if (payload == null) throw new Error("공유 여행이 비어 있습니다");
  return typeof payload === "string" ? JSON.parse(payload) : payload;
}
async function fetchReactions(shareId) {
  const rpc = await supabaseCall("rpc/get_trip_reactions", "POST", { p_trip_id: shareId });
  if (rpc.code >= 200 && rpc.code < 300) return parseReactions(rpc.body);
  if (rpc.code !== 404) throw new Error("서버 오류 " + rpc.code);
  const res = await supabaseCall("trip_reactions?trip_id=eq." + encodeURIComponent(shareId) + "&order=created_at.desc&limit=50", "GET", null);
  if (res.code < 200 || res.code >= 300) throw new Error("서버 오류 " + res.code);
  return parseReactions(res.body);
}
function parseReactions(body) {
  let array;
  try { array = JSON.parse(body); } catch { throw new Error("반응을 읽지 못했습니다"); }
  if (!Array.isArray(array)) array = [];
  const latest = new Map();
  array.forEach(row => {
    if (!row || typeof row !== "object") return;
    const author = String(row.author || "").trim() || "친구";
    const itemId = String(row.item_id || "");
    const liked = row.liked === true;
    const memo = String(row.memo || "");
    const createdAt = String(row.created_at || "");
    const key = author + "\u0000" + itemId;
    if (!latest.has(key)) latest.set(key, { author, itemId, liked, memo, createdAt });
  });
  return Array.from(latest.values()).filter(r => r.liked || r.memo);
}

// 메이트별 짧은 링크 id 저장.
function readShareLinks() {
  try { return JSON.parse(localStorage.getItem(SHARE_LINKS_KEY)) || {}; } catch { return {}; }
}
function saveShareLinks(v) { try { localStorage.setItem(SHARE_LINKS_KEY, JSON.stringify(v)); } catch {} }
function shareLinkId(trip, mate) { return readShareLinks()[trip.id + "\u0000" + mate] || null; }
function setShareLinkId(trip, mate, id) {
  const v = readShareLinks();
  v[trip.id + "\u0000" + mate] = id;
  saveShareLinks(v);
}

// ---- 공유 미리보기 --------------------------------------------------------

// 공유 고르기 창에서 '이대로 링크 만들기'를 누르면 전역 클릭 처리에서 부른다.
let sharePreviewSettle = null;

// 받는 사람에게 무엇을 보여 줄지 고르는 창. 취소하면 null 을 돌려준다.
function askShareChoices(stopCount, { mateNames = false } = {}) {
  return new Promise(resolve => {
    const dialog = $("#dialog");
    let done = false;
    const finish = value => {
      if (done) return;
      done = true;
      sharePreviewSettle = null;
      dialog.removeEventListener("close", onClose);
      resolve(value);
    };
    // Esc·취소로 닫혀도 기다리는 쪽이 멈추지 않게 한다.
    const onClose = () => finish(null);
    dialog.addEventListener("close", onClose);
    sharePreviewSettle = () => {
      const body = $("#dialog-body");
      const read = key => {
        const el = body.querySelector(`[data-share-opt="${key}"]`);
        return el ? el.checked : true;
      };
      const choices = {
        memo: read("memo"),
        stay: read("stay"),
        map: read("map"),
        ticketLinks: read("ticketLinks"),
        mateNames: mateNames ? read("mateNames") : true,
      };
      finish(choices);
      if (dialog.open) closeDialog();
    };
    const row = (key, label, checked) => `
      <label style="display:flex;align-items:center;gap:10px;cursor:pointer">
        <input type="checkbox" data-share-opt="${key}"${checked ? " checked" : ""}>
        <span>${label}</span>
      </label>`;
    showDialog("받는 사람에게 보일 내용", `
      <p class="meta">일정 ${stopCount}곳을 담아요. 받는 사람에게 보여 줄 항목만 체크해 주세요. 체크를 풀면 그 내용은 빠져요.</p>
      <div style="display:flex;flex-direction:column;gap:12px;margin:16px 0">
        ${row("memo", "메모", true)}
        ${row("stay", "숙소", true)}
        ${row("map", "지도 좌표·검색어", true)}
        ${row("ticketLinks", "티켓·예약 링크", false)}
        ${mateNames ? row("mateNames", "일행 이름", true) : ""}
      </div>
      <div class="manage-actions">
        <button type="button" class="button--primary" data-action="share-confirm">이대로 링크 만들기</button>
        <button type="button" class="text-button" data-action="dialog-close">취소</button>
      </div>`);
  });
}

// 고른 항목을 뺀 복사본을 만든다. 저장된 여행·일정은 건드리지 않는다.
function shareCopy(trip, items, tickets, choices) {
  const copyTrip = JSON.parse(JSON.stringify(trip));
  const copyItems = items.map(item => ({ ...item }));
  const spotsCopy = () => arr(copyTrip.spots).map(spot => ({ ...spot }));
  if (!choices.memo) {
    copyItems.forEach(item => { delete item.memo; });
    copyTrip.spots = spotsCopy().map(spot => { delete spot.memo; return spot; });
  }
  if (!choices.stay) delete copyTrip.stay;
  if (!choices.map) {
    copyItems.forEach(item => { delete item.lat; delete item.lon; delete item.mapQuery; });
    copyTrip.spots = spotsCopy().map(spot => { delete spot.lat; delete spot.lon; return spot; });
    delete copyTrip.mapUrl;
  }
  if (!choices.mateNames) copyItems.forEach(item => { delete item.togetherMates; });
  const copyTickets = tickets.map(ticket => {
    const copy = { ...ticket };
    if (!choices.ticketLinks) delete copy.url;
    return copy;
  });
  return { trip: copyTrip, items: copyItems, tickets: copyTickets };
}

async function makeWholeLink() {
  const trip = activeTrip();
  if (!trip) return;
  const items = itemsOf(trip);
  if (!items.length) { toast("링크로 만들 일정이 없어요"); return; }
  const choices = await askShareChoices(items.length);
  if (!choices) return;
  const copy = shareCopy(trip, items, ticketsOf(trip), choices);
  const link = await model.webLink(copy.trip, copy.items, copy.tickets);
  if (!link) { toast("링크로 만들 일정이 없어요"); return; }
  showDialog("웹 링크로 공유", `
    <p class="meta">${escape(trip.title)} · 일정 ${link.itemCount}건 · ${link.dayCount}일 · 링크 ${link.length}자</p>
    ${link.tooLong ? `<p class="meta" style="color:var(--error)">링크가 8,000자보다 길어요. 일부 메신저에서는 링크가 잘릴 수 있어요.</p>` : ""}
    <textarea class="link-box" readonly rows="3">${escape(link.url)}</textarea>
    <div class="manage-actions">
      <button type="button" class="button--primary" data-action="copy" data-copy="${escape(link.url)}">링크 복사</button>
      ${navigator.share ? `<button type="button" class="button--outline" data-action="share-link" data-url="${escape(link.url)}">공유</button>` : ""}
      <button type="button" class="button--outline" data-action="route-open" data-url="${escape(link.url)}">미리 열기</button>
    </div>`);
}

function isMealOrFlight(item) {
  if (["MEAL", "COFFEE", "DRINK", "FOOD"].includes(item.cat)) return true;
  const title = String(item.title || "");
  return ["항공", "공항", "하네다", "나리타", "인천", "김포", "탑승", "출국", "귀국", "비행"].some(w => title.includes(w));
}
function mateMarkMealFlight() {
  const trip = activeTrip();
  let count = 0;
  const next = itemsOf(trip).map(item => {
    if (!item.together && isMealOrFlight(item) && !model.isPrivate(item)) {
      count++;
      return { ...item, together: true, togetherMates: [] };
    }
    return item;
  });
  setItems(trip, next);
  mateSelectedFor = "";
  renderMatesPanel(trip);
  toast(count > 0 ? "식사·카페·항공 " + count + "건을 '함께'로 표시했어요" : "새로 표시할 식사·항공 일정이 없어요");
}
function mateUnshareAll() {
  const trip = activeTrip();
  const count = itemsOf(trip).filter(i => i.together).length;
  setItems(trip, itemsOf(trip).map(item => ({ ...item, together: false, togetherMates: [] })));
  mateSelectedFor = "";
  renderMatesPanel(trip);
  toast(count > 0 ? "'함께' 표시 " + count + "건을 모두 해제했어요" : "'함께' 표시가 없어요");
}

async function makeMateShortLink() {
  const trip = activeTrip();
  const mate = ($("#mate-name")?.value || "").trim();
  if (!mate) { toast("이름을 입력해 주세요."); return; }
  if (!state.mates.includes(mate)) { state.mates.push(mate); save(); }
  const shared = model.shareableItems(itemsOf(trip), mate, mateSelected);
  if (!shared.length) { toast("보낼 일정이 없어요. 함께할 일정을 하나 이상 선택해 주세요."); return; }
  const choices = await askShareChoices(shared.length, { mateNames: true });
  if (!choices) return;
  const title = trip.title + " · " + mate + " 함께";
  const copy = shareCopy(trip, shared, ticketsOf(trip).filter(t => t.type === "flight"), choices);
  const doc = viewerDoc(copy.trip, copy.items, copy.tickets, title);
  try {
    const short = await uploadShared(title, doc);
    setShareLinkId(trip, mate, short.id);
    showDialog("짧은 링크", `
      <p class="meta">${escape(title)} · 일정 ${shared.length}건 · 링크 ${short.url.length}자</p>
      <textarea class="link-box" readonly rows="2">${escape(short.url)}</textarea>
      <div class="manage-actions">
        <button type="button" class="button--primary" data-action="copy" data-copy="${escape(short.url)}">링크 복사</button>
        ${navigator.share ? `<button type="button" class="button--outline" data-action="share-link" data-url="${escape(short.url)}">공유</button>` : ""}
      </div>`);
    loadMateReactions(mate);
  } catch (error) {
    toast(error.message || "짧은 링크를 만들지 못했어요");
  }
}

function itemLabelFor(itemId) {
  const trip = activeTrip();
  const item = trip ? itemsOf(trip).find(i => i.id === itemId) : null;
  return item ? [item.day + "일차", item.time, item.title].filter(Boolean).join(" ") : itemId;
}
async function loadMateReactions(mate, announce) {
  const trip = activeTrip();
  const shareId = shareLinkId(trip, mate);
  if (!shareId) { if (announce) toast("먼저 '짧은 링크 만들기'로 짧은 링크를 만들어 주세요"); return; }
  mateReactionsCache[mate] = { loading: true, list: null, error: false };
  renderMatesPanel(trip);
  try {
    const list = await fetchReactions(shareId);
    mateReactionsCache[mate] = { loading: false, list, error: false };
  } catch (error) {
    mateReactionsCache[mate] = { loading: false, list: null, error: true };
  }
  if (activeTrip()?.id === trip.id && currentMate === mate) renderMatesPanel(trip);
}
function reactionsHtml(mate) {
  const trip = activeTrip();
  const shareId = shareLinkId(trip, mate);
  const cache = mateReactionsCache[mate] || { loading: false, list: null, error: false };
  let line;
  if (shareId == null) line = "링크 없음";
  else if (cache.loading) line = "불러오는 중…";
  else if (cache.error) line = "연결 실패";
  else if (!cache.list || !cache.list.length) line = "반응 없음";
  else line = cache.list.slice(0, 4).map(r =>
    (r.liked ? "👍 " : "📝 ") + escape(r.author) + " · " + escape(itemLabelFor(r.itemId)) +
    (r.memo ? " — \"" + escape(r.memo) + "\"" : "")).join("<br>");
  return `<div class="mate-reactions">
    <div class="mate-reactions-head">
      <span class="kicker accent">일행 반응</span>
      ${cache.list && cache.list.length ? `<span class="num-caption">${cache.list.length}개</span>` : ""}
      <button type="button" class="text-button" data-action="mate-reactions" data-mate="${escape(mate)}">${cache.loading ? "불러오는 중…" : "새로 고침"}</button>
    </div>
    <p class="mate-reaction-line">${line}</p>
  </div>`;
}

// ---- 백업 (data/TripBackup.kt) --------------------------------------------

function buildBackup(trip) {
  const items = itemsOf(trip);
  const tickets = ticketsOf(trip);
  const wishlist = wishOf(trip);
  const duty = dutyOf(trip);
  const doneIds = Array.from(doneSet(trip));
  const chkMap = checklistMap(trip);
  const checked = doneIds.concat(Object.keys(chkMap).filter(k => chkMap[k]));
  const rate = typeof xoRate === "function" ? xoRate(trip.id, trip.krwPerUnit > 0 ? trip.krwPerUnit : 0) : (trip.krwPerUnit || 0);
  const usdKrw = typeof xoUsdKrw === "function" ? xoUsdKrw(trip.id) : 1380;
  return {
    schema: "xo-trip-backup/1",
    app: "XO Trip",
    appVersion: "1.5.2",
    exportedAt: new Date().toISOString(),
    trip: { id: trip.id, title: trip.title, place: trip.place, dateRange: trip.dateRange, startDate: trip.startDate, endDate: trip.endDate },
    rate: { unit: trip.currencyUnit, krwPerUnit: round2(rate) },
    schedule: { days: trip.days.length, itemCount: items.length, items: items.map(i => model.itemJson(i, true)) },
    tickets: tickets.map(t => ({ id: t.id, type: t.type, title: t.title, subtitle: t.subtitle, code: t.code, note: t.note, url: t.url, phone: t.phone })),
    shopping: {
      wishlist: wishlist.map(w => ({ id: w.id, name: w.name, nameLocal: w.nameLocal || "", note: w.note || "", yen: w.yen, shop: w.shop, purchased: w.purchased, paidYen: w.paidYen })),
      duty: duty.map(d => ({ id: d.id, name: d.name, yen: d.yen, refunded: d.refunded, cabin: d.cabin, payment: d.payment, date: d.date, currency: d.currency })),
      usdKrw: round2(usdKrw),
    },
    progress: { checkedCount: checked.length, checked },
  };
}
function backupSummary(parsed) {
  return ["일정 " + parsed.items.length, "티켓·예약 " + parsed.tickets.length, "살 것 " + parsed.wishlist.length, "지출 내역 " + parsed.duty.length, "체크 " + parsed.checked.length].join(" · ");
}
function parseBackup(raw) {
  let root;
  try { root = JSON.parse(raw); } catch { throw new Error("백업 파일을 읽을 수 없어요."); }
  if (!root || typeof root !== "object") throw new Error("백업 파일을 읽을 수 없어요.");
  if (!String(root.schema || "").startsWith("xo-trip-backup/")) throw new Error("XO Trip 백업 파일이 아닙니다.");
  const tripObj = root.trip || {};
  const schedule = root.schedule || {};
  const itemsRaw = Array.isArray(schedule.items) ? schedule.items : root.items;
  if (!Array.isArray(itemsRaw) || !itemsRaw.length) throw new Error("백업에 일정이 없습니다.");
  const shopping = root.shopping || {};
  const rateObj = root.rate || {};
  const rate = (typeof rateObj.krwPerUnit === "number" && rateObj.krwPerUnit > 0) ? rateObj.krwPerUnit : null;
  const usdKrw = (typeof shopping.usdKrw === "number" && shopping.usdKrw > 0) ? shopping.usdKrw : null;
  return {
    tripId: String(tripObj.id || ""),
    tripTitle: String(tripObj.title || ""),
    exportedAt: String(root.exportedAt || ""),
    items: itemsRaw.map(i => model.parseItem(i)),
    tickets: (Array.isArray(root.tickets) ? root.tickets : []).map(t => ({
      id: String(t.id || ""), type: String(t.type || "other"), title: String(t.title || ""),
      subtitle: String(t.subtitle || ""), code: String(t.code || ""), note: String(t.note || ""),
      url: String(t.url || ""), phone: String(t.phone || ""),
    })).filter(t => t.title),
    wishlist: (Array.isArray(shopping.wishlist) ? shopping.wishlist : []).map(w => model.normalizeWish(w)),
    duty: (Array.isArray(shopping.duty) ? shopping.duty : []).map(d => model.normalizeDuty(d)),
    usdKrw,
    rate,
    checked: Array.isArray(root.progress && root.progress.checked) ? root.progress.checked : [],
  };
}
function applyBackup(parsed) {
  const trip = activeTrip();
  if (!trip) return;
  const tripId = trip.id;
  const checked = Array.isArray(parsed.checked) ? parsed.checked : [];
  const doneIds = checked.filter(k => !k.startsWith("chk:") && !k.startsWith("pack:"));
  const chkMap = {};
  checked.forEach(k => { if (k.startsWith("chk:") || k.startsWith("pack:")) chkMap[k] = true; });
  state.items[tripId] = parsed.items;
  state.tickets[tripId] = parsed.tickets;
  state.wishlist[tripId] = parsed.wishlist;
  state.duty[tripId] = parsed.duty;
  state.done[tripId] = doneIds;
  state.checklist[tripId] = chkMap;
  if (parsed.rate && typeof xoSetRate === "function") xoSetRate(tripId, parsed.rate);
  if (parsed.usdKrw && typeof xoSetUsdKrw === "function") xoSetUsdKrw(tripId, parsed.usdKrw);
  save();
  render();
  renderManagerSheet();
  toast("복원했어요 · 일정 " + parsed.items.length + "건");
}
function saveBackupFile() {
  const trip = activeTrip();
  if (!trip) return;
  download("xo-trip-" + fileSafe(trip.title) + "-backup.json", JSON.stringify(buildBackup(trip), null, 2));
}
function confirmRestoreBackup(parsed) {
  pendingRestore = parsed;
  const trip = activeTrip();
  const other = parsed.tripId && parsed.tripId !== trip.id;
  showDialog("백업을 불러올까요?", `
    <p class="dialog-trip-title">${escape(parsed.tripTitle || "XO Trip 백업")}</p>
    <p class="meta">${escape(backupSummary(parsed))}</p>
    ${parsed.exportedAt ? `<p class="meta">${escape(parsed.exportedAt.replace("T", " ").slice(0, 16))} 저장</p>` : ""}
    ${other ? `<p class="meta" style="color:var(--error)">다른 여행의 백업입니다. 지금 열린 '${escape(trip.title)}'에 덮어씁니다.</p>` : ""}
    <p class="meta">이 여행의 일정, 티켓·예약, 살 것, 지출 내역, 환율, 체크 상태가 모두 바뀌어요. 복원한 뒤에는 되돌릴 수 없어요.</p>
    <div class="manage-actions">
      <button type="button" class="button--primary" data-action="backup-restore-confirm">복원</button>
      <button type="button" class="text-button" data-action="dialog-close">취소</button>
    </div>`);
}

// ---- 들어오는 공유 링크 (#d= · ?id=) --------------------------------------

function base64UrlToBytes(b64) {
  const b64str = String(b64 || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64str.length % 4 ? "=".repeat(4 - (b64str.length % 4)) : "";
  const bin = atob(b64str + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function decodeShareLink(payloadStr) {
  const kind = payloadStr[0];
  const b64 = payloadStr.slice(1);
  const bytes = base64UrlToBytes(b64);
  let data;
  if (kind === "z") data = await inflateRaw(bytes);
  else if (kind === "p") data = bytes;
  else throw new Error("링크 형식이 아닙니다");
  const text = new TextDecoder().decode(data);
  return JSON.parse(text);
}
function offerIncomingTrip(obj) {
  let trip;
  try { trip = model.parseTrip(obj); } catch { toast("공유 일정을 읽지 못했어요"); return; }
  if (!trip.items.length) { toast("이 여행에 저장된 일정이 없어요"); return; }
  pendingImportRaw = obj;
  showDialog("이 여행 추가", `
    <p class="dialog-trip-title">${escape(trip.title)}</p>
    <p class="meta">${escape([trip.place, trip.dateRange, "일정 " + trip.items.length + "건"].filter(Boolean).join(" · "))}</p>
    <p class="meta">이 여행을 이 기기의 새 여행으로 추가합니다.</p>
    <div class="manage-actions">
      <button type="button" class="button--primary" data-action="import-addnew">이 여행 추가</button>
      <button type="button" class="text-button" data-action="dialog-close">취소</button>
    </div>`);
}
async function handleIncomingLink() {
  try {
    const query = new URLSearchParams(location.search);
    const shareId = query.get("id");
    if (shareId) {
      const payload = await fetchSharedPayload(shareId);
      offerIncomingTrip(payload);
      return;
    }
    const hash = location.hash;
    if (hash.startsWith("#d=")) {
      const payload = await decodeShareLink(hash.slice(3));
      offerIncomingTrip(payload);
    }
  } catch (error) {
    toast(error.message || "공유 링크를 읽지 못했어요");
  }
}

// ---- AI 패널 동작 --------------------------------------------------------

function currentAiTarget() {
  try {
    const saved = localStorage.getItem(AI_TARGET_KEY);
    return AI_TARGETS.find(t => t.key === saved) || AI_TARGETS[0];
  } catch { return AI_TARGETS[0]; }
}
function setAiTarget(key) {
  try { localStorage.setItem(AI_TARGET_KEY, key); } catch {}
}

function currentJsonText() {
  const trip = activeTrip();
  return JSON.stringify(model.exportTrip(trip, withMemoGoods(trip, itemsOf(trip)), ticketsOf(trip)), null, 2);
}

function sendToAi(text, what) {
  if (!copyToClipboard(text)) { toast("복사하지 못했어요"); return; }
  const target = currentAiTarget();
  if (target.url) {
    openExternal(aiChatUrl(target, text));
    toast(`${what} 복사했어요 · ${target.label}에 붙여넣으세요`);
  } else {
    toast(`${what} 복사했어요 · 쓰는 AI 채팅에 붙여넣으세요`);
  }
}

function saveUndo(trip, snapshot) {
  try {
    localStorage.setItem(UNDO_KEY, JSON.stringify({ tripId: trip.id, snapshot }));
  } catch {}
}
function undoAvailable() {
  try {
    const u = JSON.parse(localStorage.getItem(UNDO_KEY) || "null");
    return !!(u && u.tripId && state.trips[u.tripId] && u.snapshot);
  } catch { return false; }
}
function restoreUndo() {
  try {
    const u = JSON.parse(localStorage.getItem(UNDO_KEY) || "null");
    if (!u || !state.trips[u.tripId] || !u.snapshot) { toast("되돌릴 일정이 없어요"); return; }
    if (!saveTripObject(u.tripId, u.snapshot, { clearAll: false })) return;
    localStorage.removeItem(UNDO_KEY);
    render();
    renderManagerSheet();
    toast(`덮어쓰기 전 일정 ${model.parseTrip(u.snapshot).items.length}건으로 되돌렸어요`);
  } catch { toast("되돌릴 일정이 없어요"); }
}

function isAiPrompt(raw) {
  return raw.trim().startsWith("너는 여행 일정 편집자다") || raw.includes("[출력 규칙]");
}

function isAiEdit(raw, trip) {
  const current = activeTrip();
  return !!(current && (trip.id === current.id || raw.includes("xo-trip-roundtrip/1")));
}

function applyAiEdit(data, trip) {
  const current = activeTrip();
  const snapshot = model.exportTrip(current, itemsOf(current), ticketsOf(current));
  const copy = { ...data, id: current.id, title: current.title };
  if (!saveTripObject(current.id, copy, { clearAll: false, quiet: true })) return false;
  saveUndo(current, snapshot);
  render();
  renderManagerSheet();
  toast(`일정 ${trip.items.length}건으로 바꿨어요. 바로 아래에서 되돌릴 수 있어요.`);
  return true;
}

async function makeMateLink() {
  const trip = activeTrip();
  const mate = $("#mate-name")?.value.trim() || "";
  if (!mate) { toast("이름을 입력해 주세요."); return; }
  if (!state.mates.includes(mate)) { state.mates.push(mate); save(); }
  const shared = model.shareableItems(itemsOf(trip), mate, mateSelected);
  if (!shared.length) { toast("보낼 일정이 없어요. 함께할 일정을 하나 이상 선택해 주세요."); return; }
  const choices = await askShareChoices(shared.length, { mateNames: true });
  if (!choices) return;
  const copy = shareCopy(trip, shared, ticketsOf(trip), choices);
  const ids = new Set(copy.items.map(item => item.id));
  const result = await model.mateLink(copy.trip, copy.items, copy.tickets, mate, ids);
  if (!result) { toast("보낼 일정이 없어요. 함께할 일정을 하나 이상 선택해 주세요."); return; }
  if (result.tooLong) toast("링크가 8,000자보다 길어요. 일정 파일 내보내기를 사용하세요.");
  currentMate = mate;
  showDialog("일정 보기 링크", `<p class="meta">${escape(result.title)} · 일정 ${result.itemCount}건 · ${result.dayCount}일차</p>
    <textarea class="link-box" readonly rows="3">${escape(result.url)}</textarea>
    <div class="manage-actions">
      <button type="button" class="button--primary" data-action="copy" data-copy="${escape(result.url)}">링크 복사</button>
      ${navigator.share ? `<button type="button" class="button--outline" data-action="share-link" data-url="${escape(result.url)}">공유</button>` : ""}</div>`);
}
async function exportMateJson() {
  const trip = activeTrip();
  const mate = $("#mate-name")?.value.trim() || "";
  if (!mate) { toast("이름을 입력해 주세요."); return; }
  if (!state.mates.includes(mate)) { state.mates.push(mate); save(); }
  const shared = model.shareableItems(itemsOf(trip), mate, mateSelected);
  if (!shared.length) { toast("보낼 일정이 없어요. 함께할 일정을 하나 이상 선택해 주세요."); return; }
  const choices = await askShareChoices(shared.length, { mateNames: true });
  if (!choices) return;
  const copy = shareCopy(trip, shared, ticketsOf(trip), choices);
  const ids = new Set(copy.items.map(item => item.id));
  const json = model.mateJson(copy.trip, copy.items, copy.tickets, mate, ids);
  if (!json) { toast("보낼 일정이 없어요. 함께할 일정을 하나 이상 선택해 주세요."); return; }
  if (!choices.mateNames) delete json.sharedWith;
  download(`xo-trip-mate-${fileSafe(mate)}.json`, JSON.stringify(json, null, 2));
}

// ---- 폼 제출 -------------------------------------------------------------

function handleSubmit(kind, form) {
  const trip = activeTrip();
  if (kind === "item-status") {
    const v = new FormData(form);
    const status = String(v.get("status") || "").trim();
    if (!status) return;
    applyItemStatus(form.dataset.id, status, String(v.get("tone") || "none"));
    return;
  }
  if (kind === "item-status-reserve") {
    const note = String(new FormData(form).get("note") || "").trim();
    applyItemStatus(form.dataset.id, form.dataset.status || "", form.dataset.tone || "none", note);
    return;
  }
  if (kind === "trip") {
    const v = new FormData(form);
    const place = v.get("place").trim();
    const startDate = String(v.get("startDate") || "");
    const endDate = String(v.get("endDate") || "");
    // 도착일이 출발일보다 앞서면 만들지 않고, 창을 열어 둔 채 날짜 아래에 빨간 안내를 띄운다.
    if (endDate && startDate && endDate < startDate) {
      const err = form.querySelector("[data-trip-error]");
      if (err) err.hidden = false;
      form.querySelector("[name=endDate]")?.focus();
      return;
    }
    const auto = destinationOf(place) || {};
    const created = model.newTrip({
      title: v.get("title").trim(), place,
      startDate, endDate,
      currency: v.get("currency").trim() || auto.currency || "",
      timezone: v.get("timezone").trim() || auto.timezone || "",
      languageCode: (v.get("languageCode") || "").trim() || auto.languageCode || "",
    });
    // 인원은 1~20명으로 맞추고, 누구와는 고르지 않으면 빈 값으로 둔다.
    const rawSize = Number(v.get("partySize"));
    const size = Number.isFinite(rawSize) && rawSize > 0 ? Math.min(20, Math.max(1, Math.round(rawSize))) : 2;
    created.party = { size, with: String(v.get("partyWith") || "").trim() };
    if (!saveTripObject(created.id, created)) return;
    closeSheet({ skipHistoryBack: true });
    closeDialog();
    navigate("schedule");
    toast("여행을 만들었어요");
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
    toast(existing ? "저장했어요" : "일정을 추가했어요");
    return;
  }
  if (kind === "wish") {
    const v = new FormData(form);
    const name = v.get("name").trim();
    if (!name) return;
    const id = form.dataset.id;
    const list = wishOf(trip);
    const existing = list.find(w => w.id === id);
    const w = { id: existing ? existing.id : ("wish_" + Date.now()), name, nameLocal: String(v.get("nameLocal") || "").trim(), note: String(v.get("note") || "").trim(), yen: Number(v.get("yen")) || 0, shop: v.get("shop").trim(), purchased: existing?.purchased || false, paidYen: existing?.paidYen || 0 };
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
    case "new-trip-ai": aiWizard.open(); break;
    case "received-trip": aiWizard.received(); break;
    case "sheet-close": closeSheet(); break;
    case "dialog-close": closeDialog(); break;
    case "share-confirm": sharePreviewSettle?.(); break;
    case "open-trip": selectTrip(btn.dataset.id); break;
    case "pick-trip": closeSheet({ skipHistoryBack: true }); selectTrip(btn.dataset.id); break;
    case "delete-trip": deleteTrip(btn.dataset.id); break;
    case "delete-trip-confirm": deleteTripConfirmed(btn.dataset.id); break;
    case "manager-toggle": {
      const panel = btn.dataset.panel;
      managerPanel = managerPanel === panel ? "" : panel;
      renderManagerSheet();
      break;
    }
    case "ai-target": setAiTarget(btn.dataset.key); renderManagerSheet(); break;
    case "ai-send-current": sendToAi(currentJsonText(), `일정 ${trip ? itemsOf(trip).length : 0}건을`); break;
    case "ai-apply-clipboard": aiWizard.paste(); break;
    case "ai-ask": XO_AI_ASK.open(Number(btn.dataset.day) || null); break;
    case "ai-undo": restoreUndo(); break;
    case "import-overwrite": importChoice("overwrite"); break;
    case "import-addnew": importChoice("addnew"); break;
    case "pass-tab": passSection = btn.dataset.tab; render(); break;
    case "new-trip": openNewTrip(); break;
    case "export-trip": exportTrip(); break;
    case "day": day = Number(btn.dataset.day); render(); break;
    case "edit-toggle": editing = !editing; render(); break;
    case "new-item": openItemEditor(null); break;
    case "recalc": if (trip) { setItems(trip, model.recalculate(itemsOf(trip), day)); render(); } break;
    case "route-open": openExternal(btn.dataset.url); break;
    case "kml-download": {
      if (!trip) break;
      const rawDay = String(btn.dataset.day || "").trim();
      const dayArg = rawDay === "" ? null : Number(rawDay);
      if (dayArg != null && !Number.isFinite(dayArg)) break;
      const kml = model.buildTripKml(trip, itemsOf(trip), itemPointOf(trip), dayArg);
      if (!kml.placed) { toast("좌표를 찾은 장소가 아직 없어요. 일정 제목을 장소 이름으로 쓰거나 지도 검색어를 넣어 주세요."); break; }
      const suffix = dayArg == null ? "all" : "day" + dayArg;
      download(`${fileSafe(trip.id) || "trip"}-${suffix}.kml`, kml.text, "application/vnd.google-earth.kml+xml");
      toast(`${kml.placed}곳 동선 KML을 내려받았어요${kml.skipped ? ` · 좌표를 못 찾아 ${kml.skipped}곳 빠짐` : ""} · 구글 내 지도(PC)에서 가져오기 하면 지도 한 장에 다 보여요`);
      break;
    }
    case "next-open": { const it = trip ? itemsOf(trip).find(i => i.id === btn.dataset.id) : null; if (it) { day = it.day; openItemDetail(it); } break; }
    case "item-detail": { const it = trip ? itemsOf(trip).find(i => i.id === btn.dataset.id) : null; if (it) openItemDetail(it); break; }
    case "item-edit": { const it = trip ? itemsOf(trip).find(i => i.id === btn.dataset.id) : null; if (it) openItemEditor(it); break; }
    case "item-delete": deleteItem(btn.dataset.id); break;
    case "item-up": moveItem(btn.dataset.id, -1); break;
    case "item-down": moveItem(btn.dataset.id, 1); break;
    case "done": toggleDone(btn.dataset.id); break;
    case "item-status": openStatusMenu(btn.dataset.id); break;
    case "item-status-set": {
      const status = btn.dataset.value || "";
      if (status === "예약 완료" || status === "확정") openStatusReservation(btn.dataset.id, status, btn.dataset.tone);
      else applyItemStatus(btn.dataset.id, status, btn.dataset.tone);
      break;
    }
    case "item-status-custom": openStatusCustom(btn.dataset.id); break;
    case "item-status-menu": openStatusMenu(btn.dataset.id); break;
    case "checklist": toggleChecklist(btn.dataset.key); break;
    case "spot-filter": spotFilter = Number(btn.dataset.index); render(); break;
    case "shop-tab": shopTab = btn.dataset.tab; render(); break;
    case "detail-open-shop": {
      shopTab = "wish";
      shopFilter = btn.dataset.store || "";
      if (trip) shopFilterTripId = trip.id;
      closeSheet({ skipHistoryBack: true });
      navigate("shopping");
      break;
    }
    case "wish-new": openWishEditor(null); break;
    case "wish-edit": { const w = trip ? wishOf(trip).find(x => x.id === btn.dataset.id) : null; if (w) openWishEditor(w); break; }
    case "wish-buy": { const w = trip ? wishOf(trip).find(x => x.id === btn.dataset.id) : null; if (w) openPurchase(w); break; }
    case "wish-delete": deleteWish(btn.dataset.id); break;
    case "wish-row-delete": {
      const w = trip ? wishOf(trip).find(x => x.id === btn.dataset.id) : null;
      if (!w) break;
      if (!window.confirm(`'${w.name || "이름 없음"}' 지울까요?\n살 것 목록에서 지워요. 일정에서 다시 들어오지 않아요.`)) break;
      state.wishlist[trip.id] = arr(state.wishlist[trip.id]).filter(x => x.id !== w.id);
      save(); render(); toast("지웠어요");
      break;
    }
    case "wish-store": { const input = $("[name=shop]"); if (input) { input.value = btn.dataset.store; input.focus(); } break; }
    case "wish-local-ai": if (trip) startWishLocalFill(trip); break;
    case "wish-local-fill": applyWishLocalAnswer(); break;
    case "rate-set": if (typeof xoRateSet === "function") xoRateSet(Number(btn.dataset.value)); break;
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
    case "phrase-speak": speakCard(btn.dataset.index); break;
    case "speak": speakNow(); break;
    case "bigcard-close": closeBigCard(); break;
    case "mate-pick": currentMate = btn.dataset.mate; renderMatesPanel(trip); break;
    case "mate-link": makeMateLink(); break;
    case "mate-json": exportMateJson(); break;
    case "mate-short-link": makeMateShortLink(); break;
    case "mate-meal-flight": mateMarkMealFlight(); break;
    case "mate-unshare-all": mateUnshareAll(); break;
    case "mate-reactions": loadMateReactions(btn.dataset.mate, true); break;
    case "web-link": makeWholeLink(); break;
    case "backup-save": saveBackupFile(); break;
    case "backup-restore-confirm": {
      const parsed = pendingRestore;
      pendingRestore = null;
      closeDialog();
      if (parsed) applyBackup(parsed);
      break;
    }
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
      if (file.size > 4 * 1024 * 1024) throw new Error("4MB 이하 일정 파일을 선택해 주세요.");
      const raw = JSON.parse(await file.text());
      importTripObject(raw);
    } catch (error) {
      toast(error instanceof SyntaxError ? "일정 파일을 읽을 수 없어요." : error.message);
    } finally {
      control.value = "";
    }
  }
  if (control.matches("[data-mate-item]")) {
    const id = control.dataset.mateItem;
    if (control.checked) mateSelected.add(id); else mateSelected.delete(id);
  }
  if (control.matches("[data-backup-import]") && control.files[0]) {
    const file = control.files[0];
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error("8MB 이하 백업 파일을 선택해 주세요.");
      const parsed = parseBackup(await file.text());
      confirmRestoreBackup(parsed);
    } catch (error) {
      toast(error instanceof SyntaxError ? "백업 파일을 읽을 수 없어요." : error.message);
    } finally {
      control.value = "";
    }
  }
});

document.addEventListener("input", event => {
  const control = event.target;
  const inputAction = control.dataset.inputAction;
  if (inputAction === "rate-calc" && typeof xoRateCalc === "function") xoRateCalc();
  if (inputAction === "rate-save" && typeof xoRateSave === "function") xoRateSave();
  if (inputAction === "purchase-preview" && typeof xoPurchasePreview === "function") xoPurchasePreview(control);
  if (control.matches("[data-help-query]")) {
    helpQuery = control.value;
    const list = $(".help-list");
    if (list) list.innerHTML = helpTopicsHtml(globalThis.XO_HELP || []);
  }
  if (control.matches("#mate-name")) {
    const mate = control.value.trim();
    const trip = activeTrip();
    const picker = $("#mate-picker");
    currentMate = mate;
    if (picker && trip) {
      if (mateSelectedFor !== mate) {
        const pickable = model.pickableItems(itemsOf(trip), mate);
        mateSelected = new Set(pickable
          .filter(i => i.together && (!i.togetherMates || !i.togetherMates.length || i.togetherMates.includes(mate)))
          .map(i => i.id));
        mateSelectedFor = mate;
      }
      picker.innerHTML = mate ? matePickerHtml(trip, mate) : `<p class="meta">일행 이름을 입력하거나 고르면 함께할 일정을 선택할 수 있어요.</p>`;
    }
  }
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
$("#sheet").addEventListener("click", event => {
  if (event.target === $("#sheet")) closeSheet();
});
$("#sheet").addEventListener("close", () => {
  currentMate = ""; mateSelected = new Set(); mateSelectedFor = "";
  managerPanel = "";
});
// Esc 로 닫을 때도 뒤로 가기 칸을 함께 정리한다.
$("#sheet").addEventListener("cancel", event => {
  event.preventDefault();
  closeSheet();
});
// 시트가 열린 채로 뒤로 가기를 누르면 화면(경로)은 그대로 두고 시트만 닫는다.
window.addEventListener("popstate", () => {
  if ($("#sheet").open) closeSheet({ fromHistory: true });
});
window.addEventListener("hashchange", () => {
  closeSheet();
  render();
  window.scrollTo(0, 0);
});

// 다른 탭·창(설치한 앱 포함)이 같은 저장소를 바꾸면 이 탭 상태를 다시 읽는다.
window.addEventListener("storage", event => {
  if (event.key !== STORAGE_KEY) return;
  state = normalizeState(readState());
  closeSheet({ fromHistory: true, skipHistoryBack: true });
  render();
});

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        try {
          if (localStorage.getItem("xo-offline-ready")) return;
          localStorage.setItem("xo-offline-ready", "1");
        } catch { return; }
        toast("오프라인에서도 열 수 있게 준비됐어요");
      })
      .catch(() => {});
  });
}

render();
handleIncomingLink();
