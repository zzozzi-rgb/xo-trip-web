"use strict";

// XO Trip 1.8 "함께 편집" — 로그인·공유 여행 (COLLAB.md 계약).
// trip-model.js 뒤에, app.js 앞에 로드된다. 순수 로직은 XO_CLOUD.logic 아래에 있어 콘솔에서 테스트할 수 있다.
globalThis.XO_CLOUD = (() => {
  const model = globalThis.XO_MODEL;

  // ---- 설정 ---------------------------------------------------------------
  const SUPABASE_URL = "https://amwtfuzgovugwjgksevu.supabase.co";
  const KEY = "sb_publishable_CInwlHQFLWruU8YaOvhyew_Fe7SOhMJ";
  const SESSION_KEY = "xo-trip-cloud-session";
  const STORE_KEY = "xo-trip-cloud";
  const PKCE_KEY = "xo-trip-cloud-pkce";
  // 가입 확인 메일로 돌아온 로그인만 받아들이기 위한 표시 (CSRF 방지).
  const SIGNUP_PENDING_KEY = "xo-cloud-pending-signup";
  const SIGNUP_PENDING_MAX_MS = 24 * 60 * 60 * 1000;

  const STEP = 1024;
  const MIN_GAP = 1e-6;
  const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

  // ---- 작은 도우미 --------------------------------------------------------
  function obj(value) { return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
  function arr(value) { return Array.isArray(value) ? value : []; }

  // Supabase는 마이크로초(6자리)로 돌려주므로 Date.parse 가 실패하지 않게 밀리초까지 자른다.
  function dateOf(iso) {
    if (iso == null) return NaN;
    let s = String(iso);
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) s = s.replace(" ", "T");
    const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d+)?(.*)$/.exec(s);
    if (!m) return Date.parse(s);
    const frac = (m[2] || "").slice(0, 4);
    return Date.parse(m[1] + frac + m[3]);
  }

  function canonical(itemObject) {
    return JSON.stringify(model.itemJson(model.parseItem(itemObject), true));
  }

  // ---- 순수 로직 (COLLAB.md 6~8) -----------------------------------------

  function longestIncreasingSubsequence(known) {
    if (!known.length) return new Set();
    const n = known.length;
    const length = new Array(n).fill(1);
    const previous = new Array(n).fill(-1);
    let bestEnd = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < i; j++) {
        if (known[j][1] < known[i][1] && length[j] + 1 > length[i]) {
          length[i] = length[j] + 1;
          previous[i] = j;
        }
      }
      if (length[i] >= length[bestEnd]) bestEnd = i;
    }
    const kept = new Set();
    let cursor = bestEnd;
    while (cursor >= 0) {
      kept.add(known[cursor][0]);
      cursor = previous[cursor];
    }
    return kept;
  }

  // Positions.assign: 그날 일정의 position 을 정한다 (7장).
  function assignPositions(ids, old) {
    if (!ids.length) return {};
    const known = [];
    for (const id of ids) {
      const position = old[id];
      if (position != null && Number.isFinite(position)) known.push([id, position]);
    }
    const keptIds = longestIncreasingSubsequence(known);
    const result = {};
    for (const id of keptIds) result[id] = old[id];

    let index = 0;
    while (index < ids.length) {
      if (keptIds.has(ids[index])) { index++; continue; }
      let end = index;
      while (end < ids.length && !keptIds.has(ids[end])) end++;
      const run = ids.slice(index, end);
      const left = index > 0 ? result[ids[index - 1]] : null;
      const right = end < ids.length ? result[ids[end]] : null;
      if (left != null && right != null) {
        const gap = right - left;
        const parts = run.length + 1;
        run.forEach((id, offset) => { result[id] = left + gap * (offset + 1) / parts; });
      } else if (left != null) {
        run.forEach((id, offset) => { result[id] = left + STEP * (offset + 1); });
      } else if (right != null) {
        run.forEach((id, offset) => { result[id] = right - STEP * (run.length - offset); });
      } else {
        run.forEach((id, offset) => { result[id] = STEP * (index + offset + 1); });
      }
      index = end;
    }

    for (let i = 0; i < ids.length - 1; i++) {
      if (result[ids[i + 1]] - result[ids[i]] < MIN_GAP) {
        const renumbered = {};
        ids.forEach((id, i2) => { renumbered[id] = STEP * (i2 + 1); });
        return renumbered;
      }
    }
    return result;
  }

  // CloudMerge.noteLocal: 로컬 편집 후 outbox 를 채운다.
  function noteLocal(state, items) {
    const outbox = { ...state.outbox };
    const itemIds = new Set(items.map(it => it.id));
    const byDay = new Map();
    for (const item of items) {
      if (!byDay.has(item.day)) byDay.set(item.day, []);
      byDay.get(item.day).push(item);
    }

    for (const dayItems of byDay.values()) {
      const ids = dayItems.map(it => it.id);
      const oldPositions = {};
      for (const id of ids) {
        const position = outbox[id] ? outbox[id].position : (state.snapshot[id] ? state.snapshot[id].position : undefined);
        if (position != null) oldPositions[id] = position;
      }
      const positions = assignPositions(ids, oldPositions);
      for (const item of dayItems) {
        const effective = outbox[item.id] || state.snapshot[item.id] || null;
        const position = positions[item.id];
        if (!effective || effective.data !== item.data || effective.position !== position) {
          outbox[item.id] = { id: item.id, day: item.day, data: item.data, position, deleted: false, updatedAt: null };
        }
      }
    }

    for (const id of new Set([...Object.keys(state.snapshot), ...Object.keys(outbox)])) {
      const effective = outbox[id] || state.snapshot[id];
      if (!effective) continue;
      if (!effective.deleted && !itemIds.has(id)) {
        outbox[id] = { id, day: effective.day, data: effective.data, position: effective.position, deleted: true, updatedAt: null };
      }
    }

    return { snapshot: state.snapshot, outbox, lastPulled: state.lastPulled, docUpdatedAt: state.docUpdatedAt };
  }

  // CloudMerge.applyPushed: 서버가 방금 올린 행을 되돌려줬을 때 (lastPulled 는 올리지 않는다).
  function applyPushed(state, sent, echoed) {
    const outbox = { ...state.outbox };
    const snapshot = { ...state.snapshot };
    const sentById = {};
    for (const row of sent) sentById[row.id] = row;
    for (const echo of echoed) {
      snapshot[echo.id] = echo;
      const sentRow = sentById[echo.id];
      const current = outbox[echo.id];
      if (sentRow != null && current != null &&
          current.data === sentRow.data &&
          current.position === sentRow.position &&
          current.deleted === sentRow.deleted) {
        delete outbox[echo.id];
      }
    }
    return { snapshot, outbox, lastPulled: state.lastPulled, docUpdatedAt: state.docUpdatedAt };
  }

  function laterOf(a, b) {
    if (a == null) return b;
    if (b == null) return a;
    const pa = dateOf(a);
    const pb = dateOf(b);
    if (!Number.isNaN(pa) && !Number.isNaN(pb)) return pa > pb ? a : b;
    return a > b ? a : b;
  }

  // CloudMerge.applyPulled: 받은 행은 outbox 에 같은 id 가 있으면 건너뛰고, 아니면 snapshot 을 바꾼다.
  function applyPulled(state, rows) {
    const snapshot = { ...state.snapshot };
    let lastPulled = state.lastPulled;
    for (const row of rows) {
      if (!(row.id in state.outbox)) snapshot[row.id] = row;
      lastPulled = laterOf(lastPulled, row.updatedAt);
    }
    return { snapshot, outbox: state.outbox, lastPulled, docUpdatedAt: state.docUpdatedAt };
  }

  // CloudMerge.visible: 화면용 목록 (outbox 우선, 삭제 제외, day/position/id 정렬).
  function visible(state) {
    const rows = [];
    for (const id of new Set([...Object.keys(state.snapshot), ...Object.keys(state.outbox)])) {
      const row = state.outbox[id] || state.snapshot[id];
      if (row && !row.deleted) rows.push(row);
    }
    rows.sort((a, b) => a.day - b.day || a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return rows;
  }

  // CloudMerge.pullSince: 10초 겹쳐 받기.
  function pullSince(iso) {
    if (iso == null) return null;
    const t = dateOf(iso);
    if (Number.isNaN(t)) return iso;
    return new Date(t - 10000).toISOString();
  }

  // InviteLink.parse: 코드·웹 링크·딥링크를 받아 정규화된 8자 코드를 돌려준다.
  function parseInvite(input) {
    const trimmed = String(input || "").trim();
    let body;
    if (trimmed.toLowerCase().startsWith("xotrip://join?code=")) {
      body = trimmed.substring(trimmed.indexOf("=") + 1);
    } else if (trimmed.toLowerCase().includes("?join=")) {
      const marker = trimmed.toLowerCase().indexOf("?join=");
      body = trimmed.substring(marker + "?join=".length);
    } else {
      body = trimmed;
    }
    const code = body.replace(/[\s-]/g, "").toLowerCase();
    if (code.length !== 8) return null;
    if ([...code].some(ch => !ALPHABET.includes(ch))) return null;
    return code;
  }

  // InviteLink.webUrl: 하드코딩 없이 현재 웹앱 주소 기준으로 만든다.
  function inviteWebUrl(code) {
    return location.origin + location.pathname + "?join=" + code;
  }

  const logic = {
    assignPositions, noteLocal, applyPushed, applyPulled, visible, pullSince,
    parseInvite, inviteWebUrl, canonical,
  };

  // ---- 세션 저장 ----------------------------------------------------------
  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null; } catch { return null; }
  }
  function saveSession(sessionValue) {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(sessionValue)); } catch {}
  }
  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch {}
  }
  function session() { return readSession(); }

  // ---- 저장소(링크·동기화 상태) ------------------------------------------
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
  }
  function writeStore(store) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch {}
  }
  function currentStore() {
    const s = readStore();
    s.links = obj(s.links);
    s.sync = obj(s.sync);
    s.owners = obj(s.owners); // 여행 ↔ 만든 계정 id
    return s;
  }
  // 연결에는 만든 계정 id 를 함께 남긴다. 다른 계정으로 로그인했으면 그 연결은 없는 것으로 본다.
  function isForeign(localId) {
    const owner = currentStore().owners[localId];
    if (!owner) return false;
    const s = session();
    return !s || s.user_id !== owner;
  }
  function cloudIdOf(localId) {
    const cloudId = currentStore().links[localId] || null;
    if (!cloudId || isForeign(localId)) return null;
    return cloudId;
  }
  function isShared(localId) { return !!cloudIdOf(localId); }
  function link(localId, cloudId) {
    const s = currentStore();
    s.links[localId] = cloudId;
    const me = session();
    if (me && me.user_id) s.owners[localId] = me.user_id;
    writeStore(s);
  }
  function unlink(localId) {
    const s = currentStore();
    delete s.links[localId];
    delete s.sync[localId];
    delete s.owners[localId];
    writeStore(s);
  }
  // 로그인했을 때: 계정 id 가 없던 예전 연결은 이 계정 것으로 붙여 준다.
  function rememberLinks(userId) {
    if (!userId) return;
    const s = currentStore();
    let changed = false;
    for (const localId in s.links) {
      if (!s.owners[localId]) { s.owners[localId] = userId; changed = true; }
    }
    if (changed) writeStore(s);
  }
  function localIdOf(cloudId) {
    const links = currentStore().links;
    for (const localId in links) if (links[localId] === cloudId) return localId;
    return null;
  }
  function emptySync() { return { snapshot: {}, outbox: {}, lastPulled: null, docUpdatedAt: null, backedAt: null }; }
  function loadSync(localId) {
    const raw = currentStore().sync[localId];
    if (!raw) return emptySync();
    return {
      snapshot: obj(raw.snapshot),
      outbox: obj(raw.outbox),
      lastPulled: raw.lastPulled || null,
      docUpdatedAt: raw.docUpdatedAt || null,
      backedAt: raw.backedAt || null,
    };
  }
  function saveSyncState(localId, state) {
    const s = currentStore();
    s.sync[localId] = state;
    writeStore(s);
  }
  // 마지막으로 서버와 맞춘 시각(ms). 여행 관리에 보여 준다.
  function lastBackupAt(localId) {
    const raw = currentStore().sync[localId];
    return raw && raw.backedAt ? raw.backedAt : null;
  }

  // ---- 인증 ---------------------------------------------------------------
  function mapAuthError(status, data) {
    const msg = (data && (data.error_description || data.msg || data.message)) || "";
    const err = (data && (data.error || data.error_code)) || "";
    const joined = (msg + " " + err).toLowerCase();
    if (/already registered|user already|already exists/i.test(joined)) {
      return { code: "email_exists", message: "이미 가입된 이메일입니다 · 로그인을 눌러 주세요" };
    }
    if (/password should be at least|at least 6 characters|password.*(length|short)/i.test(joined)) {
      return { code: "weak_password", message: "비밀번호는 6자 이상이어야 합니다" };
    }
    if (err === "invalid_credentials" || /invalid (login )?credentials|wrong.*password|invalid_grant/i.test(joined)) {
      return { code: "invalid_credentials", message: "이메일이나 비밀번호가 맞지 않습니다" };
    }
    if (status === 400 || status === 422) return { code: status, message: "입력한 정보를 확인해 주세요" };
    return { code: status, message: "문제가 생겼습니다. 잠시 후 다시 시도해 주세요." };
  }

  async function authFetch(path, body) {
    let res;
    try {
      res = await fetch(SUPABASE_URL + path, {
        method: "POST",
        headers: { apikey: KEY, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (error) {
      throw { code: 0, message: "연결을 확인해 주세요" };
    }
    if (res.ok) return res.json();
    let data = null;
    try { data = await res.json(); } catch {}
    throw mapAuthError(res.status, data);
  }

  async function fetchProfileName(userId, token) {
    try {
      const res = await fetch(SUPABASE_URL + "/rest/v1/profiles?id=eq." + encodeURIComponent(userId) + "&select=display_name", {
        headers: { apikey: KEY, Authorization: "Bearer " + token },
      });
      if (!res.ok) return "";
      const rows = await res.json();
      return rows && rows.length ? (rows[0].display_name || "") : "";
    } catch { return ""; }
  }

  async function setSessionFromAuth(data, email) {
    const user = data.user || {};
    const sessionValue = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at != null ? Number(data.expires_at) : (Date.now() / 1000 + Number(data.expires_in || 3600)),
      user_id: user.id || "",
      email: user.email || email || "",
      display_name: null,
    };
    saveSession(sessionValue);
    rememberLinks(sessionValue.user_id);
    const name = await fetchProfileName(sessionValue.user_id, sessionValue.access_token);
    const current = session();
    if (current && current.access_token === sessionValue.access_token) {
      current.display_name = name || "";
      saveSession(current);
    }
    return session();
  }

  async function signUp(email, password) {
    email = String(email || "").trim();
    password = String(password || "");
    if (!email || !password) throw { code: "invalid", message: "이메일과 비밀번호를 입력해 주세요" };
    if (password.length < 6) throw { code: "weak_password", message: "비밀번호는 6자 이상이어야 합니다" };
    // 가입 확인 메일 링크로 돌아올 때만 해시 토큰을 받아들이도록 표시를 남긴다.
    try { localStorage.setItem(SIGNUP_PENDING_KEY, JSON.stringify({ email, at: Date.now() })); } catch {}
    let data;
    try {
      data = await authFetch("/auth/v1/signup", { email, password });
    } catch (error) {
      clearSignupPending();
      throw error;
    }
    // 확인 메일을 기다리는 중이면 세션을 만들지 않는다(메일 링크로 돌아올 때 저장된다).
    if (!data || !data.access_token) return null;
    clearSignupPending(); // 바로 로그인됐으면 메일 복귀 표시는 필요 없다
    return setSessionFromAuth(data, email);
  }

  async function signIn(email, password) {
    email = String(email || "").trim();
    password = String(password || "");
    if (!email || !password) throw { code: "invalid", message: "이메일과 비밀번호를 입력해 주세요" };
    const data = await authFetch("/auth/v1/token?grant_type=password", { email, password });
    return setSessionFromAuth(data, email);
  }

  let refreshing = null;
  function refreshToken() {
    if (refreshing) return refreshing;
    refreshing = doRefresh().finally(() => { refreshing = null; });
    return refreshing;
  }

  async function doRefresh() {
    const s = session();
    if (!s) return;
    let res;
    try {
      res = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        headers: { apikey: KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      });
    } catch (error) {
      throw { code: 0, message: "연결을 확인해 주세요" };
    }
    if (!res.ok) {
      clearSession();
      throw { code: 401, message: "다시 로그인해 주세요" };
    }
    const data = await res.json();
    const user = data.user || {};
    saveSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at != null ? Number(data.expires_at) : (Date.now() / 1000 + Number(data.expires_in || 3600)),
      user_id: user.id || s.user_id,
      email: user.email || s.email,
      display_name: s.display_name,
    });
  }

  async function validToken() {
    const s = session();
    if (!s) return null;
    if (Date.now() / 1000 >= s.expires_at - 60) {
      await refreshToken();
    }
    const current = session();
    return current ? current.access_token : null;
  }

  async function signOut() {
    const s = session();
    if (s && s.access_token) {
      try {
        await fetch(SUPABASE_URL + "/auth/v1/logout", {
          method: "POST",
          headers: { apikey: KEY, Authorization: "Bearer " + s.access_token },
        });
      } catch {}
    }
    clearSession();
  }

  function displayName() {
    const s = session();
    return s && s.display_name ? s.display_name : "";
  }

  async function saveDisplayName(name) {
    name = String(name || "").trim().slice(0, 40);
    if (!name) throw { code: "invalid", message: "이름을 입력해 주세요" };
    const token = await validToken();
    if (!token) throw { code: 401, message: "다시 로그인해 주세요" };
    const s = session();
    await restFetch("/profiles?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: { id: s.user_id, display_name: name },
    });
    const current = session();
    if (current) { current.display_name = name; saveSession(current); }
    return name;
  }

  // ---- 가입 확인 메일 복귀 처리 ------------------------------------------
  function readSignupPending() {
    try { return JSON.parse(localStorage.getItem(SIGNUP_PENDING_KEY)) || null; } catch { return null; }
  }
  function clearSignupPending() {
    try { localStorage.removeItem(SIGNUP_PENDING_KEY); } catch {}
  }
  function sameEmail(a, b) {
    return String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
  }

  // 주소 뒤 #access_token 은 가입 확인 메일에서만 정상적으로 온다.
  // 남이 만든 링크 하나로 남의 계정에 로그인되는 것을 막으려면,
  // 이 브라우저에서 가입 요청을 보낸 기록(24시간)이 있고 메일 주소도 같아야 한다.
  async function handleOAuthReturn() {
    if (!location.hash.includes("access_token=")) return;
    const params = new URLSearchParams(location.hash.slice(1));
    const accessToken = params.get("access_token");
    const refresh = params.get("refresh_token") || "";
    const expiresAt = params.get("expires_at")
      ? Number(params.get("expires_at"))
      : (Date.now() / 1000 + Number(params.get("expires_in") || 3600));

    // 1) 주소창의 토큰은 먼저 지운다.
    history.replaceState(null, "", location.pathname + location.search);
    if (!accessToken) return;

    // 2) 이 브라우저가 보낸 가입 요청이 없거나 24시간이 지났으면 버린다.
    const pending = readSignupPending();
    if (!pending || !pending.email || !(Date.now() - Number(pending.at || 0) <= SIGNUP_PENDING_MAX_MS)) {
      clearSignupPending();
      return;
    }

    // 3) 토큰의 주인을 확인하고, 가입한 주소와 같을 때만 로그인한다.
    let user = null;
    let checked = false;
    try {
      const res = await fetch(SUPABASE_URL + "/auth/v1/user", {
        headers: { apikey: KEY, Authorization: "Bearer " + accessToken },
      });
      checked = true;
      if (res.ok) user = await res.json();
    } catch {}
    if (!checked) return; // 연결 실패 — 표시를 남겨 두고 다음에 다시 시도한다
    if (!user || !user.id || !sameEmail(user.email, pending.email)) {
      clearSignupPending();
      return;
    }

    // 4) 이미 다른 사용자로 로그인돼 있으면 덮지 않는다.
    const current = session();
    if (current && current.user_id && current.user_id !== user.id) {
      clearSignupPending();
      return;
    }

    const sessionValue = {
      access_token: accessToken,
      refresh_token: refresh || (current && current.user_id === user.id ? current.refresh_token : "") || "",
      expires_at: expiresAt,
      user_id: user.id,
      email: user.email || pending.email,
      display_name: null,
    };
    saveSession(sessionValue);
    rememberLinks(user.id);
    const name = await fetchProfileName(user.id, accessToken);
    const latest = session();
    if (latest && latest.access_token === accessToken) {
      latest.display_name = name || "";
      saveSession(latest);
    }
    // 5) 다 쓴 표시는 지운다.
    clearSignupPending();
  }

  let readyResolve;
  const ready = new Promise(resolve => { readyResolve = resolve; });
  handleOAuthReturn().catch(() => {}).then(readyResolve);

  // ---- 소셜 로그인 (PKCE, COLLAB.md 10) ----------------------------------
  const VERIFIER_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const PKCE_MAX_AGE_MS = 10 * 60 * 1000;

  function randomBytes(length) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return bytes;
  }

  // base64url, 패딩 없음 — btoa 를 쓰고 +/ 를 -_ 로, = 을 뗀다.
  function base64Url(bytes) {
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function makeVerifier() {
    const bytes = randomBytes(64);
    let out = "";
    for (const b of bytes) out += VERIFIER_CHARS[b % VERIFIER_CHARS.length];
    return out;
  }

  async function sha256Base64Url(text) {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return base64Url(new Uint8Array(digest));
  }

  function readPkce() {
    try { return JSON.parse(localStorage.getItem(PKCE_KEY)) || null; } catch { return null; }
  }
  function savePkce(value) {
    try { localStorage.setItem(PKCE_KEY, JSON.stringify(value)); } catch {}
  }
  function clearPkce() {
    try { localStorage.removeItem(PKCE_KEY); } catch {}
  }
  function pendingSocialLogin() { return readPkce(); }

  // 소셜 로그인 시작: verifier + handoff id 를 만들어 저장하고 authorize URL 로 보낸다.
  async function startSocialLogin(provider) {
    const verifier = makeVerifier();
    const handoffId = base64Url(randomBytes(32));
    const challenge = await sha256Base64Url(verifier);
    savePkce({ verifier, handoffId, provider, startedAt: Date.now() });

    const redirect = new URL("auth.html", location.href);
    redirect.searchParams.set("h", handoffId);
    const url = SUPABASE_URL + "/auth/v1/authorize" +
      "?provider=" + encodeURIComponent(provider) +
      "&redirect_to=" + encodeURIComponent(redirect.href) +
      "&code_challenge=" + encodeURIComponent(challenge) +
      "&code_challenge_method=s256";

    const standalone = navigator.standalone === true ||
      (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
    if (standalone) {
      // 아이폰 홈 화면 PWA: 버튼을 누른 그 순간 오버레이로 연다. 안 열리면 그대로 이동한다.
      const win = window.open(url, "_blank");
      if (!win) location.href = url;
    } else {
      location.href = url;
    }
  }

  // PKCE 인증 코드를 세션으로 바꾼다 (signIn 과 같은 세션 모양).
  async function completeSocialLogin(code) {
    const pending = readPkce();
    if (!pending || !pending.verifier) throw { code: "no_pkce", message: "로그인 흐름을 다시 시작해 주세요" };
    let data;
    try {
      data = await authFetch("/auth/v1/token?grant_type=pkce", { auth_code: code, code_verifier: pending.verifier });
    } catch (error) {
      clearPkce();
      throw { code: (error && error.code) || 0, message: "로그인을 마치지 못했습니다. 잠시 후 다시 시도해 주세요." };
    }
    clearPkce();
    const result = await setSessionFromAuth(data, "");
    if (!displayName()) {
      let user = data.user || null;
      if (!user) {
        try {
          const res = await fetch(SUPABASE_URL + "/auth/v1/user", {
            headers: { apikey: KEY, Authorization: "Bearer " + (data.access_token || "") },
          });
          if (res.ok) user = await res.json();
        } catch {}
      }
      const meta = (user && user.user_metadata) || {};
      const name = String(meta.name || meta.full_name || meta.preferred_username || meta.user_name || "")
        .trim().slice(0, 40);
      if (name) { try { await saveDisplayName(name); } catch {} }
    }
    return session() || result;
  }

  // 다른 브라우저(Safari)에서 끝난 로그인의 인증 코드를 서버에 맡긴다 (anon 키).
  async function putHandoff(handoffId, code) {
    await rpcAnon("put_auth_handoff", { p_id: handoffId, p_code: code });
  }

  // 서버에 맡겨 둔 인증 코드가 있으면 꺼내서 교환한다. 없으면 false (절대 throw 하지 않는다).
  async function pollHandoff() {
    const pending = readPkce();
    if (!pending || !pending.handoffId) return false;
    if (Date.now() - (pending.startedAt || 0) > PKCE_MAX_AGE_MS) { clearPkce(); return false; }
    let code;
    try {
      code = await rpcAnon("take_auth_handoff", { p_id: pending.handoffId });
    } catch {
      return false;
    }
    if (!code) return false;
    await completeSocialLogin(String(code));
    return true;
  }

  // ---- REST ---------------------------------------------------------------
  function mapRestError(status, data) {
    const msg = data && data.message ? String(data.message) : "";
    if (msg === "invite_invalid") return { code: "invite_invalid", message: "초대 코드가 맞지 않거나 만료됐어요" };
    if (msg === "not_owner") return { code: "not_owner", message: "여행을 만든 사람만 할 수 있어요" };
    if (msg === "not_member") return { code: "not_member", message: "이 여행에 참여하고 있지 않아요" };
    if (msg === "not_signed_in") return { code: 401, message: "다시 로그인해 주세요" };
    if (status === 401) return { code: 401, message: "다시 로그인해 주세요" };
    if (status === 403) return { code: 403, message: "권한이 없습니다" };
    return { code: status, message: "문제가 생겼습니다. 잠시 후 다시 시도해 주세요." };
  }

  async function parseBody(res) {
    const text = await res.text();
    if (!text) return null;
    try { return JSON.parse(text); } catch { return text; }
  }

  async function restFetch(path, opts = {}) {
    const token = await validToken();
    if (!token) throw { code: 401, message: "다시 로그인해 주세요" };
    let res;
    try {
      res = await fetch(SUPABASE_URL + "/rest/v1" + path, {
        method: opts.method || "GET",
        headers: {
          apikey: KEY,
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
          ...(opts.headers || {}),
        },
        body: opts.body != null ? JSON.stringify(opts.body) : undefined,
      });
    } catch (error) {
      throw { code: 0, message: "연결을 확인해 주세요" };
    }
    if (!res.ok) {
      let data = null;
      try { data = await res.json(); } catch {}
      throw mapRestError(res.status, data);
    }
    if (res.status === 204) return null;
    return parseBody(res);
  }

  async function rpc(name, params) {
    return restFetch("/rpc/" + name, { method: "POST", body: params });
  }

  // 로그인 없이(anon 키) 부를 수 있는 RPC — 소셜 로그인 handoff 전용.
  async function rpcAnon(name, params) {
    let res;
    try {
      res = await fetch(SUPABASE_URL + "/rest/v1/rpc/" + name, {
        method: "POST",
        headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
    } catch (error) {
      throw { code: 0, message: "연결을 확인해 주세요" };
    }
    if (!res.ok) {
      let data = null;
      try { data = await res.json(); } catch {}
      throw mapRestError(res.status, data);
    }
    return parseBody(res);
  }

  // ---- 서버 API (COLLAB.md 4) --------------------------------------------
  function toRow(serverRow) {
    const item = model.parseItem(serverRow.data);
    return {
      id: serverRow.id,
      day: item.day,
      data: JSON.stringify(model.itemJson(item, true)),
      position: serverRow.position,
      deleted: !!serverRow.deleted,
      updatedAt: serverRow.updated_at || null,
    };
  }

  async function createTrip(title, doc) {
    const rows = await restFetch("/trips?select=*", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: { title, doc },
    });
    const row = arr(rows)[0];
    if (!row || !row.id) throw { code: 0, message: "여행을 만들지 못했습니다." };
    return row;
  }

  async function fetchTrip(cloudId) {
    const rows = await restFetch("/trips?id=eq." + encodeURIComponent(cloudId) + "&select=*");
    return arr(rows)[0] || null;
  }

  async function patchTrip(cloudId, doc) {
    const rows = await restFetch("/trips?id=eq." + encodeURIComponent(cloudId) + "&select=*", {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: { doc },
    });
    return arr(rows)[0] || null;
  }

  async function deleteTrip(cloudId) {
    await restFetch("/trips?id=eq." + encodeURIComponent(cloudId), { method: "DELETE" });
  }

  // 내가 멤버인 서버 여행 목록 (RLS 가 다른 사람 여행은 거른다).
  async function listTrips() {
    return arr(await restFetch("/trips?select=id,title,updated_at"));
  }

  async function upsertItems(cloudId, rows) {
    const body = rows.map(row => ({
      trip_id: cloudId,
      id: row.id,
      data: JSON.parse(row.data),
      position: row.position,
      deleted: !!row.deleted,
    }));
    const echoed = await restFetch("/trip_items?on_conflict=trip_id,id&select=*", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body,
    });
    return arr(echoed).map(toRow);
  }

  async function pullItems(cloudId, sinceIso) {
    let query = "/trip_items?trip_id=eq." + encodeURIComponent(cloudId);
    if (sinceIso) query += "&updated_at=gt." + encodeURIComponent(sinceIso);
    query += "&order=updated_at.asc&select=id,data,position,deleted,updated_at,updated_by";
    const rows = await restFetch(query);
    return arr(rows).map(toRow);
  }

  async function members(cloudId) {
    return arr(await rpc("get_trip_members", { p_trip: cloudId }));
  }

  async function createInvite(cloudId) {
    const code = await rpc("create_invite", { p_trip: cloudId });
    return String(code || "");
  }

  async function acceptInvite(code) {
    const tripId = await rpc("accept_invite", { p_code: code });
    return String(tripId || "");
  }

  async function removeMemberApi(cloudId, userId) {
    await restFetch("/trip_members?trip_id=eq." + encodeURIComponent(cloudId) + "&user_id=eq." + encodeURIComponent(userId), { method: "DELETE" });
  }

  // ---- 동기화 API (app.js 용) --------------------------------------------
  function noteLocalSync(localId, items) {
    const st = loadSync(localId);
    const localItems = arr(items).map(it => ({ id: String(it.id), day: Number(it.day) || 1, data: canonical(it) }));
    const next = logic.noteLocal(st, localItems);
    next.backedAt = st.backedAt; // 백업 시각은 편집해도 그대로 둔다
    saveSyncState(localId, next);
    return Object.keys(next.outbox).length > 0;
  }

  function uuid() {
    if (globalThis.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    if (globalThis.crypto && typeof crypto.getRandomValues === "function") {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
    return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
  }

  async function enable(trip, items, rawTrip, tickets) {
    const localId = trip.id;
    if (cloudIdOf(localId)) return cloudIdOf(localId);
    // 다른 계정에서 만든 연결이면 이 계정 서버로 새로 올리지 않는다.
    if (isForeign(localId)) throw { code: "other_account", message: "다른 계정에서 함께 쓰던 여행이에요" };
    const parsedTickets = tickets != null ? tickets : (rawTrip ? model.parseTrip(rawTrip).tickets : (trip.tickets || []));
    const doc = model.exportTrip(trip, items, parsedTickets);
    delete doc.items;
    const created = await createTrip(trip.title, doc);
    const cloudId = created.id;
    link(localId, cloudId);
    noteLocalSync(localId, items);
    const st = loadSync(localId);
    st.docUpdatedAt = created.updated_at || null;
    saveSyncState(localId, st);
    await sync(localId, items);
    return cloudId;
  }

  // 서버 여행을 이 기기로 가져온다 (참여하기와 자동 백업이 함께 쓴다). 이미 있으면 건너뛴다.
  // force=true 면 연결만 남고 여행이 사라진 경우처럼 다시 받는다.
  async function importTrip(cloudId, force) {
    const existing = localIdOf(cloudId);
    if (existing && !force) return { localId: existing, raw: null, items: null, existing: true };

    const trip = await fetchTrip(cloudId);
    if (!trip) throw { code: "invite_invalid", message: "초대 코드가 맞지 않거나 만료됐어요" };
    const localId = existing || ("cloud-" + cloudId); // COLLAB.md 6장: 안드로이드와 같은 규칙
    const rows = await pullItems(cloudId, null);
    const st = emptySync();
    for (const row of rows) st.snapshot[row.id] = row;
    st.lastPulled = rows.reduce((max, row) => laterOf(max, row.updatedAt), null);
    st.docUpdatedAt = trip.updated_at || null;
    st.backedAt = Date.now();
    saveSyncState(localId, st);
    link(localId, cloudId);
    const raw = { ...obj(trip.doc), id: localId };
    const items = logic.visible(st).map(row => model.parseItem(JSON.parse(row.data)));
    return { localId, raw, items, existing: false };
  }

  async function join(input) {
    const code = logic.parseInvite(input);
    if (!code) throw { code: "invite_invalid", message: "초대 코드가 맞지 않아요" };
    const cloudId = await acceptInvite(code);
    return importTrip(cloudId);
  }

  function sameCanonical(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (canonical(a[i]) !== canonical(b[i])) return false;
    }
    return true;
  }

  const syncLocks = {};

  async function sync(localId, currentItems) {
    if (syncLocks[localId]) return syncLocks[localId];
    const task = doSync(localId, currentItems).finally(() => { delete syncLocks[localId]; });
    syncLocks[localId] = task;
    return task;
  }

  // 네트워크를 기다리는 동안 noteLocal 이 기록한 편집(저장소의 outbox)을 잃지 않게 합친다.
  // 보낸 행과 똑같은 것은 이미 올라갔으니 빼고, 새로 생기거나 달라진 것만 남긴다.
  function keepConcurrentEdits(localId, st, sent) {
    const latest = loadSync(localId);
    const sentById = {};
    for (const r of sent) sentById[r.id] = r;
    for (const [id, row] of Object.entries(latest.outbox || {})) {
      const s = sentById[id];
      if (!s || s.data !== row.data || s.position !== row.position || s.deleted !== row.deleted) st.outbox[id] = row;
    }
  }

  async function doSync(localId, currentItems) {
    const cloudId = cloudIdOf(localId);
    if (!cloudId) throw { code: "not_shared", message: "공유 여행이 아닙니다" };
    noteLocalSync(localId, currentItems);
    let st = loadSync(localId);

    const outboxRows = Object.values(st.outbox);
    if (outboxRows.length) {
      const echoed = await upsertItems(cloudId, outboxRows);
      st = logic.applyPushed(st, outboxRows, echoed);
      keepConcurrentEdits(localId, st, outboxRows);
      saveSyncState(localId, st);
    }

    const rows = await pullItems(cloudId, logic.pullSince(st.lastPulled));
    st = logic.applyPulled(st, rows);

    const trip = await fetchTrip(cloudId);
    if (!trip) {
      unlink(localId);
      throw { code: 404, message: "이 여행에서 나갔거나 여행이 삭제됐어요" };
    }
    let tripRaw = null;
    if (trip.updated_at !== st.docUpdatedAt) {
      tripRaw = { ...obj(trip.doc), id: localId };
      st.docUpdatedAt = trip.updated_at;
    }
    keepConcurrentEdits(localId, st, outboxRows);
    st.backedAt = Date.now(); // 마지막으로 서버와 맞춘 시각
    saveSyncState(localId, st);

    const items = logic.visible(st).map(row => model.parseItem(JSON.parse(row.data)));
    const changed = !sameCanonical(currentItems, items);
    return { items: changed ? items : null, tripRaw };
  }

  async function leave(localId) {
    const cloudId = cloudIdOf(localId);
    if (!cloudId) return;
    const s = session();
    if (s && s.user_id) await removeMemberApi(cloudId, s.user_id);
    unlink(localId);
  }

  async function deleteShared(localId) {
    const cloudId = cloudIdOf(localId);
    if (!cloudId) return;
    await deleteTrip(cloudId);
    unlink(localId);
  }

  async function pushTripDoc(localId, trip, items, tickets) {
    const cloudId = cloudIdOf(localId);
    if (!cloudId) return;
    const doc = model.exportTrip(trip, items, tickets != null ? tickets : (trip.tickets || []));
    delete doc.items;
    const updated = await patchTrip(cloudId, doc);
    if (updated) {
      const st = loadSync(localId);
      st.docUpdatedAt = updated.updated_at || st.docUpdatedAt;
      saveSyncState(localId, st);
    }
  }

  async function membersOf(localId) {
    const cloudId = cloudIdOf(localId);
    if (!cloudId) throw { code: "not_shared", message: "공유 여행이 아닙니다" };
    return members(cloudId);
  }

  async function invite(localId) {
    const cloudId = cloudIdOf(localId);
    if (!cloudId) throw { code: "not_shared", message: "공유 여행이 아닙니다" };
    return createInvite(cloudId);
  }

  async function removeMemberLocal(localId, userId) {
    const cloudId = cloudIdOf(localId);
    if (!cloudId) throw { code: "not_shared", message: "공유 여행이 아닙니다" };
    await removeMemberApi(cloudId, userId);
  }

  return {
    SUPABASE_URL,
    KEY,
    logic,
    // 인증
    signUp, signIn, signOut, session, validToken, displayName, saveDisplayName,
    startSocialLogin, completeSocialLogin, pollHandoff, putHandoff, pendingSocialLogin,
    ready,
    // 서버 API (cloudId 기준)
    createTrip, fetchTrip, patchTrip, deleteTrip, upsertItems, pullItems,
    members, createInvite, acceptInvite,
    listTrips, importTrip,
    // 저장소
    isShared, isForeign, cloudIdOf, lastBackupAt,
    // 동기화 API (localId 기준, app.js 용)
    noteLocal: noteLocalSync,
    enable, join, sync, leave, deleteShared, pushTripDoc, membersOf, invite,
    removeMember: removeMemberLocal,
  };
})();
