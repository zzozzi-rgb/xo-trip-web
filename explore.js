"use strict";

// ---- 탐색 (ExploreScreen.kt minus sample packs) --------------------------

function explorePage(trip) {
  const list = trips();
  const parts = [];
  parts.push(exploreHero());
  parts.push(sectionHeader("내 여행", list.length ? list.length + "개" : ""));
  if (list.length) {
    parts.push(list.map(t => exploreTripRow(t, t.id === (trip && trip.id))).join(""));
  } else {
    parts.push('<div class="empty-line">아직 만든 여행이 없습니다.</div>');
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
        <button type="button" class="explore-entry filled" data-action="new-trip-ai">${icon("auto_awesome")}<span>AI에게 맡기기</span>${icon("chevron_right")}</button>
        <button type="button" class="explore-entry" data-action="new-trip">${icon("edit")}<span>직접 만들기</span>${icon("chevron_right")}</button>
        <button type="button" class="explore-entry" data-action="received-trip">${icon("folder_open")}<span>받은 일정 열기</span>${icon("chevron_right")}</button>
      </div>
    </div>
  </section>`;
}

function exploreTripRow(trip, current) {
  return `<button type="button" class="trip-row explore ${current ? "current" : ""}" data-action="open-trip" data-id="${escape(trip.id)}">
    <span class="trip-avatar">${escape(trip.title.slice(0, 1))}</span>
    <span class="trip-meta"><strong>${escape(trip.title)}</strong><small>${escape(exploreTripMeta(trip))}</small></span>
    ${current ? `<span class="pill positive">보는 중</span>` : ""}
    ${icon("chevron_right", "trip-row-tail")}
  </button>`;
}

function exploreTripMeta(trip) {
  return [model.shortDateRange(trip), model.ddayLabel(trip), itemsOf(trip).length + "건"].filter(Boolean).join("  ·  ");
}
