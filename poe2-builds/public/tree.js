const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const SIZE = {
  s: { icon: 37, frame: 54, f: ["PSSkillFrame", "PSSkillFrameActive"] },
  a: { icon: 37, frame: 54, f: ["PSSkillFrame", "PSSkillFrameActive"] },
  n: { icon: 54, frame: 80, f: ["NotableFrameUnallocated", "NotableFrameAllocated"] },
  k: { icon: 82, frame: 120, f: ["KeystoneFrameUnallocated", "KeystoneFrameAllocated"] },
  j: { icon: 60, frame: 76, f: ["JewelFrameUnallocated", "JewelFrameAllocated"] },
  as: { icon: 0, frame: 50, f: ["AscendancyMiddle", "AscendancyMiddle"] },
  ascS: { icon: 37, frame: 80, f: ["AscendancyFrameNormalUnallocated", "AscendancyFrameNormalAllocated"] },
  ascN: { icon: 54, frame: 100, f: ["AscendancyFrameNotableUnallocated", "AscendancyFrameNotableAllocated"] },
};

const COLORS = {
  edge: "#3a3022",
  edgeOn: "#e9c36e",
  edgeMiss: "#d06a3a",
  edgeMine: "#5aa9d6",
  ringMiss: "#ff8a4a",
  ringMine: "#6cc0ff",
  ringHit: "#9fe08a",
};

const loadImg = (url) => new Promise((resolve) => {
  const im = new Image();
  im.onload = () => resolve(im);
  im.onerror = () => resolve(null);
  im.src = url;
});

const imgCache = new Map();
const getImg = (url) => {
  if (!imgCache.has(url)) imgCache.set(url, loadImg(url));
  return imgCache.get(url);
};

// cor da joia: Esmeralda verde, Safira azul, Rubi vermelho, Diamante claro, única laranja
export const WS_COLOR = { 1: "#ff4a3a", 2: "#3fdc6a", 3: "#b57bff" };
export const jewelColor = (j) => {
  const k = `${j.kind ?? ""} ${j.name ?? ""} ${j.base ?? ""}`.toLowerCase();
  if (/emerald|esmeralda/.test(k)) return "#3fcf62";
  if (/sapphire|safira/.test(k)) return "#4a8cff";
  if (/ruby|rubi/.test(k)) return "#ff4a3a";
  if (/diamond|diamante/.test(k)) return "#e8f2ff";
  if (/time-?lost|timeless/.test(k)) return "#b46cff";
  if (/unique/i.test(j.rarity ?? "")) return "#ff9a3a";
  return "#c8a96a";
};

const sizeOf = (n) => (n.asc ? (n.k === "as" ? SIZE.as : n.k === "n" || n.k === "k" ? SIZE.ascN : SIZE.ascS) : SIZE[n.k] ?? SIZE.s);

