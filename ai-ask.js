"use strict";

// "AI에게 부탁" 화면 — 부탁 적어 보내기, AI 답(패치) 미리보기, 적용.
// 순수 로직(부탁 문구·패치 해석)은 ai-patch.js(XO_AI_PATCH)에 있고 여기서는 화면만 만든다.
// 규격: docs/review/ai-ask-spec-2026-12-01.md

globalThis.XO_AI_ASK = (() => {
  const PLACEHOLDER = "예) 둘째 날 오후를 쇼핑으로 바꿔 줘 / 이마한 예약 완료로 / 살 것 현지어 채워 줘";
  const KIND_LABELS = { update: "바뀜", add: "추가", remove: "삭제", wish: "살 것" };

  let draftText = "";     // 부탁 입력값 — 시트를 닫았다 열어도 남는다.
  let draftScope;         // undefined: 아직 안 정함(처음 열 때 지금 보는 날) / null: 전체 / 숫자: 그날
  let pendingRaw = null;  // 미리보기 중인 AI 답

  // ---- 도우미 -------------------------------------------------------------

  function daysOf(trip) {
    return (Array.isArray(trip?.days) ? trip.days : [])
      .map(entry => Number(entry && entry.index))
      .filter(index => Number.isInteger(index) && index > 0);
  }

  function currentTrip() {
    const trip = activeTrip();
    if (!trip) toast("여행을 먼저 골라 주세요");
    return trip || null;
  }

  function draftInput() {
    return document.querySelector("#dialog-body [data-ai-ask-draft]");
  }

  function keepDraft() {
    const input = draftInput();
    if (input) draftText = input.value;
  }

  // ---- 1. 부탁 시트 --------------------------------------------------------

  function scopeChip(scope) {
    const label = scope == null ? "전체" : scope + "일차";
    return `<button type="button" class="ai-chip ai-ask-chip" data-action="ai-ask-scope" data-scope="${scope == null ? "" : scope}" aria-pressed="${draftScope === scope}">${escape(label)}</button>`;
  }

  function targetChip(target, activeKey) {
    return `<button type="button" class="ai-chip ai-ask-chip" data-action="ai-ask-target" data-key="${escape(target.key)}" aria-pressed="${target.key === activeKey}">${escape(target.label)}</button>`;
  }

  function renderAsk(trip, days) {
    const target = currentAiTarget();
    // 로그인돼 있으면 서버가 바로 받아 온다. 아니면 지금처럼 복사·붙여넣기.
    const signedIn = !!(globalThis.XO_CLOUD && XO_CLOUD.session());
    const scope = `<div class="ai-ask-group">
        <p class="meta">범위</p>
        <div class="ai-chips ai-ask-chips" role="group" aria-label="요청 범위">${[null, ...days].map(scopeChip).join("")}</div>
      </div>`;
    const input = `<textarea class="ai-ask-input" rows="4" aria-label="요청 내용" data-ai-ask-draft placeholder="${escape(PLACEHOLDER)}">${escape(draftText)}</textarea>`;
    const targets = AI_TARGETS.map(item => targetChip(item, target.key)).join("");
    const paste = `<button type="button" class="button--outline" data-action="ai-ask-paste">${icon("content_paste")}AI 답 붙여넣기</button>`;
    // 로그인 시: 주 버튼은 서버 'AI에게 보내기'. 다른 AI 앱으로 넘기는 길은 아래 보조 묶음으로 둔다.
    const body = signedIn
      ? `${scope}
        ${input}
        <button type="button" class="button--primary" data-action="ai-ask-direct">AI에게 보내기</button>
        <div class="ai-ask-group">
          <p class="meta">다른 AI 앱으로 보낼 때</p>
          <div class="ai-chips ai-ask-chips" role="group" aria-label="AI 고르기">${targets}</div>
          <button type="button" class="button--outline" data-action="ai-ask-send">다른 AI 앱으로 보내기</button>
        </div>
        ${paste}`
      : `${scope}
        <div class="ai-ask-group">
          <p class="meta">AI 고르기</p>
          <div class="ai-chips ai-ask-chips" role="group" aria-label="AI 고르기">${targets}</div>
        </div>
        ${input}
        <p class="meta ai-ask-hint">AI 답을 복사해서 돌아와 아래 ‘AI 답 붙여넣기’를 누르세요.</p>
        <div class="ai-ask-actions">
          <button type="button" class="button--primary" data-action="ai-ask-send">보내기</button>
          ${paste}
        </div>
        <p class="meta ai-ask-hint">로그인하면 버튼 하나로 바로 받아요</p>`;
    showDialog("AI에게 요청", `<div class="ai-ask">${body}</div>`);
    draftInput()?.focus({ preventScroll: true });
  }

  function open(currentDay) {
    const trip = currentTrip();
    if (!trip) return;
    const days = daysOf(trip);
    const viewed = Number.isInteger(currentDay) && days.includes(currentDay) ? currentDay : null;
    if (draftScope === undefined) draftScope = viewed;
    else if (draftScope != null && !days.includes(draftScope)) draftScope = viewed;
    renderAsk(trip, days);
  }

  function pickScope(chip) {
    const raw = chip.dataset.scope;
    draftScope = raw === "" ? null : Number(raw);
    document.querySelectorAll("#dialog-body [data-action='ai-ask-scope']").forEach(button => {
      const scope = button.dataset.scope === "" ? null : Number(button.dataset.scope);
      button.setAttribute("aria-pressed", String(scope === draftScope));
    });
  }

  function pickTarget(chip) {
    setAiTarget(chip.dataset.key);
    const key = chip.dataset.key;
    document.querySelectorAll("#dialog-body [data-action='ai-ask-target']").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.key === key));
    });
  }

  function send() {
    const trip = currentTrip();
    if (!trip) return;
    keepDraft();
    if (!draftText.trim()) {
      toast("요청 내용을 적어 주세요");
      draftInput()?.focus({ preventScroll: true });
      return;
    }
    const prompt = XO_AI_PATCH.prompt(trip, itemsOf(trip), wishOf(trip), draftScope ?? null, draftText.trim());
    sendToAi(prompt, "요청 문구");
  }

  // 로그인돼 있을 때: 중간 서버(ai-ask Edge Function)가 AI 답을 받아 온다.
  // 규격: docs/review/ai-ask-server-spec-2026-12-01.md 3장
  const DIRECT_TIMEOUT_MS = 70000;

  function directErrorTitle(status, code) {
    if (status === 401 || code === "login") return "다시 로그인해 주세요";
    if (code === "user_limit") return "오늘은 여기까지 쓸 수 있어요 (하루 30번). '다른 AI 앱으로 보내기'를 써 주세요";
    if (code === "total_limit") return "오늘 서버 사용량이 다 찼어요. '다른 AI 앱으로 보내기'를 써 주세요";
    if (code === "too_long") return "일정이 너무 길어요. 하루만 골라 보내 주세요";
    if (code === "timeout") return "AI 답이 늦어요. 잠시 후 다시 해 주세요";
    return "AI 서버 오류예요. '다른 AI 앱으로 보내기'를 써 주세요";
  }

  // 서버(ai-ask Edge Function) 한 번 호출 — 답 텍스트를 돌려주고, 실패하면 {status, code} 를 던진다.
  async function callServer(promptText, signal) {
    let token;
    try {
      token = await XO_CLOUD.validToken();
    } catch {
      throw { status: 401, code: "login" };
    }
    if (!token) throw { status: 401, code: "login" };
    const res = await fetch(XO_CLOUD.SUPABASE_URL + "/functions/v1/ai-ask", {
      method: "POST",
      headers: {
        apikey: XO_CLOUD.KEY,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prompt: promptText }),
      signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw { status: res.status, code: (data && data.error) || "" };
    return (data && data.text) || "";
  }

  // memo 첫 줄에서 "⚠ 확인: " 접두사를 뺀 이유.
  function flagReason(item) {
    const first = String(item && item.memo != null ? item.memo : "").split(/\r?\n/)[0];
    return first.replace(/^⚠ 확인:\s*/, "");
  }

  // 새로 추가됐는데 status 가 "확인 필요" 인 일정만 [{title, reason}].
  function flaggedAddsOf(result) {
    const added = new Set(result.changes
      .filter(change => change.kind === "add")
      .map(change => change.id));
    return result.items
      .filter(item => item && added.has(item.id) &&
        String(item.status == null ? "" : item.status).trim() === "확인 필요")
      .map(item => ({
        title: String(item.title == null ? "" : item.title),
        reason: flagReason(item),
      }));
  }

  async function direct() {
    const trip = currentTrip();
    if (!trip) return;
    keepDraft();
    if (!draftText.trim()) {
      toast("요청 내용을 적어 주세요");
      draftInput()?.focus({ preventScroll: true });
      return;
    }
    const prompt = XO_AI_PATCH.prompt(trip, itemsOf(trip), wishOf(trip), draftScope ?? null, draftText.trim());

    const button = document.querySelector("#dialog-body [data-action='ai-ask-direct']");
    const label = button ? button.textContent : "";
    if (button) { button.disabled = true; button.textContent = "AI가 답하는 중…"; }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DIRECT_TIMEOUT_MS);
    try {
      let text;
      try {
        text = await callServer(prompt, controller.signal);
      } catch (error) {
        if (error && typeof error === "object" && "status" in error) toast(directErrorTitle(error.status, error.code));
        else toast("AI 답이 늦어요. 잠시 후 다시 해 주세요");
        return;
      }
      // 확인 필요 add 가 남아 있으면 고치기 요청을 다시 보낸다(첫 답 포함 최대 3번).
      const check = globalThis.XO_AI_CHECK;
      let calls = 1;
      let result = check ? XO_AI_PATCH.apply(text, trip, itemsOf(trip), wishOf(trip)) : null;
      while (result && result.flagged > 0 && calls < 3) {
        const flaggedAdds = flaggedAddsOf(result);
        if (!flaggedAdds.length) break;
        if (button) button.textContent = `확인 필요 ${result.flagged}곳 다시 확인하는 중… (${calls + 1}/3)`;
        let answer;
        try {
          answer = await callServer(check.fixPatchPrompt(prompt, text, flaggedAdds), controller.signal);
        } catch { break; }
        const next = XO_AI_PATCH.apply(answer, trip, itemsOf(trip), wishOf(trip));
        if (!next) break; // 읽지 못한 답이면 이전 답을 그대로 쓴다.
        calls += 1;
        text = answer;
        result = next;
      }
      previewRaw(text);
    } finally {
      clearTimeout(timer);
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = label;
      }
    }
  }

  // ---- 2. AI 답 붙여넣기 ---------------------------------------------------

  async function pasteAndPreview() {
    keepDraft();
    let raw = "";
    try { raw = await navigator.clipboard.readText(); } catch {}
    if (!raw || !raw.trim()) { openManualPaste(); return; }
    previewRaw(raw);
  }

  function openManualPaste() {
    showDialog("AI 답 붙여넣기", `<div class="ai-ask">
      <p class="meta">클립보드를 읽지 못했어요. AI 채팅의 답 전체를 복사해 아래에 붙여넣으세요.</p>
      <textarea class="ai-ask-input ai-ask-manual" rows="8" aria-label="AI 답" placeholder="AI 답 전체"></textarea>
      <div class="ai-ask-actions">
        <button type="button" class="button--primary" data-action="ai-ask-manual-preview">미리보기</button>
        <button type="button" class="button--outline" data-action="ai-ask-back">돌아가기</button>
      </div>
    </div>`);
  }

  function manualPreview() {
    const input = document.querySelector("#dialog-body .ai-ask-manual");
    const raw = input ? input.value : "";
    if (!raw.trim()) {
      toast("AI 답을 붙여넣어 주세요");
      input?.focus({ preventScroll: true });
      return;
    }
    previewRaw(raw);
  }

  // ---- 3. 미리보기 ---------------------------------------------------------

  function changeHtml(change) {
    const kind = KIND_LABELS[change.kind] || "바뀜";
    const when = Number.isInteger(change.day)
      ? `${change.day}일차${change.time && change.time !== "-" ? " " + change.time : ""}`
      : "";
    const fields = (change.fields || []).map(field => `<p class="ai-ask-field">
        <span class="ai-ask-field-label">${escape(field.label)}</span>:
        <span class="ai-ask-before">${escape(field.before)}</span>
        <span aria-hidden="true">→</span>
        <span class="ai-ask-after">${escape(field.after)}</span>
      </p>`).join("");
    return `<li class="ai-ask-row ai-ask-row--${escape(change.kind)}">
      <div class="ai-ask-row-head">
        <span class="ai-ask-badge ai-ask-badge--${escape(change.kind)}">${escape(kind)}</span>
        ${when ? `<span class="ai-ask-when">${escape(when)}</span>` : ""}
      </div>
      <p class="ai-ask-title">${escape(change.title || "")}</p>${fields}
    </li>`;
  }

  function previewRaw(raw) {
    const trip = currentTrip();
    if (!trip) return;
    const result = XO_AI_PATCH.apply(raw, trip, itemsOf(trip), wishOf(trip));
    if (!result) {
      toast("AI 답을 읽지 못했어요 — 답 전체를 복사했는지 확인해 주세요");
      return;
    }
    pendingRaw = raw;
    const summary = result.summary ? `<p class="ai-ask-summary">${escape(result.summary)}</p>` : "";
    const flagged = result.flagged > 0
      ? `<p class="meta">확인 필요 ${result.flagged}곳 — 적용한 뒤 지도에서 확인해 주세요</p>`
      : "";
    const list = result.changes.length
      ? `<ul class="ai-ask-list">${result.changes.map(changeHtml).join("")}</ul>`
      : `<p class="meta">바꿀 것이 없어요</p>`;
    showDialog("바뀌는 일정", `<div class="ai-ask">
      ${summary}${flagged}${list}
      <div class="ai-ask-actions">
        <button type="button" class="button--primary" data-action="ai-ask-apply">적용</button>
        <button type="button" class="button--outline" data-action="dialog-close">취소</button>
      </div>
    </div>`);
  }

  // ---- 4. 적용 -------------------------------------------------------------

  function applyPending() {
    const trip = currentTrip();
    if (!trip || !pendingRaw) return;
    // 적용 직전 일정으로 한 번 더 계산한다(미리보기 뒤에 바뀌었을 수 있다).
    const result = XO_AI_PATCH.apply(pendingRaw, trip, itemsOf(trip), wishOf(trip));
    if (!result) {
      toast("AI 답을 읽지 못했어요 — 답 전체를 복사했는지 확인해 주세요");
      return;
    }
    pendingRaw = null;
    if (!result.changes.length) { closeDialog(); toast("바꿀 것이 없어요"); return; }

    const before = itemsOf(trip);
    // 되돌리기는 applyAiEdit 과 같은 모양(여행 전체 JSON)으로 저장한다.
    saveUndo(trip, model.exportTrip(trip, before, ticketsOf(trip)));
    setItems(trip, result.items);
    if (result.changes.some(change => change.kind === "wish")) {
      state.wishlist[trip.id] = result.wishes;
      save();
    }
    closeDialog();
    render();
    renderManagerSheet();
    toast(`${result.changes.length}곳을 바꿨어요 · 여행 관리에서 되돌릴 수 있어요`);
  }

  // ---- 이벤트 -------------------------------------------------------------

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-action^='ai-ask-']");
    if (!button) return;
    switch (button.dataset.action) {
      case "ai-ask-scope": pickScope(button); break;
      case "ai-ask-target": pickTarget(button); break;
      case "ai-ask-send": send(); break;
      case "ai-ask-direct": direct(); break;
      case "ai-ask-paste": pasteAndPreview(); break;
      case "ai-ask-manual-preview": manualPreview(); break;
      case "ai-ask-back": open(null); break;
      case "ai-ask-apply": applyPending(); break;
    }
  });

  document.addEventListener("input", event => {
    const input = event.target.closest?.("[data-ai-ask-draft]");
    if (input) draftText = input.value;
  });

  return { open, pasteAndPreview, previewRaw, direct };
})();
