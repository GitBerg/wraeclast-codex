import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./gamedata.mjs";

const FILE = join(ROOT, "data", "game", "gem-data.json");
let data = null;
let lower = null;

const load = () => {
  if (data) return data;
  data = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : { gems: {}, skills: {}, byName: {} };
  lower = new Map(Object.keys(data.gems).map((n) => [n.toLowerCase(), n]));
  return data;
};

// "RemnantsOfKalguur" (nome tirado do id) == "Remnants of Kalguur": compara só letras e números.
const compact = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
let byCompact = null;
const compactMap = () => {
  if (byCompact) return byCompact;
  const d = load();
  byCompact = new Map();
  for (const n of Object.keys(d.gems)) if (!byCompact.has(compact(n))) byCompact.set(compact(n), n);
  return byCompact;
};

const findGem = (name) => {
  const d = load();
  const n = String(name ?? "").trim();
  const key = lower.get(n.toLowerCase()) ?? lower.get(n.replace(/ Support$/i, "").toLowerCase()) ?? compactMap().get(compact(n.replace(/ Support$/i, "")));
  return key ? { key, g: d.gems[key] } : null;
};

const num = (v) => (Math.round(v * 100) / 100).toString();

const levelOf = (sk, level) => {
  const keys = Object.keys(sk.lv ?? {}).map(Number).sort((a, b) => a - b);
  if (!keys.length) return { t: [] };
  const lv = keys.includes(level) ? level : keys.filter((k) => k <= level).at(-1) ?? keys[0];
  return sk.lv[String(lv)] ?? { t: [] };
};

export function gemCard(name, level = 1, quality = 0) {
  const d = load();
  const hit = findGem(name);
  const g = hit?.g ?? null;
  const sids = g?.sk ?? (d.byName[name] ? [d.byName[name]] : []);
  const main = sids[0] ? d.skills[sids[0]] : null;
  const lv = main ? levelOf(main, Math.max(1, Math.min(40, Number(level) || 1))) : { t: [] };
  const qBase = quality > 0 ? quality : 20;
  return {
    name: hit?.key ?? name,
    found: !!(g || main),
    color: g?.c ?? null,
    kind: g?.k ?? (main ? "active" : null),
    icon: g?.i ?? null,
    art: g?.ga ?? null,
    tags: g?.tg ?? [],
    lineage: !!g?.lin,
    req: g?.rq ?? null,
    desc: g?.k === "support" ? g?.st ?? "" : main?.d ?? "",
    types: main?.ty ?? [],
    cast: main?.ct ?? null,
    crit: main?.cr ?? null,
    reservation: main?.res ?? null,
    cost: lv.c ?? null,
    lines: lv.t ?? [],
    quality: (main?.q ?? []).map((q) => ({ text: q.s.replace(/\{[^}]+\}/, num((q.v / 1000) * qBase)), at: qBase, real: quality > 0 })),
    rec: g?.rec ?? [],
    extra: sids.slice(1).map((s) => d.skills[s]?.n).filter(Boolean),
  };
}

export function buildGemCards(build) {
  const out = {};
  const recNames = new Set();
  for (const ss of build.skillSets ?? []) {
    for (const grp of ss.groups ?? []) {
      for (const gem of grp.gems ?? []) {
        const key = `${gem.name}|${gem.level}|${gem.quality}`;
        if (!out[key]) out[key] = gemCard(gem.name, gem.level, gem.quality);
        if (!gem.support) for (const r of out[key].rec.slice(0, 10)) recNames.add(r);
      }
    }
  }
  for (const r of recNames) {
    const key = `${r}|20|0`;
    if (!out[key]) out[key] = gemCard(r, 20, 0);
  }
  return out;
}

let byId = null;
const normId = (id) => String(id ?? "").replace(/\/Gems?\//i, "/Gem/").toLowerCase();

// Parte final do id sem prefixos que o jogo troca entre versões (ex.: SkillGemRemnantsOfKalguur -> SkillGemAscendancyRemnantsOfKalguur).
const idTail = (id) => compact(String(id ?? "").split("/").pop().replace(/^(SkillGem|SupportGem)/i, "").replace(/^Ascendancy/i, "").replace(/Player$/i, ""));
let byTail = null;

export function gemNameById(id) {
  const d = load();
  if (!byId) {
    byId = new Map();
    byTail = new Map();
    for (const [name, g] of Object.entries(d.gems)) {
      if (!g.id) continue;
      byId.set(normId(g.id), name);
      if (!byTail.has(idTail(g.id))) byTail.set(idTail(g.id), name);
    }
  }
  return byId.get(normId(id)) ?? byTail.get(idTail(id)) ?? compactMap().get(idTail(id)) ?? null;
}

export function gemIdByName(name) {
  const hit = findGem(name);
  return hit?.g?.id ?? null;
}

export function gemKind(name) {
  return findGem(name)?.g?.k ?? null;
}
