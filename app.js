// Where to next? — 수집기가 만든 JSON(data/)만 읽어서 보여 줍니다.
(() => {
  "use strict";

  // ---------- 도구 ----------
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pct = (g) => (g == null ? "–" : (g >= 0 ? "+" : "") + Math.round(g * 100) + "%");
  const num = (v, digits = 0) => (v == null ? "–" : Number(v).toLocaleString("ko-KR", { maximumFractionDigits: digits }));
  const day = (iso) => (iso ? iso.slice(0, 10).replace(/-/g, ".") : "–");
  const monthName = (m) => `${+m.split("-")[1]}월`;
  const monthLabel = (m) => `${m.split("-")[0]}년 ${monthName(m)}`;
  const squash = (s) => String(s).toLowerCase().replace(/\s+/g, "");
  const plainName = (c) => c.name_ko.replace(/\(.*\)/, "").trim();
  const country = (c) => (plainName(c) === c.country ? "" : esc(c.country));
  const hoursText = (h) => {
    const t = Math.round(h * 6) * 10, H = Math.floor(t / 60), M = t % 60;
    return "약 " + [H ? `${H}시간` : "", M ? `${M}분` : ""].filter(Boolean).join(" ");
  };
  const icon = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const HEART = icon('<path d="M12 20.5S3.5 15.4 3.5 9.3A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 8.5 2.7c0 6.1-8.5 11.2-8.5 11.2Z"/>');

  const state = { index: null, config: null, styles: null, data: null, rank: {}, taste: "", base: "", detail: null, places: null, photos: new Set(), cat: "", course: 0, related: "", found: null };   // found: 검색으로 찾은 근교 {city, name}
  const cityById = (id) => state.config.cities.find((c) => c.id === id);

  async function getJSON(path) {
    const r = await fetch(path, { cache: "no-cache" });
    if (!r.ok) throw new Error(`${path} (${r.status})`);
    return r.json();
  }

  // ---------- 사진: images/ 폴더에 파일이 있으면 그림 위에 덮어서 보여 줍니다 ----------
  const missing = new Set();
  const media = (path, art) => `<span class="media">${art}${missing.has(path) ? "" : `<img src="${path}" alt="" loading="lazy" data-photo="${path}">`}</span>`;
  const photo = (path, art) => state.photos.has(path)
    ? `<span class="media"><img src="${path}" alt="" loading="lazy" data-photo="${path}"></span>` : art();
  const cityMedia = (id) => photo(`images/cities/${id}.jpg`, () => media(`images/cities/${id}.jpg`, Scenes.city(id)));
  const placeMedia = (id, p) => photo(`images/places/${p.photo}.jpg`, () => cityMedia(id));   // 장소 사진이 없으면 도시 사진
  document.addEventListener("load", (e) => { if (e.target.dataset && e.target.dataset.photo) e.target.classList.add("ready"); }, true);
  document.addEventListener("error", (e) => {
    if (e.target.dataset && e.target.dataset.photo) { missing.add(e.target.dataset.photo); e.target.remove(); }
  }, true);

  // ---------- 저장한 도시 ----------
  const KEY = "wheretonext.saved";
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch { saved = []; }
  const heart = (c) => {
    const on = saved.includes(c.id);
    return `<button type="button" class="heart" data-save="${c.id}" aria-pressed="${on}" aria-label="${esc(plainName(c))} 저장">${HEART}</button>`;
  };
  function toggleSave(id) {
    saved = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* 저장이 막힌 브라우저 */ }
    document.querySelectorAll(`[data-save="${id}"]`).forEach((b) => b.setAttribute("aria-pressed", String(saved.includes(id))));
    renderSaved();
    document.dispatchEvent(new CustomEvent("wtn:saved", { detail: { id, on: saved.includes(id) } }));   // account.js가 계정에도 저장
  }
  // 로그인한 계정의 하트 목록으로 바꿀 때 (account.js에서 씀)
  window.WTN = {
    getSaved: () => [...saved],
    setSaved(list) {
      saved = [...new Set(list.filter((x) => typeof x === "string"))];
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* 저장이 막힌 브라우저 */ }
      document.querySelectorAll("[data-save]").forEach((b) => b.setAttribute("aria-pressed", String(saved.includes(b.dataset.save))));
      if (state.config) renderSaved();
    },
  };
  function renderSaved() {
    paintPins();
    renderRoute();
    const cs = saved.map(cityById).filter(Boolean);
    if (!saved.includes(state.related)) state.related = "";
    const ps = saved.filter((s) => s.includes("/")).map((s) => {
      const id = s.split("/")[0], name = s.slice(id.length + 1), c = cityById(id), p = c && (placesOf(id).find((x) => x.name === name) || tripsOf(id).find((x) => x.name === name));
      return p ? savedCard(c, p) + (state.related === s ? relatedHTML(c, p) : "") : "";
    }).join("");
    const clear = trip.cleared ? `<p class="clear-row" role="status">저장한 곳 ${trip.cleared.length}개를 지웠습니다. <button type="button" class="link" data-clear-saved="undo">되돌리기</button></p>`
      : !saved.length ? "" : trip.clearAsk ? `<p class="clear-row" role="status">저장한 곳 ${saved.length}개를 모두 지울까요? <button type="button" class="link" data-clear-saved="yes">모두 지우기</button><button type="button" class="link" data-clear-saved="no">취소</button></p>`
      : `<p class="clear-row"><button type="button" class="link" data-clear-saved="ask">전체 지우기</button></p>`;
    $("#saved-cards").innerHTML = clear + (cs.length || ps
      ? (cs.length ? `<div class="grid">${cs.map((c) => cityCard(c, "", country(c))).join("")}</div>` : "") + (ps ? `<div class="places wide">${ps}</div>` : "")
      : `<p class="note">마음에 드는 도시나 장소의 하트를 누르면 여기에 모입니다.</p>`);
  }
  // 저장한 곳 전체 지우기 (한 번 더 묻고, 지운 뒤에도 잠깐 되돌릴 수 있게)
  function clearSaved(step) {
    const list = step === "undo" ? trip.cleared || [] : step === "yes" ? [...saved] : null;
    trip.clearAsk = step === "ask";
    trip.cleared = step === "yes" ? list : null;
    for (const id of list || []) {
      if (saved.includes(id) !== (step === "undo")) toggleSave(id);   // 계정에도 하나씩 반영됨
    }
    renderSaved();
    const x = $(`#saved-cards [data-clear-saved]`);
    if (x) x.focus({ preventScroll: true });
  }

  // ---------- 내 여행 루트 ----------
  const trip = { open: false, off: new Set(), on: new Set(), added: [], adding: false, q: "", note: "", days: 8, start: "", order: null, plan: null, line: null, day: {}, twice: new Set() };
  // 고를 수 있는 도시: 저장한 도시(기본 선택), 저장한 장소가 있는 도시, 루트에만 추가한 도시
  function tripCities() {
    const ids = saved.filter((s) => cityById(s));
    const extra = [...new Set(saved.filter((s) => s.includes("/")).map((s) => s.split("/")[0]))].filter((id) => cityById(id) && !ids.includes(id) && !trip.added.includes(id));
    const added = trip.added.filter((id) => !ids.includes(id));
    return { ids, extra, added, picked: [...ids.filter((id) => !trip.off.has(id)), ...extra.filter((id) => trip.on.has(id)), ...added] };
  }
  const gmapLeg = (a, b) => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(`${plainName(a)}, ${a.country}`)}&destination=${encodeURIComponent(`${plainName(b)}, ${b.country}`)}&travelmode=transit`;
  function segText(s) {
    const to = plainName(cityById(s.to)), from = plainName(cityById(s.from));
    if (s.mode === "비행기") return `${esc(from)} → ${esc(to)} 비행기 ${hoursText(s.hours)}${s.stop ? ", 갈아탈 수 있음" : ""} <span>공항 오가는 시간까지 ${hoursText(s.door)}</span>`;
    return `${esc(from)} → ${esc(to)} ${esc(s.mode)} ${hoursText(s.hours)}`;
  }
  // 한국에서 들어가고 나오는 길: 그 도시에 인천 직항이 있는지, 없으면 어디서 갈아타는지
  function krText(k, id) {
    const via = esc(plainName(cityById(k.via)));
    if (k.via !== id) return `가까운 큰 공항은 ${via}${k.direct ? "(인천 직항 있음)" : "(경유 1번)"}, ${via}에서 기차·버스로 ${hoursText(k.hours)}`;
    return k.direct ? "인천 직항 있음" : "직항 없음, 경유 1번";
  }
  const VERDICT = { "여유": "여유 있어요", "빠듯": "빠듯하지만 갈 수 있어요", "일부": "모두 가기는 어려워요", "무리": "날이 너무 짧아요" };
  const gap = (h) => Math.abs(h) < 1 / 12 ? "이동 시간은 추천 순서와 비슷합니다." : `추천 순서보다 이동이 ${hoursText(Math.abs(h))} ${h > 0 ? "더 걸립니다." : "짧습니다."}`;
  function routeResult() {
    const { picked } = tripCities();
    trip.plan = null;
    if (trip.line) clearRoute();
    if (picked.length < 2) return `<p class="note">도시를 2곳 이상 골라 주세요.</p>`;
    if (picked.length > RoutePlan.MAX) return `<p class="note">한 번에 ${RoutePlan.MAX}곳까지 계산할 수 있습니다. 몇 곳을 빼 주세요.</p>`;
    const p = trip.plan = RoutePlan.plan(picked, trip.days, picked.includes(trip.start) ? trip.start : "", state.config, trip.order, { day: trip.day, twice: [...trip.twice] });
    if (!p.custom) trip.order = null;   // 도시가 바뀌면 다시 추천 순서로
    const B = RoutePlan.base, names = (ids) => ids.map((id) => esc(plainName(cityById(id)))).join(", ");
    const nm = (id) => esc(plainName(cityById(B(id))));
    const ro = (id) => { const t = plainName(cityById(B(id))), k = t.charCodeAt(t.length - 1) - 0xAC00; return k >= 0 && k < 11172 && k % 28 && k % 28 !== 8 ? "으로" : "로"; };
    const eun = (id) => { const t = plainName(cityById(B(id))), k = t.charCodeAt(t.length - 1) - 0xAC00; return k >= 0 && k < 11172 && k % 28 ? "은" : "는"; };
    // 당일치기 추천: 이미 당일치기로 바꾼 곳과 그 기준 도시는 빼고
    const dayTips = RoutePlan.dayOptions(p.order.filter((id) => !id.includes("~")), state.config).filter((o) => !trip.day[o.base]);
    const stops = p.order.map((id, i) => {
      const c = cityById(B(id)), cid = B(id), mine = saved.filter((s) => s.startsWith(`${cid}/`)).map((s) => esc(s.slice(cid.length + 1))), leg = p.legs[i];
      const again = p.order.slice(0, i).some((x) => B(x) === cid), days = again ? [] : p.dayTrips.filter((t) => t.base === cid);
      const ends = i === 0 || i === p.order.length - 1;
      const inner = `${days.map((t) => `<p>당일치기: <b>${nm(t.id)}</b> (${t.leg ? t.leg.segs.map((x) => esc(x.mode)).join("·") + " " + hoursText(t.leg.hours) + ", 왕복" : "왕복"}) <button type="button" class="link" data-route="unday" data-id="${t.id}">하룻밤 묵기로 바꾸기</button></p>`).join("")}${again
        ? `<button type="button" class="link" data-route="untwice" data-id="${cid}">다시 들르기 빼기</button>`
        : !trip.twice.has(cid) && ends && p.order.length > 1 ? `<button type="button" class="link" data-route="twice" data-id="${cid}">${nm(id)}에 한 번 더 들르기</button>` : ""}`;
      const sub = inner ? `<li class="r-leg r-sub">${inner}</li>` : "";
      return `<li class="r-stop" data-stop="${id}"><button type="button" class="r-city" data-city="${cid}"><span class="shot">${cityMedia(cid)}</span><span><b>${esc(plainName(c))}${again ? " (다시)" : ""}</b><small>${p.stay[id]}박${days.length ? `, 당일치기 ${days.length}번 포함` : ""}${mine.length && !again ? `, 저장한 곳: ${mine.join(", ")}` : ""}</small></span></button>${p.order.length > 1 ? `<span class="r-move"><button type="button" data-route="up" data-id="${id}" aria-label="${esc(plainName(c))} 앞으로 옮기기"${i ? "" : " disabled"}>↑</button><button type="button" data-route="down" data-id="${id}" aria-label="${esc(plainName(c))} 뒤로 옮기기"${leg ? "" : " disabled"}>↓</button></span><span class="r-grip" title="끌어서 순서 바꾸기" aria-hidden="true"></span>` : ""}</li>` +
        sub + (leg ? `<li class="r-leg"><p>${leg.segs.map(segText).join("<br>")}</p>${leg.hours >= 5 ? `<small>이동에 반나절쯤 씁니다</small>` : ""}<a href="${gmapLeg(c, cityById(B(p.order[i + 1])))}" target="_blank" rel="noopener">구글 지도에서 확인</a></li>` : "");
    }).join("");
    const fresh = [...new Set([...p.order.map(B), ...p.dayTrips.map((t) => t.id)])].filter((id) => !saved.includes(id));
    const last = B(p.order[p.order.length - 1]), first = B(p.order[0]), far = p.order.length > 1;
    const count = new Set(p.order.map(B)).size + p.dayTrips.length;
    // 한쪽 끝만 직항이면: 직항 도시로 돌아와서 나오는(또는 거기서 시작하는) 왕복 루트를 안내. 예: 헬싱키 → 로바니에미 → 헬싱키
    const kin = p.korea.in, kout = p.korea.out, twiced = p.order.some((x) => x.includes("~"));
    const back = !far || twiced || kin.direct === kout.direct ? ""
      : kin.direct ? `${nm(last)}에는 인천 직항이 없어요. 마지막에 ${nm(first)}${ro(first)} 돌아와서 나오면 직항 왕복 항공권으로 다닐 수 있어요. <button type="button" class="link" data-route="twice" data-id="${B(first)}">${nm(first)}${ro(first)} 돌아와서 나오기</button>`
      : `${nm(first)}에는 인천 직항이 없어요. ${nm(last)}${ro(last)} 먼저 들어가서 시작하면 직항 왕복 항공권으로 다닐 수 있어요. <button type="button" class="link" data-route="twice" data-id="${B(last)}">${nm(last)}에서 시작하기</button>`;
    return `<div class="r-head"><span class="r-verdict" data-v="${p.verdict}">${VERDICT[p.verdict]}</span><p>${count}곳, ${trip.days - 1}박 ${trip.days}일${far ? `, 도시 사이 이동 모두 ${hoursText(p.hours)}` : ""}</p></div>
      ${p.dropped.length ? `<p class="r-drop"><b>${names(p.dropped)}</b> 없이 짰습니다. 모두 가려면 ${p.allDays}일 이상을 추천합니다.</p>` : p.verdict === "무리" ? `<p class="r-drop">${p.allDays}일 이상을 추천합니다.</p>` : ""}
      ${dayTips.map((o) => `<p class="r-drop"><b>${nm(o.id)}</b>${eun(o.id)} ${nm(o.base)}에서 땅으로 ${hoursText(o.hours)}이라 당일치기로 다녀올 수 있어요. <button type="button" class="link" data-route="day" data-id="${o.id}" data-base="${o.base}">당일치기로 바꾸기</button></p>`).join("")}
      ${back ? `<p class="r-drop">${back}</p>` : ""}
      ${p.custom ? `<p class="r-drop">직접 바꾼 순서입니다. ${gap(p.extra)} <button type="button" class="link" data-route="reset">추천 순서로 되돌리기</button></p>` : far ? `<p class="note small r-tipline">오른쪽 손잡이를 끌거나 화살표를 눌러 순서를 바꿀 수 있습니다.</p>` : ""}
      <ol class="r-list">${stops}</ol>
      <p class="note r-korea"><b>한국에서 오가기</b> 들어가기: ${esc(plainName(cityById(first)))} (${krText(p.korea.in, first)})${far ? `, 나오기: ${esc(plainName(cityById(last)))} (${krText(p.korea.out, last)})` : ""}</p>
      ${far ? `<p class="note">${(() => { const i = p.korea.in.via, o = p.korea.out.via; return i === o ? `${esc(plainName(cityById(i)))}에서 들어가고 나오니 왕복 항공권으로 충분합니다.` : `${esc(plainName(cityById(i)))} 도착, ${esc(plainName(cityById(o)))} 출발인 다구간 항공권을 알아보면 되돌아가지 않아도 됩니다.`; })()}</p>
      <div class="acct-row"><button type="button" class="btn" data-route="map">지도에서 보기</button>${fresh.length ? `<button type="button" class="btn primary" data-route="save">이 루트의 도시 저장하기</button>` : ""}</div>
      ${fresh.length ? `<p class="note small">루트가 마음에 들면 <b>${names(fresh)}</b>도 '저장한 곳'에 넣어 둘 수 있습니다.</p>` : ""}` : ""}
      <p class="note small" id="route-note" role="status">${esc(trip.note)}</p>
      <p class="note small">이동 시간은 대략적인 값입니다. 비행기는 거리로 어림한 것이라 직항이 없거나 계절에만 다닐 수 있으니, 예약하기 전에 꼭 확인해 주세요. 추천 순서는 인천 직항이 있는 도시(정기편 기준, 대략)를 시작·끝으로 조금 앞세웠지만, 직항이 없는 도시도 경유로 오갈 수 있습니다. 한국에서 오가는 날은 날수에서 뺐습니다.</p>`;
  }
  function renderRoute() {
    const box = $("#route"), { ids, extra, added, picked } = tripCities();
    if (!window.RoutePlan) return;
    const result = trip.open ? routeResult() : "";
    if (!trip.open) { box.innerHTML = `<button type="button" class="btn primary" data-route="open" aria-expanded="false">내 여행 루트 만들기</button>`; return; }
    const chip = (id) => `<button type="button" class="chip" data-route="pick" data-id="${id}" aria-pressed="${picked.includes(id)}">${esc(plainName(cityById(id)))}</button>`;
    box.innerHTML = `<div class="r-box"><div class="r-top"><h3>내 여행 루트</h3><button type="button" class="link" data-route="open" aria-expanded="true">접기</button></div>
      <p class="r-label">갈 도시</p><div class="chips" role="group" aria-label="갈 도시">${[...ids, ...extra].map(chip).join("")}${added.map((id) => `<button type="button" class="chip r-added" data-route="remove" data-id="${id}" aria-label="${esc(plainName(cityById(id)))} 빼기">${esc(plainName(cityById(id)))}<span aria-hidden="true">×</span></button>`).join("")}<button type="button" class="chip r-plus" data-route="adding" aria-expanded="${trip.adding}">+ 도시 추가</button></div>
      ${trip.adding ? `<div class="r-add"><input id="route-q" type="text" value="${esc(trip.q)}" placeholder="도시나 나라 이름" aria-label="추가할 도시 검색" autocomplete="off"><div id="route-found" class="chips">${addList()}</div></div>` : ""}
      ${extra.length ? `<p class="note small">저장한 장소가 있는 도시(${extra.map((id) => esc(plainName(cityById(id)))).join(", ")})도 눌러서 넣을 수 있습니다.</p>` : ""}
      <div class="r-opts"><label>현지에서 보내는 날<select id="route-days">${Array.from({ length: 28 }, (_, i) => i + 3).map((d) => `<option value="${d}"${d === trip.days ? " selected" : ""}>${d}일</option>`).join("")}</select></label>
      <label>시작 도시<select id="route-start">${trip.order ? `<option value="custom" selected>직접 바꾼 순서</option>` : ""}<option value="">자동으로 추천</option>${picked.map((id) => `<option value="${id}"${id === trip.start && !trip.order ? " selected" : ""}>${esc(plainName(cityById(id)))}</option>`).join("")}</select></label></div>
      <div id="route-result" aria-live="polite">${result}</div></div>`;
  }
  // 추가할 수 있는 도시: 이름, 나라로 찾기
  function addable() {
    const { ids, extra, added } = tripCities(), have = [...ids, ...extra, ...added], t = squash(trip.q), land = findCountry(trip.q);
    return state.config.cities.filter((c) => !have.includes(c.id) && (!t || squash(plainName(c)).includes(t) || squash(c.country).includes(t) || c.country === land))
      .sort((a, b) => plainName(a).localeCompare(plainName(b), "ko"));
  }
  const addList = () => addable().map((c) => `<button type="button" class="chip" data-route="add" data-id="${c.id}">${esc(plainName(c))}</button>`).join("") || `<p class="note small">추가할 수 있는 도시가 없습니다. 다른 이름으로 찾아 보세요.</p>`;
  function addCity(id) {
    trip.added.push(id);
    trip.q = "";
    const list = $("#route-found"), top = list ? list.scrollTop : 0;
    renderRoute();
    if ($("#route-found")) $("#route-found").scrollTop = top;
  }
  document.addEventListener("input", (e) => {
    if (e.target.id !== "route-q") return;
    trip.q = e.target.value;
    $("#route-found").innerHTML = addList();
    clearTimeout(trip.missTimer);
    trip.missTimer = setTimeout(() => { if (trip.q.trim().length >= 2 && !addable().length && window.trackText) window.trackText("route-miss", trip.q); }, 1500);
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.id !== "route-q" || e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    const first = trip.q.trim() && addable()[0];
    if (first) { addCity(first.id); $("#route-q").focus({ preventScroll: true }); }
  });
  function routeAction(b) {
    const what = b.dataset.route;
    trip.note = "";
    if (what === "open") { if (!trip.open) (window.track || (() => {}))("route/open", "루트 열기"); trip.open = !trip.open; trip.adding = trip.open && tripCities().picked.length < 2; trip.q = ""; renderRoute(); const x = $("#route [data-route=open]"); if (x) x.focus({ preventScroll: true }); }
    else if (what === "pick") {
      const id = b.dataset.id, { ids, picked } = tripCities(), was = picked.includes(id);
      if (ids.includes(id)) { if (was) trip.off.add(id); else trip.off.delete(id); } else if (was) trip.on.delete(id); else trip.on.add(id);
      renderRoute();
      const x = $(`#route [data-id="${id}"]`);
      if (x) x.focus({ preventScroll: true });
    } else if (what === "up" || what === "down") {
      const id = b.dataset.id, to = trip.plan.order.indexOf(id) + (what === "up" ? -1 : 1);
      moveCity(id, to);
      const x = $(`#route [data-route="${what}"][data-id="${id}"]:not(:disabled)`) || $(`#route .r-move [data-id="${id}"]:not(:disabled)`);
      if (x) x.focus({ preventScroll: true });
    } else if (what === "day" || what === "unday" || what === "twice" || what === "untwice") {
      const id = b.dataset.id;
      if (what === "day") trip.day[id] = b.dataset.base; else if (what === "unday") delete trip.day[id];
      else if (what === "twice") trip.twice.add(id); else trip.twice.delete(id);
      trip.order = null;
      (window.track || (() => {}))(`route/${what}`, "루트 당일치기·다시 들르기");
      renderRoute();
    } else if (what === "reset") {
      trip.order = null;
      renderRoute();
    } else if (what === "adding") {
      trip.adding = !trip.adding;
      trip.q = "";
      renderRoute();
      $("#route .r-plus").focus({ preventScroll: true });
    } else if (what === "add") { (window.track || (() => {}))("route/add-city", "루트에 도시 추가"); addCity(b.dataset.id); $("#route .r-plus").focus({ preventScroll: true }); }
    else if (what === "remove") {
      trip.added = trip.added.filter((id) => id !== b.dataset.id);
      renderRoute();
      $("#route .r-plus").focus({ preventScroll: true });
    } else if (what === "save") {
      (window.track || (() => {}))("route/save-cities", "루트 도시 저장");
      const fresh = trip.plan ? [...new Set([...trip.plan.order.map(RoutePlan.base), ...trip.plan.dayTrips.map((t) => t.id)])].filter((id) => !saved.includes(id)) : [];
      for (const id of fresh) {
        trip.off.delete(id);
        toggleSave(id);
      }
      trip.added = trip.added.filter((id) => !saved.includes(id));
      trip.note = `${fresh.map((id) => plainName(cityById(id))).join(", ")} 저장했습니다. 아래 '저장한 곳'에서 볼 수 있습니다.`;
      renderRoute();
      const x = $("#route [data-route=map]");
      if (x) x.focus({ preventScroll: true });
    } else if (what === "map") drawRoute();
    else if (what === "clear") clearRoute();
  }
  document.addEventListener("change", (e) => {
    if (e.target.id === "route-days") trip.days = +e.target.value;
    else if (e.target.id === "route-start") {
      if (e.target.value === "custom") return;
      trip.start = e.target.value;
      trip.order = null;
    } else return;
    const id = e.target.id;
    renderRoute();
    $(`#${id}`).focus({ preventScroll: true });
  });
  // 손잡이를 끌어 순서 바꾸기
  function moveCity(id, to) {
    const order = trip.plan.order.filter((x) => x !== id);
    order.splice(to, 0, id);
    trip.order = order;
    trip.note = "";
    (window.track || (() => {}))("route/reorder", "루트 순서 바꿈");
    renderRoute();
  }
  document.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest && e.target.closest(".r-grip");
    if (!grip || e.button || !trip.plan) return;
    e.preventDefault();
    const li = grip.closest(".r-stop"), ol = li.parentNode, root = document.documentElement, stops = [...ol.querySelectorAll(".r-stop")], from = stops.indexOf(li);
    const jump = (dy) => window.scrollBy({ top: dy, behavior: "instant" });
    let y = e.clientY, to = from, going = true;
    root.style.overflowAnchor = "none";
    const before = li.getBoundingClientRect().top;
    ol.classList.add("dragging");   // 이동 안내를 접어 도시만 보이게
    li.classList.add("held");
    jump(li.getBoundingClientRect().top - before);   // 접혀도 손가락 아래에 있게
    const tops = stops.map((s) => s.getBoundingClientRect().top + scrollY), step = stops.length > 1 ? tops[1] - tops[0] : 0;
    const grab = y - before;
    try { grip.setPointerCapture(e.pointerId); } catch { /* 없어도 됨 */ }
    const place = () => {
      const top = Math.min(Math.max(y - grab + scrollY, tops[0]), tops[tops.length - 1]);
      to = Math.round((top - tops[0]) / step);
      stops.forEach((s, i) => { s.style.transform = s === li ? `translateY(${top - tops[from]}px)` : i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ""; });
    };
    const tick = () => {   // 화면 끝에 가까우면 저절로 넘김
      if (!going) return;
      const dy = y < 130 ? -8 : y > innerHeight - 80 ? 8 : 0, mine = li.getBoundingClientRect().top;
      if (dy && (dy < 0 ? to > 0 && mine < 180 : to < stops.length - 1)) { jump(dy); place(); }
      requestAnimationFrame(tick);
    };
    const move = (ev) => { if (ev.pointerId === e.pointerId) { y = ev.clientY; place(); } };
    const end = (ev) => {
      if (ev.pointerId !== undefined && ev.pointerId !== e.pointerId) return;
      if (ev.type === "keydown" && ev.key !== "Escape") return;
      going = false;
      for (const t of ["pointerup", "pointercancel", "keydown"]) document.removeEventListener(t, end);
      document.removeEventListener("pointermove", move);
      const at = li.getBoundingClientRect().top;
      if (ev.type === "pointerup" && to !== from && trip.plan) moveCity(li.dataset.stop, to);
      else renderRoute();
      const now = $(`#route [data-stop="${li.dataset.stop}"]`);
      if (now) jump(now.getBoundingClientRect().top - at);   // 놓은 자리 그대로 보이게
      root.style.overflowAnchor = "";
    };
    document.addEventListener("pointermove", move);
    for (const t of ["pointerup", "pointercancel", "keydown"]) document.addEventListener(t, end);
    place();
    requestAnimationFrame(tick);
  });
  function clearRoute() {
    if (trip.line) { map.removeLayer(trip.line); trip.line = null; }
    $("#route-legend").hidden = true;
  }
  function drawRoute() {
    if (!trip.plan) return;
    $("#map").scrollIntoView({ block: "start" });
    if (!map) return;
    setBase("");
    const cs = trip.plan.order.map((id) => cityById(RoutePlan.base(id))), at = (c) => [c.lat, c.lon], g = L.featureGroup();
    trip.plan.legs.forEach((leg, i) => L.polyline([at(cs[i]), at(cs[i + 1])], { color: "#B5793A", weight: 3, dashArray: leg.segs.some((s) => s.mode === "비행기") ? "3 8" : null }).addTo(g));
    cs.forEach((c, i) => L.tooltip({ permanent: true, direction: "right", offset: [8, -18], className: "r-tip" }).setLatLng(at(c)).setContent(`${i + 1}. ${esc(plainName(c))}`).addTo(g));
    trip.line = g.addTo(map);
    map.fitBounds(cs.map(at), { padding: [60, 60], maxZoom: 7 });
    $("#route-legend").hidden = false;
  }

  // 저장한 장소 카드: 누르면 바로 아래에 관련 도시가 펼쳐짐
  function savedCard(c, p) {
    const key = esc(`${c.id}/${p.name}`), open = state.related === `${c.id}/${p.name}`;
    return `<article class="place"><div class="shot"><button type="button" class="pic" data-related="${key}" tabindex="-1" aria-hidden="true">${placeMedia(c.id, p)}</button>
      <button type="button" class="heart" data-save="${key}" aria-pressed="true" aria-label="${esc(p.name)} 저장">${HEART}</button></div>
      <div class="txt"><h4>${esc(p.name)}</h4><p>${esc(plainName(c))}, ${esc(p.desc)}</p>
      <button type="button" class="btn rel-btn" data-related="${key}" aria-expanded="${open}" aria-label="${esc(p.name)} 관련 도시 ${open ? "접기" : "보기"}">${open ? "접기" : "관련 도시 보기"}</button>${outLinks(c, p)}</div></article>`;
  }
  // 관련 도시: 장소 이름에서 알 수 있는 활동(오로라 등)이 있으면 그 활동으로 유명한 도시, 없으면 근처와 같은 나라 도시
  const NOT_TAG = /할그림스키르캬|텔리스키비|넵스키|스파카나폴리|피닉스 파크|시에라네바다|산타 주스타|갤러리 (라파예트|생튀베르)|갤러리아/;   // 이름에 '스키', '스파' 등이 우연히 들어간 곳
  function relatedHTML(c, p) {
    const tags = matchTags(p.name.replace(NOT_TAG, "")).filter((x) => !(x.label === "자전거" && p.name.includes("글라이딩")));
    let list = tags.length ? topCities(tags).map((x) => ({ c: x, why: tags.map((t) => tagWhy(t, x.id)).filter(Boolean).join("<br>") })) : [];
    list = list.filter((x) => x.c.id !== c.id);
    const byTag = list.length > 0;
    if (!byTag) list = nearby(c).ok.map((x) => ({ c: x.c, why: `${esc(plainName(c))}에서 ${esc(x.pair.mode)} ${hoursText(x.pair.hours)}` }));
    if (!byTag) list.push(...state.config.cities.filter((x) => x.id !== c.id && x.country === c.country && !list.some((y) => y.c === x)).map((x) => ({ c: x, why: `같은 나라, ${esc(x.country)}` })));
    const title = byTag ? `${tags.map((t) => esc(t.label)).join(", ")} 하면 떠오르는 도시` : list.length ? `${esc(plainName(c))}에서 이어 가기 좋은 도시` : `${esc(p.name)} 보러 갈 도시`;
    return `<div class="related" role="region" aria-label="${esc(p.name)} 관련 도시"><h3>${title}</h3><div class="grid">${cityCard(c, "저장한 곳", esc(p.name))}${list.slice(0, 5).map((x) => cityCard(x.c, "", x.why)).join("")}</div></div>`;
  }
  function toggleRelated(key) {
    state.related = state.related === key ? "" : key;
    renderSaved();
    const btn = [...document.querySelectorAll("#saved-cards .rel-btn")].find((x) => x.dataset.related === key);
    if (btn) btn.focus({ preventScroll: true });
    const box = $("#saved-cards .related");
    if (box) box.scrollIntoView({ block: "nearest" });
  }

  // ---------- 카드 ----------
  function cityCard(c, badge, sub) {
    return `<article class="card">${cityMedia(c.id)}
      <button type="button" class="hit" data-city="${c.id}">${badge ? `<span class="badge">${badge}</span>` : ""}
        <span class="name">${esc(plainName(c))}</span>${sub ? `<span class="sub">${sub}</span>` : ""}</button>${heart(c)}</article>`;
  }

  // ---------- 뜨는 도시 ----------
  const actText = (r) => (r && r.activities || []).map((a) => esc(a.keyword)).join(", ");

  function renderTrend() {
    const d = state.data;
    $("#meta-line").textContent = d ? `${d.label} 기준, 직전 3개월 평균보다 관심이 늘어난 정도입니다. 마지막 수집 ${day(d.collected_at)}` : "";
    const ready = d && d.ranking_available;
    $("#rank-more").hidden = !ready;
    if (!ready) {
      $("#trend-cards").innerHTML = `<p class="note">${esc(d ? d.ranking_note : "아직 데이터가 없습니다.")}</p>`;
      return;
    }
    $("#trend-cards").innerHTML = `<div class="rail" tabindex="0" role="group" aria-label="상위 도시">${d.ranking.filter((r) => !r.low_data).slice(0, 8).map((r) =>
      cityCard(r, `${r.rank}위 ${pct(r.score)}`, [country(r), actText(r)].filter(Boolean).join("<br>"))).join("")}</div>`;
    const ex = d.excluded || [];
    $("#rank-all").innerHTML = `<ol class="rows">${d.ranking.map((r) => `<li><button type="button" class="row" data-city="${r.id}">
      <span class="no">${r.rank || "–"}</span><span><b>${esc(plainName(r))}</b> <small>${country(r)}</small>${r.low_data ? ` <small class="low-tag">자료 적음</small>` : ""}${actText(r) ? `<small class="acts">${actText(r)}</small>` : ""}</span>
      <span class="pct">${pct(r.score)}</span></button>${heart(r)}</li>`).join("")}</ol>` +
      (d.ranking.some((r) => r.low_data) ? `<p class="note small low-note">'자료 적음'은 검색량이 적어 조금만 변해도 크게 오르내리는 도시입니다. 순위 번호 없이 참고로만 보여 드립니다.</p>` : "") +
      ((d.pending || []).length ? `<p class="note small">새로 추가해 자료를 모으는 도시 ${d.pending.length}곳(${d.pending.map((x) => esc(x.name_ko)).join(", ")})은 자료가 다 모이면 순위에 들어갑니다.</p>` : "") +
      (ex.length ? `<details class="more"><summary>순위에서 제외된 도시 ${ex.length}곳</summary><ul>${ex.map((e) => `<li>${esc(e.name_ko)}: ${esc(e.reason)}</li>`).join("")}</ul></details>` : "");
  }

  $("#rank-toggle").addEventListener("click", (e) => {
    const open = $("#rank-all").hidden;
    $("#rank-all").hidden = !open;
    e.currentTarget.setAttribute("aria-expanded", String(open));
    e.currentTarget.textContent = open ? "전체 순위 접기" : "전체 순위 보기";
  });

  // ---------- 취향 ----------
  function matchTags(text) {
    if (!state.styles) return [];
    return state.styles.tags.filter((t) => {
      let q = squash(text);
      (t.not || []).forEach((w) => { q = q.split(squash(w)).join("|"); });
      return q.includes(squash(t.label)) || t.words.some((w) => q.includes(squash(w)));
    });
  }

  // 도시 점수 = 대표 여행지 2점 + 자료 속 언급 비율(가장 높은 도시가 2점)
  function scoreTag(tag) {
    const rate = {};
    for (const [id, n] of Object.entries(tag.counts)) {
      const total = state.styles.totals[id], hits = n.youtube + n.blog;
      if (total && hits >= 3) rate[id] = hits / (total.youtube + total.blog + 30); // 자료가 적은 도시가 우연히 높아지지 않게 30을 더함
    }
    const max = Math.max(0.0001, ...Object.values(rate)), out = {};
    for (const c of state.config.cities) {
      const s = (tag.fit.includes(c.id) ? 2 : 0) + (rate[c.id] ? (rate[c.id] / max) * 2 : 0);
      if (s >= 0.5) out[c.id] = s;
    }
    return out;
  }

  // 고른 활동에 어울리는 도시를 점수 순으로
  function topCities(tags, wanted = []) {
    const per = tags.map(scoreTag);
    return state.config.cities
      .filter((c) => !wanted.length || wanted.includes(c.country))
      .map((c) => ({ c, hit: per.filter((s) => s[c.id]).length, score: per.reduce((a, s) => a + (s[c.id] || 0), 0) }))
      .filter((x) => x.hit).sort((a, b) => b.hit - a.hit || b.score - a.score).map((x) => x.c);
  }

  const hitsOf = (t, id) => (t.counts[id] ? t.counts[id].youtube + t.counts[id].blog : 0);
  const tagWhy = (t, id) => {
    const bits = [t.fit.includes(id) ? "대표 여행지" : "", hitsOf(t, id) ? `언급 ${hitsOf(t, id)}건` : ""].filter(Boolean);
    return bits.length ? `${esc(t.label)}: ${bits.join(", ")}` : "";
  };

  function renderTaste(text) {
    state.taste = text;
    const out = $("#taste-result");
    if (!state.styles || !text.trim()) { out.innerHTML = ""; return; }
    const tags = matchTags(text), q = squash(text);
    if (!tags.length) {
      out.innerHTML = `<p class="note">아는 활동을 찾지 못했습니다. 다른 말로 적거나 위에서 골라 주세요.</p>`;
      return;
    }
    const wanted = [...new Set(state.config.cities.map((c) => c.country))].filter((x) => q.includes(squash(x)));
    const top = topCities(tags, wanted).slice(0, 8);
    const understood = `<p class="note">이렇게 이해했어요: ${tags.map((t) => esc(t.label)).concat(wanted.map(esc)).join(", ")}</p>`;
    if (!top.length) { out.innerHTML = understood + `<p class="lead">맞는 도시를 찾지 못했습니다</p>`; return; }
    const lands = [...new Set(top.map((c) => c.country))].slice(0, 3);
    out.innerHTML = understood + `<p class="lead">어울리는 나라: ${lands.map(esc).join(", ")}</p><div class="grid">${top.map((c) =>
      cityCard(c, "", [country(c), ...tags.map((t) => tagWhy(t, c.id)).filter(Boolean)].join("<br>"))).join("")}</div>
      <p class="note">언급 건수는 최근 유튜브 영상 제목과 네이버 블로그 글에서 그 활동이 나온 개수이고, '대표 여행지'는 미리 골라 둔 목록입니다.</p>`;
  }

  function pickTaste(text) {
    $("#taste-input").value = text;
    renderTaste(text);
    $("#taste-form").scrollIntoView({ block: "start" });
  }

  function setupTaste() {
    if (!state.styles) return;
    $("#taste").hidden = $("#taste-link").hidden = false;
    const FEATURED = ["aurora", "xmas", "beach", "hiking", "fairytale", "nightview", "football", "spa", "wine", "train"];
    const tags = state.styles.tags;
    $("#taste-cards").innerHTML = FEATURED.map((id) => tags.find((t) => t.id === id)).filter(Boolean).map((t) =>
      `<article class="card">${photo(`images/activities/${t.id}.jpg`, () => media(`images/activities/${t.id}.jpg`, Scenes.tag(t.id)))}<button type="button" class="hit" data-tag="${esc(t.label)}"><span class="name">${esc(t.label)}</span></button></article>`).join("");
    $("#taste-chips").innerHTML = tags.filter((t) => !FEATURED.includes(t.id)).map((t) => `<button type="button" class="chip" data-tag="${esc(t.label)}">${esc(t.label)}</button>`).join("");
    $("#taste-form").addEventListener("submit", (e) => { e.preventDefault(); renderTaste($("#taste-input").value); });
  }

  // ---------- 같이 갈 만한 곳 ----------
  function distanceKm(a, b) {
    const rad = (x) => (x * Math.PI) / 180;
    const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }

  function nearby(city) {
    const { max_distance_km: km, max_hours: maxH } = state.config.nearby;
    const can = (x) => x.pair && (x.pair.hours <= maxH || x.pair.eurostar);   // 유로스타 직행 도시는 거리·시간 제한 없이
    const list = state.config.cities.filter((c) => c.id !== city.id).map((c) => ({
      c, r: state.rank[c.id],
      pair: state.config.travel_times.find((p) => (p.a === city.id && p.b === c.id) || (p.b === city.id && p.a === c.id)),
    })).filter((x) => distanceKm(city, x.c) <= km || (x.pair && x.pair.eurostar));
    const ok = list.filter(can).sort((a, b) => {
      if (a.r && b.r) return b.r.score - a.r.score;
      if (a.r || b.r) return a.r ? -1 : 1;
      return a.pair.hours - b.pair.hours;
    });
    return { ok, far: list.filter((x) => x.pair && !can(x)), unknown: list.filter((x) => !x.pair) };
  }

  const isPending = (c) => !!c && ((state.data || {}).pending || []).some((x) => x.id === c.id);
  function trendText(r, c) {
    if (r) return `최근 언급 ${r.score >= 0 ? "증가" : "감소"} ${pct(r.score)} (${r.rank ? `${r.rank}위` : "자료 적어 참고"})`;
    return state.data && state.data.ranking_available && !isPending(c) ? "순위 제외(데이터 부족)" : "순위 준비 중";
  }

  function nearbyHTML(city, skip = []) {
    const { max_distance_km: km, max_hours: maxH } = state.config.nearby;
    const { ok: all, far, unknown } = nearby(city), ok = all.filter((x) => !skip.includes(x.c.id));
    if (!ok.length && !far.length && !unknown.length) return `<p class="note">${km}km 안에 목록의 다른 도시가 없습니다.</p>`;
    let html = ok.length
      ? `<ul class="near">${ok.map(({ c, r, pair }) => `<li><button type="button" data-city="${c.id}"><span class="thumb">${cityMedia(c.id)}</span>
          <span><b>${esc(plainName(c))}</b><small>${esc(pair.mode)} ${hoursText(pair.hours)}</small><small>${trendText(r, c)}</small>${actText(r) ? `<small>주요 활동: ${actText(r)}</small>` : ""}</span></button></li>`).join("")}</ul>`
      : `<p class="note">${skip.length ? "위의 근교 말고는 " : ""}${maxH}시간 안에 갈 수 있는 도시가 표에 없습니다.</p>`;
    if (far.length) html += `<p class="note">${maxH}시간 넘게 걸림: ${far.map(({ c, pair }) => `${esc(plainName(c))} (${hoursText(pair.hours)})`).join(", ")}</p>`;
    if (unknown.length) html += `<p class="note">이동 시간 정보 없음: ${unknown.map(({ c }) => esc(plainName(c))).join(", ")}</p>`;
    return html;
  }

  let map = null;
  const markers = {};
  const pin = (fill, big, fav) => L.divIcon({
    className: "pin", iconSize: big ? [38, 48] : [26, 33], iconAnchor: big ? [19, 47] : [13, 32], popupAnchor: [0, big ? -42 : -28],
    html: `<svg viewBox="0 0 26 33"><path d="M13 32S24.5 19.6 24.5 12.3a11.5 11.5 0 1 0-23 0C1.500 19.600 13 32 13 32Z" fill="${fill}" stroke="#fffefb" stroke-width="1.500"/>${fav ? '<path d="M13 18.600S7.200 15.200 7.200 11.200A3.200 3.200 0 0 1 13 9.300a3.200 3.200 0 0 1 5.800 1.900c0 4-5.800 7.400-5.800 7.400Z" fill="#fffefb"/>' : '<circle cx="13" cy="12.300" r="4" fill="#fffefb"/>'}</svg>`,
  });

  // 지도 배경: 영어 지명으로 나오는 OpenFreeMap. 안 열리면 OpenStreetMap 그림 지도로 대신함
  const addTag = (tag, props) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement(tag), props, { crossOrigin: "anonymous", onload: ok, onerror: no })));
  async function baseMap() {
    let layer, done = false;
    const plain = () => {
      if (done) return;
      done = true;
      if (layer) try { map.removeLayer(layer); } catch { /* 덜 열린 지도 */ }
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 12, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
    };
    const wait = setTimeout(plain, 12000);
    try {
      const [style] = await Promise.all([
        getJSON("https://tiles.openfreemap.org/styles/positron"),
        addTag("link", { rel: "stylesheet", href: "https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.css", integrity: "sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK" }),
        addTag("script", { src: "https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.js", integrity: "sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL" })
          .then(() => addTag("script", { src: "https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js", integrity: "sha384-tXYNKOHx4T02jMP7YYCtBxPIv1B5gaA5mcVPBzqMp6d7VzWzxJgI2aWF/nJLrQdS" })),
      ]);
      for (const l of style.layers) {
        if (l.type === "symbol" && JSON.stringify((l.layout || {})["text-field"] || "").includes("name")) {
          l.layout["text-field"] = ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name:latin"], ["get", "name"]];
        }
      }
      if (done) return;
      layer = L.maplibreGL({ style }).addTo(map);
      layer.getMaplibreMap().once("load", () => { done = true; clearTimeout(wait); });
    } catch (e) {
      console.warn("영어 지도를 열지 못했습니다.", e);
      clearTimeout(wait);
      plain();
    }
  }

  function setupMap() {
    const { max_distance_km: km, max_hours: maxH } = state.config.nearby;
    $("#near-help").textContent = `${km}km 안에서 기차·버스·페리로 ${maxH}시간 안에 갈 수 있는 도시와 유로스타 직행 도시를 뜨는 순서로 보여 줍니다`;
    const cities = [...state.config.cities].sort((a, b) => a.name_ko.localeCompare(b.name_ko, "ko"));
    $("#city-list").innerHTML = [...new Set([...cities.map(plainName), ...cities.map((c) => c.country), ...cities.flatMap((c) => dayTrips(c).map((p) => p.name))])].map((n) => `<option value="${esc(n)}"></option>`).join("");
    $("#city-select").innerHTML = `<option value="">어디를 먼저 가시나요?</option>` + cities.map((c) => `<option value="${c.id}">${esc(plainName(c))} (${esc(c.country)})</option>`).join("");
    $("#city-select").addEventListener("change", (e) => setBase(e.target.value));
    if (!window.L) { $("#map-canvas").hidden = true; return; }   // 인터넷이 막혀 지도를 못 받으면 목록만
    map = L.map("map-canvas", { scrollWheelZoom: false, minZoom: 3 }).setView([50, 11], 4);
    map.setMaxZoom(12);
    const near = new IntersectionObserver((es) => {   // 지도가 화면에 가까워지면 배경을 받음
      if (!es.some((x) => x.isIntersecting)) return;
      near.disconnect();
      baseMap();
    }, { rootMargin: "600px" });
    near.observe($("#map-canvas"));
    for (const c of state.config.cities) {
      markers[c.id] = L.marker([c.lat, c.lon], { icon: pin("#263D35"), title: plainName(c), alt: plainName(c) }).addTo(map).bindPopup(() =>
        `<b>${esc(plainName(c))}</b><br>${esc(trendText(state.rank[c.id], c))}<button type="button" data-city="${c.id}">자세히 보기</button><button type="button" data-base="${c.id}">여기서 갈 곳 찾기</button>`);
    }
  }

  // 핀 색: 고른 도시(갈색), 하트를 누른 도시(붉은색 하트), 나머지(초록)
  function paintPins() {
    if (!map) return;
    const city = cityById(state.base), ok = city ? nearby(city).ok.map((x) => x.c) : [];
    for (const c of state.config.cities) {
      const isBase = c === city, isNear = ok.includes(c), fav = saved.includes(c.id);
      markers[c.id].setIcon(pin(isBase ? "#B5793A" : fav ? "#B8443A" : "#263D35", isBase, fav)).setOpacity(!city || isBase || isNear ? 1 : 0.35)
        .setZIndexOffset(isBase ? 1000 : isNear ? 500 : fav ? 300 : 0);
      const el = markers[c.id].getElement();
      if (el) el.setAttribute("aria-label", plainName(c) + (fav ? " (저장한 도시)" : ""));
    }
    $("#map-legend").hidden = !state.config.cities.some((c) => saved.includes(c.id));
  }

  function setBase(id) {
    const city = cityById(id);
    state.base = city ? id : "";
    $("#city-select").value = state.base;
    $("#near-result").innerHTML = city ? nearbyHTML(city) : `<p class="note">먼저 갈 도시를 고르거나 지도의 핀을 눌러 보세요.</p>`;
    if (!map) return;
    clearRoute();
    map.closePopup();
    const ok = city ? nearby(city).ok.map((x) => x.c) : [];
    paintPins();
    if (city && ok.length) map.fitBounds([city, ...ok].map((c) => [c.lat, c.lon]), { padding: [50, 50], maxZoom: 8 });
    else if (city) map.setView([city.lat, city.lon], 6);
    else map.setView([50, 11], 4);
  }

  // ---------- 할 것 ----------
  const CAT_ICONS = {
    view: '<path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6M3 20h18"/>',
    art: '<path d="M4 9h16L12 4 4 9Zm2 0v9m4-9v9m4-9v9m4-9v9M3 20h18"/>',
    nature: '<path d="M12 21v-6m0 0 6 0-3.500-4.500H17L12 3 7 10.500h2.500L6 15Z"/>',
    do: '<path d="M4 20 10 8l4 7 2-3 4 8ZM17 4v5m0-5 3 1.500L17 7"/>',
    food: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3m7 18v-8m0 0c-2 0-3-2-3-5s1.500-5 3-5Z"/>',
    shop: '<path d="M5 8h14l1 12H4L5 8Zm4 3V7a3 3 0 0 1 6 0v4"/>',
    film: '<path d="M4 10h16v10H4Zm0 0-.5-4L19 3.500l.5 3.500L4 10Zm5-5 2 4m3-5 2 4"/>',
    music: '<path d="M9 18V5l11-2v13M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0Zm11-2a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0Z"/>',
    kid: '<path d="M12 15c3.500 0 6-3 6-6.500A6 6 0 0 0 6 8.500C6 12 8.500 15 12 15Zm0 0-1.500 2h3L12 15Zm0 2v4"/>',
  };
  const PIN = icon('<path d="M12 21s7-6.500 7-11.500a7 7 0 1 0-14 0C5 14.500 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>');
  const said = (p) => p.youtube + p.blog;
  const cityInfo = (id) => ((state.places || {}).cities || {})[id] || { places: [], trips: [], courses: [] };
  const tripsOf = (id) => cityInfo(id).trips || [];
  const WEB = icon('<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5.500 5 11.500 0 17-5-5.500-5-11.500 0-17Z"/>');
  // 시기가 정해진 곳(크리스마스 마켓 등): 지금 달이 아니면 목록 아래로
  const THIS_MONTH = new Date().getMonth() + 1;
  const offSeason = (p) => !!(p.season && p.season.months && !p.season.months.includes(THIS_MONTH));
  const placesOf = (id) => [...(((state.places || {}).cities || {})[id] || { places: [] }).places].sort((a, b) => offSeason(a) - offSeason(b) || said(b) - said(a));
  const whenTag = (p) => (p.season ? `<p class="when${offSeason(p) ? " off" : ""}">${offSeason(p) ? "지금은 시기 아님 · " : ""}${esc(p.season.label)}</p>` : "");
  const mapQuery = (c, p) => (p.how ? p.name : `${plainName(c)} ${p.name}`);   // 근교는 도시 이름 없이 찾아야 정확
  const mapLink = (c, p) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery(c, p))}`;
  const outLinks = (c, p) => `<span class="out">${p.site ? `<a href="${esc(p.site)}" target="_blank" rel="noopener" aria-label="${esc(p.name)} 공식 홈페이지">${WEB}홈페이지</a>` : ""}<a href="${mapLink(c, p)}" target="_blank" rel="noopener" aria-label="${esc(p.name)} 구글 지도에서 보기">${PIN}지도</a></span>`;
  const shotOf = (c, p) => p.site
    ? `<a class="pic" href="${esc(p.site)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">${placeMedia(c.id, p)}</a>` : placeMedia(c.id, p);

  function placeCard(c, p, badge, withCity) {
    const key = esc(`${c.id}/${p.name}`);
    return `<article class="place"><div class="shot">${shotOf(c, p)}${badge ? `<span class="badge">${badge}</span>` : ""}
      <button type="button" class="heart" data-save="${key}" aria-pressed="${saved.includes(`${c.id}/${p.name}`)}" aria-label="${esc(p.name)} 저장">${HEART}</button></div>
      <div class="txt"><h4>${esc(p.name)}</h4>${whenTag(p)}<p>${withCity ? `${esc(plainName(c))}, ` : ""}${esc(p.desc)}</p>
      <p class="said">${p.how ? esc(p.how) : said(p) ? `${said(p)}건 언급` : ""}</p>${outLinks(c, p)}</div></article>`;
  }

  // 추천 코스: 멈추는 곳을 순서대로 보여 주고 구글 지도 경로로 연결
  function coursesHTML(c, open = 0) {
    const { courses = [] } = cityInfo(c.id);
    if (!courses.length) return "";
    const find = (name) => tripsOf(c.id).find((x) => x.name === name) || placesOf(c.id).find((x) => x.name === name);
    const route = (stops, far) => {
      const q = stops.map((p) => mapQuery(c, p));
      if (far) q.unshift(plainName(c));   // 근교 코스는 처음 검색한 도시에서 출발
      if (q.length < 2) return "";
      const mid = q.slice(1, -1);
      return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(q[0])}&destination=${encodeURIComponent(q[q.length - 1])}${mid.length ? `&waypoints=${encodeURIComponent(mid.join("|"))}` : ""}`;
    };
    return `<section class="cat first"><div class="cat-head"><h3>${icon('<circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="6" r="2.500"/><path d="M8.500 18H15a3.500 3.500 0 0 0 0-7H9a3 3 0 0 1 0-6h6.500"/>')}이런 여행은 어때요?</h3></div><div class="courses">${courses.map((k, i) => {
      const stops = k.stops.map(find).filter(Boolean), link = route(stops, stops.some((p) => p.how));
      return `<details class="course"${i === open ? " open" : ""}><summary><span class="shot">${placeMedia(c.id, stops[0])}</span><span class="ct"><b>${esc(k.title)}</b><small>${esc(k.desc)}</small></span><span class="count">${esc(k.length)}</span></summary>
        <ol>${stops.map((p) => `<li><b>${esc(p.name)}</b><small>${esc(p.desc)}${p.how ? ` (${esc(p.how)})` : ""}</small>${outLinks(c, p)}</li>`).join("")}</ol>
        ${link ? `<a class="btn" href="${link}" target="_blank" rel="noopener">구글 지도에서 경로 보기</a>` : ""}</details>`;
    }).join("")}</div></section>`;
  }

  // '인기'에 보여 줄 장소: 언급이 많은 분류 4개에서 2곳씩. 나머지는 '추천 여행지'로
  const catCount = (c, k) => (k === "kid" ? 0 : (cityInfo(c.id).cat_counts || {})[k] || 0);   // 분류 순서를 정할 때만 씀. "아이와 함께"는 장소 성격일 뿐이라 건수를 세지 않음
  const catsOf = (c) => Object.keys(state.places.categories).filter((k) => placesOf(c.id).some((p) => p.cats.includes(k))).sort((a, b) => catCount(c, b) - catCount(c, a));
  function popular(c) {
    const all = placesOf(c.id), shown = new Set(), groups = [];   // shown: 같은 장소가 여러 분류에 겹쳐 나오지 않게
    const limit = Math.max(4, all.length - 4);   // 네 곳은 '추천 여행지' 몫으로 남김
    for (const k of catsOf(c)) {
      if (groups.length >= 4 || shown.size >= limit) break;
      const list = all.filter((p) => p.cats.includes(k)), pick = list.filter((p) => said(p) && !shown.has(p) && !offSeason(p)).slice(0, Math.min(2, limit - shown.size));
      if (!pick.length) continue;
      pick.forEach((p) => shown.add(p));
      groups.push({ k, pick, more: list.length > pick.length });
    }
    return { groups, rest: all.filter((p) => !shown.has(p)) };
  }

  // 하트를 누른 장소들의 분류 (예: 미술관 2곳을 저장했으면 {art: 2})
  function likedCats() {
    const out = {};
    for (const s of saved) {
      if (!s.includes("/")) continue;
      const id = s.split("/")[0], name = s.slice(id.length + 1), p = placesOf(id).find((x) => x.name === name);
      if (p) p.cats.forEach((k) => { out[k] = (out[k] || 0) + 1; });
    }
    return out;
  }

  // 추천 여행지: '인기'에 없는 장소. 저장한 장소와 같은 분류를 먼저, 그다음 언급이 많은 순서
  function moreHTML(c) {
    const { rest } = popular(c), liked = likedCats();
    const fit = (p) => p.cats.reduce((a, k) => a + (liked[k] || 0), 0);
    const fresh = rest.filter((p) => !saved.includes(`${c.id}/${p.name}`));   // 이미 저장한 곳은 빼고
    const pick = (fresh.length ? fresh : rest).sort((a, b) => offSeason(a) - offSeason(b) || fit(b) - fit(a) || said(b) - said(a)).slice(0, 6);
    if (!pick.length) return "";
    const likes = Object.keys(liked).filter((k) => pick.some((p) => p.cats.includes(k))).sort((a, b) => liked[b] - liked[a]).slice(0, 2);
    const why = likes.length ? `저장하신 장소와 비슷한 ${likes.map((k) => `'${state.places.categories[k]}'`).join(", ")} 장소를 먼저 골랐어요` : `${esc(plainName(c))}에서 함께 들르기 좋은 곳`;
    return `<section class="cat next"><div class="cat-head"><h3><span class="logo">Where to next?</span> 추천 여행지</h3><button type="button" class="link" data-cat="all" aria-label="모든 장소 보기">전체 보기</button></div>
      <p class="note">${why}</p><div class="places mini">${pick.map((p) => placeCard(c, p, "")).join("")}</div></section>`;
  }

  // 근교: 직접 고른 당일치기 여행지(trips.txt, 다른 나라 포함) + 같은 나라에서 1시간 30분 이내인 목록의 도시
  const DAYTRIP_HOURS = 1.5;
  function dayTrips(c) {
    const same = (n, p) => p.name.startsWith(plainName(n));
    const all = nearby(c).ok, out = [];
    for (const p of tripsOf(c.id)) {
      const n = state.config.cities.find((x) => x.id !== c.id && same(x, p));
      out.push(n ? { ...p, name: plainName(n), city: n } : p);   // 목록에 있는 도시면 그 도시 화면으로 연결
    }
    all.filter((x) => x.c.country === c.country && x.pair.hours <= DAYTRIP_HOURS && !out.some((p) => p.city === x.c))
      .sort((a, b) => a.pair.hours - b.pair.hours)
      .forEach(({ c: n, pair }) => {
        const top = placesOf(n.id).slice(0, 2).map((p) => p.name).join(", ");
        out.push({ name: plainName(n), how: `${pair.mode} ${hoursText(pair.hours)}`, desc: top ? `${top} 등` : "", city: n });
      });
    return out;
  }
  const nextCities = (c) => { const ids = dayTrips(c).map((p) => p.city && p.city.id); return nearby(c).ok.filter((x) => !ids.includes(x.c.id)); };
  const tripMedia = (c, p) => (p.city ? cityMedia(p.city.id) : placeMedia(c.id, p));

  function tripCard(c, p) {
    if (!p.city) return placeCard(c, p, "");
    const n = p.city;
    return `<article class="place"><div class="shot"><button type="button" class="pic" data-city="${n.id}" tabindex="-1" aria-hidden="true">${cityMedia(n.id)}</button>${heart(n)}</div>
      <div class="txt"><h4>${esc(p.name)}</h4><p>${esc(p.desc)}</p><p class="said">${esc(p.how)}</p><span class="out"><button type="button" data-city="${n.id}" aria-label="${esc(plainName(n))} 자세히 보기">도시 자세히 보기</button></span></div></article>`;
  }

  function tripsHTML(c) {
    const trips = dayTrips(c), found = state.found && state.found.city === c.id ? trips.find((p) => p.name === state.found.name) : null;
    if (found) trips.splice(0, 0, ...trips.splice(trips.indexOf(found), 1));   // 검색한 곳을 맨 앞에
    const tip = found ? `<div class="found-tip" role="status"><b>${esc(found.name)}</b><span>${esc(plainName(c))}에서 다녀오기 좋은 곳입니다. 할 것과 추천 코스 같은 자세한 정보는 차차 추가될 예정입니다.</span></div>` : "";
    return trips.length ? `<section class="cat first"><div class="cat-head"><h3>${PIN}${esc(plainName(c))}에서 다녀오는 근교</h3></div>${tip}<div class="places">${trips.map((p) => (p === found ? tripCard(c, p).replace('class="place"', 'class="place found"') : tripCard(c, p))).join("")}</div></section>` : "";
  }

  // 상세 화면의 '이어서 갈 만한 도시': 근교에 나온 도시는 빼고 보여 줌
  function nextHTML(c) {
    const skip = dayTrips(c).map((p) => p.city && p.city.id).filter(Boolean), { ok, far, unknown } = nearby(c);
    if (skip.length && !far.length && !unknown.length && ok.every((x) => skip.includes(x.c.id))) return "";
    return `<section class="cat"><div class="cat-head"><h3>${PIN}이어서 갈 만한 도시</h3></div>${nearbyHTML(c, skip)}</section>`;
  }

  // 이달 새로 뜬 곳: 목록에 없던 장소·맛집 중 그 달 블로그에서 칭찬이 많았던 곳 (비추천이 많은 곳은 수집기에서 뺌)
  const newOf = (c) => (((state.data || {}).new_places) || {})[c.id] || [];
  function newHTML(c) {
    const rows = newOf(c);
    if (!rows.length) return "";
    return `<section class="month-new"><h3>${monthName(state.data.month)}에 새로 뜬 곳</h3><p class="note small">아직 소개하지 않은 곳 중 이달 블로그에서 추천이 많았던 곳입니다.</p><ul>${rows.map((x) =>
      `<li><span class="n-kind">${esc(x.kind_label)}</span><b>${esc(x.name)}</b>${x.local && x.local !== x.name ? ` <span class="n-local">${esc(x.local)}</span>` : ""}<p>${esc(x.desc)}</p><small>블로그 글 ${x.posts}개에서 추천</small></li>`).join("")}</ul></section>`;
  }

  function actsHTML(c) {
    const all = placesOf(c.id), r = state.rank[c.id];
    if (!all.length) return `<p class="note">아직 정리된 장소가 없습니다.</p>`;
    const labels = state.places.categories, count = (k) => all.filter((p) => p.cats.includes(k)).length, cats = catsOf(c);
    const now = state.cat;
    const chip = (k, label) => `<button type="button" class="chip" data-cat="${k}" aria-pressed="${k === now}">${label}</button>`;
    const head = (k, more) => `<div class="cat-head"><h3>${icon(CAT_ICONS[k])}${labels[k]}</h3><span class="count">${count(k)}곳</span>${more ? `<button type="button" class="link" data-cat="${k}" aria-label="${labels[k]} 더보기">더보기</button>` : ""}</div>`;
    const top = said(all[0]) ? all[0] : null, badge = (p) => (p === top ? "가장 많이 언급" : "");
    let html = `<h3 class="big">${esc(plainName(c))}에서 할 것</h3><p class="note">가 볼 만한 곳과 즐길 거리 ${all.length}가지를 골랐습니다</p>
      <div class="chips scroll" role="group" aria-label="분류">${chip("", "인기")}${cats.map((k) => chip(k, labels[k])).join("")}${chip("all", "전체")}</div>`;
    if (now === "all") {
      html += `<section class="cat"><div class="cat-head"><h3>전체</h3><span class="count">${all.length}곳</span></div><div class="places">${all.map((p) => placeCard(c, p, badge(p))).join("")}</div></section>`;
    } else if (now && cats.includes(now)) {
      html += `<section class="cat">${head(now)}<div class="places">${all.filter((p) => p.cats.includes(now)).map((p) => placeCard(c, p, badge(p))).join("")}</div></section>`;
    } else {
      if (r && r.activities && r.activities.length) {
        html += `<section class="month-acts"><h3>${monthName(state.data.month)}에 많이 이야기된 활동</h3><ul>${r.activities.map((a) => `<li><b>${esc(a.keyword)}</b><span>${a.evidence_count}건</span></li>`).join("")}</ul></section>`;
      }
      html += newHTML(c);
      for (const { k, pick, more } of popular(c).groups) {
        html += `<section class="cat">${head(k, more)}<div class="places">${pick.map((p) => placeCard(c, p, badge(p))).join("")}</div></section>`;
      }
      html += moreHTML(c);
    }
    return html + `<p class="note small">언급 건수는 최근 3개월 유튜브 영상 제목과 네이버 블로그 글에서 그 이름이 나온 개수입니다. 장소는 미리 골라 둔 것이니, 운영 시간과 요금은 방문 전에 확인해 주세요.${r && r.activities && r.activities.length ? " 이달의 활동은 Claude로 요약했습니다." : ""}${newOf(c).length ? " 새로 뜬 곳은 블로그 글을 Claude로 정리했고, 운영 정보는 확인하지 않았습니다." : ""}</p>`;
  }

  // ---------- 도시 상세 ----------
  const SOURCES = { youtube: { label: "유튜브 영상 수", unit: "건", digits: 0 }, naver_datalab: { label: "네이버 검색량", unit: "", digits: 1 } };

  function sourceHTML(id, key, s) {
    const m = SOURCES[key], d = state.data, notes = [];
    notes.push(Object.entries(s.prev || {}).map(([mm, v]) => `${monthName(mm)} ${num(v, m.digits)}${m.unit}`).join(", "));
    if (key === "youtube") {
      notes.push(esc(d.units.youtube));
      if ((d.raw[id] || {}).youtube_count_method === "estimated") notes.push("이번 달 값은 영상이 많아 일부 기간으로 한 달 치를 추정했습니다.");
      const v = s.views_reference;
      if (v && v.recent != null) notes.push(`참고: 영상 1개당 평균 조회수 ${num(v.recent)}회, 이전 3개월 ${num(v.prev_avg)}회 (점수에는 쓰지 않음)`);
    } else if (d.units.naver_datalab) notes.push(`단위: ${esc(d.units.naver_datalab)}`);
    return `<div class="src"><h3>${m.label}<small>${s.used ? "점수에 반영" : `점수에서 제외: ${esc(s.reason || "")}`}</small></h3>
      <dl class="nums"><div><dt>${monthName(d.month)}</dt><dd>${num(s.recent, m.digits)}${m.unit}</dd></div><div><dt>이전 3개월 평균</dt><dd>${num(s.prev_avg, m.digits)}${m.unit}</dd></div><div><dt>증가율</dt><dd>${pct(s.growth)}</dd></div></dl>
      ${notes.filter(Boolean).map((n) => `<p>${n}</p>`).join("")}</div>`;
  }

  const WHAT = { youtube: "한 달 동안 올라온 여행 영상", naver_datalab: "'○○ 여행'을 검색한 정도" };
  function chartHTML(c, key, s) {
    const m = SOURCES[key], rows = [...Object.entries(s.prev || {}).sort(), [state.data.month, s.recent]];
    const max = Math.max(...rows.map((x) => x[1] || 0), 0.0001);
    return `<div class="chart"><div class="c-head"><div><h3>${m.label}</h3><small>${esc(WHAT[key].replace("○○", plainName(c)))}</small></div>${s.used ? `<b>${pct(s.growth)}</b>` : `<small>데이터가 적어<br>점수에서 제외</small>`}</div>
      <ol class="bars">${rows.map(([k, v], i) => `<li class="${i === rows.length - 1 ? "now" : ""}"><span>${num(v, m.digits)}${v == null ? "" : m.unit}</span><i style="height:${((v || 0) / max) * 110}px"></i><small>${monthName(k)}</small></li>`).join("")}</ol></div>`;
  }

  const panels = {
    trend(c) {
      const d = state.data;
      if (!d || !d.ranking_available) return `<p class="note">${esc(d ? d.ranking_note : "아직 데이터가 없습니다.")}</p>`;
      const r = state.rank[c.id] || (d.excluded || []).find((x) => x.id === c.id);
      if (!r && isPending(c)) return `<div class="sum"><div><h3>새로 추가한 도시예요</h3><p>지난 몇 달 치 자료를 모으는 중입니다. 다 모이면 순위에 들어갑니다.</p></div></div>`;
      if (!r) return `<p class="note">이 도시의 데이터가 없습니다.</p>`;
      const blocks = Object.entries(r.sources || {}).map(([k, s]) => sourceHTML(c.id, k, s)).join("");
      const used = Object.entries(r.sources || {}).filter(([, s]) => s.used).map(([k]) => k);
      const w = used.reduce((a, k) => a + d.weights[k], 0);
      const how = r.score !== undefined ? `종합 증가율 ${pct(r.score)}: ${used.map((k) => `${SOURCES[k].label} ${Math.round((d.weights[k] / w) * 100)}%`).join(", ")} 비중으로 계산했습니다.` : `순위에서 제외: ${esc(r.reason)}`;
      const charts = `<div class="charts">${Object.entries(r.sources || {}).map(([k, s]) => chartHTML(c, k, s)).join("")}</div>`;
      const more = `<details class="more"><summary>자세한 숫자와 계산 방법</summary>${blocks}<p class="note">${how}</p></details>
        <p class="note small">언급량과 조회수는 관심의 방향을 보는 지표로, 실제 예약 수요와 다를 수 있습니다.</p>`;
      if (r.score === undefined) return `<div class="sum"><div><h3>아직 순위를 매기기 어려워요</h3><p>이번 달과 비교할 자료가 적어 순위에서 뺐습니다.</p></div></div>${charts}${more}`;
      const p = Math.round(r.score * 100);
      const says = p === 0 ? "이전과 비슷해요" : `${Math.abs(p)}% ${p > 0 ? "늘었어요" : "줄었어요"}`;
      return `<div class="sum"><p class="sum-no">${pct(r.score)}</p><div><h3>${esc(plainName(c))}에 대한 관심이 ${says}</h3><p>${monthName(d.month)}을 이전 3개월 평균과 비교했습니다. ${r.rank ? `순위에 든 ${d.ranking.filter((x) => x.rank).length}곳 중 <b>${r.rank}위</b>입니다.` : "검색량이 적어 조금만 변해도 크게 오르내리므로, 순위 번호 없이 참고로만 보여 드립니다."}</p></div></div>${charts}${more}`;
    },
    acts: (c) => actsHTML(c),
    courses: (c) => coursesHTML(c, state.course) + `<p class="note small">코스는 미리 골라 둔 것이고 걸리는 시간은 대략적인 값입니다. 운영 시간과 교통편은 방문 전에 확인해 주세요.</p>`,
    near: (c) => `${tripsHTML(c)}${nextHTML(c)}
      <p class="note small">이동 시간은 대략적인 값입니다. 교통편은 떠나기 전에 확인해 주세요.</p>`,
  };

  // PC 화면의 오른쪽 카드: 요약만 보여 주고, 누르면 가운데 창에 전체가 열림
  function sideHTML(c) {
    const { courses = [] } = cityInfo(c.id), trips = dayTrips(c), near = nextCities(c).sort((a, b) => !!b.pair.eurostar - !!a.pair.eurostar).slice(0, 2);   // 두 곳만 보이므로 유로스타 도시 먼저
    const find = (name) => tripsOf(c.id).find((x) => x.name === name) || placesOf(c.id).find((x) => x.name === name);
    const head = (label, tab) => `<div class="s-head"><h3>${label}</h3><button type="button" class="link" data-tab="${tab}" aria-label="${label} 더보기">더보기</button></div>`;
    let html = "";
    if (courses.length) html += `<section>${head("이런 여행은 어때요?", "courses")}${courses.slice(0, 3).map((k, i) => `<button type="button" class="s-row" data-tab="courses" data-course="${i}">
      <span class="shot">${placeMedia(c.id, find(k.stops[0]))}</span><span><b>${esc(k.title)}</b><small>${esc(k.desc)}</small></span><span class="count">${esc(k.length)}</span></button>`).join("")}</section>`;
    if (trips.length) html += `<section>${head(`${esc(plainName(c))}에서 다녀오는 근교`, "near")}${trips.slice(0, 5).map((p, i) => i
      ? `<button type="button" class="s-row small" ${p.city ? `data-city="${p.city.id}"` : 'data-tab="near"'}><span class="shot">${tripMedia(c, p)}</span><span><b>${esc(p.name)}</b><small>${esc(p.how)}</small></span></button>`
      : `<button type="button" class="s-big" ${p.city ? `data-city="${p.city.id}"` : 'data-tab="near"'}>${tripMedia(c, p)}<b>${esc(p.name)}</b><span class="count">${esc(p.how)}</span></button>`).join("")}</section>`;
    if (near.length) html += `<section>${head("이어서 갈 만한 도시", "near")}<div class="s-two">${near.map(({ c: n, pair }) =>
      `<button type="button" class="near-card" data-city="${n.id}"><span class="shot">${cityMedia(n.id)}</span><b>${esc(plainName(n))}</b><small>${esc(pair.mode)} ${hoursText(pair.hours)}</small></button>`).join("")}</div></section>`;
    return html;
  }

  function showDetail(id, tab = "acts") {
    const c = cityById(id), dlg = $("#detail"), main = $("#d-main");
    if (!c) return;
    if (state.detail !== id) {
      (window.track || (() => {}))(`city/${id}`, `도시: ${plainName(c)}`);
      state.cat = "";
      state.course = 0;
      if (state.found && state.found.city !== id) state.found = null;
      $("#d-side").innerHTML = sideHTML(c);
      $("#d-side").scrollTop = 0;
    }
    const r = state.rank[id];
    const tabs = [["acts", "할 것"], ["courses", "추천 코스"], ["near", "근교·주변"], ["trend", "관심도"]];
    main.innerHTML = `<div class="d-hero">${cityMedia(id)}<div class="d-top">${heart(c)}<button type="button" class="heart" data-close aria-label="닫기">${icon('<path d="m6 6 12 12M18 6 6 18"/>')}</button></div>
      <div><p class="d-country">${esc(c.country)}</p><h2 id="detail-title"><span lang="en">${esc(c.name_en.replace(/\s*\(.*\)/, ""))}</span></h2><p>${[esc(plainName(c)), r ? (r.rank ? `뜨는 도시 ${r.rank}위 ${pct(r.score)}` : `관심도 ${pct(r.score)} (자료 적어 참고)`) : ""].filter(Boolean).join(", ")}</p></div></div>
      <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" id="tab-${k}" data-tab="${k}" aria-controls="panel" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}">${l}</button>`).join("")}</div>
      <div class="panel" id="panel" role="tabpanel" aria-labelledby="tab-${tab}">${panels[tab](c)}</div>`;
    if (state.detail !== id) main.scrollTop = 0;
    state.detail = id;
    if (!dlg.open) { dlg.showModal(); document.body.classList.add("locked"); main.scrollTop = 0; }
  }

  function hideDetail() {
    const dlg = $("#detail");
    state.detail = null;
    state.found = null;
    document.body.classList.remove("locked");
    if (dlg.open) dlg.close();
  }
  function closeDetail() {
    history.replaceState(null, "", location.pathname + location.search);
    hideDetail();
  }
  function route() {
    const m = location.hash.match(/^#city=([a-z_]+)$/);
    if (m) { if (state.detail !== m[1]) showDetail(m[1], state.found && state.found.city === m[1] ? "near" : "acts"); } else hideDetail();
  }
  window.addEventListener("hashchange", route);
  $("#detail").addEventListener("cancel", (e) => { e.preventDefault(); closeDetail(); });
  $("#detail").addEventListener("keydown", (e) => {
    if (e.target.getAttribute("role") !== "tab" || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const all = [...document.querySelectorAll("#detail [role=tab]")].filter((x) => x.offsetParent);   // PC에서 숨긴 탭은 건너뜀
    const next = all[(all.indexOf(e.target) + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
    showDetail(state.detail, next.dataset.tab);
    $(`#tab-${next.dataset.tab}`).focus();
  });

  // ---------- 검색 ----------
  function findCity(text, partial) {
    const t = squash(text);
    if (!t) return null;
    const names = (c) => [c.name_ko, plainName(c), c.name_en, ...(c.aliases || [])].map(squash);
    return state.config.cities.find((c) => names(c).includes(t))
      || (partial && t.length > 1 && state.config.cities.find((c) => names(c).some((n) => n.includes(t)))) || null;
  }
  // 검색어에서 여행 관련 군말을 뺀 핵심어: "스페인 관광" → "스페인", "로마 여행 코스 추천" → "로마"
  const FILLER = /(자유여행|신혼여행|배낭여행|유럽여행|해외여행|여행지|여행|관광지|관광|가볼만한곳|가볼곳|갈만한곳|볼거리|명소|투어|추천|코스|일정|근교|도시|나라|지역|어디|정보|후기|꿀팁|브이로그|vlog|패키지|유럽|해외|가고싶다|가고싶어|가고싶은곳|좋은곳|곳)/g;
  const cleanQuery = (text) => squash(text).replace(FILLER, "");
  // 나라 이름으로 찾기
  const COUNTRY_ALIASES = {
    "영국": "uk england britain greatbritain unitedkingdom 잉글랜드 스코틀랜드 유케이", "아일랜드": "ireland", "프랑스": "france 불란서", "벨기에": "belgium",
    "네덜란드": "netherlands holland 홀란드 화란", "독일": "germany", "스위스": "switzerland swiss", "오스트리아": "austria", "이탈리아": "italy 이태리 이탈리",
    "몰타": "malta", "스페인": "spain 에스파냐", "포르투갈": "portugal", "체코": "czech czechia 체코공화국", "헝가리": "hungary", "폴란드": "poland",
    "슬로베니아": "slovenia", "크로아티아": "croatia", "보스니아 헤르체고비나": "bosnia 보스니아", "몬테네그로": "montenegro", "그리스": "greece 희랍",
    "튀르키예": "turkey turkiye türkiye 터키", "덴마크": "denmark", "스웨덴": "sweden", "노르웨이": "norway", "핀란드": "finland", "에스토니아": "estonia",
    "라트비아": "latvia", "아이슬란드": "iceland",
  };
  function findCountry(text) {
    const t = squash(text).replace(/(여행지|여행|도시|나라|추천|목록|리스트)+$/, "");
    if (!t) return null;
    const all = [...new Set(state.config.cities.map((c) => c.country))];
    return all.find((k) => squash(k) === t || (COUNTRY_ALIASES[k] || "").split(" ").includes(t)) || null;
  }
  function showCountry(name) {
    const score = (c) => (state.rank[c.id] ? state.rank[c.id].score : -Infinity);
    const list = state.config.cities.filter((c) => c.country === name).sort((a, b) => (score(b) === score(a) ? 0 : score(b) - score(a)));   // 순위가 있으면 뜨는 순
    if (list.length === 1) { location.hash = `city=${list[0].id}`; return; }
    showList(`${name}의 도시 ${list.length}곳`, "도시를 누르면 할 것과 추천 코스를 볼 수 있습니다", list.map((c) => cityCard(c, "", placesOf(c.id).slice(0, 2).map((p) => esc(p.name)).join(", "))));
  }
  // 검색창 아래에 도시 카드 목록을 펼침
  function showList(title, sub, cards) {
    $("#country-title").textContent = title;
    $("#country-sub").textContent = sub;
    $("#country-cards").innerHTML = cards.join("");
    $("#country").hidden = false;
    $("#country").scrollIntoView({ block: "start" });
    $("#country-title").focus({ preventScroll: true });
  }
  // 근교 이름으로 찾기: 톨레도 → 마드리드의 근교
  const tripNames = (p) => [p.name, ...p.name.split("·"), p.name.split(" ")[0]].map(squash).filter((n) => n.length > 1);
  function findTrips(text, partial) {
    const t = squash(text).replace(/(여행지|여행|근교|추천)+$/, "");
    if (t.length < 2) return [];
    const all = state.config.cities.flatMap((c) => dayTrips(c).filter((p) => !p.city).map((p) => ({ c, p })));
    const full = all.filter((x) => squash(x.p.name) === t);
    if (full.length) return full;
    return all.filter((x) => (partial ? squash(x.p.name).includes(t) : tripNames(x.p).includes(t)));
  }
  function showTrips(list, text) {
    if (list.length === 1) {
      state.found = { city: list[0].c.id, name: list[0].p.name };
      location.hash = `city=${list[0].c.id}`;
      return;
    }
    const name = new Set(list.map((x) => x.p.name)).size === 1 ? list[0].p.name : text;
    showList(`${name}에 다녀올 수 있는 도시 ${new Set(list.map((x) => x.c.id)).size}곳`, "출발할 도시를 골라 주세요. 자세한 정보는 차차 추가될 예정입니다",
      list.map(({ c, p }) => cityCard(c, "", `${esc(p.name)}까지 ${esc(p.how)}`).replace("data-city=", `data-trip="${esc(p.name)}" data-city=`)));
  }
  $("#hero-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.config) return;
    const text = $("#hero-input").value.trim();
    if (!text) return;
    $("#hero-msg").textContent = "";
    $("#country").hidden = true;
    // 1) 적은 그대로 2) "여행·관광·추천" 같은 말을 뺀 핵심어 3) 띄어 쓴 낱말 하나씩 순서로 찾아봄
    const tries = [text, cleanQuery(text), ...text.split(/\s+/).map(cleanQuery)].filter((q, i, a) => q && a.indexOf(q) === i);
    const city = tries.map((q) => findCity(q, false)).find(Boolean);   // 도시 이름이 하나라도 있으면 나라보다 먼저 ("체코 프라하" → 프라하)
    if (city) { location.hash = `city=${city.id}`; return; }
    for (const q of tries) {
      const land = findCountry(q), trips = findTrips(q, false);
      if (land) { showCountry(land); return; }
      if (trips.length) { showTrips(trips, q); return; }
      if (matchTags(q).length) { pickTaste(q); return; }
    }
    for (const q of tries) {
      const c = findCity(q, true), trips = findTrips(q, true);
      if (c) { location.hash = `city=${c.id}`; return; }
      if (trips.length) { showTrips(trips, q); return; }
    }
    // 못 찾으면: "여행", "유럽 여행"처럼 넓은 말이면 뜨는 도시를, 아니면 안내와 함께 뜨는 도시를 보여 줌
    const broad = !cleanQuery(text);
    if (!broad && window.trackText) window.trackText("search-miss", text);
    const top = state.config.cities.filter((c) => state.rank[c.id] && state.rank[c.id].rank).sort((a, b) => state.rank[a.id].rank - state.rank[b.id].rank).slice(0, 12);
    if (!top.length) { $("#hero-msg").textContent = "찾지 못했습니다. 도시나 나라 이름, 오로라나 바다 같은 활동을 적어 보세요."; return; }
    showList(broad ? "지금 뜨는 도시" : `'${text}'에 맞는 곳은 아직 없어요`, broad ? "도시나 나라 이름, 오로라나 바다 같은 활동을 적으면 더 좁혀 볼 수 있어요" : "대신 지금 뜨는 도시를 보여 드려요. 도시나 나라 이름, 오로라나 바다 같은 활동으로 찾아보세요",
      top.map((c) => cityCard(c, `${state.rank[c.id].rank}위`, country(c))));
  });

  // ---------- 누르기 ----------
  document.addEventListener("click", (e) => {
    const el = (attr) => e.target.closest(`[data-${attr}]`);
    let b;
    if (e.target.id === "detail" || el("close")) closeDetail();
    else if ((b = el("clear-saved"))) { if (b.dataset.clearSaved === "yes") (window.track || (() => {}))("saved/clear-all", "저장 전체 지우기"); clearSaved(b.dataset.clearSaved); }
    else if ((b = el("save"))) {
      if (trip.cleared || trip.clearAsk) { trip.cleared = null; trip.clearAsk = false; }
      toggleSave(b.dataset.save);
      if (saved.includes(b.dataset.save)) (window.track || (() => {}))(`save/${b.dataset.save.includes("/") ? "place" : "city"}/${b.dataset.save.split("/")[0]}`, "저장");
      const next = $("#panel .next");   // 추천 여행지도 바로 갱신 (추천 칸 안에서 누르면 카드가 움직이지 않게 그대로 둠)
      if (next && state.detail && !next.contains(b)) next.outerHTML = moreHTML(cityById(state.detail));
    }
    else if ((b = el("cat"))) {
      const key = b.dataset.cat;
      state.cat = key;
      const c = cityById(state.detail);
      $("#panel").innerHTML = panels.acts(c);
      const chip = $(`#panel .chip[data-cat="${key}"]`);
      if (chip) {
        chip.focus({ preventScroll: true });
        chip.scrollIntoView({ block: "nearest", inline: "center" });
      }
      const main = $("#d-main"), topY = $("#panel").offsetTop - 50;
      if (main.scrollTop > topY) main.scrollTop = topY;
    }
    else if ((b = el("tab"))) {
      state.course = +(b.dataset.course || 0);
      showDetail(state.detail, b.dataset.tab);
      $(`#tab-${b.dataset.tab}`).focus({ preventScroll: true });
      const main = $("#d-main"), topY = $("#panel").offsetTop - 50;
      if (b.closest("#d-side") || main.scrollTop > topY) main.scrollTop = topY;
    }
    else if ((b = el("route"))) routeAction(b);
    else if ((b = el("related"))) toggleRelated(b.dataset.related);
    else if ((b = el("tag"))) pickTaste(b.dataset.tag);
    else if ((b = el("base"))) setBase(b.dataset.base);
    else if ((b = el("city"))) {
      state.found = b.dataset.trip ? { city: b.dataset.city, name: b.dataset.trip } : null;
      location.hash = `city=${b.dataset.city}`;
    }
  });

  // ---------- 시작 ----------
  async function loadMonth(month) {
    state.data = month ? await getJSON(`data/monthly/${month}.json`) : null;
    state.rank = Object.fromEntries(((state.data && state.data.ranking) || []).map((r) => [r.id, r]));
    renderTrend();
    renderTaste(state.taste);
    setBase(state.base);
  }

  async function init() {
    $("#hero-art").innerHTML = media("images/hero.jpg", Scenes.hero());
    $("#foot-art").innerHTML = Scenes.footer();
    try {
      [state.index, state.config] = await Promise.all([getJSON("data/index.json"), getJSON("data/config.json")]);
      state.styles = await getJSON("data/styles.json").catch(() => null);   // 없으면 취향 기능만 숨김
      state.places = await getJSON("data/places.json").catch(() => null);
      state.photos = new Set((await getJSON("images/credits.json").catch(() => [])).map((x) => x.file));
      const all = state.index.months, ranked = all.filter((m) => m.ranking_available);
      const sel = $("#month-select");
      sel.innerHTML = (ranked.length ? [...ranked].reverse() : all.slice(-1)).map((m) => `<option value="${m.month}">${monthLabel(m.month)}</option>`).join("");
      sel.addEventListener("change", () => loadMonth(sel.value));
      setupTaste();
      setupMap();
      await loadMonth(sel.value || null);
      renderSaved();
      route();
    } catch (err) {
      $("#trend-cards").innerHTML = `<p class="note">데이터를 불러오지 못했습니다. 수집기를 먼저 실행했는지 확인해 주세요. (${esc(err.message)})</p>`;
    }
  }
  init();
})();
