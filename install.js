"use strict";

// install.html 의 인라인 스크립트를 옮겨 왔다 — 안드로이드 설치 안내를 펼친다.
document.querySelector('.install-actions a[href="#android"]').addEventListener("click", () => {
  document.getElementById("android").open = true;
});
