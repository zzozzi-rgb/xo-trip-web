"use strict";

// XO Trip 1.8 "함께 편집" UI — app.js 뒤에 로드된다.
// app.js의 전역(state, save, render, activeTrip, itemsOf, ticketsOf, showDialog,
// closeDialog, escape, openManage, selectTrip, trips, $, day, editing, ...)을 그대로
// 쓰고, 함께 편집 전용 마크업·동작만 여기에 둔다. app.js에는 훅 4줄만 남긴다.
globalThis.XO_CLOUD_UI = (() => {

  // ---- 내부 상태 -----------------------------------------------------------
  let cloudStopped = false;
  let alert404Shown = false;
  let pendingJoinCode = "";
  let pendingRender = false;
  let lastSyncAt = 0;
  let syncTimer = null;

  // 소셜 로그인 제공자 — 구글은 준비되면 true 로 바꾸면 한 줄로 열린다.
  const SOCIAL_PROVIDERS = { kakao: true, google: true, "custom:naver": true };
  const PROVIDER_LABELS = { kakao: "카카오", google: "구글", "custom:naver": "네이버" };

  function dialogOpen() {
    const d = $("#dialog");
    const s = $("#sheet");
    return !!((d && d.open) || (s && s.open));
  }
  // 여행 관리의 '같이 가는 사람'을 펼친다. 여행이 없으면 대화상자로 연다.
  function showPeople() {
    if (typeof activeTrip === "function" && !activeTrip()) {
      showDialog((globalThis.XO_CLOUD && globalThis.XO_CLOUD.session()) ? "함께 편집" : "로그인 · 가입", sectionHtml(null));
      return;
    }
    managerPanel = "people";
    openManage();
    if (pendingJoinCode) $("#sheet-body [data-panel='people']")?.scrollIntoView({ block: "start" });
  }
  function inputFocused() {
    const el = document.activeElement;
    return !!(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT"));
  }
  function flushPendingRender() {
    if (pendingRender) { pendingRender = false; render(); }
  }

  // ---- 동기화 -------------------------------------------------------------
  function scheduleSync(delay) {
    if (!globalThis.XO_CLOUD) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { syncTimer = null; syncActive(); }, delay || 1500);
  }

  async function syncActive() {
    const cloud = globalThis.XO_CLOUD;
    if (!cloud || cloudStopped) return;
    const trip = activeTrip();
    if (!trip || !cloud.isShared(trip.id)) return;
    try {
      const result = await cloud.sync(trip.id, itemsOf(trip));
      lastSyncAt = Date.now();
      cloudStopped = false;
      alert404Shown = false;
      let changed = false;
      if (result.items) { state.items[trip.id] = result.items; changed = true; }
      if (result.tripRaw) { state.trips[trip.id] = result.tripRaw; changed = true; }
      if (changed) {
        save();
        if (dialogOpen() || inputFocused()) pendingRender = true;
        else render();
      }
    } catch (error) {
      const code = error && error.code;
      if (code === 401) {
        cloudStopped = true;
      } else if (code === 404) {
        if (!alert404Shown) {
          alert404Shown = true;
          window.alert(error.message || "이 여행에서 나갔거나 여행이 삭제됐어요");
        }
      }
    }
  }

  function syncAgoText() {
    if (!lastSyncAt) return "아직 반영하지 않았어요";
    const sec = Math.floor((Date.now() - lastSyncAt) / 1000);
    if (sec < 60) return "방금";
    return Math.floor(sec / 60) + "분 전";
  }

  // ---- 마크업 -------------------------------------------------------------
  // 각 회사 버튼 가이드의 로고 (카카오 말풍선 · 네이버 N · 구글 G).
  const BRAND_LOGOS = {
    kakao: '<svg viewBox="0 0 24 24" width="22" height="22"><path fill="#000" fill-opacity=".85" d="M12 3C6.48 3 2 6.58 2 11c0 2.82 1.86 5.3 4.66 6.72l-1.08 3.97c-.1.36.31.65.62.44l4.73-3.13c.36.03.71.05 1.07.05 5.52 0 10-3.58 10-8.05S17.52 3 12 3z"/></svg>',
    "custom:naver": '<svg viewBox="0 0 24 24" width="20" height="20"><path fill="#fff" d="M14.4 12.6 9.3 5.25H5v13.5h4.6v-7.35l5.1 7.35H19V5.25h-4.6z"/></svg>',
    google: '<svg viewBox="0 0 48 48" width="22" height="22"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  };
  function socialButtonsHtml() {
    return `<div class="social-login">
      <p class="meta">간편 로그인</p>
      <div class="social-buttons">${socialButtonHtml("kakao")}${socialButtonHtml("custom:naver")}${socialButtonHtml("google")}</div>
    </div>`;
  }
  // 첫 방문 때 한 번: 로그인은 선택, "나중에 할게요"로 넘어갈 수 있다.
  const WELCOME_KEY = "xo-welcome-login";
  function maybeShowWelcome() {
    const cloud = globalThis.XO_CLOUD;
    if (!cloud || cloud.session() || dialogOpen()) return;
    try { if (localStorage.getItem(WELCOME_KEY)) return; localStorage.setItem(WELCOME_KEY, "1"); } catch { return; }
    showDialog("함께 쓰는 여행 노트", `<section class="welcome-login">
      <p class="meta">로그인하면 일행과 일정을 함께 편집할 수 있어요.<br>혼자 일정을 보거나 일정 보기 링크를 만들 때는 로그인 없이 쓸 수 있어요.</p>
      ${socialButtonsHtml()}
      <button type="button" class="text-button welcome-email" data-action="cloud-account">이메일로 로그인 · 가입</button>
      <button type="button" class="text-button welcome-later" data-action="cloud-welcome-later">나중에 할게요</button>
    </section>`);
  }
  function socialButtonHtml(provider) {
    const label = PROVIDER_LABELS[provider] || provider;
    const enabled = !!SOCIAL_PROVIDERS[provider];
    const loginLabel = enabled ? `${label}로 로그인` : `${label}로 로그인 · 준비 중`;
    const logo = BRAND_LOGOS[provider] || "";
    const cls = provider === "custom:naver" ? "naver" : provider;
    return `<div class="social-provider">
      <button type="button" class="brand-login brand-login--${cls}" aria-label="${escape(loginLabel)}" data-action="cloud-social" data-provider="${escape(provider)}"${enabled ? "" : " disabled"}><span class="brand-logo" aria-hidden="true">${logo}</span></button>
      <span class="social-label" aria-hidden="true">${escape(label)}</span>
    </div>`;
  }

  function sectionHtml(trip) {
    const cloud = globalThis.XO_CLOUD;
    if (!cloud) return "";
    const heading = trip ? "" : "<h3>함께 편집</h3>";
    const s = cloud.session();
    if (!s) {
      return `<section class="manage-block">${heading}
        ${socialButtonsHtml()}

        <p class="meta social-divider">또는 이메일로 로그인</p>
        <form class="editor" data-form="cloud-login">
          <label>이메일<input name="email" type="email" autocomplete="username" required></label>
          <label>비밀번호<input name="password" type="password" autocomplete="current-password" required></label>
          <div class="editor-columns">
            <button class="button" type="submit" name="mode" value="signin">로그인</button>
            <button class="button" type="submit" name="mode" value="signup">가입하기</button>
          </div>
          <p class="meta">이메일 확인 없이 가입할 수 있어요. 비밀번호는 6자 이상 입력해 주세요.</p>
        </form></section>`;
    }
    const name = cloud.displayName();
    if (!name) {
      return `<section class="manage-block">${heading}
        <form class="editor" data-form="cloud-name">
          <label>이름<input name="name" maxlength="40" placeholder="일행에게 보일 이름" required></label>
          <button class="button">저장</button>
        </form></section>`;
    }
    const joinForm = `<form class="editor" data-form="cloud-join">
      <label>초대 코드<input name="code" maxlength="120" placeholder="예: abc23456 또는 링크" value="${escape(pendingJoinCode)}"></label>
      <button class="button">코드로 참여</button>
    </form>`;
    if (!trip || !cloud.isShared(trip.id)) {
      return `<section class="manage-block">${heading}
        <p class="meta">${escape(name)}님으로 로그인했어요 <button type="button" class="text-button" data-action="cloud-signout">로그아웃</button></p>
        ${trip ? `<div class="manage-actions"><button type="button" class="button" data-action="cloud-enable">함께 편집 켜기</button></div>` : ""}
        ${joinForm}</section>`;
    }
    setTimeout(() => loadCloudMembers(trip), 0);
    return `<section class="manage-block">
      ${pendingJoinCode ? joinForm : ""}
      <p class="meta">마지막 반영 · ${syncAgoText()}</p>
      <div class="cloud-members" data-cloud-members>불러오는 중…</div>
      <div class="manage-actions">
        <button type="button" class="button" data-action="cloud-sync">지금 새로 고침</button>
      </div>
      <div data-cloud-owner></div>
      <div data-cloud-invite></div></section>`;
  }

  function cloudOwnerHtml(iAmOwner) {
    if (iAmOwner) {
      return `<div class="manage-actions">
        <button type="button" class="button" data-action="cloud-invite">일행 초대</button>
        <button type="button" class="text-button danger" data-action="cloud-delete">함께 편집 끄고 서버에서 지우기</button>
      </div>`;
    }
    return `<div class="manage-actions">
      <button type="button" class="text-button danger" data-action="cloud-leave">이 여행에서 나가기</button>
    </div>`;
  }

  function memberRow(m, me, iAmOwner) {
    const isMe = m.user_id === me;
    const label = (m.display_name || "이름 없음") + (isMe ? " (나)" : "");
    const role = m.role === "owner" ? "여행을 만든 사람" : "함께 편집하는 사람";
    const kick = iAmOwner && m.role !== "owner"
      ? `<button type="button" class="text-button danger" data-action="cloud-remove" data-user="${escape(m.user_id)}">빼기</button>`
      : "";
    return `<li class="record"><div class="record-main"><strong>${escape(label)}</strong><small class="meta">${escape(role)}</small></div>${kick}</li>`;
  }

  async function loadCloudMembers(trip) {
    const cloud = globalThis.XO_CLOUD;
    const el = $("[data-cloud-members]");
    const ownerEl = $("[data-cloud-owner]");
    const me = cloud.session()?.user_id;
    if (!el || !me || activeTrip()?.id !== trip.id) return;
    try {
      const members = await cloud.membersOf(trip.id);
      if (!el.isConnected || activeTrip()?.id !== trip.id || cloud.session()?.user_id !== me) return;
      const iAmOwner = members.some(m => m.user_id === me && m.role === "owner");
      el.innerHTML = members.length
        ? `<ul class="records">${members.map(m => memberRow(m, me, iAmOwner)).join("")}</ul>`
        : `<p class="meta">함께 편집하는 일행이 없어요.</p>`;
      if (ownerEl) ownerEl.innerHTML = cloudOwnerHtml(iAmOwner);
      addCloudMateNames(members
        .filter(m => m.user_id !== me && typeof m.display_name === "string")
        .map(m => m.display_name.trim()));
    } catch (error) {
      el.innerHTML = `<p class="meta">일행 목록을 불러오지 못했어요.</p>`;
      if (ownerEl) ownerEl.innerHTML = "";
    }
  }

  // ---- 동작 ---------------------------------------------------------------
  function removeLocalTrip(id) {
    delete state.trips[id];
    ["items", "tickets", "done", "checklist", "wishlist", "duty"].forEach(key => delete state[key][id]);
    if (state.activeTripId === id) state.activeTripId = trips()[0]?.id || null;
    save();
    closeDialog();
    render();
  }

  async function cloudSignOut() {
    const cloud = globalThis.XO_CLOUD;
    await cloud.signOut();
    pendingJoinCode = "";
    closeDialog();
    showPeople();
  }

  // ---- 소셜 로그인 (COLLAB.md 10) ----------------------------------------
  async function startSocial(provider) {
    const cloud = globalThis.XO_CLOUD;
    if (!cloud || !SOCIAL_PROVIDERS[provider]) return;
    try {
      await cloud.startSocialLogin(provider);
    } catch (error) {
      window.alert(error.message || "로그인을 시작하지 못했어요.");
    }
  }

  // 화면으로 돌아왔을 때: 서버에 맡겨 둔 인증 코드가 있으면 꺼내 로그인을 마친다.
  async function pollSocialHandoff() {
    const cloud = globalThis.XO_CLOUD;
    if (!cloud || !cloud.pendingSocialLogin()) return;
    let done = false;
    try { done = await cloud.pollHandoff(); } catch { done = false; }
    if (done) {
      cloudStopped = false;
      alert404Shown = false;
      if (dialogOpen() || pendingJoinCode) showPeople();
    }
  }

  // 같은 브라우저의 auth.html 창이 세션을 저장한 경우(storage 이벤트) 화면을 다시 그린다.
  function refreshCloudSection() {
    const cloud = globalThis.XO_CLOUD;
    if (!cloud || !dialogOpen() || !cloud.session()) return;
    const sheet = $("#sheet");
    const body = sheet && sheet.open ? $("#sheet-body") : $("#dialog-body");
    if (body && body.querySelector("[data-form='cloud-login'], [data-form='cloud-name']")) {
      showPeople();
    }
  }

  async function cloudEnable(trip) {
    const cloud = globalThis.XO_CLOUD;
    try {
      await cloud.enable(trip, itemsOf(trip), state.trips[trip.id], ticketsOf(trip));
      cloudStopped = false;
      alert404Shown = false;
      lastSyncAt = Date.now();
      closeDialog();
      showPeople();
    } catch (error) {
      window.alert(error.message || "함께 편집을 켜지 못했어요.");
    }
  }

  async function cloudSyncNow(trip) {
    const cloud = globalThis.XO_CLOUD;
    if (!cloud.isShared(trip.id)) { showPeople(); return; }
    try {
      const result = await cloud.sync(trip.id, itemsOf(trip));
      lastSyncAt = Date.now();
      cloudStopped = false;
      alert404Shown = false;
      let changed = false;
      if (result.items) { state.items[trip.id] = result.items; changed = true; }
      if (result.tripRaw) { state.trips[trip.id] = result.tripRaw; changed = true; }
      if (changed) { save(); render(); }
      showPeople();
    } catch (error) {
      if (error && error.code === 404) {
        window.alert(error.message || "이 여행에서 나갔거나 여행이 삭제됐어요");
      } else if (error && error.code !== 401 && error.code !== 0) {
        window.alert(error.message || "변경 내용을 반영하지 못했어요.");
      }
    }
  }

  async function cloudDelete(trip) {
    const cloud = globalThis.XO_CLOUD;
    if (!window.confirm("함께 편집을 끄고 서버에서 이 여행을 지울까요? 모두의 기기에서 사라져요.")) return;
    try {
      await cloud.deleteShared(trip.id);
      removeLocalTrip(trip.id);
    } catch (error) {
      window.alert(error.message || "지우지 못했어요.");
    }
  }

  async function cloudLeave(trip) {
    const cloud = globalThis.XO_CLOUD;
    if (!window.confirm("이 여행에서 나갈까요?")) return;
    try {
      await cloud.leave(trip.id);
      removeLocalTrip(trip.id);
    } catch (error) {
      window.alert(error.message || "나가지 못했어요.");
    }
  }

  async function cloudRemove(trip, userId) {
    const cloud = globalThis.XO_CLOUD;
    if (!window.confirm("이 일행을 내보낼까요?")) return;
    try {
      await cloud.removeMember(trip.id, userId);
      loadCloudMembers(trip);
    } catch (error) {
      window.alert(error.message || "내보내지 못했어요.");
    }
  }

  async function cloudInvite(trip) {
    const cloud = globalThis.XO_CLOUD;
    const box = $("[data-cloud-invite]");
    if (!box) return;
    try {
      const code = await cloud.invite(trip.id);
      const url = cloud.logic.inviteWebUrl(code);
      box.innerHTML = `<div class="cloud-invite-box">
        <span class="eyebrow">초대 코드</span>
        <div class="cloud-code">${escape(code)}</div>
        <textarea class="link-box" readonly rows="1">${escape(url)}</textarea>
        <div class="editor-columns">
          ${navigator.share
            ? `<button type="button" class="button" data-action="share-link" data-url="${escape(url)}">링크 공유</button>`
            : `<button type="button" class="button" data-action="copy" data-copy="${escape(url)}">링크 복사</button>`}
          <button type="button" class="button" data-action="copy" data-copy="${escape(code)}">코드 복사</button>
        </div>
        <p class="meta">이 코드를 아는 사람은 누구나 일정을 편집할 수 있어요. 단체 채팅방에 올리지 마세요. 7일 동안 쓸 수 있어요.</p>
      </div>`;
    } catch (error) {
      box.innerHTML = `<p class="meta">${escape(error.message || "초대 코드를 만들지 못했어요.")}</p>`;
    }
  }

  async function handleCloudSubmit(kind, form, submitter) {
    if (kind === "cloud-login") {
      const v = new FormData(form);
      const email = String(v.get("email") || "").trim();
      const password = String(v.get("password") || "");
      const mode = submitter && submitter.name === "mode" ? submitter.value : (v.get("mode") || "signin");
      const cloud = globalThis.XO_CLOUD;
      try {
        if (mode === "signup") await cloud.signUp(email, password);
        else await cloud.signIn(email, password);
        cloudStopped = false;
        closeDialog();
        showPeople();
      } catch (error) {
        window.alert(error.message || "로그인하지 못했어요.");
      }
      return;
    }
    if (kind === "cloud-name") {
      const name = String(new FormData(form).get("name") || "").trim();
      const cloud = globalThis.XO_CLOUD;
      try {
        await cloud.saveDisplayName(name);
        closeDialog();
        showPeople();
      } catch (error) {
        window.alert(error.message || "이름을 저장하지 못했어요.");
      }
      return;
    }
    if (kind === "cloud-join") {
      const code = String(new FormData(form).get("code") || "").trim();
      const cloud = globalThis.XO_CLOUD;
      try {
        const result = await cloud.join(code);
        cloudStopped = false;
        alert404Shown = false;
        pendingJoinCode = "";
        if (result.existing) {
          closeDialog();
          selectTrip(result.localId);
        } else {
          state.trips[result.localId] = result.raw;
          state.items[result.localId] = result.items;
          state.activeTripId = result.localId;
          day = 1; editing = false; spotFilter = 0; shopTab = "wish";
          save();
          closeDialog();
          render();
          syncActive();
        }
      } catch (error) {
        window.alert(error.message || "참여하지 못했어요.");
      }
      return;
    }
  }

  // ---- 이벤트 -------------------------------------------------------------
  function onClick(event) {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (!action || !action.startsWith("cloud-")) return;
    const trip = activeTrip();
    switch (action) {
      case "cloud-account": if (typeof closeDialog === "function") closeDialog(); showPeople(); break;
      case "cloud-welcome-later": if (typeof closeDialog === "function") closeDialog(); break;
      case "cloud-signout": cloudSignOut(); break;
      case "cloud-enable": cloudEnable(trip); break;
      case "cloud-sync": cloudSyncNow(trip); break;
      case "cloud-invite": cloudInvite(trip); break;
      case "cloud-delete": cloudDelete(trip); break;
      case "cloud-leave": cloudLeave(trip); break;
      case "cloud-remove": cloudRemove(trip, btn.dataset.user); break;
      case "cloud-social": startSocial(btn.dataset.provider); break;
    }
  }

  function onSubmit(event) {
    const kind = event.target.dataset.form;
    if (!kind || !kind.startsWith("cloud-")) return;
    event.preventDefault();
    handleCloudSubmit(kind, event.target, event.submitter);
  }

  function onFocusOut() {
    if (pendingRender && !dialogOpen() && !inputFocused()) { pendingRender = false; render(); }
  }
  function onVisibility() {
    if (document.visibilityState === "visible") {
      pollSocialHandoff();
      syncActive();
    }
  }
  function onFocus() { pollSocialHandoff(); }
  function onStorage(event) {
    if (event.key === "xo-trip-cloud-session") refreshCloudSection();
  }
  function onOnline() { syncActive(); }
  function onPoll() {
    if (document.visibilityState === "visible") syncActive();
  }
  function onDialogClose() { flushPendingRender(); }

  // ---- 부팅 ---------------------------------------------------------------
  async function boot() {
    const cloud = globalThis.XO_CLOUD;
    if (cloud && cloud.ready) { try { await cloud.ready; } catch {} }
    const params = new URLSearchParams(location.search);
    const code = params.get("join");
    if (code) {
      pendingJoinCode = code;
      const url = new URL(location.href);
      url.searchParams.delete("join");
      history.replaceState(null, "", url.pathname + url.search + location.hash);
    }
    syncActive();
    pollSocialHandoff();
    if (pendingJoinCode) showPeople();
    else maybeShowWelcome();
  }

  function init() {
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onStorage);
    window.addEventListener("online", onOnline);
    setInterval(onPoll, 20000);
    $("#dialog").addEventListener("close", onDialogClose);
    $("#sheet")?.addEventListener("close", onDialogClose);
    refreshAccount();
    boot();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // 상단 바의 로그인 버튼 — 로그인 전에는 "로그인", 로그인 후에는 이름.
  function refreshAccount() {
    const btn = $("#account-pill");
    const cloud = globalThis.XO_CLOUD;
    if (!btn) return;
    if (!cloud) { btn.hidden = true; return; }
    const s = cloud.session();
    const name = s ? (cloud.displayName() || "내 계정") : "로그인";
    btn.hidden = false;
    btn.textContent = name;
    btn.classList.toggle("signed-in", !!s);
    btn.setAttribute("aria-label", s ? name + " · 함께 편집 · 로그아웃" : "로그인 · 가입");
  }

  return {
    sectionHtml,
    refreshAccount,    onItemsSaved(trip, items) {
      const cloud = globalThis.XO_CLOUD;
      if (cloud && cloud.isShared(trip.id) && cloud.noteLocal(trip.id, items)) {
        scheduleSync(1500);
      }
    },
    onTripSelected() { syncActive(); },
    onDialogClosed() { flushPendingRender(); },
  };
})();
