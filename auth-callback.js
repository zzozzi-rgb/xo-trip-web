"use strict";

// 로그인 복귀 처리 — auth.html 의 인라인 스크립트를 옮겨 왔다.
// cloud.js 가 defer 로 먼저 실행되지만, 혹시 늦어도 준비될 때까지 기다린다.
(async () => {
  const status = document.getElementById("auth-status");
  const continueBtn = document.getElementById("auth-continue");

  function show(text) {
    status.textContent = text;
    continueBtn.hidden = false;
  }

  let cloud = globalThis.XO_CLOUD;
  for (let i = 0; !cloud && i < 200; i++) {
    await new Promise(r => setTimeout(r, 25));
    cloud = globalThis.XO_CLOUD;
  }
  if (!cloud) {
    status.textContent = "로그인 화면을 불러오지 못했어요. 앱으로 돌아가 다시 시도해 주세요.";
    continueBtn.hidden = false;
    return;
  }

  // PKCE 복귀 — 코드·오류는 쿼리에 붙어 돌아온다(일부 흐름은 해시로 주기도 한다).
  const query = new URLSearchParams(location.search);
  const frag = new URLSearchParams(location.hash.replace(/^#/, ""));
  const h = query.get("h") || "";
  const code = query.get("code") || frag.get("code") || "";
  const err = query.get("error_description") || frag.get("error_description") ||
    query.get("error") || frag.get("error") || "";

  try {
    if (err) {
      show("로그인하지 못했어요: " + err.slice(0, 200));
      return;
    }
    if (!code || !h) {
      show("로그인을 마치지 못했어요. 앱으로 돌아가 다시 시도해 주세요.");
      return;
    }

    const pending = cloud.pendingSocialLogin();
    if (pending && pending.handoffId === h) {
      // 이 브라우저가 로그인을 시작했다 — verifier 로 바로 교환한다.
      await cloud.completeSocialLogin(code);
      status.textContent = "로그인했어요";
      continueBtn.hidden = true;
      // window.open 으로 열린 창이면 닫는다(연 쪽은 storage/focus 이벤트로 알아챈다).
      if (window.opener) { try { window.close(); } catch {} }
      setTimeout(() => { location.replace("./"); }, 800);
      return;
    }

    // 다른 브라우저(예: 아이폰 홈 화면 앱 밖 Safari)에서 끝났다 — 코드를 서버에 맡긴다.
    await cloud.putHandoff(h, code);
    show("로그인을 마쳤어요. 홈 화면의 XO Trip 앱으로 돌아가세요.");
  } catch (e) {
    show("로그인하지 못했어요: " + ((e && e.message) || "잠시 후 다시 시도해 주세요."));
  }
})();
