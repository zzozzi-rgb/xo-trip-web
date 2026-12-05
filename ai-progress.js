"use strict";

// AI 서버 호출 공용(호출마다 취소·시간 제한)과 대기 화면.
// 규격: docs/review/ai-structure-spec-2026-12-02.md 5·6장
globalThis.XO_AI_CALL = (() => {
  const USAGE_KEY = "xo-ai-usage-v1";
  const DAILY_LIMIT = 30;
  const FALLBACK_TIMEOUT_SEC = 140;

  function dateKey() {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")].join("-");
  }

  function used() {
    try {
      const data = JSON.parse(localStorage.getItem(USAGE_KEY) || "null");
      const count = Number(data && data.count);
      return data && data.date === dateKey() && Number.isFinite(count) ? count : 0;
    } catch (error) {
      return 0;
    }
  }

  function remember() {
    try { localStorage.setItem(USAGE_KEY, JSON.stringify({ date: dateKey(), count: used() + 1 })); } catch (error) {}
  }

  function remaining() { return Math.max(0, DAILY_LIMIT - used()); }

  // 남은 횟수 안내는 뺐다 — 지금은 혼자 써서 서버 한도를 풀어 둠(공개 때 다시).
  function remainingText() { return ""; }

  // 모드별 서버 시간 제한(ai-rules.js). 없으면 140초.
  function timeoutOf(mode) {
    const modes = globalThis.XO_AI_RULES && XO_AI_RULES.server && XO_AI_RULES.server.modes;
    const value = Number(modes && modes[mode] && modes[mode].timeoutSec);
    return Number.isFinite(value) && value > 0 ? value : FALLBACK_TIMEOUT_SEC;
  }

  function message(code) {
    switch (code) {
      case "login": return "다시 로그인해 주세요";
      case "not_allowed": return "이 계정은 아직 AI를 쓸 수 없어요. 요청 문구만 복사하기를 써 주세요";
      case "user_limit":
      case "total_limit": return "오늘은 여기까지 쓸 수 있어요";
      case "attempt_limit": return "오늘 시도 횟수를 다 썼어요";
      case "timeout": return "AI 답이 늦어요";
      case "truncated": return "답이 너무 길어 잘렸어요. 범위를 줄여 다시 해 주세요";
      case "update_app": return "앱을 새로고침해 주세요";
      default: return "AI 서버 오류예요";
    }
  }

  // 한 번 호출 = 새 AbortController + 그 호출만의 타이머. 바깥 signal(취소)이 끊으면 함께 끊는다.
  async function call(mode, data, request, options) {
    const opts = options || {};
    const outer = opts.signal || null;
    const controller = new AbortController();
    let timedOut = false;
    // 서버보다 15초 늦게 끊는다 — 같은 시각이면 서버 답(시간 초과 안내 포함)을 받기 전에 먼저 끊긴다.
    const limit = Number(opts.timeoutSec) > 0 ? Number(opts.timeoutSec) : timeoutOf(mode) + 15;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, limit * 1000);
    const abortOuter = () => controller.abort();
    const raise = (status, code) => { throw { status, code }; };
    try {
      if (outer) {
        if (outer.aborted) raise(0, "cancelled");
        outer.addEventListener("abort", abortOuter, { once: true });
      }
      let token = "";
      try { token = await XO_CLOUD.validToken(); } catch (error) { token = ""; }
      if (!token) raise(401, "login");
      const response = await fetch(XO_CLOUD.SUPABASE_URL + "/functions/v1/ai-ask", {
        method: "POST",
        headers: {
          apikey: XO_CLOUD.KEY,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ mode, data, request: typeof request === "string" ? request : "" }),
        signal: controller.signal,
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) raise(response.status, (body && body.error) || "");
      remember();
      return (body && body.text) || "";
    } catch (error) {
      if (error && typeof error === "object" && error.status != null) throw error;
      if (outer && outer.aborted) raise(0, "cancelled");
      if (timedOut) raise(0, "timeout");
      raise(0, "network");
    } finally {
      clearTimeout(timer);
      if (outer) outer.removeEventListener("abort", abortOuter);
    }
  }

  return { call, message, remaining, remainingText };
})();

