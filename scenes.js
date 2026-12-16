// 사진이 없는 자리에 쓰는 풍경 그림. 도시마다 모양이 조금씩 다르고, 항상 같은 그림이 나옵니다.
window.Scenes = (() => {
  "use strict";
  const KINDS = {
    aurora: ["tromso", "rovaniemi", "iceland"],
    peaks: ["interlaken", "lucerne", "hallstatt", "salzburg", "zurich", "bergen", "ljubljana", "zermatt", "innsbruck", "geneva", "cappadocia", "bern", "dolomites", "bled", "plitvice", "annecy", "grindelwald", "fussen", "lausanne", "lake_como", "meteora", "pamukkale"],
    sea: ["nice", "cinque_terre", "naples", "malta", "malaga", "split", "dubrovnik", "kotor", "santorini", "lisbon", "athens", "marseille", "valencia", "san_sebastian", "sicily", "mykonos", "monaco", "amalfi", "mallorca", "crete", "antalya", "mont_saint_michel", "lagos", "ibiza", "zadar", "sintra"],
  };
  const TAG_KINDS = {
    aurora: "aurora", snow: "peaks", hiking: "peaks", nature: "peaks", extreme: "peaks", wildlife: "aurora",
    beach: "sea", diving: "sea", spa: "peaks", boat: "sea", romantic: "sea", warm: "sea", train: "peaks",
  };
  const SKIES = [["#8fb0b5", "#f2d3ac"], ["#a9c1bb", "#f5e3c6"], ["#7d9ba6", "#efc198"], ["#b9c9bf", "#f7ead4"]];
  const WALLS = ["#f0e4cf", "#ead3b0", "#e2bf94", "#d9ab7c", "#f5eee0"];
  const ROOFS = ["#a9674a", "#b97f57", "#8f5a45"];
  let uid = 0;

  function rng(text) {
    let h = 2166136261;
    for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const f = (n) => Math.round(n * 10) / 10;

  function hills(r, W, H, y, amp, fill) {
    const n = 4, step = W / n;
    let d = `M0 ${f(y + r() * amp)}`, x = 0;
    for (let i = 0; i < n; i++) {
      const y2 = y + (r() - 0.5) * amp;
      d += ` C${f(x + step * 0.4)} ${f(y - amp * r())} ${f(x + step * 0.6)} ${f(y2 - amp * 0.3)} ${f(x + step)} ${f(y2)}`;
      x += step;
    }
    return `<path d="${d} L${W} ${H} L0 ${H}Z" fill="${fill}"/>`;
  }

  function house(r, x, base, w, h, white) {
    const wall = white ? "#faf6ee" : WALLS[(r() * WALLS.length) | 0];
    const roof = white ? "#5d8296" : ROOFS[(r() * ROOFS.length) | 0];
    let s = `<rect x="${f(x)}" y="${f(base - h)}" width="${f(w)}" height="${f(h)}" fill="${wall}"/>`;
    if (!white || r() > 0.7) {
      s += white
        ? `<path d="M${f(x + w * 0.15)} ${f(base - h)} a${f(w * 0.35)} ${f(w * 0.35)} 0 0 1 ${f(w * 0.7)} 0Z" fill="${roof}"/>`
        : `<path d="M${f(x - 1.5)} ${f(base - h)} L${f(x + w / 2)} ${f(base - h - w * 0.35)} L${f(x + w + 1.5)} ${f(base - h)}Z" fill="${roof}"/>`;
    }
    for (let wy = base - h + 6; wy < base - 6; wy += 11) {
      for (let wx = x + 4; wx < x + w - 4; wx += 8) s += `<rect x="${f(wx)}" y="${f(wy)}" width="3" height="5" fill="#4d5a52" opacity=".55"/>`;
    }
    return s;
  }

  function tree(x, y, h, fill) {
    return `<path d="M${f(x)} ${f(y - h)} L${f(x + h * 0.26)} ${f(y)} L${f(x - h * 0.26)} ${f(y)}Z" fill="${fill}"/>`;
  }

  const draw = {
    town(r, W, H) {
      let s = hills(r, W, H, H * 0.52, 50, "#8fa398") + hills(r, W, H, H * 0.6, 34, "#758d80");
      for (const [base, lo, hi, op] of [[H * 0.8, 70, 60, 0.75], [H * 0.86, 38, 46, 1]]) {
        let row = "";
        for (let x = -8; x < W; ) {
          const w = 20 + r() * 18;
          row += house(r, x, base, w, lo + r() * hi, false);
          if (r() > 0.86) {
            const th = lo + hi + 30;
            row += `<rect x="${f(x + 4)}" y="${f(base - th)}" width="14" height="${th}" fill="#dfc7a2"/><path d="M${f(x + 1)} ${f(base - th)} l10 -34 l10 34Z" fill="#3f5a50"/>`;
          }
          x += w;
        }
        s += `<g opacity="${op}">${row}</g>`;
      }
      s += `<rect y="${f(H * 0.86)}" width="${W}" height="${f(H * 0.14)}" fill="#6f8d8d"/>`;
      for (let i = 0; i < 9; i++) s += `<rect x="${f(r() * W)}" y="${f(H * (0.88 + r() * 0.1))}" width="${f(20 + r() * 40)}" height="1.6" fill="#f2d3ac" opacity=".5"/>`;
      return s;
    },
    sea(r, W, H, seed) {
      const white = seed === "santorini";
      const hz = H * 0.5;
      let s = hills(r, W, H, hz - 6, 26, "#8ea8a6");
      s += `<rect y="${f(hz)}" width="${W}" height="${f(H - hz)}" fill="#55808a"/><rect y="${f(H * 0.72)}" width="${W}" height="${f(H * 0.28)}" fill="#3f6b75" opacity=".7"/>`;
      for (let i = 0; i < 22; i++) s += `<rect x="${f(r() * W * 0.8)}" y="${f(hz + 5 + r() * (H - hz))}" width="${f(16 + r() * 50)}" height="1.5" fill="#f6dfbe" opacity="${f(0.2 + r() * 0.4)}"/>`;
      const X = W - Math.min(W * 0.55, H * 0.9);          // 절벽이 시작되는 아래쪽 x
      const edge = (y) => W - (W - X) * Math.pow(Math.max(0, (y - H * 0.25) / (H * 0.75)), 0.62);
      let d = `M${W} ${f(H * 0.25)}`;
      for (let y = H * 0.25; y <= H; y += H / 24) d += ` L${f(edge(y) + (r() - 0.5) * 8)} ${f(y)}`;
      s += `<path d="${d} L${X} ${H} L${W} ${H}Z" fill="${white ? "#8d7a66" : "#4f6b58"}"/>`;
      for (let y = H * 0.42; y < H * 0.98; y += 22) {
        for (let x = edge(y) + 12 + r() * 10; x < W + 10; x += 18 + r() * 16) {
          if (r() > 0.2) s += house(r, x, y, 15 + r() * 10, 14 + r() * 12, white);
          else if (!white) s += `<circle cx="${f(x)}" cy="${f(y - 5)}" r="8" fill="#38523f"/>`;
        }
      }
      return s;
    },
    peaks(r, W, H) {
      let s = hills(r, W, H, H * 0.45, 40, "#a9bab3");
      for (let i = 0; i < 4; i++) {
        const cx = W * (0.08 + i * 0.28 + (r() - 0.5) * 0.12), top = H * (0.14 + r() * 0.16), half = H * (0.42 + r() * 0.2), base = H * 0.72;
        s += `<path d="M${f(cx - half)} ${f(base)} L${f(cx)} ${f(top)} L${f(cx + half)} ${f(base)}Z" fill="${i % 2 ? "#6f8892" : "#7f969c"}"/>`;
        const k = 0.34, sx = half * k, sy = top + (base - top) * k;
        s += `<path d="M${f(cx)} ${f(top)} L${f(cx + sx)} ${f(sy)} L${f(cx + sx * 0.45)} ${f(sy - 9)} L${f(cx + sx * 0.1)} ${f(sy + 7)} L${f(cx - sx * 0.4)} ${f(sy - 7)} L${f(cx - sx)} ${f(sy)}Z" fill="#fbf8f1"/>`;
      }
      s += hills(r, W, H, H * 0.7, 26, "#5d7a68");
      s += `<rect y="${f(H * 0.8)}" width="${W}" height="${f(H * 0.2)}" fill="#6b929a"/>`;
      for (let i = 0; i < 8; i++) s += `<rect x="${f(r() * W)}" y="${f(H * (0.83 + r() * 0.14))}" width="${f(24 + r() * 46)}" height="1.6" fill="#fff" opacity=".35"/>`;
      for (let x = 0; x < W; x += 13 + r() * 12) if (r() > 0.3) s += tree(x, H * 0.82 + r() * 5, 20 + r() * 20, r() > 0.5 ? "#2f4a3f" : "#3d5a4b");
      return s;
    },
    aurora(r, W, H) {
      let s = "";
      for (let i = 0; i < 46; i++) s += `<circle cx="${f(r() * W)}" cy="${f(r() * H * 0.6)}" r="${f(0.6 + r() * 1.1)}" fill="#fff" opacity="${f(0.4 + r() * 0.6)}"/>`;
      for (let b = 0; b < 3; b++) {
        const y = H * (0.18 + b * 0.12), a = 26 + r() * 22, t = H * (0.2 - b * 0.03);
        s += `<path d="M0 ${f(y)} C${f(W * 0.25)} ${f(y - a)} ${f(W * 0.4)} ${f(y + a)} ${f(W * 0.6)} ${f(y)} S${f(W * 0.9)} ${f(y - a)} ${W} ${f(y - a * 0.4)} L${W} ${f(y + t)} C${f(W * 0.85)} ${f(y + t - a)} ${f(W * 0.6)} ${f(y + t + a)} ${f(W * 0.4)} ${f(y + t)} S${f(W * 0.15)} ${f(y + t - a)} 0 ${f(y + t)}Z" fill="${["#8fd3ae", "#b7e0c0", "#6cb7a6"][b]}" opacity="${0.34 - b * 0.06}"/>`;
      }
      s += hills(r, W, H, H * 0.64, 46, "#4a6d72") + hills(r, W, H, H * 0.76, 30, "#c9d8d8") + hills(r, W, H, H * 0.86, 18, "#eef2ee");
      for (let x = 6; x < W; x += 22 + r() * 26) s += tree(x, H * 0.86 + r() * 16, 26 + r() * 26, "#1f3832");
      return s;
    },
  };

  function svg(seed, kind, W = 400, H = 300, align = "xMidYMid") {
    const r = rng(seed + kind), id = `sky${++uid}`;
    const sky = kind === "aurora" ? ["#14262e", "#3d6a66"] : seed === "foot" ? ["#F8F6F0", "#F8F6F0"] : seed === "hero" ? ["#8fb0b5", "#f2d3ac"] : SKIES[(r() * SKIES.length) | 0];
    const sun = kind === "aurora" || seed === "hero" || seed === "foot" ? "" : `<circle cx="${f(W * (0.2 + r() * 0.35))}" cy="${f(H * (0.22 + r() * 0.12))}" r="${f(H * 0.075)}" fill="#fff3dc" opacity=".9"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="${align} slice" aria-hidden="true" focusable="false"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset=".7" stop-color="${sky[1]}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#${id})"/>${sun}${draw[kind](r, W, H, seed)}</svg>`;
  }

  const kindOf = (id) => Object.keys(KINDS).find((k) => KINDS[k].includes(id)) || "town";
  return {
    city: (id) => svg(id, kindOf(id)),
    tag: (id) => svg(id, TAG_KINDS[id] || "town"),
    hero: () => svg("hero", "sea", 1200, 640, "xMaxYMid"),
    footer: () => svg("foot", "peaks", 2000, 300, "xMidYMax"),
  };
})();
