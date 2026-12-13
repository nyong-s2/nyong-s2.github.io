// 방문 통계(GoatCounter). 쿠키를 쓰지 않고 IP 주소도 저장하지 않습니다.
// CODE에 GoatCounter 사이트 코드(예: "wheretonext")를 넣으면 켜지고, 비워 두면 아무것도 보내지 않습니다.
(() => {
  "use strict";
  const CODE = "wheretonext";
  const queue = [], sent = new Set();
  const ready = () => window.goatcounter && typeof window.goatcounter.count === "function";
  const send = (path, title) => window.goatcounter.count({ path, title: title || path, event: true });
  // 행동 기록: track("city/paris"). 같은 기록은 한 번 방문에 한 번만 셉니다.
  window.track = (path, title) => {
    if (!CODE || !path || sent.has(path)) return;
    sent.add(path);
    if (ready()) send(path, title); else queue.push([path, title]);
  };
  // 사람이 적은 검색어: 이메일이나 긴 숫자처럼 개인정보일 수 있는 것은 보내지 않음
  window.trackText = (kind, text) => {
    const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 30);
    if (t.length < 2 || /@|\d{5,}/.test(t)) return;
    window.track(`${kind}/${t}`, `${kind}: ${t}`);
  };
  if (!CODE) return;
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://gc.zgo.at/count.v4.js";
  s.integrity = "sha384-nRw6qfbWyJha9LhsOtSb2YJDyZdKvvCFh0fJYlkquSFjUxp9FVNugbfy8q1jdxI+";
  s.crossOrigin = "anonymous";
  s.dataset.goatcounter = `https://${CODE}.goatcounter.com/count`;
  s.onload = () => { while (queue.length && ready()) send(...queue.shift()); };
  document.head.appendChild(s);
})();