export function renderTree(host, opts) {
  const { tree, art, allocated, compare = null, ascendancy = "", className = "", tooltip, jewels = {}, jewelNote = "", guideLink = "", weaponSets = {} } = opts;
  const baseAsc = (() => {
    for (const c of tree.classes) for (const a of c.ascendancies) if (a.name === ascendancy) return a.replaces ?? a.name;
    return ascendancy;
  })();
  const target = new Set(allocated.map(String));
  const mine = compare ? new Set(compare.map(String)) : null;
  let mode = mine ? "compare" : "build";

  const nodes = [];
  const byId = new Map();
  for (const [id, n] of Object.entries(tree.nodes)) {
    if (n.x === null || n.k === "o" || n.k === "c") continue;
    const o = { id, ...n, sz: sizeOf(n), own: !n.asc || n.asc === baseAsc };
    nodes.push(o);
    byId.set(id, o);
  }
  const rank = { s: 0, a: 0, as: 1, j: 2, n: 3, k: 4 };
  nodes.sort((a, b) => (a.asc ? 5 : 0) + rank[a.k] - ((b.asc ? 5 : 0) + rank[b.k]));

  // Pontos de início (classe e ascendência): não têm ícone, mas as linhas saem deles.
  const starts = [];
  for (const [id, n] of Object.entries(tree.nodes)) {
    if (n.k !== "c" || n.x === null) continue;
    const o = { id, ...n, sz: SIZE.s, own: true, start: true };
    starts.push(o);
    byId.set(id, o);
  }
  const startIds = new Set();
  const neighbours = (id) => {
    const n = byId.get(id);
    const out = new Set((n?.e ?? []).map(([c]) => String(c)));
    for (const m of [...nodes, ...starts]) if (m.e.some(([c]) => String(c) === id)) out.add(m.id);
    return out;
  };
  const addStarts = (set) => {
    if (!set) return;
    for (const st of starts) if ((st.cls ?? []).includes(className) || [...neighbours(st.id)].some((x) => set.has(x) && !byId.get(x)?.asc)) {
      if ([...neighbours(st.id)].some((x) => set.has(x))) {
        set.add(st.id);
        startIds.add(st.id);
      }
    }
    for (const n of nodes) if (n.k === "as" && n.asc === baseAsc && [...neighbours(n.id)].some((x) => set.has(x))) {
      set.add(n.id);
      startIds.add(n.id);
    }
  };
  addStarts(target);
  addStarts(mine);

  const edges = [];
  const seen = new Set();
  for (const n of [...nodes, ...starts]) {
    for (const [cid, orbit = 0] of n.e) {
      const key = String(cid);
      const m = byId.get(key);
      if (!m || m.asc !== n.asc) continue;
      const k = n.id < key ? `${n.id}-${key}` : `${key}-${n.id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const p = new Path2D();
      const r = tree.radii?.[Math.abs(orbit)];
      const dx = m.x - n.x;
      const dy = m.y - n.y;
      const dist = Math.hypot(dx, dy);
      if (orbit && r && dist < r * 2) {
        const perp = Math.sqrt(r * r - (dist * dist) / 4) * (orbit > 0 ? 1 : -1);
        const cx = n.x + dx / 2 + perp * (dy / dist);
        const cy = n.y + dy / 2 - perp * (dx / dist);
        let a1 = Math.atan2(n.y - cy, n.x - cx);
        let a2 = Math.atan2(m.y - cy, m.x - cx);
        let d = a2 - a1;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        p.arc(cx, cy, r, a1, a1 + d, d < 0);
      } else {
        p.moveTo(n.x, n.y);
        p.lineTo(m.x, m.y);
      }
      edges.push({ a: n.id, b: key, p, asc: n.asc, own: n.own });
    }
  }

  // Trechos soltos: o guia às vezes marca passivas sem as que ligam elas ao resto.
  // Acha o caminho mais curto até o corpo principal e desenha tracejado.
  const adj = new Map();
  for (const e of edges) {
    if (!adj.has(e.a)) adj.set(e.a, []);
    if (!adj.has(e.b)) adj.set(e.b, []);
    adj.get(e.a).push(e);
    adj.get(e.b).push(e);
  }
  const other = (e, id) => (e.a === id ? e.b : e.a);
  const gapEdges = [];
  const gapNodes = new Set();
  const bridge = (set) => {
    const alloc = [...set].filter((id) => byId.has(id));
    const comp = new Map();
    const comps = [];
    for (const id of alloc) {
      if (comp.has(id)) continue;
      const c = [id];
      comp.set(id, comps.length);
      for (let i = 0; i < c.length; i++) for (const e of adj.get(c[i]) ?? []) {
        const y = other(e, c[i]);
        if (set.has(y) && !comp.has(y)) {
          comp.set(y, comps.length);
          c.push(y);
        }
      }
      comps.push(c);
    }
    const roots = new Set(comps.map((c, i) => (c.some((id) => startIds.has(id)) ? i : -1)).filter((i) => i >= 0));
    if (!roots.size) return;
    const joined = new Set(comps.flatMap((c, i) => (roots.has(i) ? c : [])));
    const pending = comps.filter((c, i) => !roots.has(i));
    for (let guard = 0; pending.length && guard < 50; guard++) {
      let best = null;
      for (const c of pending) {
        const prev = new Map(c.map((id) => [id, null]));
        const q = [...c];
        let hit = null;
        for (let i = 0; i < q.length && !hit && i < 4000; i++) for (const e of adj.get(q[i]) ?? []) {
          const y = other(e, q[i]);
          if (prev.has(y)) continue;
          prev.set(y, e);
          if (joined.has(y)) {
            hit = y;
            break;
          }
          q.push(y);
        }
        if (!hit) continue;
        const path = [];
        for (let y = hit, e = prev.get(y); e; y = other(e, y), e = prev.get(y)) path.push(e);
        if (!best || path.length < best.path.length) best = { c, path };
      }
      if (!best) break;
      for (const e of best.path) {
        gapEdges.push(e);
        for (const id of [e.a, e.b]) if (!set.has(id)) gapNodes.add(id);
      }
      for (const id of best.c) joined.add(id);
      for (const e of best.path) joined.add(e.a), joined.add(e.b);
      pending.splice(pending.indexOf(best.c), 1);
    }
  };
  bridge(target);
  // Entram como alocados de verdade: no jogo você precisa deles pra chegar no trecho.
  for (const id of gapNodes) target.add(id);

  const bgs = [];
  for (const c of tree.classes) {
    if (c.name === className && c.bg) bgs.push({ name: c.name, ...c.bg, alpha: 0.55 });
    for (const a of c.ascendancies) if (a.bg && !a.replaces) bgs.push({ name: a.name, ...a.bg, alpha: a.name === baseAsc ? 1 : 0.16 });
  }

  const allocPts = nodes.filter((n) => target.has(n.id) && !n.asc && n.k !== "j");
  const ascPts = nodes.filter((n) => n.asc === baseAsc);
  const box = (pts, pad) => {
    if (!pts.length) return null;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad };
  };
  const b = tree.bounds;
  const fullBox = { x0: b.minX, y0: b.minY, x1: b.maxX, y1: b.maxY };
  const buildBox = box(allocPts, 900) ?? fullBox;
  const ascBox = box(ascPts, 500);

  host.innerHTML = `<canvas class="tree-canvas"></canvas>
    <div class="tree-controls">
      <input class="tree-search" type="search" placeholder="Buscar passiva…">
      <button class="btn small" data-fit="build">Build</button>${ascBox ? '<button class="btn small" data-fit="asc">Ascendência</button>' : ""}<button class="btn small" data-fit="full">Árvore toda</button>
      ${mine ? '<button class="btn small" data-mode="toggle">Só a build</button>' : ""}
    </div>
    <div class="tree-legend"></div>`;
  const canvas = host.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const legend = host.querySelector(".tree-legend");
  let W = 0;
  let H = 0;
  let view = { cx: 0, cy: 0, s: 0.05 };
  let hover = null;
  let query = "";
  let matches = new Set();
  let flash = null;
  let sheets = {};
  let bgImgs = {};
  let raf = 0;

  const fit = (bx) => {
    const w = bx.x1 - bx.x0;
    const h = bx.y1 - bx.y0;
    view = { cx: bx.x0 + w / 2, cy: bx.y0 + h / 2, s: Math.min(W / w, H / h) };
    draw();
  };

  const resize = () => {
    const r = host.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    W = r.width;
    H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const toScreen = (x, y) => [(x - view.cx) * view.s + W / 2, (y - view.cy) * view.s + H / 2];
  const toTree = (sx, sy) => [(sx - W / 2) / view.s + view.cx, (sy - H / 2) / view.s + view.cy];

  const state = (id) => {
    const t = target.has(id);
    if (mode === "compare") {
      const m = mine.has(id);
      if (t && m) return "both";
      if (t) return "miss";
      if (m) return "extra";
      return "off";
    }
    return t ? "both" : "off";
  };

  const draw = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(paint);
  };

  function paint() {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const s = view.s;
    const [vx0, vy0] = toTree(0, 0);
    const [vx1, vy1] = toTree(W, H);
    const inView = (x, y, r) => x + r > vx0 && x - r < vx1 && y + r > vy0 && y - r < vy1;

    for (const g of bgs) {
      const a = art?.asc?.[g.name] ?? art?.classes?.[g.name];
      const sp = a && art.sprites[a.file];
      const im = sp && bgImgs[sp.url];
      if (!im || !inView(g.x, g.y, g.w)) continue;
      const [sx, sy] = toScreen(g.x, g.y);
      const d = g.w * 2 * s;
      ctx.globalAlpha = g.alpha;
      ctx.drawImage(im, a.x, a.y, a.s, a.s, sx - d / 2, sy - d / 2, d, d);
    }
    ctx.globalAlpha = 1;

    const dpr2 = dpr;
    ctx.setTransform(s * dpr2, 0, 0, s * dpr2, (W / 2 - view.cx * s) * dpr2, (H / 2 - view.cy * s) * dpr2);
    ctx.lineCap = "round";
    const groups = { off: [], both: [], miss: [], extra: [] };
    for (const e of edges) {
      const sa = state(e.a);
      const sb = state(e.b);
      let k = "off";
      if (sa === "both" && sb === "both") k = "both";
      else if ((sa === "miss" || sa === "both") && (sb === "miss" || sb === "both") && (sa === "miss" || sb === "miss")) k = "miss";
      else if ((sa === "extra" || sa === "both") && (sb === "extra" || sb === "both") && (sa === "extra" || sb === "extra")) k = "extra";
      groups[k].push(e);
    }
    const strokeAll = (list, color, width, minPx, alpha = 1) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(width, minPx / s);
      for (const e of list) ctx.stroke(e.p);
    };
    strokeAll(groups.off.filter((e) => e.own), COLORS.edge, 12, 1);
    strokeAll(groups.off.filter((e) => !e.own), COLORS.edge, 10, 0.8, 0.35);
    strokeAll(groups.extra, COLORS.edgeMine, 18, 2);
    strokeAll(groups.miss, COLORS.edgeMiss, 18, 2);
    ctx.shadowColor = "rgba(240, 180, 80, .9)";
    ctx.shadowBlur = 14;
    strokeAll(groups.both, COLORS.edgeOn, 20, 2.2);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr2, 0, 0, dpr2, 0, 0);

    const skills = sheets.skills;
    const frame = sheets.frame;
    const detail = s > 0.035;
    for (const n of nodes) {
      const sz = n.sz;
      if (!inView(n.x, n.y, sz.frame)) continue;
      const st = state(n.id);
      const on = st !== "off";
      const [x, y] = toScreen(n.x, n.y);
      const fr = sz.frame * s;
      const ir = sz.icon * s;
      const alpha = n.own ? 1 : 0.3;
      ctx.globalAlpha = alpha;
      if (!detail || fr < 3) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.2, fr * 0.7), 0, Math.PI * 2);
        ctx.fillStyle = st === "both" ? COLORS.edgeOn : st === "miss" ? COLORS.ringMiss : st === "extra" ? COLORS.ringMine : n.k === "k" || n.k === "n" ? "#6b5a3e" : "#3a3125";
        ctx.fill();
      } else {
        if (ir > 0) {
          const ic = n.i !== undefined ? tree.icons[n.i] : null;
          ctx.save();
          ctx.beginPath();
          ctx.arc(x, y, ir, 0, Math.PI * 2);
          ctx.clip();
          if (skills && ic) ctx.drawImage(skills, ic[0], ic[1], ic[2], ic[3], x - ir, y - ir, ir * 2, ir * 2);
          else {
            ctx.fillStyle = "#2a2219";
            ctx.fill();
          }
          if (!on) {
            ctx.fillStyle = "rgba(6, 5, 4, .62)";
            ctx.fillRect(x - ir, y - ir, ir * 2, ir * 2);
          }
          ctx.restore();
        }
        const fk = frame && tree.frames[sz.f[on ? 1 : 0]];
        if (fk) ctx.drawImage(frame, fk[0], fk[1], fk[2], fk[3], x - fr, y - fr, fr * 2, fr * 2);
        else {
          ctx.beginPath();
          ctx.arc(x, y, fr * 0.8, 0, Math.PI * 2);
          ctx.strokeStyle = on ? COLORS.edgeOn : "#5a4a33";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      // joia encaixada: a pedra aparece no encaixe, na cor dela
      const jw = n.k === "j" && on ? jewels[String(n.id)] : null;
      if (jw) {
        const c = jewelColor(jw);
        const r = Math.max(2.5, (detail && fr >= 3 ? fr * 0.55 : fr * 0.75));
        ctx.save();
        ctx.shadowColor = c;
        ctx.shadowBlur = Math.max(6, r * 1.2);
        const gr = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
        gr.addColorStop(0, "#ffffff");
        gr.addColorStop(0.25, c);
        gr.addColorStop(1, "rgba(0,0,0,.85)");
        ctx.beginPath();
        if (/unique/i.test(jw.rarity ?? "")) ctx.arc(x, y, r, 0, Math.PI * 2);
        else {
          ctx.moveTo(x, y - r);
          ctx.lineTo(x + r * 0.85, y);
          ctx.lineTo(x, y + r);
          ctx.lineTo(x - r * 0.85, y);
          ctx.closePath();
        }
        ctx.fillStyle = gr;
        ctx.fill();
        ctx.restore();
      }
      // set de arma: anel vermelho (I) / verde (II); III roxo; em mais de um set, uma fatia de cada
      const wsets = on ? weaponSets[n.id] : null;
      if (wsets?.length) {
        const r = Math.max(3.5, fr * 1.12);
        const lw = Math.max(1.6, Math.min(4, fr * 0.11));
        const step = (Math.PI * 2) / wsets.length;
        const arcs = wsets.map((k, i) => [k, wsets.length > 1 ? Math.PI / 2 + i * step : 0, wsets.length > 1 ? Math.PI / 2 + (i + 1) * step : Math.PI * 2]);
        ctx.save();
        for (const [set, a0, a1] of arcs) {
          ctx.beginPath();
          ctx.arc(x, y, r, a0, a1);
          ctx.strokeStyle = WS_COLOR[set];
          ctx.lineWidth = lw;
          ctx.shadowColor = WS_COLOR[set];
          ctx.shadowBlur = 8;
          ctx.stroke();
        }
        ctx.restore();
      }
      if (st === "miss" || st === "extra") {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(4, fr * 1.04), 0, Math.PI * 2);
        ctx.strokeStyle = st === "miss" ? COLORS.ringMiss : COLORS.ringMine;
        ctx.lineWidth = Math.max(1.5, Math.min(3.5, fr * 0.07));
        ctx.stroke();
      }
      if (matches.has(n.id)) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(7, fr * 1.35), 0, Math.PI * 2);
        ctx.strokeStyle = COLORS.ringHit;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    const ring = (n, color, k = 1.25) => {
      const [x, y] = toScreen(n.x, n.y);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(9, n.sz.frame * view.s * k), 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;
    };
    if (flash) ring(flash, "#fff3d6", 1.6);
    if (hover) ring(hover, "#f0d9a0");
  }

  const nearest = (sx, sy) => {
    const [tx, ty] = toTree(sx, sy);
    let best = null;
    let bd = Infinity;
    for (const n of nodes) {
      const r = Math.max(n.sz.frame, 8 / view.s);
      const d = (n.x - tx) ** 2 + (n.y - ty) ** 2;
      if (d < r * r && d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  };

  const STATE_TXT = {
    both: mine ? '<div class="tt-ok">Você e a build têm</div>' : '<div class="tt-ok">Alocada na build</div>',
    miss: '<div class="tt-miss">Falta você pegar</div>',
    extra: '<div class="tt-mine">Só você tem (a build não usa)</div>',
    off: "",
  };

  const showTip = (n, ev) => {
    if (!n) return tooltip.classList.add("hidden");
    const kind = n.asc ? `Ascendência · ${esc(n.asc)}` : n.k === "k" ? "Keystone" : n.k === "n" ? "Notável" : n.k === "j" ? "Encaixe de joia" : n.k === "a" ? "Atributo" : "Passiva";
    const jw = n.k === "j" ? jewels[String(n.id)] : null;
    const jewelHtml = n.k !== "j" || state(n.id) === "off" ? "" : jw ? `<div class="tt-jewel" style="--jc:${jewelColor(jw)}"><div class="tt-kind">Joia encaixada</div><b class="${/unique/i.test(jw.rarity ?? "") ? "uniq" : ""}">${esc(jw.name)}</b>${jw.base && jw.base !== jw.name ? `<div class="s muted">${esc(jw.base)}</div>` : ""}${jw.mods.map((m) => `<div class="s">${esc(m)}</div>`).join("")}${jw.trade ? '<div class="s muted"><small>Clique no encaixe para buscar no trade.</small></div>' : ""}</div>` : jewelNote ? `<div class="tt-jewel none">${esc(jewelNote)}${guideLink ? "<br><small>Veja as joias no guia original.</small>" : ""}</div>` : "";
    tooltip.innerHTML = `<div class="tt-kind">${kind}</div><b>${esc(n.n || "Passiva")}</b>${n.s.map((s) => `<div class="s">${esc(s).replace(/\n/g, "<br>")}</div>`).join("")}${n.f ? `<div class="tt-flavour">${esc(n.f)}</div>` : ""}${jewelHtml}${weaponSets[n.id]?.length && state(n.id) !== "off" ? `<div class="tt-ws">${weaponSets[n.id].map((k) => `<span class="ws-dot ws${k}"></span>Set de arma ${["", "I", "II", "III"][k]}`).join(" · ")}<br><small>Só vale com ${weaponSets[n.id].length > 1 ? "um desses sets" : "esse set"} de armas na mão.</small></div>` : ""}${STATE_TXT[state(n.id)]}`;
    const tw = tooltip.offsetWidth || 300;
    const left = ev.clientX + 16 + tw > window.innerWidth ? ev.clientX - tw - 16 : ev.clientX + 16;
    tooltip.style.left = left + "px";
    tooltip.style.top = ev.clientY + 16 + "px";
    tooltip.classList.remove("hidden");
  };

  const gapTxt = gapNodes.size ? ` · <span title="O guia marca passivas sem as que ligam elas ao resto; o Codex completou pelo caminho mais curto.">+${gapNodes.size} que o guia esqueceu de marcar (já incluídos)</span>` : "";
  const updateLegend = () => {
    const t = [...target].filter((id) => byId.has(id) && !startIds.has(id)).length;
    if (mode === "compare") {
      const miss = [...target].filter((id) => byId.has(id) && !startIds.has(id) && !mine.has(id)).length;
      const extra = [...mine].filter((id) => byId.has(id) && !startIds.has(id) && !target.has(id)).length;
      legend.innerHTML = `<span class="lg both"></span>em comum <span class="lg miss"></span>falta pegar <b>${miss}</b> <span class="lg extra"></span>só você <b>${extra}</b>${gapTxt}`;
    } else legend.innerHTML = `${t} pontos${gapTxt} · roda = zoom · arrastar = mover${query ? ` · <b>${matches.size}</b> resultado(s)` : ""}`;
  };

  let drag = null;
  canvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const r = canvas.getBoundingClientRect();
    const sx = ev.clientX - r.left;
    const sy = ev.clientY - r.top;
    const [tx, ty] = toTree(sx, sy);
    const k = ev.deltaY > 0 ? 1 / 1.2 : 1.2;
    const minS = Math.min(W / (fullBox.x1 - fullBox.x0), H / (fullBox.y1 - fullBox.y0)) * 0.8;
    view.s = Math.min(1.2, Math.max(minS, view.s * k));
    view.cx = tx - (sx - W / 2) / view.s;
    view.cy = ty - (sy - H / 2) / view.s;
    draw();
  }, { passive: false });
  canvas.addEventListener("pointerdown", (ev) => {
    drag = { x: ev.clientX, y: ev.clientY, cx: view.cx, cy: view.cy, moved: false };
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener("pointermove", (ev) => {
    const r = canvas.getBoundingClientRect();
    if (drag) {
      const dx = ev.clientX - drag.x;
      const dy = ev.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      view.cx = drag.cx - dx / view.s;
      view.cy = drag.cy - dy / view.s;
      tooltip.classList.add("hidden");
      hover = null;
      return draw();
    }
    const n = nearest(ev.clientX - r.left, ev.clientY - r.top);
    if (n !== hover) {
      hover = n;
      draw();
    }
    canvas.style.cursor = n ? "pointer" : "grab";
    showTip(n, ev);
  });
  canvas.addEventListener("pointerup", (ev) => {
    const moved = drag?.moved;
    drag = null;
    if (moved) return;
    // clique (sem arrastar) numa joia com link de trade: abre a busca
    const r = canvas.getBoundingClientRect();
    const n = nearest(ev.clientX - r.left, ev.clientY - r.top);
    const jw = n && n.k === "j" ? jewels[String(n.id)] : null;
    if (jw?.trade) window.open(jw.trade, "_blank", "noopener");
  });
  canvas.addEventListener("pointerleave", () => {
    drag = null;
    hover = null;
    tooltip.classList.add("hidden");
    draw();
  });
  canvas.addEventListener("dblclick", (ev) => {
    const r = canvas.getBoundingClientRect();
    const n = nearest(ev.clientX - r.left, ev.clientY - r.top);
    if (n) focus(n.id);
  });

  host.querySelectorAll("[data-fit]").forEach((btn) => (btn.onclick = () => fit({ build: buildBox, asc: ascBox, full: fullBox }[btn.dataset.fit])));
  const toggle = host.querySelector('[data-mode="toggle"]');
  if (toggle) toggle.onclick = () => {
    mode = mode === "compare" ? "build" : "compare";
    toggle.textContent = mode === "compare" ? "Só a build" : "Comparar comigo";
    updateLegend();
    draw();
  };
  const search = host.querySelector(".tree-search");
  search.addEventListener("input", () => {
    query = search.value.trim().toLowerCase();
    matches = new Set(query.length < 2 ? [] : nodes.filter((n) => n.own && (n.n.toLowerCase().includes(query) || n.s.some((s) => s.toLowerCase().includes(query)))).map((n) => n.id));
    updateLegend();
    draw();
  });

  function focus(id) {
    const n = byId.get(String(id));
    if (!n) return;
    const from = { ...view };
    const to = { cx: n.x, cy: n.y, s: Math.max(view.s, 0.32) };
    const t0 = performance.now();
    flash = n;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 420);
      const e = 1 - (1 - k) ** 3;
      view = { cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e, s: from.s + (to.s - from.s) * e };
      paint();
      if (k < 1) requestAnimationFrame(step);
      else setTimeout(() => {
        flash = null;
        draw();
      }, 1400);
    };
    requestAnimationFrame(step);
  }

  const ro = new ResizeObserver(() => {
    const first = !W;
    resize();
    if (first) fit(buildBox);
    else draw();
  });
  ro.observe(host);
  updateLegend();

  Promise.all([getImg(tree.sheets?.skills?.url ?? ""), getImg(tree.sheets?.frame?.url ?? ""), ...Object.values(art?.sprites ?? {}).map((sp) => getImg(sp.url).then((im) => [sp.url, im]))]).then(([sk, fr, ...bg]) => {
    sheets = { skills: sk, frame: fr };
    bgImgs = Object.fromEntries(bg.filter(([, im]) => im));
    draw();
  });

  return { focus, destroy: () => ro.disconnect() };
}
