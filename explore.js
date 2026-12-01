"use strict";

// ---- 탐색 (ExploreScreen.kt minus sample packs) --------------------------

const SAMPLE_TRIP_ID = "sample-tokyo-3n4d";

function isSampleTrip(trip) {
  return !!trip && trip.id === SAMPLE_TRIP_ID;
}

// 예시 여행 파일(samples/tokyo-sample.js)을 앱에 넣을 수 있는 모양으로 꺼낸다.
function sampleTripData() {
  const raw = globalThis.XO_SAMPLE_TRIP;
  if (!raw) return null;
  try {
    const data = JSON.parse(JSON.stringify(raw));
    data.id = SAMPLE_TRIP_ID;
    const title = String(data.title || "도쿄 3박4일").trim();
    data.title = title.startsWith("예시 · ") ? title : "예시 · " + title;
    return data;
  } catch (error) {
    return null;
  }
}

// 이미 넣었으면 그 여행을 열고, 아니면 넣은 뒤 연다.
function openSampleTrip() {
  const existing = trips().find(t => t.id === SAMPLE_TRIP_ID);
  if (existing) {
    state.activeTripId = existing.id;
    resetView();
    save();
    navigate("schedule");
    return;
  }
  const data = sampleTripData();
  if (!data) {
    toast("예시 여행을 불러오지 못했어요. 새로고침한 뒤 다시 눌러 주세요.");
    return;
  }
  try { model.parseTrip(data); } catch (error) {
    toast("예시 여행을 불러오지 못했어요.");
    return;
  }
  if (!saveTripObject(SAMPLE_TRIP_ID, data)) {
    toast("예시 여행을 저장하지 못했어요.");
    return;
  }
  resetView();
  save();
  navigate("schedule");
}

function sampleButtonHtml() {
  return `<button type="button" class="sample-button" data-action="sample-trip">${icon("map")}<span>예시 여행 둘러보기</span>${icon("chevron_right")}</button>`;
}

function explorePage(trip) {
  const list = trips();
  const parts = [];
  parts.push(exploreHero());
  parts.push(sampleButtonHtml());
  parts.push(sectionHeader("내 여행", list.length ? list.length + "개" : ""));
  if (list.length) {
    parts.push(list.map(t => exploreTripRow(t, t.id === (trip && trip.id))).join(""));
  } else {
    parts.push('<div class="empty-line">아직 만든 여행이 없어요.</div>');
    parts.push(sampleButtonHtml());
  }
  return parts.join("");
}

function exploreHero() {
  return `<section class="explore-cover" aria-label="새 여행 만들기">
    <svg class="explore-skyline" viewBox="0 0 320 120" preserveAspectRatio="none" aria-hidden="true">
      <g fill="#F6F1E7" opacity="0.10">
        <rect x="0" y="72" width="26" height="48"/><rect x="30" y="58" width="22" height="62"/>
        <rect x="56" y="80" width="18" height="40"/><rect x="78" y="64" width="28" height="56"/>
        <rect x="110" y="52" width="20" height="68"/><rect x="134" y="76" width="24" height="44"/>
        <rect x="162" y="62" width="20" height="58"/><rect x="186" y="74" width="26" height="46"/>
      </g>
      <g stroke="#E39A88" stroke-width="1.5" fill="none" opacity="0.9">
        <circle cx="233" cy="64" r="26" fill="#E39A88" opacity="0.13" stroke="none"/>
        <path d="M227 118 L233 26 L239 118"/>
        <path d="M230 118 L233 26 L236 118"/>
        <path d="M225 66 L241 66"/>
        <path d="M227 86 L239 86"/>
      </g>
    </svg>
    <div class="explore-cover-body">
      <h2 class="explore-title">어디로 떠날까요</h2>
      <p>여행 스타일을 고르면 AI가 날짜별 일정을 짜 줘요.</p>
      <div class="explore-entries">
        <button type="button" class="explore-entry filled" data-action="new-trip-ai">${icon("auto_awesome")}<span>AI로 여행 만들기</span>${icon("chevron_right")}</button>
        <button type="button" class="explore-entry" data-action="new-trip">${icon("edit")}<span>직접 만들기</span>${icon("chevron_right")}</button>
        <button type="button" class="explore-entry" data-action="received-trip">${icon("folder_open")}<span>받은 일정 열기</span>${icon("chevron_right")}</button>
      </div>
    </div>
  </section>`;
}

function exploreTripRow(trip, current) {
  return `<button type="button" class="trip-row explore ${current ? "current" : ""}" data-action="open-trip" data-id="${escape(trip.id)}">
    <span class="trip-avatar">${escape(tripInitial(trip))}</span>
    <span class="trip-meta"><strong>${escape(trip.title)}</strong><small>${escape(exploreTripMeta(trip))}</small></span>
    ${isSampleTrip(trip) ? `<span class="pill sample">예시</span>` : ""}
    ${current ? `<span class="pill positive">보는 중</span>` : ""}
    ${icon("chevron_right", "trip-row-tail")}
  </button>`;
}

function exploreTripMeta(trip) {
  return [model.shortDateRange(trip), model.ddayLabel(trip), itemsOf(trip).length + "건"].filter(Boolean).join("  ·  ");
}
