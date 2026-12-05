"use strict";

// "AI에게 부탁" 화면 — 부탁 적어 보내기, AI 답(패치) 미리보기, 적용.
// 순수 로직(부탁 문구·패치 해석)은 ai-patch.js(XO_AI_PATCH)에 있고 여기서는 화면만 만든다.
// 규격: docs/review/ai-ask-spec-2026-12-01.md

globalThis.XO_AI_ASK = (() => {
  const KIND_LABELS = { update: "바뀜", add: "추가", remove: "삭제", wish: "살 것" };

  let draftText = "";     // 부탁 입력값 — 시트를 닫았다 열어도 남는다.
  let draftScope;         // undefined: 아직 안 정함(처음 열 때 지금 보는 날) / null: 전체 / 숫자: 그날
  let pendingRaw = null;  // 미리보기 중인 AI 답
  let pendingResult = null; // 검사·좌표까지 끝난 미리보기 결과
  let pendingNow = 0;     // 미리보기 때 apply 에 쓴 시각(추가 id 를 같게 유지)
  let inFlight = null;    // 서버에 보내는 중인 요청 — 이중 전송 방지

  function placeholderText() {
    return draftScope == null
      ? "예) 둘째 날 오후를 쇼핑으로 바꿔 줘 / 저녁 식당을 예약 완료로 / 살 것 현지어 채워 줘"
      : "예) 오후를 쇼핑으로 바꿔 줘 / 저녁 식당을 예약 완료로";
  }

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

  // 빼는 일정에서 나온 살 것 중 아직 안 산 것만 함께 지운다(산 것은 남긴다).
  function wishesAfterRemove(result) {
    const removed = (result.changes || []).filter(change => change.kind === "remove").map(change => change.id);
    return (result.wishes || []).filter(wish => !(wish && !wish.purchased
      && removed.some(id => String(wish.id || "").startsWith("wish_s_" + id + "_"))));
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

  function renderAsk(trip, days) {
    // 로그인돼 있으면 서버가 바로 받아 온다. 아니면 지금처럼 복사·붙여넣기.
    const signedIn = !!(globalThis.XO_CLOUD && XO_CLOUD.session());
    const scope = `<div class="ai-ask-group">
        <p class="meta">범위</p>
        <div class="ai-chips ai-ask-chips" role="group" aria-label="요청 범위">${[null, ...days].map(scopeChip).join("")}</div>
      </div>`;
    const input = `<textarea class="ai-ask-input" rows="4" aria-label="요청 내용" data-ai-ask-draft placeholder="${escape(placeholderText())}">${escape(draftText)}</textarea>`;
    const paste = `<button type="button" class="button--outline" data-action="ai-ask-paste">${icon("content_paste")}AI 답 붙여넣기</button>`;
    // AI 앱을 고르지 않는다 — 복사는 항상 COPY_ONLY 로만 한다.
    const copyOnly = `<button type="button" data-action="ai-ask-send" style="align-self:flex-start;padding:0;border:0;background:none;color:var(--primary);font:inherit;font-size:.875rem;text-decoration:underline;cursor:pointer">요청 문구만 복사하기</button>`;
    // 로그인 시: 주 버튼은 서버 'AI에게 보내기', 복사는 아래 작은 글자 버튼 하나로만 둔다.
    const body = signedIn
      ? `${scope}
        ${input}
        <button type="button" class="button--primary" data-action="ai-ask-direct"${inFlight ? " disabled" : ""}>${inFlight ? "AI가 답하는 중…" : "AI에게 보내기"}</button>
        ${copyOnly}
        ${paste}`
      : `${scope}
        ${input}
        <p class="meta ai-ask-hint">AI 답을 복사해서 돌아와 아래 ‘AI 답 붙여넣기’를 누르세요.</p>
        <div class="ai-ask-actions">
          <button type="button" class="button--primary" data-action="ai-ask-send">요청 문구 복사하기</button>
          ${paste}
        </div>
        <p class="meta ai-ask-hint">로그인하면 버튼 하나로 바로 받아요</p>`;
    showDialog("AI에게 요청", `<div class="ai-ask">${body}</div>`);
    draftInput()?.focus({ preventScroll: true });
  }

  // forceDay: 빈 날 버튼처럼 그날을 보고 누른 경우 — 예전에 고른 범위 대신 그날로.
  function open(currentDay, preset, forceDay) {
    const trip = currentTrip();
    if (!trip) return;
    const days = daysOf(trip);
    const viewed = Number.isInteger(currentDay) && days.includes(currentDay) ? currentDay : null;
    if (typeof preset === "string" && preset.trim()) {
      draftText = preset;
      draftScope = currentDay;
    }
    if (draftScope === undefined || forceDay) draftScope = viewed;
    else if (draftScope != null && !days.includes(draftScope)) draftScope = viewed;
    renderAsk(trip, days);
    // 보내는 중에 창을 다시 열면 새로 보내지 않고 같은 대기 화면을 다시 보여 준다.
    if (inFlight) XO_AI_PROGRESS.reveal();
  }

  function pickScope(chip) {
    const raw = chip.dataset.scope;
    draftScope = raw === "" ? null : Number(raw);
    document.querySelectorAll("#dialog-body [data-action='ai-ask-scope']").forEach(button => {
      const scope = button.dataset.scope === "" ? null : Number(button.dataset.scope);
      button.setAttribute("aria-pressed", String(scope === draftScope));
    });
    const input = draftInput();
    if (input) input.placeholder = placeholderText();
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
    // 대상은 항상 COPY_ONLY — 앱을 열거나 제공사 이름을 보여 주지 않고 복사만 한다.
    if (!copyToClipboard(prompt)) { toast("복사하지 못했어요"); return; }
    toast("요청 문구 복사했어요 · 쓰는 AI 채팅에 붙여넣으세요");
  }

  // 로그인돼 있을 때: 중간 서버(ai-ask Edge Function)가 패치를 받아 온다.
  // 규격: docs/review/ai-structure-spec-2026-12-02.md 5·8장
  const FATAL_CODES = new Set(["login", "not_allowed", "update_app", "bad_request", "rules",
    "total_limit", "user_limit", "attempt_limit", "cancelled"]);

  function isCancelled(error) { return !!error && error.code === "cancelled"; }
  function isFatal(error) { return !!error && FATAL_CODES.has(error.code); }

  function errorText(error) {
    if (error && error.code === "network") return "AI 서버에 연결하지 못했어요";
    return XO_AI_CALL.message(error && error.code);
  }

  function ensureLive(ui) {
    if (ui && ui.signal.aborted) throw { status: 0, code: "cancelled" };
  }

  // 서버 답에서 JSON 만 꺼낸다(ai-patch.js 와 같은 규칙).
  function readJson(raw) {
    let value = String(raw == null ? "" : raw).trim();
    const fence = value.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
    if (fence && fence[1].includes("{")) value = fence[1].trim();
    const start = value.indexOf("{");
    const end = value.lastIndexOf("}");
    if (start >= 0 && end > start) value = value.slice(start, end + 1);
    try { return JSON.parse(value); } catch {}
    const straight = value.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
    try { return JSON.parse(straight); } catch {}
    const plain = straight.replace(/\\([\[\]_*#`~>+\-.!(){}|])/g, "$1");
    try { return JSON.parse(plain); } catch {}
    return null;
  }

  function parseFixItems(raw) {
    const data = readJson(raw);
    const items = Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : null;
    return items || null;
  }

  function direct() {
    if (inFlight) { XO_AI_PROGRESS.reveal(); return; }
    const trip = currentTrip();
    if (!trip) return;
    keepDraft();
    if (!draftText.trim()) {
      toast("요청 내용을 적어 주세요");
      draftInput()?.focus({ preventScroll: true });
      return;
    }
    startFlow(trip);
  }

  function startFlow(trip) {
    const items = itemsOf(trip);
    const flow = {
      tripId: trip.id,
      place: String(trip.place || ""),
      languageCode: model.languageOf(trip),
      nowMs: Date.now(),
      baseItems: items,
      baseWishes: wishOf(trip),
      baseAddress: new Map(items.map(item => [item.id, String(item.address || "")])),
      baseById: new Map(items.map(item => [item.id, item])),
      data: XO_AI_PATCH.promptData(trip, items, wishOf(trip), draftScope ?? null),
      request: draftText.trim(),
    };
    inFlight = flow;
    flow.promise = runFlow(flow).finally(() => { if (inFlight === flow) inFlight = null; });
  }

  // 좌표는 주소로 구한다. 주소가 안 바뀐 기존 일정의 좌표(사용자가 넣은 값)는 그대로 둔다.
  async function fill(flow, items, ids, signal) {
    const wanted = new Set(ids);
    const targets = items.filter(item => {
      if (!wanted.has(item.id)) return false;
      const before = flow.baseAddress.get(item.id);
      if (before !== undefined && before === String(item.address || "") &&
          item.lat != null && item.lon != null) return false;
      return true;
    });
    if (!targets.length || !globalThis.XO_GEO) return;
    await XO_GEO.fillItems(targets, { languageCode: flow.languageCode, signal });
  }

  // 이름(title·nameLocal)은 바뀌었는데 주소가 그대로면 장소를 바꾼 것일 수 있다 → renamed 경고.
  function renamedIds(flow, items, ids) {
    const out = new Set();
    (Array.isArray(items) ? items : []).forEach(item => {
      if (!item || !ids.has(item.id)) return;
      const before = flow.baseById && flow.baseById.get(item.id);
      if (!before) return;
      if (String(item.address || "") !== String(before.address || "")) return;
      if (String(item.title || "") !== String(before.title || "") ||
          String(item.nameLocal || "") !== String(before.nameLocal || "")) out.add(item.id);
    });
    return out;
  }

  // 고칠 수 있는 이유(주소 없음·위치 못 찾음·먼 거리)만 다시 묻는다. 최대 2번.
  async function fixLoop(flow, items, checkIds, flagged, ui) {
    let current = flagged;
    for (let round = 0; round < 2; round += 1) {
      const retry = XO_AI_CHECK.retryable(current);
      if (!retry.length) break;
      ui.step(2, "다시 확인");
      let fixed;
      try {
        fixed = parseFixItems(await XO_AI_CALL.call("fix",
          XO_AI_CHECK.fixData(flow.place, items, retry), "", { signal: ui.signal }));
      } catch (error) {
        if (isCancelled(error) || isFatal(error)) throw error;
        break;
      }
      if (!fixed) break;
      // 합치기는 받은 필드만 덮는다 — 처음 답의 update·remove 는 그대로 남는다.
      const changed = XO_AI_CHECK.mergeFix(items, fixed);
      if (!changed.length) break;
      await fill(flow, items, changed, ui.signal);
      ensureLive(ui);
      const renamed = renamedIds(flow, items, new Set(checkIds));
      const next = XO_AI_CHECK.check(items,
        { onlyIds: checkIds, reference: flow.baseItems, renamedIds: renamed }).flagged;
      const same = XO_AI_CHECK.sameAsBefore(current, next);
      current = next;
      if (same) break;
    }
    return current;
  }

  async function runFlow(flow) {
    const ui = XO_AI_PROGRESS.open({ title: "AI가 바꿀 내용을 만들고 있어요", steps: ["AI에게 보내는 중"] });
    try {
      const answer = await XO_AI_CALL.call("patch", flow.data, flow.request, { signal: ui.signal });
      const trip = activeTrip();
      const result = trip ? XO_AI_PATCH.apply(answer, trip, flow.baseItems, flow.baseWishes, flow.nowMs) : null;
      if (!result) {
        ui.fail("AI 답을 읽지 못했어요. 다시 시도해 주세요", () => retryFlow(flow));
        return;
      }
      const now = activeTrip();
      if (!now || now.id !== flow.tripId) {
        ui.close();
        toast("다른 여행으로 바뀌어 적용하지 않았어요");
        return;
      }
      let flagged = [];
      const checkIds = Array.isArray(result.checkIds) ? result.checkIds : [];
      if (checkIds.length && globalThis.XO_GEO && globalThis.XO_AI_CHECK) {
        ui.step(1, "위치 확인");
        await fill(flow, result.items, checkIds, ui.signal);
        ensureLive(ui);
        const renamed = renamedIds(flow, result.items, new Set(checkIds));
        flagged = XO_AI_CHECK.check(result.items,
          { onlyIds: checkIds, reference: flow.baseItems, renamedIds: renamed }).flagged;
        flagged = await fixLoop(flow, result.items, checkIds, flagged, ui);
      }
      ensureLive(ui);
      if (!activeTrip() || activeTrip().id !== flow.tripId) {
        ui.close();
        toast("다른 여행으로 바뀌어 적용하지 않았어요");
        return;
      }
      ui.close();
      previewRaw(answer, { result, nowMs: flow.nowMs, flagged: flagged.length });
    } catch (error) {
      if (isCancelled(error)) { ui.close(); return; }
      ui.fail(errorText(error), () => retryFlow(flow));
    }
  }

  function retryFlow(flow) {
    const trip = activeTrip();
    if (!trip || trip.id !== flow.tripId) {
      XO_AI_PROGRESS.close();
      toast("다른 여행으로 바뀌어 적용하지 않았어요");
      return;
    }
    if (inFlight) { XO_AI_PROGRESS.reveal(); return; }
    startFlow(trip);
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

  // prepared: 서버 흐름이 이미 검사·좌표까지 끝낸 결과 { result, nowMs, flagged }.
  function previewRaw(raw, prepared) {
    const trip = currentTrip();
    if (!trip) return;
    const now = prepared && prepared.nowMs ? prepared.nowMs : Date.now();
    const result = prepared && prepared.result
      ? prepared.result
      : XO_AI_PATCH.apply(raw, trip, itemsOf(trip), wishOf(trip), now);
    if (!result) {
      toast("AI 답을 읽지 못했어요 — 답 전체를 복사했는지 확인해 주세요");
      return;
    }
    pendingRaw = raw;
    pendingResult = result;
    pendingNow = now;
    // 검사한 항목 중 flag 가 붙은 곳만 — 미리보기 숫자도 이 목록 수와 같다.
    const checkedIds = new Set(result.checkIds || []);
    const flaggedItems = (result.items || []).filter(item => checkedIds.has(item.id) && String(item.flag || "").trim());
    const summary = result.summary ? `<p class="ai-ask-summary">${escape(result.summary)}</p>` : "";
    const droppedWishes = (result.wishes || []).length - wishesAfterRemove(result).length;
    const wishNote = droppedWishes
      ? `<p class="meta">빼는 일정의 살 것 ${droppedWishes}개도 함께 지워요 (이미 산 것은 남아요)</p>`
      : "";
    const flagged = flaggedItems.length
      ? `<div class="flag-preview">
        <p class="flag-preview-title">확인이 필요한 곳 ${flaggedItems.length}곳</p>
        <p class="meta">AI가 확인하지 못했거나 위치가 이상한 곳이에요. 적용한 뒤 지도에서 확인하고 [확인했어요]를 눌러 주세요.</p>
        <ul class="flag-preview-list">${flaggedItems.map(item => `<li><strong>${item.day}일차 · ${escape(item.title)}</strong><span class="meta">${escape(item.flag)}</span></li>`).join("")}</ul>
      </div>`
      : "";
    const list = result.changes.length
      ? `<ul class="ai-ask-list">${result.changes.map(changeHtml).join("")}</ul>`
      : `<p class="meta">바꿀 것이 없어요</p>`;
    showDialog("바뀌는 일정", `<div class="ai-ask">
      ${summary}${wishNote}${flagged}${list}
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
    const result = XO_AI_PATCH.apply(pendingRaw, trip, itemsOf(trip), wishOf(trip), pendingNow || Date.now());
    if (!result) {
      toast("AI 답을 읽지 못했어요 — 답 전체를 복사했는지 확인해 주세요");
      return;
    }
    // 미리보기 때 구한 좌표·경고를 같은 id 에 옮긴다(장소는 그대로이므로).
    if (pendingResult) {
      const byId = new Map(pendingResult.items.map(item => [item.id, item]));
      const ids = new Set(result.checkIds || []);
      result.items.forEach(item => {
        if (!ids.has(item.id)) return;
        const prev = byId.get(item.id);
        if (!prev) return;
        // 미리보기 뒤에 주소가 바뀌었으면 좌표·경고는 옛 값이므로 옮기지 않는다.
        if (String(prev.address || "") !== String(item.address || "")) return;
        if (prev.lat != null && prev.lon != null) { item.lat = prev.lat; item.lon = prev.lon; }
        item.flag = prev.flag || "";
      });
    }
    pendingRaw = null;
    pendingResult = null;
    if (!result.changes.length) { closeDialog(); toast("바꿀 것이 없어요"); return; }

    const before = itemsOf(trip);
    // 되돌리기는 applyAiEdit 과 같은 모양(여행 전체 JSON)으로 저장한다.
    const keptIds = new Set(wishesAfterRemove(result).map(w => w.id));
    saveUndo(trip, model.exportTrip(trip, before, ticketsOf(trip)), (result.wishes || []).filter(w => !keptIds.has(w.id)));
    setItems(trip, result.items);
    // 빼는 일정의 안 산 살 것도 같이 지운다 — 산 것은 남긴다.
    const keptWishes = wishesAfterRemove(result);
    if (result.changes.some(change => change.kind === "wish") || keptWishes.length !== (result.wishes || []).length) {
      state.wishlist[trip.id] = keptWishes;
      save();
    }
    closeDialog();
    render();
    renderManagerSheet();
    toast(`${result.changes.length}곳을 바꿨어요`, { label: "되돌리기", onClick: restoreUndo, ms: 8000 });
  }

  // ---- 이벤트 -------------------------------------------------------------

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-action^='ai-ask-']");
    if (!button) return;
    switch (button.dataset.action) {
      case "ai-ask-scope": pickScope(button); break;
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
