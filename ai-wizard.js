"use strict";

const aiWizard = (() => {
  const draftKey = "xo-trip-ai-wizard";
  const pendingKey = "xo-trip-ai-pending";
  const introKey = "xo-trip-ai-intro";
  const correction = "위 규칙에 맞는 일정 데이터만 보내 주세요. 설명이나 인사말은 빼 주세요.";
  const pasteHint = "AI 답변 전체를 복사한 뒤 붙여넣어 주세요.";
  const formatError = "일정을 읽을 수 없어요. 아래 문구를 복사해 AI에게 다시 보내 주세요.";
  const family = "가족(아이 동반)";
  const groups = ["기본", "스타일", "취향", "예약·조건", "확인"];
  const choices = {
    companion: ["누구와", false, ["혼자", "연인", "친구", family, "부모님과", "단체"]],
    density: ["일정 밀도", false, ["여유롭게", "보통", "빡빡하게"]],
    rhythm: ["하루 리듬", false, ["아침형", "보통", "늦게 시작 · 밤 늦게까지"]],
    transport: ["이동 수단", true, ["대중교통", "택시 위주", "렌터카", "도보 위주"]],
    walking: ["걷기", false, ["많이 걸어도 OK", "하루 1만 보 이하", "최소한으로"]],
    budget: ["예산", false, ["알뜰", "보통", "여유", "럭셔리"]],
    interests: ["관심사", true, ["맛집", "카페·디저트", "쇼핑", "건축", "역사·문화", "미술관·박물관", "자연·공원", "야경", "온천", "테마파크", "사진 명소", "애니·서브컬처", "공연·스포츠", "술·바"]],
    food: ["음식", true, ["현지 대표 음식", "미슐랭·고급", "노포·로컬", "채식", "할랄"]],
    shopping: ["쇼핑", true, ["면세점", "드럭스토어", "명품·브랜드", "빈티지·중고", "전자·카메라", "기념품", "상관없음"], "상관없음"],
    atmosphere: ["분위기", false, ["유명 명소 위주", "반반", "현지인 동네 위주"]],
    access: ["배려", true, ["유모차", "휠체어", "어르신 휴식 자주", "해당 없음"], "해당 없음"],
    weather: ["날씨", false, ["비 오는 날 대안 포함", "필요 없음"]],
  };
  const companionPeople = new Map([
    ["혼자", 1], ["연인", 2], ["친구", 3], [family, 4], ["부모님과", 3], ["단체", 6],
  ]);

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }

  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }

  let draft = read(draftKey) || {};
  let pending = read(pendingKey);
  let wizard, sheet, scroller, progress, footer;
  let view = "form";
  let step = 0;
  let returnFocus;
  let sheetDismiss;
  let sending = false;
  let resumeTimer;
  let lastRead = -Infinity;
  let reading = false;

  function setPending(value) {
    pending = value;
    write(pendingKey, value);
  }

  function clean(value) { return String(value ?? "").trim().replace(/\s*\r?\n\s*/g, " "); }
  function selected(key) { return Array.isArray(draft[key]) ? draft[key] : []; }
  function joined(values, separator = " · ") { return values.filter(Boolean).join(separator); }
  function nightsBetween(start, end) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start || "") || !/^\d{4}-\d{2}-\d{2}$/.test(end || "")) return null;
    const nights = (Date.parse(end) - Date.parse(start)) / 86400000;
    return Number.isFinite(nights) && nights >= 0 ? nights : null;
  }
  function duration(nights) { return nights === null ? "" : nights ? `${nights}박 ${nights + 1}일` : "당일"; }
  function monthDay(date) {
    const [, month, day] = String(date).split("-").map(Number);
    return `${month}/${day}`;
  }
  function shortDates(start, end) {
    const valid = value => /^\d{4}-\d{2}-\d{2}$/.test(value || "");
    if (!valid(start)) return valid(end) ? monthDay(end) : "";
    if (!valid(end)) return monthDay(start);
    const [sy, sm, sd] = start.split("-").map(Number);
    const [ey, em, ed] = end.split("-").map(Number);
    return `${sm}/${sd}~${sy === ey && sm === em ? ed : `${em}/${ed}`}`;
  }
  function nights() { return draft.undecided ? (draft.nights ?? 1) : nightsBetween(draft.start, draft.end); }
  function people() { return draft.people ?? companionPeople.get(draft.companion) ?? null; }
  function travelers() {
    const ages = draft.companion === family && clean(draft.ages);
    const count = people();
    return joined([draft.companion, count && `${count}명`, ages && `아이 ${ages}세`]);
  }

  // ---- 현재 여행과 지난 입력 -----------------------------------------------
  // 지난번에 저장한 입력을 불러왔으면 맨 위에 한 줄로 알리고 [비우기]를 준다.
  let restoredDraft = false;

  function draftFilled() {
    return Object.values(draft).some(value =>
      Array.isArray(value) ? value.length : value !== "" && value !== false && value != null);
  }
  function currentTripInfo() {
    if (typeof activeTrip !== "function") return null;
    try {
      const trip = activeTrip();
      if (!trip) return null;
      return { place: clean(trip.place), start: clean(trip.startDate), end: clean(trip.endDate) };
    } catch { return null; }
  }
  // 입력이 비어 있으면 지금 여행 조건으로 시작점만 채운다(불러온 입력이 아님으로 표시).
  function seedDraft() {
    if (draftFilled()) return;
    const trip = currentTripInfo();
    if (!trip) return;
    if (!trip.place && !trip.start && !trip.end) return;
    if (trip.place) draft.place = trip.place;
    if (trip.start) draft.start = trip.start;
    if (trip.end) draft.end = trip.end;
    if (trip.start || trip.end) draft.undecided = false;
    restoredDraft = false;
    write(draftKey, draft);
  }
  // 아까 AI로 보냈지만 답을 아직 못 받은 요청이 있으면 폼 맨 위에 조용히 알린다.
  // (예전에는 마법사를 열면 곧바로 '복사한 뒤 돌아오세요' 화면으로 넘어갔다 — 이제는 항상 폼부터.)
  function pendingBanner() {
    if (!pending) return "";
    return `<div class="ai-restore" role="status" style="display:grid;gap:8px;margin-bottom:12px;padding:10px 12px;border:1px solid var(--outline-variant);border-radius:12px;background:var(--surface-container)">
      <p style="margin:0;font-size:.875rem;line-height:1.5">아까 AI에 보낸 요청이 있어요</p>
      <div style="display:flex;gap:4px;flex-wrap:wrap">${button("pending-paste", "받은 답 붙여넣기", "ai-outline")}${button("pending-dismiss", "지우기", "ai-text")}</div></div>`;
  }
  function restoreBanner() {
    if (!restoredDraft) return "";
    const summary = joined([clean(draft.place), draft.undecided ? "날짜 미정" : shortDates(draft.start, draft.end)]);
    return `<div class="ai-restore" role="status" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;padding:10px 12px;border:1px solid var(--outline-variant);border-radius:12px;background:var(--surface-container)">
      <p style="margin:0;font-size:.875rem;line-height:1.5;flex:1 1 220px">지난번 입력을 불러왔어요${summary ? ` (${escape(summary)})` : ""}</p>
      ${button("clear-draft", "비우기", "ai-text")}</div>`;
  }
  function formReady() {
    if (!clean(draft.place)) return false;
    return !!draft.undecided || (!!draft.start && !!draft.end && nights() !== null);
  }
  function syncSendHint() {
    const hint = footer?.querySelector("#ai-send-hint");
    if (hint) hint.hidden = formReady();
  }

  function answers() {
    const choice = key => [choices[key][0], choices[key][1] ? selected(key).join(", ") : draft[key]];
    const dates = duration(nights());
    return [
      [["어디로", draft.place], ["언제", draft.undecided ? `아직 미정 · ${dates}` :
        dates && `${draft.start} ~ ${draft.end} · ${dates}`], ["누구와", travelers()]],
      ["density", "rhythm", "transport", "walking", "budget"].map(choice),
      [choice("interests"), choice("food"), ["못 먹는 것·알레르기", draft.allergies], choice("shopping"), choice("atmosphere")],
      [["숙소", draft.hotel], ["항공편", joined([draft.arrival && `1일차 도착 ${draft.arrival}`,
        draft.departure && `마지막 날 출발 ${draft.departure}`])], ["이미 예약한 것", draft.booked],
        ["꼭 가고 싶은 곳", draft.include], ["빼고 싶은 곳", draft.exclude], choice("access"), choice("weather"), ["메모", draft.note]],
    ].map(group => group.map(([label, value]) => [label, clean(value)]).filter(([, value]) => value));
  }

  // 대화로 고친 뒤 마지막에 AI에게 보낼 한 줄. 프롬프트에도 같은 약속을 넣어 둔다.
  const FINAL_ASK = "지금까지 고친 내용을 모두 반영해서 최종 일정을 JSON 전체로 다시 줘";

  function prompt() {
    // The answers replace the prompt's blank "[내 요청]" form so the AI never sees an empty template.
    const rules = AI_PROMPT_TEXT.split("[내 요청]")[0].trimEnd();
    const lines = answers().flat().map(([label, value]) => `- ${label}: ${value}`).join("\n");
    return rules + "\n\n[내 요청 · 여행 조건]\n" + lines +
      "\n\n[대화로 고치기]\n내가 이어서 수정을 요청하면 반영해 줘. 내가 \"최종 일정\"을 달라고 하면 지금까지 고친 내용을 모두 반영한 전체 일정을 위 규칙의 JSON 형식 그대로, JSON만 다시 출력해 줘." +
      "\n\n위 규칙대로 JSON만 출력해 줘.";
  }

  function button(action, label, className = "ai-outline", name = "") {
    return `<button type="button" class="${className}" data-ai="${action}">${name ? icon(name) : ""}<span>${escape(label)}</span></button>`;
  }

  function field(key, label, { placeholder = "", type = "text", hint = "", required = false, multiline = false, error = "" } = {}) {
    const attrs = `id="ai-${key}" data-ai-field="${key}" placeholder="${escape(placeholder)}"${required ? ' aria-required="true"' : ""}
      ${hint || error ? `aria-describedby="${[hint && `ai-${key}-hint`, error && `ai-error-${error}`].filter(Boolean).join(" ")}"` : ""}`;
    return `<div class="ai-field"><label for="ai-${key}">${label}${required ? ' <small>필수</small>' : ""}</label>
      ${multiline ? `<textarea ${attrs} rows="3">${escape(draft[key])}</textarea>` :
        `<input ${attrs} type="${type}" value="${escape(draft[key])}">`}
      ${hint ? `<small id="ai-${key}-hint">${hint}</small>` : ""}</div>`;
  }

  function chips(key) {
    const [label, multi, values] = choices[key];
    return `<fieldset class="ai-question" data-ai-group="${key}"><legend>${label}${multi ? ' <small>여러 개 선택</small>' : ""}</legend>
      <div class="ai-chips">${values.map((value, index) => `<button type="button" class="ai-chip" data-ai="chip" data-index="${index}" aria-pressed="false">
        ${icon("check")}<span>${value}</span></button>`).join("")}</div></fieldset>`;
  }

  function stepper(key, label, unit, min, max) {
    return `<fieldset class="ai-question"><legend>${label}</legend><div class="ai-stepper" data-ai-stepper="${key}" data-min="${min}" data-max="${max}">
      <button type="button" data-ai="step-down" aria-label="${label} 줄이기">${icon("remove")}</button>
      <output data-ai-count data-unit="${unit}" aria-live="polite"></output>
      <button type="button" data-ai="step-up" aria-label="${label} 늘리기">${icon("add")}</button>
      ${key === "people" ? button("clear-people", "인원 초기화", "ai-text") : ""}</div></fieldset>`;
  }

  function section(index, content) {
    return `<section class="ai-section" aria-labelledby="ai-section-${index}" hidden><h2 id="ai-section-${index}" tabindex="-1">${groups[index]}</h2>${content}</section>`;
  }

  function formHtml() {
    return `${pendingBanner()}${section(0, `${restoreBanner()}<p class="ai-handoff">여행 조건을 고르면 AI에 보낼 요청 문구를 만들어요. 받은 답을 붙여넣으면 XO Trip에 일정이 들어와요.</p>
        ${field("place", "어디로", { placeholder: "도쿄, 요코하마", required: true, error: "place" })}
        <p class="ai-error" id="ai-error-place" role="alert" hidden></p>
        <fieldset class="ai-question"><legend>언제 <small>필수</small></legend>
          <div class="ai-pair" data-ai-dates>
            ${field("start", "출발", { type: "date", error: "dates" })}
            ${field("end", "도착", { type: "date", hint: "여행 마지막 날", error: "dates" })}
          </div>
          <label class="ai-inline"><input type="checkbox" data-ai-field="undecided">아직 미정</label>
          <div data-ai-nights hidden>${stepper("nights", "몇 박", "박", 0, Infinity)}</div>
          <p class="ai-error" id="ai-error-dates" role="alert" hidden></p>
        </fieldset>
        ${chips("companion")}${stepper("people", "인원 (직접 수정)", "명", 1, 20)}
        <div data-ai-ages hidden>${field("ages", "아이 나이", { placeholder: "5, 8" })}</div>`)}
      ${section(1, ["density", "rhythm", "transport", "walking", "budget"].map(chips).join(""))}
      ${section(2, chips("interests") + chips("food") + field("allergies", "못 먹는 것·알레르기") + chips("shopping") + chips("atmosphere"))}
      ${section(3, `${field("hotel", "숙소", { placeholder: "지역 또는 예약한 호텔 이름" })}
        <fieldset class="ai-question"><legend>항공편</legend><div class="ai-pair">
          ${field("arrival", "도착 시각", { type: "time", hint: "1일차" })}
          ${field("departure", "출발 시각", { type: "time", hint: "마지막 날" })}</div></fieldset>
        ${field("booked", "이미 예약한 것", { multiline: true, placeholder: "식당·공연·투어 이름과 예약 시각" })}
        ${field("include", "꼭 가고 싶은 곳")}${field("exclude", "빼고 싶은 곳")}
        ${chips("access")}${chips("weather")}${field("note", "메모")}`)}
      ${section(4, '<div class="ai-review"></div>')}`;
  }

  function updateForm() {
    wizard.querySelector("[data-ai-field=undecided]").checked = !!draft.undecided;
    wizard.querySelector("[data-ai-dates]").hidden = !!draft.undecided;
    wizard.querySelector("[data-ai-nights]").hidden = !draft.undecided;
    for (const input of wizard.querySelectorAll("[data-ai-dates] input")) {
      input.setAttribute("aria-required", String(!draft.undecided));
    }
    wizard.querySelector("[data-ai-ages]").hidden = draft.companion !== family;
    wizard.querySelectorAll("[data-ai-group]").forEach(group => {
      const key = group.dataset.aiGroup;
      const [, multi, values] = choices[key];
      group.querySelectorAll("button").forEach(chip => {
        const value = values[chip.dataset.index];
        chip.setAttribute("aria-pressed", multi ? selected(key).includes(value) : draft[key] === value);
      });
    });
    wizard.querySelectorAll("[data-ai-stepper]").forEach(control => {
      const { aiStepper: key, min, max } = control.dataset;
      const value = key === "people" ? people() : nights();
      const output = control.querySelector("output");
      output.value = value === null ? "선택 안 함" : value === 0 ? "당일" : value + output.dataset.unit;
      control.querySelector("[data-ai=step-down]").disabled = value === null || value <= Number(min);
      control.querySelector("[data-ai=step-up]").disabled = value !== null && value >= Number(max);
      const clear = control.querySelector("[data-ai=clear-people]");
      if (clear) clear.hidden = draft.people == null;
    });
    wizard.querySelector(".ai-review").innerHTML = answers().map((rows, index) => rows.length ? `
      <div class="ai-review-group"><div><h3>${groups[index]}</h3>
        <button type="button" class="ai-text" data-ai="edit" data-index="${index}" aria-label="${groups[index]} 수정">수정</button></div>
        <dl>${rows.map(([label, value]) => `<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`).join("")}</dl></div>` : "").join("");
    syncSendHint();
  }

  function validate(show = true) {
    const place = wizard.querySelector("#ai-place");
    const start = wizard.querySelector("#ai-start");
    const end = wizard.querySelector("#ai-end");
    const missingDates = !draft.undecided && (!draft.start || !draft.end);
    const wrongOrder = !draft.undecided && !missingDates && nights() === null;
    const issues = [
      ["place", place, clean(draft.place) ? "" : "여행지를 입력해 주세요", [place]],
      ["dates", draft.start ? end : start, missingDates ? "출발일과 도착일을 선택해 주세요" :
        wrongOrder ? "도착일은 출발일과 같거나 이후여야 해요" : "",
        [start, end].filter(input => !input.value || (input === end && wrongOrder))],
    ];
    for (const [key, input, message, invalid] of issues) {
      const error = wizard.querySelector("#ai-error-" + key);
      if (!show && error.hidden) continue;
      error.hidden = !message;
      error.textContent = message;
      for (const control of key === "dates" ? [start, end] : [input]) {
        if (message && invalid.includes(control)) control.setAttribute("aria-invalid", "true");
        else control.removeAttribute("aria-invalid");
      }
    }
    const first = issues.find(([, , message]) => message);
    if (show && first) {
      if (step !== 0) goTo(0);
      first[1].focus({ preventScroll: true });
      first[1].scrollIntoView({ block: "center" });
    }
    return !first;
  }

  function goTo(index, focus = true) {
    step = index;
    scroller.querySelectorAll(".ai-section").forEach((section, i) => { section.hidden = i !== step; });
    progress.querySelectorAll("button").forEach((control, i) => {
      if (i === step) control.setAttribute("aria-current", "step");
      else control.removeAttribute("aria-current");
    });
    renderFooter();
    scroller.scrollTop = 0;
    if (focus) wizard.querySelector("#ai-section-" + step).focus({ preventScroll: true });
  }

  function renderFooter() {
    const previous = step > 0 ? button("previous", "이전") : "";
    if (step < groups.length - 1) {
      footer.innerHTML = `<div class="ai-step-actions">${previous}${button("next", "다음", "ai-primary")}</div>`;
      return;
    }
    const target = currentAiTarget();
    const signedIn = !!(globalThis.XO_CLOUD && XO_CLOUD.session());
    const sendAction = button("send", target.url ? `${target.label}로 보내기` : "요청 문구 복사하기",
      signedIn ? "ai-outline" : "ai-primary", target.url ? "open_in_new" : "content_copy");
    const details = summary => `<details class="ai-target"><summary>${summary}${icon("chevron_down")}</summary>
      <div class="ai-target-list">${AI_TARGETS.map(t => `<button type="button" data-ai="target" data-key="${t.key}" aria-pressed="${t.key === target.key}">
        ${t.label}${t.key === target.key ? icon("check") : ""}</button>`).join("")}</div></details>`;
    const sendHint = `<p class="ai-handoff" id="ai-send-hint"${formReady() ? " hidden" : ""}>여행지와 날짜를 입력하면 AI에 보낼 수 있어요. 날짜가 정해지지 않았다면 ‘아직 미정’을 선택하세요.</p>`;
    // 로그인돼 있으면 주 버튼은 서버 'AI에게 보내기', 다른 AI 앱으로 넘기는 방식은 아래 보조 영역으로 남긴다(규격 5장).
    footer.innerHTML = signedIn
      ? `<div class="ai-step-actions">${previous}${button("direct", "AI에게 보내기", "ai-primary")}</div>
        ${sendHint}
        ${details(`다른 AI 앱 · ${target.label}`)}
        <div class="ai-step-actions">${sendAction}</div>`
      : `${details(`사용할 AI · ${target.label}`)}
        ${sendHint}
        <div class="ai-step-actions">${previous}${sendAction}</div>
        <p class="ai-handoff" style="margin:6px 0 0">로그인하면 버튼 하나로 바로 만들어요</p>`;
  }

  function showForm(index = step) {
    view = "form";
    wizard.querySelector("[data-ai=reset]").hidden = false;
    progress.hidden = false;
    footer.hidden = false;
    scroller.innerHTML = formHtml();
    updateForm();
    goTo(index, index !== 0);
  }

  function externalLink(target, prompt) {
    return target.url ? `<a class="ai-outline" href="${escape(aiChatUrl(target, prompt))}" target="_blank" rel="noopener">${icon("open_in_new")}${target.label} 열기</a>` : "";
  }

  function showWaiting(message = "") {
    view = "waiting";
    wizard.querySelector("[data-ai=reset]").hidden = true;
    progress.hidden = true;
    footer.hidden = true;
    const target = AI_TARGETS.find(t => t.key === pending?.target) || currentAiTarget();
    scroller.innerHTML = `<div class="ai-waiting"><h2 tabindex="-1">답변을 복사한 뒤 돌아오세요</h2>
      ${message ? `<p role="status">${escape(message)}</p>` : ""}<p>${pasteHint}</p>
      <p class="ai-tip">AI와 대화로 일정을 고쳐도 돼요. 다 고친 뒤 “최종 일정 전체로 다시 줘”라고 하고, 그 마지막 답만 복사해 오세요.</p>
      ${button("copy-final", "‘최종 일정 다시 줘’ 복사", "ai-text", "content_copy")}
      ${button("paste", "붙여넣기", "ai-primary", "content_paste")}
      ${button("recopy", "요청 다시 복사", "ai-outline", "content_copy")}${pending?.showLink ? externalLink(target) : ""}
      ${button("review", "확인으로 돌아가기", "ai-text")}</div>`;
    scroller.scrollTop = 0;
  }

  function open(index) {
    if (!wizard) {
      wizard = document.createElement("dialog");
      wizard.className = "ai-wizard";
      wizard.setAttribute("aria-labelledby", "ai-wizard-title");
      wizard.innerHTML = `<div class="ai-layout"><header class="ai-header">
        <button type="button" class="ai-icon-btn" data-ai="back" aria-label="뒤로가기">${icon("arrow_back")}</button>
        <h1 id="ai-wizard-title" tabindex="-1">AI로 여행 만들기</h1>${button("reset", "초기화", "ai-text")}</header>
        <nav class="ai-progress" aria-label="여행 계획 단계">${groups.map((label, index) =>
          `<button type="button" data-ai="jump" data-index="${index}">${label}</button>`).join("")}</nav>
        <div class="ai-scroll"></div><footer class="ai-footer"></footer></div>`;
      document.body.append(wizard);
      scroller = wizard.querySelector(".ai-scroll");
      progress = wizard.querySelector(".ai-progress");
      footer = wizard.querySelector(".ai-footer");
      wizard.addEventListener("click", handleWizardClick);
      wizard.addEventListener("input", event => {
        const control = event.target;
        if (!control.dataset.aiField) return;
        draft[control.dataset.aiField] = control.type === "checkbox" ? control.checked : control.value;
        write(draftKey, draft);
        updateForm();
        validate(false);
      });
      wizard.addEventListener("close", () => {
        if (wizard.open || !returnFocus) return;
        if (returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
        if (view === "form" && Object.values(read(draftKey) || {}).some(value =>
          Array.isArray(value) ? value.length : value !== "" && value !== false && value != null)) {
          toast("입력한 내용은 저장됐어요. 다시 열면 이어서 작성할 수 있어요.");
        }
      });
      window.visualViewport?.addEventListener("resize", updateKeyboard);
      wizard.addEventListener("focusin", updateKeyboard);
      wizard.addEventListener("focusout", () => requestAnimationFrame(updateKeyboard));
    }
    if (!wizard.open) {
      returnFocus = document.activeElement;
      wizard.showModal();
    }
    // 항상 조건 폼부터 연다. 아까 보낸 요청이 있으면 폼 위 배너로만 알려 준다(예전엔 대기 화면으로 넘어갔다).
    restoredDraft = draftFilled();
    seedDraft();
    showForm(index);
    if (view !== "form" || step === 0) wizard.querySelector("#ai-wizard-title").focus({ preventScroll: true });
  }

  function updateKeyboard() {
    if (!wizard.open) return;
    const viewport = window.visualViewport;
    const editing = document.activeElement?.matches('input:not([type="checkbox"]), textarea');
    const keyboard = editing && viewport && window.innerHeight - viewport.height > 120;
    wizard.classList.toggle("ai-keyboard", !!keyboard);
    if (keyboard) {
      wizard.style.height = `${viewport.height}px`;
      document.activeElement.scrollIntoView({ block: "nearest" });
    } else wizard.style.removeProperty("height");
  }

  function showSheet(title, lead, body, actions, onDismiss) {
    if (!sheet) {
      sheet = document.createElement("dialog");
      sheet.className = "ai-sheet";
      sheet.setAttribute("aria-labelledby", "ai-sheet-title");
      document.body.append(sheet);
      sheet.addEventListener("close", () => {
        if (sheet.open) return;
        const dismiss = sheetDismiss;
        sheetDismiss = null;
        dismiss?.();
      });
      sheet.addEventListener("click", handleSheetClick);
      sheet.addEventListener("submit", event => {
        if (!event.target.matches(".ai-paste-form")) return;
        event.preventDefault();
        const { mode, text } = event.target.elements;
        try { preview(parse(text.value, mode.value), mode.value, text.value, "manual"); }
        catch { showPasteError(); }
      });
      sheet.addEventListener("change", async event => {
        const control = event.target;
        const file = control.matches("[data-ai-file]") && control.files[0];
        if (!file) return;
        try {
          if (file.size > 4 * 1024 * 1024) throw new Error("4MB 이하 일정 파일을 선택해 주세요.");
          const raw = await file.text();
          if (sheet.open && control.isConnected) preview(parse(raw, "received"), "received", raw, "file");
        } catch (error) {
          if (sheet.open && control.isConnected) {
            sheet.querySelector(".ai-inline-error.ai-error").textContent = file.size > 4 * 1024 * 1024 ?
              "4MB 이하 일정 파일을 선택해 주세요." : "일정 파일을 읽을 수 없어요.";
          }
        } finally { control.value = ""; }
      });
    }
    sheetDismiss = onDismiss;
    sheet.innerHTML = `<header class="ai-sheet-head"><h2 id="ai-sheet-title" tabindex="-1">${title}</h2>${lead}</header>
      <div class="ai-sheet-body">${body}</div><footer class="ai-sheet-actions"${actions ? "" : " hidden"}>${actions}</footer>`;
    if (!sheet.open) sheet.showModal();
    sheet.querySelector("h2").focus({ preventScroll: true });
  }

  function dismissSheet() {
    const dismiss = sheetDismiss;
    sheetDismiss = null;
    sheet.close();
    dismiss?.();
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    const dialog = sheet?.open ? sheet : wizard?.open ? wizard : document.body;
    return copyToClipboard(text, dialog, false);
  }

  function copyFallback(text, request) {
    showSheet("요청 문구 복사하기", "", `<p>자동으로 복사하지 못했어요. 아래 내용을 길게 눌러 복사해 주세요.</p>
      <div class="ai-field"><label for="ai-manual-copy">복사할 내용</label>
      <textarea id="ai-manual-copy" rows="8" readonly>${escape(text)}</textarea></div>`,
      request ? button("copied", "복사했어요", "ai-primary") + button("sheet-close", "닫기") : button("sheet-close", "닫기"));
    sheet.querySelector("textarea").select();
  }

  let manualRequest;
  async function send() {
    if (sending || !validate()) return;
    sending = true;
    const target = currentAiTarget();
    const text = prompt();
    const sendButton = wizard.querySelector("[data-ai=send]");
    sendButton.disabled = true;
    try {
      const request = { text, target: target.key };
      if (!await copy(text)) {
        manualRequest = request;
        copyFallback(text, request);
        return;
      }
      afterCopy(request);
    } finally {
      sending = false;
      sendButton.disabled = false;
    }
  }

  // 로그인돼 있을 때: 서버(ai-ask Edge Function)가 여행 틀과 하루 일정을 나눠 만든다.
  // 규격: docs/review/ai-structure-spec-2026-12-02.md 4·7장
  const FATAL_CODES = new Set(["login", "not_allowed", "update_app", "bad_request", "rules",
    "total_limit", "user_limit", "attempt_limit", "cancelled"]);

  function isCancelled(error) { return !!error && error.code === "cancelled"; }
  function isFatal(error) { return !!error && FATAL_CODES.has(error.code); }

  function errorMessage(error) {
    if (error instanceof SyntaxError) return "AI 답을 읽지 못했어요. 다시 시도해 주세요";
    if (error && error.code === "network") return "AI 서버에 연결하지 못했어요";
    return XO_AI_CALL.message(error && error.code);
  }

  function ensureLive(ui) {
    if (ui && ui.signal.aborted) throw { status: 0, code: "cancelled" };
  }

  function todayIso() {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")].join("-");
  }

  function addDaysIso(iso, count) {
    const date = new Date(iso + "T00:00:00Z");
    if (Number.isNaN(date.getTime())) return iso;
    date.setUTCDate(date.getUTCDate() + count);
    return date.toISOString().slice(0, 10);
  }

  // 날짜·요일은 모델의 날짜 함수로 만든다. AI 에게 맡기지 않는다.
  function tripDayList() {
    const count = Math.max(0, Number.isInteger(nights()) ? nights() : 1);
    const start = /^\d{4}-\d{2}-\d{2}$/.test(clean(draft.start)) ? clean(draft.start) : todayIso();
    const end = /^\d{4}-\d{2}-\d{2}$/.test(clean(draft.end)) ? clean(draft.end) : addDaysIso(start, count);
    try {
      if (typeof model !== "undefined" && model && typeof model.newTrip === "function") {
        return model.newTrip({ place: clean(draft.place), startDate: start, endDate: end }).days
          .map(day => ({ index: day.index, date: day.date, weekday: day.weekday }));
      }
    } catch { /* 날짜 계산 실패 시 아래 한 일차로 */ }
    return [{ index: 1, date: start, weekday: "" }];
  }

  function tripConditions() {
    const days = tripDayList();
    return {
      place: clean(draft.place),
      startDate: days.length ? days[0].date : "",
      endDate: days.length ? days[days.length - 1].date : "",
      days,
      density: clean(draft.density) || "보통",
      interests: selected("interests"),
      travelers: travelers(),
      stay: clean(draft.hotel),
    };
  }

  function createJob() {
    const conditions = tripConditions();
    const days = conditions.days.map(day => ({ ...day }));
    return {
      conditions: { ...conditions, days },
      days,
      meta: null,
      dayItems: days.map(() => undefined),
      previousTitles: [],
    };
  }

  function parseMeta(answer) {
    const data = JSON.parse(extractJson(answer));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new SyntaxError("trip_meta");
    data.items = [];
    return data;
  }

  // 그날 답을 코드로 바로잡는다(앱 normalizeDayItems 와 같은 규칙) — day 는 요청한 일차로,
  // id 는 d{day}-{두자리 순번} 으로 다시 매겨 일차끼리 겹치지 않게 한다.
  function parseDayItems(answer, dayIndex) {
    const data = JSON.parse(extractJson(answer));
    const items = Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : null;
    if (!items) throw new SyntaxError("trip_day");
    const out = [];
    items.forEach(item => {
      if (!item || typeof item !== "object") return;
      const title = clean(item.title);
      const time = clean(item.time);
      if (!title || !time) return; // 제목·시각이 없는 항목은 버린다.
      item.day = dayIndex;
      item.title = title;
      item.id = `d${dayIndex}-${String(out.length + 1).padStart(2, "0")}`;
      if (!clean(item.cat)) item.cat = "ETC";
      out.push(item);
    });
    return out;
  }

  function parseFixItems(answer) {
    try {
      const data = JSON.parse(extractJson(answer));
      return Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : null;
    } catch { return null; }
  }

  function mergeItems(job) {
    const items = [];
    job.dayItems.forEach(list => { if (Array.isArray(list)) items.push(...list); });
    return items;
  }

  // 받은 일정의 items 를 합치고 날짜는 앱이 계산한 값으로 바로잡는다.
  function buildTripData(job) {
    const data = { ...job.meta, items: mergeItems(job) };
    const answers = new Map((Array.isArray(job.meta.days) ? job.meta.days : [])
      .map(day => [Number(day && day.index), day]));
    data.days = job.conditions.days.map(day => {
      const answer = answers.get(day.index) || {};
      return { ...day, headline: clean(answer.headline), summary: clean(answer.summary) };
    });
    data.startDate = job.conditions.startDate;
    data.endDate = job.conditions.endDate;
    return data;
  }

  async function fillItems(items, languageCode, signal) {
    if (!globalThis.XO_GEO || !Array.isArray(items) || !items.length) return;
    await XO_GEO.fillItems(items, { languageCode, signal });
  }

  // 한 일차. 실패하면 한 번 더, 그래도 실패면 null 로 두고 계속.
  async function makeDay(job, day, index, call) {
    const categories = Array.isArray(job.meta && job.meta.categories)
      ? job.meta.categories.filter(item => item && item.key).map(item => ({ key: item.key, label: item.label || item.key }))
      : undefined;
    const data = {
      ...job.conditions,
      day: day.index,
      date: day.date,
      weekday: day.weekday,
      stay: job.conditions.stay,
      categories,
      previousTitles: job.previousTitles.slice(-60),
    };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const items = parseDayItems(await call("trip_day", data, ""), day.index);
        job.previousTitles.push(...items.map(item => clean(item.title)).filter(Boolean));
        job.dayItems[index] = items;
        return items;
      } catch (error) {
        if (isCancelled(error) || isFatal(error)) throw error;
      }
    }
    job.dayItems[index] = null;
    return null;
  }

  async function direct() {
    if (sending || !validate()) return;
    sending = true;
    try { await runJob(createJob()); }
    finally { sending = false; }
  }

  async function directRetry(job) {
    if (sending) return;
    sending = true;
    try { await runJob(job); }
    finally { sending = false; }
  }

  // 실패한 단계부터 이어서 만든다. 이미 받은 일차는 다시 부르지 않는다.
  async function runJob(job) {
    const ui = XO_AI_PROGRESS.open({
      title: "AI가 여행을 만들고 있어요",
      steps: ["여행 틀", ...job.days.map(day => `${day.index}일차`)],
    });
    const call = (mode, data, request) => XO_AI_CALL.call(mode, data, request, { signal: ui.signal });
    try {
      if (!job.meta) {
        ui.step(0);
        job.meta = parseMeta(await call("trip_meta", job.conditions, ""));
      }
      for (let index = 0; index < job.days.length; index += 1) {
        if (job.dayItems[index] !== undefined) continue;
        ui.step(index + 1);
        const dayItems = await makeDay(job, job.days[index], index, call);
        // 그 일차 답을 받은 직후 그 일차 항목만 좌표를 구한다(전체를 한 번에 넘기지 않는다).
        if (dayItems) {
          await fillItems(dayItems, clean(job.meta.languageCode), ui.signal);
          ensureLive(ui);
        }
      }
      ui.step(job.days.length + 1, "위치 확인");
      const items = mergeItems(job);
      let flagged = XO_AI_CHECK.check(items, { newTrip: true }).flagged;
      // 다시 묻기는 고칠 수 있는 이유만, 최대 2번. 같은 것이 남으면 멈춘다.
      for (let round = 0; round < 2; round += 1) {
        const retry = XO_AI_CHECK.retryable(flagged);
        if (!retry.length) break;
        ui.step(job.days.length + 2, "다시 확인");
        let fixed;
        try {
          fixed = parseFixItems(await call("fix",
            XO_AI_CHECK.fixData(clean(job.conditions.place), items, retry), ""));
        } catch (error) {
          if (isCancelled(error) || isFatal(error)) throw error;
          break;
        }
        if (!fixed) break;
        const changed = XO_AI_CHECK.mergeFix(items, fixed);
        if (!changed.length) break;
        await fillItems(items.filter(item => changed.includes(item.id)), clean(job.meta.languageCode), ui.signal);
        ensureLive(ui);
        const next = XO_AI_CHECK.check(items, { newTrip: true }).flagged;
        const same = XO_AI_CHECK.sameAsBefore(flagged, next);
        flagged = next;
        if (same) break;
      }
      ensureLive(ui);
      const data = buildTripData(job);
      const trip = model.parseTrip(data);
      ui.close();
      preview({ data, trip, flagged: flagged.length }, "new", "", "server", { job });
    } catch (error) {
      if (isCancelled(error) || ui.signal.aborted) { ui.close(); return; }
      ui.fail(errorMessage(error), () => directRetry(job));
    }
  }

  // 미리보기의 "그날만 다시" — 실패한 그 일차만 서버에 다시 묻는다.
  async function retryDay(dayIndex) {
    const current = previewed;
    const job = current && current.job;
    if (!job || sending) return;
    const index = job.days.findIndex(day => day.index === dayIndex);
    if (index < 0 || job.dayItems[index] !== null) return;
    sending = true;
    const ui = XO_AI_PROGRESS.open({
      title: "AI가 일정을 만들고 있어요",
      steps: [`${dayIndex}일차`, "위치 확인"],
    });
    const call = (mode, data, request) => XO_AI_CALL.call(mode, data, request, { signal: ui.signal });
    try {
      const items = await makeDay(job, job.days[index], index, call);
      if (!items) { ui.fail(`${dayIndex}일차를 만들지 못했어요`, () => retryDay(dayIndex)); return; }
      ui.step(1);
      await fillItems(items, clean(job.meta.languageCode), ui.signal);
      ensureLive(ui);
      const data = buildTripData(job);
      const flagged = XO_AI_CHECK.check(data.items, { newTrip: true }).flagged;
      const trip = model.parseTrip(data);
      ui.close();
      preview({ data, trip, flagged: flagged.length }, current.mode, current.raw, "server", { job });
    } catch (error) {
      if (isCancelled(error)) { ui.close(); return; }
      ui.fail(errorMessage(error), () => retryDay(dayIndex));
    } finally { sending = false; }
  }

  function afterCopy(request) {
    setPending(request);
    const target = AI_TARGETS.find(t => t.key === request.target);
    const paste = target.url ? `${target.label}에 붙여넣고 보내세요.` : "사용할 AI에 붙여넣고 보내세요.";
    const message = `요청 문구를 복사했어요. ${paste}`;
    if (!read(introKey)) {
      showWaiting();
      write(introKey, true);
      showSheet("요청 문구를 복사했어요", "", `<ol class="ai-instructions">
        <li>${paste}<br><span class="meta">${escape(aiLoginHint(request.target))}</span></li>
        <li>마음에 안 들면 그 AI와 계속 대화하며 고치세요. 예: “2일차는 쇼핑을 줄여 줘”, “아이와 가니까 더 여유롭게”.</li>
        <li>다 정해졌으면 AI에게 “${FINAL_ASK}”라고 보내세요. ${button("copy-final", "이 문구 복사", "ai-text", "content_copy")}</li>
        <li>그 마지막 답을 전체 복사해서 XO Trip으로 돌아오면 일정을 찾아 미리 보여 드려요.</li></ol>`,
        target.url ? externalLink(target, request.text) : button("sheet-close", "확인", "ai-primary"));
      return;
    }
    let tab;
    if (target.url) {
      try { tab = window.open("about:blank", "_blank"); } catch {}
      if (tab) {
        tab.opener = null;
        tab.location.replace(aiChatUrl(target, request.text));
      } else setPending({ ...request, showLink: true });
    }
    showWaiting(message);
    wizard.querySelector(".ai-waiting h2").focus({ preventScroll: true });
    if (sheet?.open) dismissSheet();
  }

  function parse(raw, mode) {
    if (!raw.trim() || isAiPrompt(raw)) throw new SyntaxError(formatError);
    const data = JSON.parse(extractJson(raw));
    if (mode === "received" && !Array.isArray(data?.items) && !Array.isArray(data?.days)) {
      throw new SyntaxError("일정 파일을 읽을 수 없어요.");
    }
    // 적용 전에 거리·시간 겹침을 코드로 검사한다(지어낸 장소 걸러내기).
    const flagged = globalThis.XO_AI_CHECK && data && Array.isArray(data.items)
      ? globalThis.XO_AI_CHECK.check(data.items, { newTrip: true }).flagged.length
      : 0;
    const trip = model.parseTrip(data);
    if (mode !== "received" && !trip.items.length) throw new SyntaxError(formatError);
    return { data, trip, flagged };
  }

  // AI 답은 설명문이나 ```json 울타리로 감싸 오기도 한다. JSON 객체만 꺼낸다.
  // 따옴표는 그대로 parse 해 보고, 실패할 때만 둥근 따옴표·복사용 이스케이프를 고친다.
  function extractJson(raw) {
    let text = String(raw).trim();
    const fence = text.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
    if (fence && fence[1].includes("{")) text = fence[1].trim();
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) text = text.slice(start, end + 1);
    if (isJsonText(text)) return text;
    const straight = text.replace(/[“”]/g, '"');
    if (isJsonText(straight)) return straight;
    // ChatGPT 의 '복사' 버튼은 마크다운으로 복사해 \[ \] \_ 처럼 \ 를 붙인다.
    const plain = straight.replace(/\\([\[\]_*#`~>+\-.!(){}|])/g, "$1");
    if (isJsonText(plain)) return plain;
    return text;
  }

  function isJsonText(value) {
    try { JSON.parse(value); return true; } catch { return false; }
  }

  function fingerprint(raw) {
    let hash = 0;
    for (let i = 0; i < raw.length; i++) hash = Math.imul(31, hash) + raw.charCodeAt(i) | 0;
    return `${raw.length}:${hash}`;
  }

  let previewed;
  function preview(result, entryMode, raw, source, extra) {
    const { trip } = result;
    const mode = entryMode === "edit" && !isAiEdit(raw, trip) ? "new" : entryMode;
    const days = new Map(trip.days.map(d => [d.index, []]));
    for (const item of trip.items) {
      if (!days.has(item.day)) days.set(item.day, []);
      days.get(item.day).push(item);
    }
    // 서버가 만들지 못한 일차는 미리보기에서 바로 다시 부를 수 있게 한다.
    const job = extra && extra.job;
    const failed = new Set();
    if (job) job.days.forEach((day, index) => { if (job.dayItems[index] === null) failed.add(day.index); });
    const rows = [...days].sort(([a], [b]) => a - b).map(([index, items]) => {
      if (failed.has(index)) {
        return `<li><strong>${index}일차 · 만들지 못함</strong>
          <span>${index}일차를 만들지 못했어요</span>
          <button type="button" class="ai-outline" data-ai="retry-day" data-day="${index}" style="margin-top:6px;min-height:44px">그날만 다시</button></li>`;
      }
      const first = [...items].sort((a, b) => (model.itemMinutes(a) ?? Infinity) - (model.itemMinutes(b) ?? Infinity))[0];
      return `<li><strong>${index}일차 · ${items.length}곳</strong>
        <span>${first ? `첫 일정 ${escape(joined([first.time, first.title], " "))}` : "예정된 일정 없음"}</span></li>`;
    }).join("");
    const title = mode === "received" ? "받은 일정 미리보기" : "AI가 만든 일정을 찾았어요";
    const flaggedItems = trip.items.filter(item => String(item.flag || "").trim());
    const flaggedNote = flaggedItems.length
      ? `<div class="flag-preview">
        <p class="flag-preview-title">확인이 필요한 곳 ${flaggedItems.length}곳</p>
        <p class="meta">AI가 확인하지 못했거나 위치가 이상한 곳이에요. 적용한 뒤 지도에서 확인하고 [확인했어요]를 눌러 주세요.</p>
        <ul class="flag-preview-list">${flaggedItems.map(item => `<li><strong>${item.day}일차 · ${escape(item.title)}</strong><span class="meta">${escape(item.flag)}</span></li>`).join("")}</ul>
      </div>`
      : "";
    previewed = { ...result, mode, raw, job: job || null };
    showSheet(title, `<p class="ai-trip-name">${escape(trip.title)}</p>
      <p class="ai-sheet-meta">${escape(joined([trip.dateRange, `${days.size}일 · 일정 ${trip.items.length}건`]))}</p>`,
      `${flaggedNote}<ul class="ai-day-list">${rows}</ul>`,
      `<p class="ai-inline-error ai-error" role="alert"></p>${button("apply", mode === "edit" ? "현재 일정에 적용" : "적용", "ai-primary")}
      ${mode === "new" ? button("retry", "다시 요청") : ""}${button("sheet-close", "닫기")}`,
      () => {
        if (mode === "new" && pending) setPending({ ...pending, seen: fingerprint(raw.trim()) });
        if (source === "file") received();
        else if (mode === "new" && wizard?.open && view === "waiting") {
          wizard.querySelector("[data-ai=paste]").focus({ preventScroll: true });
        }
        else if (source === "manual") {
          openPaste(entryMode, raw);
          sheet.querySelector("[type=submit]").focus({ preventScroll: true });
        } else if (wizard?.open) wizard.querySelector("[data-ai=paste]")?.focus({ preventScroll: true });
      });
  }

  function apply(control) {
    control.disabled = true;
    const { data, trip, mode } = previewed;
    if (mode === "edit") {
      if (!applyAiEdit(data, trip)) {
        control.disabled = false;
        sheet.querySelector(".ai-inline-error.ai-error").textContent = "일정을 저장하지 못했어요. 다시 시도해 주세요.";
        return;
      }
      sheetDismiss = null;
      sheet.close();
      return;
    }
    let created;
    try { created = importTripAsNew(data, { quiet: true }); } catch {}
    if (!created) {
      control.disabled = false;
      sheet.querySelector(".ai-inline-error.ai-error").textContent = "일정을 저장하지 못했어요. 다시 시도해 주세요.";
      return;
    }
    if (mode === "new") setPending(null);
    sheetDismiss = null;
    sheet.close();
    if (wizard?.open) { returnFocus = null; wizard.close(); }
    closeSheet();
    closeDialog();
    const announce = () => {
      if (route() !== "schedule") return;
      const scheduleTitle = document.querySelector("#content h2.day-title") || document.querySelector("#topbar-title");
      scheduleTitle.setAttribute("tabindex", "-1");
      scheduleTitle.focus({ preventScroll: true });
      if (mode !== "new") { toast(`"${created.title}" 여행을 추가했어요`); return; }
      const dates = duration(nightsBetween(created.startDate, created.endDate));
      const message = created.place && dates ? `${created.place} ${dates}` : created.title;
      const banner = document.createElement("div");
      banner.id = "ai-success";
      banner.className = "ai-success";
      banner.setAttribute("role", "status");
      document.querySelector("#ai-success")?.remove();
      document.querySelector("#content").before(banner);
      banner.innerHTML = `${icon("check_circle")}<span>${escape(message)} 일정을 만들었어요</span>`;
      setTimeout(() => banner.remove(), 1600);
    };
    if (location.hash === "#schedule") {
      navigate("schedule");
      announce();
    } else {
      window.addEventListener("hashchange", announce, { once: true });
      navigate("schedule");
    }
  }

  function openPaste(mode, initial = "", problem = false) {
    const answer = mode !== "received";
    showSheet(answer ? "AI 답 붙여넣기" : "일정 붙여넣기", "", `
      <form id="ai-paste-form" class="ai-paste-form">
        <input type="hidden" name="mode" value="${mode}">
        <p>${answer ? pasteHint : "받은 일정 내용을 붙여넣어 주세요."}</p>
        <div class="ai-field"><label for="ai-answer">${answer ? "AI 답변" : "일정"}</label>
          <textarea id="ai-answer" name="text" aria-describedby="ai-paste-error" rows="7">${escape(initial)}</textarea></div>
        <div id="ai-paste-error" class="ai-error" role="alert"></div>
        <div class="ai-correction" hidden><p>${correction}</p>
          ${button("correction", "다시 요청 문구 복사", "ai-outline", "content_copy")}
          ${externalLink(AI_TARGETS.find(t => t.key === pending?.target) || currentAiTarget(), pending?.text)}<p role="status"></p></div>
      </form>`, `<button type="submit" class="ai-primary" form="ai-paste-form">미리보기</button>${button("sheet-close", "닫기")}`,
    mode === "received" ? received : undefined);
    if (problem) showPasteError();
  }

  function showPasteError() {
    const form = sheet.querySelector(".ai-paste-form");
    const answer = form.elements.mode.value !== "received";
    form.querySelector("#ai-paste-error").textContent = answer ? formatError : "일정을 읽을 수 없어요. 받은 일정 내용을 확인해 주세요.";
    form.querySelector(".ai-correction").hidden = !answer;
    form.elements.text.setAttribute("aria-invalid", "true");
    form.elements.text.focus();
  }

  function received() {
    showSheet("받은 일정 열기", "", `<div class="ai-entry-actions">
      ${button("received-paste", "일정 붙여넣기", "ai-outline", "content_paste")}
      <label class="ai-outline ai-file">${icon("folder_open")}일정 파일 선택<input type="file" accept=".json,application/json" data-ai-file></label>
      <p class="ai-inline-error ai-error" role="alert"></p></div>`, button("sheet-close", "닫기"));
  }

  async function paste(mode = pending ? "new" : "edit") {
    let raw = "";
    try { raw = await navigator.clipboard.readText(); } catch {}
    // "AI에게 부탁" 답(패치)이면 일정 전체를 덮어쓰지 않고 바뀌는 것만 미리보기로 보낸다.
    if (globalThis.XO_AI_PATCH?.isPatch(raw)) {
      if (sheet?.open) dismissSheet();
      globalThis.XO_AI_ASK?.previewRaw(raw);
      return;
    }
    if (!raw.trim() || isAiPrompt(raw)) { openPaste(mode); return; }
    try { preview(parse(raw, mode), mode, raw, "clipboard"); }
    catch { openPaste(mode, raw, true); }
  }

  function resume() {
    if (!pending || document.hidden || reading || resumeTimer) return;
    resumeTimer = setTimeout(async () => {
      resumeTimer = null;
      if (!pending || document.hidden || performance.now() - lastRead < 500 ||
          sheet?.open || document.querySelector("#dialog[open], #sheet[open]") || (wizard?.open && view !== "waiting")) return;
      lastRead = performance.now();
      reading = true;
      const request = pending;
      try {
        const raw = (await navigator.clipboard.readText()).trim();
        if (request !== pending || document.hidden || sheet?.open ||
            document.querySelector("#dialog[open], #sheet[open]") || (wizard?.open && view !== "waiting") ||
            !raw || isAiPrompt(raw) || request.seen === fingerprint(raw)) return;
        const result = parse(raw, "new");
        if (!wizard?.open) open();
        preview(result, "new", raw, "clipboard");
      } catch {
        // The waiting screen keeps a gesture-driven paste button available.
      } finally { reading = false; }
    }, 60);
  }

  function toggleChip(control) {
    const key = control.closest("[data-ai-group]").dataset.aiGroup;
    const [, multi, values, exclusive] = choices[key];
    const value = values[control.dataset.index];
    const old = selected(key);
    if (!multi) draft[key] = draft[key] === value ? "" : value;
    else if (old.includes(value)) draft[key] = old.filter(item => item !== value);
    else draft[key] = value === exclusive ? [value] : [...old.filter(item => item !== exclusive), value];
  }

  async function handleWizardClick(event) {
    const control = event.target.closest("[data-ai]");
    if (!control) return;
    switch (control.dataset.ai) {
      case "back": wizard.close(); return;
      case "reset":
        showSheet("입력한 답을 지울까요?", "", "", button("confirm-reset", "초기화", "ai-primary") + button("sheet-close", "취소"));
        return;
      case "send": send(); return;
      case "direct": direct(); return;
      case "pending-paste": paste("new"); return;
      case "pending-dismiss":
        setPending(null);
        control.closest(".ai-restore")?.remove();
        return;
      case "clear-draft":
        draft = {};
        restoredDraft = false;
        write(draftKey, null);
        showForm(0);
        wizard.querySelector("#ai-place").focus({ preventScroll: true });
        return;
      case "previous": goTo(step - 1); return;
      case "next":
        if (step !== 0 || validate()) goTo(step + 1);
        return;
      case "target":
        setAiTarget(control.dataset.key);
        renderFooter();
        footer.querySelector("summary").focus();
        return;
      case "jump":
      case "edit": goTo(Number(control.dataset.index)); return;
      case "review": showForm(4); return;
      case "paste": paste("new"); return;
      case "copy-final":
        if (await copy(FINAL_ASK)) { if (typeof toast === "function") toast("문구를 복사했어요. AI 대화창에 붙여넣으세요."); }
        else copyFallback(FINAL_ASK);
        return;
      case "recopy":
        if (!pending) return;
        if (await copy(pending.text)) showWaiting("요청 문구를 복사했어요.");
        else copyFallback(pending.text);
        return;
      case "chip": toggleChip(control); break;
      case "clear-people":
        delete draft.people;
        control.closest("[data-ai-stepper]").querySelector("[data-ai=step-up]").focus();
        break;
      case "step-down":
      case "step-up": {
        const { aiStepper: key, min, max } = control.closest("[data-ai-stepper]").dataset;
        const old = key === "people" ? (people() ?? 0) : nights();
        const delta = control.dataset.ai === "step-up" ? 1 : -1;
        draft[key] = Math.max(Number(min), Math.min(Number(max), old + delta));
        break;
      }
      default: return;
    }
    write(draftKey, draft);
    updateForm();
  }

  async function handleSheetClick(event) {
    if (event.target.closest("a[target=_blank]") && sheet.querySelector(".ai-instructions")) {
      dismissSheet();
      return;
    }
    const control = event.target.closest("[data-ai]");
    if (!control) return;
    switch (control.dataset.ai) {
      case "sheet-close": dismissSheet(); break;
      case "copy-final":
        if (await copy(FINAL_ASK)) { control.textContent = "복사했어요"; }
        else copyFallback(FINAL_ASK);
        break;
      case "confirm-reset":
        draft = {};
        write(draftKey, null);
        dismissSheet();
        showForm(0);
        wizard.querySelector("#ai-wizard-title").focus({ preventScroll: true });
        break;
      case "copied":
        afterCopy(manualRequest);
        manualRequest = null;
        break;
      case "received-paste": openPaste("received"); break;
      case "retry-day": retryDay(Number(control.dataset.day)); break;
      case "apply": apply(control); break;
      case "retry":
        if (pending) setPending({ ...pending, seen: fingerprint(previewed.raw.trim()) });
        sheetDismiss = null;
        sheet.close();
        open(4);
        break;
      case "correction": {
        const status = sheet.querySelector(".ai-correction [role=status]");
        status.textContent = await copy(correction) ? "요청 문구를 복사했어요" :
          "자동으로 복사하지 못했어요. 문구를 길게 눌러 복사해 주세요.";
        break;
      }
    }
  }

  document.addEventListener("visibilitychange", resume);
  window.addEventListener("focus", resume);
  window.addEventListener("pageshow", resume);
  return { open, received, paste, parseDayItems };
})();
