// 구글 로그인: 하트(저장한 곳)를 계정에 보관해 다른 기기에서도 보이게 합니다.
// 로그인하지 않으면 지금처럼 이 브라우저에만 저장됩니다. 이름과 이메일은 하트 목록에 함께 적지 않습니다.
import config from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/13.5.0";
const box = document.querySelector("#account"), note = document.querySelector("#saved-note"), btn = document.querySelector("#acct-btn");
const OWNER = "wheretonext.account";     // 이 기기의 하트가 어느 계정 것인지
const PENDING = "wheretonext.pending";   // 아직 계정에 올리지 못한 변경 {장소: true(저장)/false(해제)}

const read = (key, empty) => { try { return JSON.parse(localStorage.getItem(key)) ?? empty; } catch { return empty; } };
const write = (key, v) => { try { v === null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(v)); } catch { /* 저장이 막힌 브라우저 */ } };

// 카카오톡 등 앱 안의 브라우저에서는 구글이 로그인을 막음
const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|everytimeApp/i.test(navigator.userAgent);

let fb, auth, db, user = null, busy = false, again = false, lastPull = 0, timer, message = "";

// 오른쪽 위 버튼을 누르면 열리는 작은 창
function open(on) {
  box.hidden = !on;
  btn.setAttribute("aria-expanded", String(on));
}
function draw() {
  const name = user ? "내 계정" : "로그인";
  btn.classList.add("ready");
  btn.classList.toggle("in", !!user);
  btn.setAttribute("aria-label", name);
  btn.querySelector("span").textContent = name;
  if (user) {
    note.textContent = "로그인한 모든 기기에서 볼 수 있습니다";
    box.innerHTML = `<p class="note small">구글 계정으로 로그인되어 있습니다.</p><p class="acct-msg" role="status"></p><div class="acct-row"><button type="button" class="btn" data-acct="out">로그아웃</button></div>
      <details class="more"><summary>계정 관리</summary><p class="note">저장한 곳과 로그인 정보를 모두 지웁니다.</p><button type="button" class="btn" data-acct="delete">내 기록 지우고 탈퇴</button></details>`;
  } else {
    note.innerHTML = `지금은 이 브라우저에만 저장됩니다. <button type="button" class="link" data-acct-open>로그인</button>하면 다른 기기에서도 볼 수 있습니다`;
    box.innerHTML = `<div class="acct-row"><button type="button" class="btn primary" data-acct="in">구글로 로그인</button></div>
      <p class="acct-msg" role="status"></p><p class="note small">로그인하면 <a href="privacy.html">개인정보 처리방침</a>에 따라 저장한 곳이 계정에 보관됩니다. 만 14세 이상만 이용할 수 있습니다.</p>`;
  }
  say(message);
}
function say(text) {
  message = text;
  const el = box.querySelector(".acct-msg");
  if (el) el.textContent = text;
}

// ---------- 계정과 맞추기 ----------
const ref = () => fb.doc(db, "users", user.uid);

// 이 기기에서 바꾼 것을 계정에 올림
async function push() {
  const sent = read(PENDING, {});
  for (const on of [true, false]) {
    const ids = Object.keys(sent).filter((k) => sent[k] === on);
    if (!ids.length) continue;
    await fb.setDoc(ref(), { saved: on ? fb.arrayUnion(...ids) : fb.arrayRemove(...ids), updated_at: fb.serverTimestamp() }, { merge: true });
    const left = read(PENDING, {});
    for (const k of ids) if (left[k] === on) delete left[k];   // 올리는 사이에 다시 바꾼 것은 남겨 둠
    write(PENDING, left);
  }
}
// 계정에 있는 목록을 이 기기로 가져옴
async function pull() {
  const me = user.uid, snap = await fb.getDoc(ref());
  if (!user || user.uid !== me) return;
  let list = (snap.exists() && snap.data().saved) || [];
  for (const [k, on] of Object.entries(read(PENDING, {}))) {
    list = list.filter((x) => x !== k);
    if (on) list.push(k);
  }
  window.WTN.setSaved(list);
  lastPull = Date.now();
}
async function sync(withPull) {
  if (!user) return;
  if (busy) { again = again || (withPull ? "pull" : "push"); return; }
  busy = true;
  try {
    await push();
    if (withPull) await pull();
    say("");
    if (user) note.textContent = "로그인한 모든 기기에서 볼 수 있습니다";
  } catch (e) {
    console.warn(e);
    say("지금은 계정에 연결하지 못했습니다. 이 기기에 저장해 두었다가 다음에 맞추겠습니다.");
    note.textContent = message;
  }
  busy = false;
  if (again) { const next = again; again = false; sync(next === "pull"); }
}