globalThis.XO_AI_PROGRESS = (() => {
  const NEVER = new AbortController();

  let dialog, titleEl, listEl, timeEl, noteEl, errorEl, actionsEl, remainingEl;
  let controller = null;
  let labels = [];
  let current = 0;
  let timerId = 0;
  let startedAt = 0;
  let retryFn = null;

  const safe = value => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function ensure() {
    if (dialog) return;
    dialog = document.createElement("dialog");
    dialog.className = "ai-progress-screen";
    dialog.setAttribute("aria-labelledby", "ai-progress-title");
    dialog.innerHTML = `<div class="ai-progress-inner">
      <h2 id="ai-progress-title" tabindex="-1"></h2>
      <ol class="ai-progress-steps" aria-label="진행 단계"></ol>
      <p class="ai-progress-time" aria-live="off"></p>
      <p class="ai-progress-note">1~3분 걸려요. 화면을 켜 두세요</p>
      <p class="ai-progress-error" role="alert" hidden></p>
      <div class="ai-progress-actions"></div>
      <p class="ai-progress-remaining"></p>
    </div>`;
    document.body.append(dialog);
    titleEl = dialog.querySelector("#ai-progress-title");
    listEl = dialog.querySelector(".ai-progress-steps");
    timeEl = dialog.querySelector(".ai-progress-time");
    noteEl = dialog.querySelector(".ai-progress-note");
    errorEl = dialog.querySelector(".ai-progress-error");
    actionsEl = dialog.querySelector(".ai-progress-actions");
    remainingEl = dialog.querySelector(".ai-progress-remaining");
    actionsEl.addEventListener("click", event => {
      const control = event.target.closest("[data-ai-progress]");
      if (!control) return;
      const action = control.dataset.aiProgress;
      if (action === "cancel") {
        if (controller && !controller.signal.aborted) controller.abort();
        setActions("cancelled");
        noteEl.hidden = false;
        noteEl.textContent = "취소했어요";
        if (typeof api.onCancel === "function") api.onCancel();
      } else if (action === "retry") {
        const retry = retryFn;
        retryFn = null;
        errorEl.hidden = true;
        noteEl.hidden = false;
        noteEl.textContent = "1~3분 걸려요. 화면을 켜 두세요";
        startClock();
        setActions("running");
        if (retry) retry();
      } else if (action === "dismiss") {
        close();
      }
    });
    // 실수로 ESC 를 눌러 진행 화면만 닫히지 않게 한다(취소·닫기 버튼으로만).
    dialog.addEventListener("cancel", event => event.preventDefault());
  }

  function clockText() {
    const seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const minutes = Math.floor(seconds / 60);
    return minutes ? `${minutes}분 ${seconds % 60}초` : `${seconds}초`;
  }

  function startClock() {
    startedAt = startedAt || Date.now();
    clearInterval(timerId);
    timeEl.hidden = false;
    timeEl.textContent = clockText();
    timerId = setInterval(() => { timeEl.textContent = clockText(); }, 1000);
  }

  function stopClock() {
    clearInterval(timerId);
    timerId = 0;
  }

  function setActions(state) {
    if (state === "running") {
      actionsEl.innerHTML = `<button type="button" class="outline" data-ai-progress="cancel">취소</button>`;
    } else if (state === "cancelled") {
      actionsEl.innerHTML = "";
    } else {
      const retry = retryFn
        ? `<button type="button" class="primary" data-ai-progress="retry">다시 시도</button>` : "";
      actionsEl.innerHTML = `${retry}<button type="button" class="outline" data-ai-progress="dismiss">닫기</button>`;
    }
  }

  function renderSteps() {
    listEl.innerHTML = labels.map((label, index) => {
      const state = index < current ? "done" : index === current ? "now" : "todo";
      const mark = state === "done" ? "✓" : state === "now" ? "●" : "○";
      return `<li class="ai-progress-step ai-progress-step--${state}">
        <span class="ai-progress-mark" aria-hidden="true">${mark}</span><span>${safe(label)}</span></li>`;
    }).join("");
  }

  function open(options) {
    close();
    ensure();
    const opts = options || {};
    controller = opts.controller || new AbortController();
    labels = Array.isArray(opts.steps) ? opts.steps.slice() : [];
    current = Number.isInteger(opts.step) ? Math.max(0, opts.step) : 0;
    retryFn = null;
    startedAt = Date.now();
    titleEl.textContent = opts.title || "AI가 만들고 있어요";
    errorEl.hidden = true;
    errorEl.textContent = "";
    noteEl.hidden = false;
    noteEl.textContent = "1~3분 걸려요. 화면을 켜 두세요";
    remainingEl.textContent = XO_AI_CALL.remainingText();
    renderSteps();
    setActions("running");
    if (!dialog.open) dialog.showModal();
    startClock();
    titleEl.focus({ preventScroll: true });
    return api;
  }

  function step(index, label) {
    const target = Math.max(0, Number.isInteger(index) ? index : 0);
    while (labels.length <= target) labels.push("");
    if (label) labels[target] = label;
    current = target;
    if (errorEl) { errorEl.hidden = true; errorEl.textContent = ""; }
    if (noteEl) { noteEl.hidden = false; noteEl.textContent = "1~3분 걸려요. 화면을 켜 두세요"; }
    if (timeEl) timeEl.hidden = false;
    if (actionsEl) setActions("running");
    if (labels.length) renderSteps();
    if (!timerId) startClock();
    remainingEl.textContent = XO_AI_CALL.remainingText();
  }

  function fail(text, retry) {
    ensure();
    stopClock();
    retryFn = typeof retry === "function" ? retry : null;
    timeEl.hidden = true;
    noteEl.hidden = true;
    errorEl.textContent = text || XO_AI_CALL.message("");
    errorEl.hidden = false;
    setActions("error");
    remainingEl.textContent = XO_AI_CALL.remainingText();
    if (!dialog.open) dialog.showModal();
  }

  function close() {
    stopClock();
    startedAt = 0;
    if (dialog && dialog.open) dialog.close();
    controller = null;
    retryFn = null;
  }

  function reveal() {
    if (!dialog) return false;
    if (!labels.length) return false;
    if (!dialog.open) dialog.showModal();
    return true;
  }

  const api = {
    open,
    step,
    fail,
    close,
    reveal,
    onCancel: null,
    get signal() { return controller ? controller.signal : NEVER.signal; },
  };
  return api;
})();
