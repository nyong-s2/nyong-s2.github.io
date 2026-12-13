// 의견 보내기: 적은 글만 Firebase(서울 리전)의 feedback에 저장합니다. 누가 보냈는지는 기록하지 않습니다.
import config from "./firebase-config.js";
const SDK = "https://www.gstatic.com/firebasejs/13.5.0";
const $ = (s) => document.querySelector(s);
const open = $("#fb-open"), form = $("#fb-form"), box = $("#fb-text"), msg = $("#fb-msg");
let db = null, fs = null, last = 0;

if (!config || !open) { if (open) open.closest(".feedback").hidden = true; }
else {
  open.addEventListener("click", () => {
    const on = form.hidden;
    form.hidden = !on;
    open.setAttribute("aria-expanded", String(on));
    if (on) box.focus();
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = box.value.trim();
    if (text.length < 2) { msg.textContent = "두 글자 이상 적어 주세요."; return; }
    if (Date.now() - last < 60000) { msg.textContent = "방금 보내셨어요. 1분 뒤에 다시 보낼 수 있습니다."; return; }
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    msg.textContent = "보내는 중...";
    try {
      if (!db) {
        const [app, f] = await Promise.all(["app", "firestore-lite"].map((m) => import(`${SDK}/firebase-${m}.js`)));
        fs = f;
        const base = app.getApps().find((a) => a.name === "feedback") || app.initializeApp(config, "feedback");   // 로그인용 기본 앱과 따로 씀
        db = fs.getFirestore(base);
      }
      await fs.addDoc(fs.collection(db, "feedback"), { text: text.slice(0, 1000), page: location.hash.slice(0, 100), created_at: fs.serverTimestamp() });
      last = Date.now();
      box.value = "";
      msg.textContent = "고맙습니다. 잘 받았습니다.";
      if (window.track) window.track("feedback/sent", "의견 보냄");
    } catch (err) {
      console.warn(err);
      msg.textContent = "지금은 보낼 수 없습니다. 잠시 뒤 다시 해 주세요.";
    }
    btn.disabled = false;
  });
}