function onUser(u) {
  if (u && !user) open(false);
  user = u;
  if (u) {
    const owner = read(OWNER, null);
    if (owner !== u.uid) {
      if (owner) { window.WTN.setSaved([]); write(PENDING, {}); }   // 다른 사람이 쓰던 기기면 섞지 않음
      else write(PENDING, Object.fromEntries(window.WTN.getSaved().map((k) => [k, true])));   // 로그인 전에 누른 하트도 계정으로
      write(OWNER, u.uid);
    }
  }
  draw();
  if (u) sync(true);
}
function forget() {
  write(OWNER, null);
  write(PENDING, null);
  window.WTN.setSaved([]);
}

document.addEventListener("wtn:saved", (e) => {
  if (!read(OWNER, null)) return;   // 로그인한 적 없는 기기
  write(PENDING, { ...read(PENDING, {}), [e.detail.id]: e.detail.on });
  clearTimeout(timer);
  timer = setTimeout(() => sync(false), 800);
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") sync(false);
  else if (Date.now() - lastPull > 60000) sync(true);
});
window.addEventListener("online", () => sync(true));

// ---------- 버튼 ----------
const actions = {
  async in() {
    if (inApp) { say("카카오톡 같은 앱 안에서는 구글 로그인이 막혀 있습니다. 메뉴에서 '다른 브라우저로 열기'를 누른 뒤 로그인해 주세요."); return; }
    await fb.signInWithPopup(auth, new fb.GoogleAuthProvider());
  },
  async out() {
    await push();   // 마지막 변경까지 올린 뒤
    await fb.signOut(auth);
    forget();
    draw();
    open(false);
    btn.focus();
  },
  async delete() {
    if (!confirm("저장한 곳이 모두 지워지고 되돌릴 수 없습니다. 탈퇴할까요?")) return;
    const me = ref();
    await fb.reauthenticateWithPopup(user, new fb.GoogleAuthProvider());
    await fb.deleteDoc(me);
    await fb.deleteUser(user);
    forget();
    message = "탈퇴했습니다. 저장한 곳을 모두 지웠습니다.";
    draw();
  },
};
btn.addEventListener("click", () => open(box.hidden));
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-acct-open]")) { open(true); box.querySelector("button").focus(); }
  else if (!box.hidden && e.target.isConnected && !e.target.closest("#account, #acct-btn")) open(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !box.hidden) { open(false); btn.focus(); }
});
box.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-acct]");
  if (!b) return;
  b.disabled = true;
  say("");
  try { await actions[b.dataset.acct](); } catch (err) {
    const code = err.code || "";
    if (/popup-closed|cancelled-popup/.test(code)) say("로그인 창이 닫혔습니다. 다시 눌러 주세요.");
    else if (/popup-blocked/.test(code)) say("브라우저가 로그인 창을 막았습니다. 주소창 옆에서 팝업을 허용한 뒤 다시 눌러 주세요.");
    else if (b.dataset.acct === "out") say("마지막에 누른 하트를 아직 올리지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.");
    else say("지금은 할 수 없습니다. 잠시 뒤 다시 해 주세요.");
    console.warn(err);
  }
  b.disabled = false;
});

if (config && window.WTN) {
  try {
    const [app, a, f] = await Promise.all(["app", "auth", "firestore-lite"].map((m) => import(`${SDK}/firebase-${m}.js`)));
    fb = { ...app, ...a, ...f };
    const base = fb.initializeApp(config);
    auth = fb.getAuth(base);
    auth.languageCode = "ko";
    db = fb.getFirestore(base);
    fb.onAuthStateChanged(auth, onUser);
  } catch (e) { console.warn("로그인 기능을 불러오지 못했습니다.", e); }
}