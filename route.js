// 내 여행 루트: 저장한 도시를 어떤 순서로 돌면 이동이 짧은지 계산합니다(화면과 상관없는 계산만).
(() => {
  "use strict";
  // 큰 공항이 없어 가까운 도시에서 비행기를 타는 곳
  const NO_AIRPORT = new Set(["oxford", "bath", "bruges", "heidelberg", "lucerne", "interlaken", "hallstatt", "cinque_terre", "cesky_krumlov", "granada", "strasbourg", "salzburg", "zermatt", "toledo", "cordoba", "san_sebastian", "mont_saint_michel", "monaco", "dolomites", "amalfi", "siena", "ronda", "bled", "plitvice", "mostar", "annecy", "colmar", "avignon", "lausanne", "grindelwald", "fussen", "rothenburg", "ghent", "cotswolds", "lake_como", "matera", "alberobello", "sintra", "lagos", "meteora", "pamukkale"]);
  // 직항이 많은 공항. 둘 다 아니면 갈아탄다고 봄
  const HUBS = new Set(["london", "paris", "rome", "barcelona", "madrid", "istanbul", "amsterdam", "brussels", "berlin", "munich", "zurich", "vienna", "milan", "lisbon", "dublin", "copenhagen", "oslo", "stockholm", "helsinki", "athens", "prague", "budapest", "warsaw", "edinburgh", "frankfurt", "manchester", "geneva", "hamburg", "cologne"]);
  // 인천 직항이 있는 도시(정기편 기준 대략, 계절편은 빼고 봄). 루트의 첫 도시와 마지막 도시를 고를 때 씀
  const KR_DIRECT = new Set(["london", "paris", "frankfurt", "munich", "rome", "milan", "madrid", "barcelona", "amsterdam", "zurich", "vienna", "prague", "budapest", "istanbul", "helsinki", "warsaw"]);
  const KR_STOP = 4;   // 직항이 없으면 한 번 갈아탄다고 보고 더하는 시간
  // [최소 숙박, 여유로운 숙박]. 없으면 [1, 2]
  const NIGHTS = { london: [2, 4], paris: [2, 4], rome: [2, 3], barcelona: [2, 3], istanbul: [2, 3], iceland: [3, 5], prague: [2, 3], vienna: [2, 3], madrid: [2, 3],
    amsterdam: [1, 2], santorini: [2, 2], interlaken: [1, 2], tromso: [2, 3], rovaniemi: [2, 3], malta: [2, 3],
    oxford: [1, 1], bath: [1, 1], bruges: [1, 1], heidelberg: [1, 1], lucerne: [1, 1], hallstatt: [1, 1], cesky_krumlov: [1, 1], kotor: [1, 1], salzburg: [1, 2], strasbourg: [1, 1], liverpool: [1, 1], tallinn: [1, 1], riga: [1, 1], sarajevo: [1, 2], malaga: [1, 1], granada: [1, 2], cinque_terre: [1, 1],
    zermatt: [1, 2], toledo: [1, 1], cordoba: [1, 1], verona: [1, 1], bratislava: [1, 1], luxembourg: [1, 1], innsbruck: [1, 1], dresden: [1, 1], frankfurt: [1, 1],
    san_sebastian: [1, 2], mykonos: [2, 3], cappadocia: [2, 2], sicily: [2, 4],
    bordeaux: [1, 2], mont_saint_michel: [1, 1], monaco: [1, 1], cologne: [1, 1], bern: [1, 1], dolomites: [2, 4], amalfi: [2, 3], siena: [1, 1],
    mallorca: [2, 4], ronda: [1, 1], bilbao: [1, 2], gdansk: [1, 2], bled: [1, 2], plitvice: [1, 1], mostar: [1, 1], belgrade: [1, 2],
    bucharest: [1, 2], sofia: [1, 2], crete: [3, 5], antalya: [2, 4],
    annecy: [1, 2], colmar: [1, 1], avignon: [1, 2], lausanne: [1, 1], grindelwald: [2, 3], fussen: [1, 1], rothenburg: [1, 1], nuremberg: [1, 2],
    ghent: [1, 1], cotswolds: [1, 2], lake_como: [2, 3], pisa: [1, 1], matera: [1, 2], alberobello: [1, 1], sintra: [1, 1], lagos: [2, 3],
    ibiza: [2, 4], meteora: [1, 2], pamukkale: [1, 1], zadar: [1, 2] };
  const MAX = 10;   // 이보다 많으면 계산이 느려짐
  const AIRPORT_HOURS = 3.5;   // 공항까지 오가고 기다리는 시간
  const LONG = 5;   // 이보다 오래 이동하면 반나절을 쓴다고 봄

  const km = (a, b) => {
    const r = (d) => (d * Math.PI) / 180;
    const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  };

  // 표에 있는 기차·버스·페리를 이어 from에서 모든 도시까지 가는 가장 빠른 길
  function groundFrom(from, pairs) {
    const best = { [from]: { hours: 0, segs: [] } }, done = new Set();
    for (;;) {
      let at = null;
      for (const id of Object.keys(best)) if (!done.has(id) && (at === null || best[id].hours < best[at].hours)) at = id;
      if (at === null) return best;
      done.add(at);
      for (const p of pairs) {
        const to = p.a === at ? p.b : p.b === at ? p.a : null;
        if (!to) continue;
        const hours = best[at].hours + p.hours + (at === from ? 0 : 0.5);   // 갈아타는 시간
        if (!best[to] || hours < best[to].hours) best[to] = { hours, segs: [...best[at].segs, { from: at, to, mode: p.mode, hours: p.hours }] };
      }
    }
  }

  // 한국에서 이 도시로 들어가거나 나올 때: 가장 가까운 인천 직항 도시와 거기까지 땅으로 가는 시간
  function koreaLink(id, config) {
    const g = groundFrom(id, config.travel_times);
    let best = null;
    for (const gw of KR_DIRECT) {
      const x = g[gw];
      if (x && x.hours <= 4 && (!best || x.hours < best.hours)) best = { via: gw, hours: x.hours, direct: true };
    }
    if (!best) {
      for (const c of config.cities) {
        const x = g[c.id];
        if (!NO_AIRPORT.has(c.id) && x && x.hours <= 4 && (!best || x.hours < best.hours)) best = { via: c.id, hours: x.hours, direct: false };
      }
      best = best || { via: id, hours: 0, direct: false };
    }
    return { ...best, cost: (best.direct ? 0 : KR_STOP) + best.hours + (best.hours ? 0.5 : 0) };
  }

  function makeLegs(ids, config) {
    const byId = Object.fromEntries(config.cities.map((c) => [c.id, c]));
    const airports = config.cities.filter((c) => !NO_AIRPORT.has(c.id));
    const ground = Object.fromEntries(ids.map((id) => [id, groundFrom(id, config.travel_times)]));
    const legs = {};
    ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
      const g = ground[a][b];
      let fly = null;
      for (const x of airports) {
        const out = ground[a][x.id];
        if (!out || out.hours > 4) continue;
        for (const y of airports) {
          const back = ground[b][y.id], d = km(x, y);
          if (x === y || !back || back.hours > 4 || d < 250) continue;
          const air = d / 750 + 0.6;
          const stop = !HUBS.has(x.id) && !HUBS.has(y.id);
          const hours = out.hours + back.hours + AIRPORT_HOURS + air + (stop ? 2.5 : 0) + (out.hours ? 0.5 : 0) + (back.hours ? 0.5 : 0);
          if (!fly || hours < fly.hours) {
            fly = { hours, segs: [...out.segs, { from: x.id, to: y.id, mode: "비행기", hours: air, door: AIRPORT_HOURS + air + (stop ? 2.5 : 0), stop },
              ...[...back.segs].reverse().map((s) => ({ ...s, from: s.to, to: s.from }))] };
          }
        }
      }
      let leg = g && (!fly || g.hours <= 6 || g.hours <= fly.hours + 1) ? g : fly || g;   // 6시간 안이면 땅으로 가는 쪽
      if (!leg) leg = { hours: km(byId[a], byId[b]) / 60, segs: [{ from: a, to: b, mode: "이동", hours: km(byId[a], byId[b]) / 60 }] };
      legs[`${a}>${b}`] = leg;
      legs[`${b}>${a}`] = { hours: leg.hours, segs: [...leg.segs].reverse().map((s) => ({ ...s, from: s.to, to: s.from })) };
    }));
    return legs;
  }

  // 총 이동 시간이 가장 짧은 순서 (모든 경우를 계산)
  function bestOrder(ids, legs, start, edge = {}) {
    const n = ids.length, full = (1 << n) - 1, cost = Array.from({ length: 1 << n }, () => Array(n).fill(Infinity)), prev = Array.from({ length: 1 << n }, () => Array(n).fill(-1));
    ids.forEach((id, i) => { if (!start || id === start) cost[1 << i][i] = edge[id] || 0; });   // 한국에서 들어가는 길
    for (let m = 1; m <= full; m++) for (let i = 0; i < n; i++) {
      if (cost[m][i] === Infinity) continue;
      for (let j = 0; j < n; j++) {
        if (m & (1 << j) || base(ids[i]) === base(ids[j])) continue;   // 같은 도시를 바로 이어서 다시 들르지 않음
        const h = cost[m][i] + legs[`${ids[i]}>${ids[j]}`].hours, next = m | (1 << j);
        if (h < cost[next][j]) { cost[next][j] = h; prev[next][j] = i; }
      }
    }
    const end = cost[full].map((c, i) => c + (edge[ids[i]] || 0));   // 한국으로 나오는 길
    let at = end.indexOf(Math.min(...end)), m = full;
    const order = [];
    while (at >= 0) { order.unshift(ids[at]); const p = prev[m][at]; m &= ~(1 << at); at = p; }
    const hours = order.slice(1).reduce((s, id, i) => s + legs[`${order[i]}>${id}`].hours, 0);   // 보여 주는 건 도시 사이 이동만
    return { order, hours };
  }

  // 루트 안의 자리: 'london'은 첫 방문, 'london~2'는 같은 도시에 다시 들르는 것
  const base = (n) => n.split("~")[0];
  const nightsOf = (id, bonus = {}) => {
    const [a, b] = id.includes("~") ? [1, 2] : NIGHTS[id] || [1, 2], k = bonus[id] || 0;   // 다시 들를 때는 1~2박, 당일치기 하루씩 더함
    return [a + k, b + k];
  };
  // 당일치기로 다녀오기 좋은 도시: 땅으로 2시간 안이고, 그 도시보다 오래 묵는 도시가 루트에 있을 때
  const DAY_HOURS = 2;
  function dayOptions(ids, config) {
    const out = [];
    for (const c of ids) {
      if (nightsOf(c)[0] > 1) continue;
      const g = groundFrom(c, config.travel_times);
      let best = null;
      for (const b of ids) {
        if (b === c || !g[b] || g[b].hours > DAY_HOURS || nightsOf(b)[1] <= nightsOf(c)[1]) continue;
        if (!best || g[b].hours < best.hours) best = { id: c, base: b, hours: g[b].hours };
      }
      if (best) out.push(best);
    }
    return out;
  }
  function measure(ids, legs, start, fixed, edge, bonus) {
    const r = fixed ? { order: fixed, hours: fixed.slice(1).reduce((s, id, i) => s + legs[`${fixed[i]}>${id}`].hours, 0) } : bestOrder(ids, legs, start, edge);
    const travel = r.order.slice(1).reduce((s, id, i) => s + (legs[`${r.order[i]}>${id}`].hours >= LONG ? 0.5 : 0), 0);
    const sum = (k) => ids.reduce((s, id) => s + nightsOf(id, bonus)[k], 0);
    return { ...r, need: Math.ceil(sum(0) + travel), comfy: Math.ceil(sum(1) + travel) };
  }

  // ids: 도시, days: 현지에서 보내는 날, start: 시작 도시(없으면 자동), mine: 직접 바꾼 순서(추천한 도시들과 같을 때만 씀)
  // opts.day: {당일치기 도시: 묵는 도시}, opts.twice: 다시 들를 도시들
  function plan(cities, days, start, config, mine, opts = {}) {
    const day = Object.fromEntries(Object.entries(opts.day || {}).filter(([c, b]) => c !== b && cities.includes(c) && cities.includes(b) && !(opts.day || {})[b]));
    const stays = cities.filter((c) => !day[c]);
    const ids = [...stays, ...(opts.twice || []).filter((c) => stays.includes(c) && stays.length > 1).map((c) => `${c}~2`)];
    if (start && !ids.includes(start)) start = "";
    const bonus = {};
    for (const b of Object.values(day)) bonus[b] = (bonus[b] || 0) + 1;
    const cityLegs = makeLegs(stays, config), nights = days - 1, legs = {};
    for (const a of ids) for (const b of ids) if (a !== b) legs[`${a}>${b}`] = base(a) === base(b) ? { hours: 0, segs: [] } : cityLegs[`${base(a)}>${base(b)}`];
    const kr = Object.fromEntries(stays.map((id) => [id, koreaLink(id, config)]));
    const edge = Object.fromEntries(ids.map((id) => [id, kr[base(id)].cost]));
    const all = measure(ids, legs, start, null, edge, bonus);
    let keep = [...ids], now = all;
    const dropped = [];
    while (now.need > nights && keep.length > 1) {   // 다 못 가면, 뺐을 때 가장 수월해지는 도시부터 뺌
      let pick = null;
      for (const id of keep) {
        if (id === start) continue;
        const m = measure(keep.filter((x) => x !== id), legs, start, null, edge, bonus), score = Math.max(m.need - nights, 0) * 100 + m.hours;   // 날수를 맞추면서 이동이 가장 짧은 쪽
        if (!pick || score < pick.score) pick = { id, m, score };
      }
      dropped.push(pick.id);
      keep = keep.filter((x) => x !== pick.id);
      now = pick.m;
    }
    const seen = new Set();   // 같은 도시는 먼저 가는 쪽을 첫 방문으로 (당일치기·숙박 수를 첫 방문에 붙임)
    now = { ...now, order: now.order.map((id) => { const b = base(id); if (seen.has(b)) return `${b}~2`; seen.add(b); return b; }) };
    const best = now;
    const custom = !!mine && mine.length === best.order.length && mine.every((id) => best.order.includes(id)) && mine.some((id, i) => id !== best.order[i]);
    if (custom) now = measure(mine, legs, "", mine, edge, bonus);
    const stay = Object.fromEntries(now.order.map((id) => [id, nightsOf(id, bonus)[0]]));
    let left = nights - now.order.reduce((s, id) => s + stay[id], 0);
    for (const limit of [(id) => nightsOf(id, bonus)[1], () => Infinity]) {
      while (left > 0) {   // 남는 밤은 아직 덜 채운 도시부터
        const id = now.order.filter((x) => stay[x] < limit(x)).sort((a, b) => stay[a] / nightsOf(a, bonus)[1] - stay[b] / nightsOf(b, bonus)[1])[0];
        if (!id) break;
        stay[id]++;
        left--;
      }
    }
    const dayTrips = Object.entries(day).map(([id, b]) => ({ id, base: b, leg: groundFrom(b, config.travel_times)[id] || cityLegs[`${b}>${id}`] }));
    for (const t of dayTrips) if (!now.order.includes(t.base)) dropped.push(t.id);   // 묵는 도시를 뺐으면 당일치기도 못 감
    return {
      order: now.order, stay, dropped: dropped.filter((id) => !id.includes("~")).map(base), dayTrips: dayTrips.filter((t) => now.order.includes(t.base)), allDays: Math.max(all.need, now.need) + 1, hours: now.hours, custom, extra: now.hours - best.hours,
      verdict: now.need > nights ? "무리" : dropped.length ? "일부" : nights >= Math.max(all.comfy, now.comfy) ? "여유" : "빠듯",
      legs: now.order.slice(1).map((id, i) => legs[`${now.order[i]}>${id}`]),
      korea: { in: kr[base(now.order[0])], out: kr[base(now.order[now.order.length - 1])] },
    };
  }

  window.RoutePlan = { plan, dayOptions, base, MAX };
})();
