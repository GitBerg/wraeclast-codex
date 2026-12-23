import { seeded, hashString } from "./math.js";

export function prepareTree(raw) {
  const nodes = new Map();
  for (const [key, n] of Object.entries(raw.nodes || {})) {
    if (n.asc || n.k === "o") continue;
    if (typeof n.x !== "number" || typeof n.y !== "number") continue;
    nodes.set(Number(key), { id: Number(key), x: n.x, y: n.y, k: n.k, name: n.n, stats: n.s || [], cls: n.cls || null, icon: n.i ?? null });
  }
  const tree = finalize(nodes, raw.nodes, false);
  tree.icons = raw.icons || null;
  tree.sheet = raw.sheets?.skills ? { url: "art/tree/skills.webp", w: raw.sheets.skills.w, h: raw.sheets.skills.h } : null;
  return tree;
}

function finalize(nodes, rawNodes, fallback) {
  const adj = new Map();
  for (const id of nodes.keys()) adj.set(id, []);
  const edges = [];
  const seen = new Set();
  const link = (a, b) => {
    if (a === b || !nodes.has(a) || !nodes.has(b)) return;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (seen.has(key)) return;
    seen.add(key);
    adj.get(a).push(b);
    adj.get(b).push(a);
    edges.push([a, b]);
  };
  if (rawNodes) {
    for (const [key, n] of Object.entries(rawNodes)) {
      const a = Number(key);
      if (!nodes.has(a)) continue;
      for (const e of n.e || []) link(a, Number(Array.isArray(e) ? e[0] : e));
    }
  }
  const byName = new Map();
  let maxAbs = 1;
  for (const n of nodes.values()) {
    if (n.name) {
      if (!byName.has(n.name)) byName.set(n.name, []);
      byName.get(n.name).push(n.id);
    }
    maxAbs = Math.max(maxAbs, Math.abs(n.x), Math.abs(n.y));
  }
  return { nodes, adj, edges, byName, maxAbs, list: [...nodes.values()], fallback, link };
}

export function classStart(tree, className) {
  for (const n of tree.nodes.values()) {
    if (Array.isArray(n.cls) && n.cls.some((c) => c.toLowerCase() === String(className).toLowerCase())) return n.id;
  }
  return null;
}

export function growPath(tree, seed, targets) {
  const inSet = new Set(seed);
  const order = [];
  const edges = [];
  const found = [];
  const missing = [];
  const pending = new Set();
  for (const name of targets) {
    const ids = tree.byName.get(name);
    if (!ids) missing.push(name);
    else if (ids.some((id) => inSet.has(id))) found.push(name);
    else pending.add(name);
  }
  const targetOf = new Map();
  for (const name of pending) for (const id of tree.byName.get(name)) targetOf.set(id, name);

  while (pending.size) {
    const prev = new Map();
    const queue = [...inSet];
    for (const id of queue) prev.set(id, null);
    let hit = null;
    for (let qi = 0; qi < queue.length && hit == null; qi++) {
      const cur = queue[qi];
      for (const nb of tree.adj.get(cur) || []) {
        if (prev.has(nb)) continue;
        prev.set(nb, cur);
        const name = targetOf.get(nb);
        if (name && pending.has(name)) {
          hit = nb;
          break;
        }
        queue.push(nb);
      }
    }
    if (hit == null) {
      for (const name of pending) missing.push(name);
      break;
    }
    const chain = [];
    for (let cur = hit; cur != null && !inSet.has(cur); cur = prev.get(cur)) chain.push(cur);
    chain.reverse();
    for (const id of chain) {
      edges.push([prev.get(id), id]);
      order.push(id);
      inSet.add(id);
    }
    const name = targetOf.get(hit);
    pending.delete(name);
    found.push(name);
  }
  return { order, edges, found, missing, all: inSet };
}

export function prepareFallback(build) {
  const rand = seeded(hashString(build.id || "forja"));
  const nodes = new Map();
  let id = 1;
  const rings = [];
  const radiusStep = 1700;
  nodes.set(id, { id, x: 0, y: 0, k: "s", name: "Início", stats: [], cls: [build.class?.name || "Classe"] });
  rings.push([id]);
  id++;
  for (let r = 1; r <= 13; r++) {
    const count = 7 * r + 3;
    const ring = [];
    const offset = rand() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = offset + (i / count) * Math.PI * 2;
      const jitter = (rand() - 0.5) * radiusStep * 0.35;
      nodes.set(id, { id, x: Math.cos(a) * (r * radiusStep + jitter), y: Math.sin(a) * (r * radiusStep + jitter), k: rand() < 0.12 ? "n" : "s", name: null, stats: [], cls: null });
      ring.push(id);
      id++;
    }
    rings.push(ring);
  }
  const tree = finalize(nodes, null, true);
  for (let r = 1; r < rings.length; r++) {
    const ring = rings[r];
    ring.forEach((a, i) => {
      if (rand() < 0.86) tree.link(a, ring[(i + 1) % ring.length]);
      const inner = rings[r - 1];
      const na = nodes.get(a);
      let best = inner[0];
      let bestD = Infinity;
      for (const b of inner) {
        const nb = nodes.get(b);
        const d = (nb.x - na.x) ** 2 + (nb.y - na.y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
      if (rand() < 0.55 || r === 1) tree.link(a, best);
    });
  }
  const names = [...(build.tree?.core || []), ...(build.branches || []).flatMap((b) => b.nodes)];
  const candidates = tree.list.filter((n) => {
    const r = Math.hypot(n.x, n.y) / radiusStep;
    return r >= 2 && r <= 9;
  });
  for (const name of [...new Set(names)]) {
    const n = candidates.splice(Math.floor(rand() * candidates.length), 1)[0];
    if (!n) break;
    n.name = name;
    n.k = "n";
    tree.byName.set(name, [n.id]);
  }
  return tree;
}
