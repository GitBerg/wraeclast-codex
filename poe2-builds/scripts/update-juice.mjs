// Gera data/juice/game.json (árvore do Atlas, mods de tablet e de waystone) a partir do export do client.
// Uso: node scripts/update-juice.mjs <pasta poe2-pesquisa> [versão]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = process.argv[2];
if (!SRC) throw new Error("Diga onde está a pasta poe2-pesquisa.");
const read = (f) => JSON.parse(readFileSync(join(SRC, "dados", "repoe", f), "utf8"));
const clean = (t) => String(t ?? "").replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1");
const atlas = read("passive_skill_trees/Atlas.json");
const R = atlas.orbit_radii;
const N = atlas.skills_per_orbit;
const nodes = {};
const edges = new Set();
for (const g of atlas.groups) for (const p of g.passives) {
  const s = atlas.passives[p.hash];
  if (!s || /\[DNT|UNUSED/i.test(s.name)) continue;
  const a = (2 * Math.PI * p.position_clockwise) / (N[p.radius] || 1);
  nodes[p.hash] = {
    n: s.name, t: s.atlas_subtree?.id ?? "Core", k: s.is_keystone ? "K" : s.is_notable ? "N" : s.is_atlas_root ? "R" : "S",
    x: Math.round(g.x + Math.sin(a) * R[p.radius]), y: Math.round(g.y - Math.cos(a) * R[p.radius]),
    s: (s.stat_text ?? []).flatMap((t) => clean(t).split("\n")).filter(Boolean),
    i: (s.icon ?? "").replace(/\.dds$/, ""),
  };
  for (const c of p.connections) edges.add([p.hash, c].sort((x, y) => x - y).join("-"));
}
const mods = read("mods.json");
const on = (m, tag) => {
  for (const w of m.spawn_weights) if (w.tag === tag || w.tag === "default") return w.weight > 0;
  return false;
};
const TABLET = { Abyss: "tower_augment_abyss", Breach: "tower_augment_breach", Delirium: "tower_augment_delirium", Expedition: "tower_augment_expedition", Ritual: "tower_augment_ritual", Incursion: "tower_augment_incursion", Boss: "tower_augment_map_boss" };
const tablets = [];
const waystone = [];
const reward = (l) => {
  let m;
  if ((m = /(\d+)% more Waystones found/.exec(l))) return ["way", +m[1]];
  if ((m = /(\d+)% more Rarity of Items/.exec(l))) return ["rarity", +m[1]];
  if ((m = /(\d+)% more Pack size/i.exec(l))) return ["pack", +m[1]];
  if ((m = /(\d+)% more Magic and Rare Monsters/.exec(l))) return ["rares", +m[1]];
  if ((m = /Rare Monsters have (\d+)% more chance of Monster Modifiers/.exec(l))) return ["mods", +m[1]];
  if ((m = /Monsters have (\d+)% more Effectiveness/.exec(l))) return ["eff", +m[1]];
  if ((m = /(\d+)% more (?:Quantity of )?Items? (?:Quantity )?found/i.exec(l))) return ["quant", +m[1]];
  return null;
};
for (const [id, m] of Object.entries(mods)) {
  if (!["prefix", "suffix"].includes(m.generation_type) || !m.text) continue;
  const text = clean(m.text);
  if (/^Tower/.test(id) && !/DNT/.test(text)) {
    const own = Object.entries(TABLET).filter(([, tag]) => m.spawn_weights.some((w) => w.tag === tag && w.weight > 0)).map(([k]) => k);
    const any = m.spawn_weights.some((w) => w.tag === "default" && w.weight > 0);
    if (own.length || any) tablets.push({ id, g: m.generation_type[0], for: own.length ? own : ["Todas"], t: text });
  } else if ((m.domain === "area" || m.domain === "desecrated") && m.spawn_weights.some((w) => /map/.test(w.tag) && w.weight > 0)) {
    if (m.domain === "area" && !on(m, "map_key_highest")) continue;
    const lines = text.split("\n");
    waystone.push({ id, g: m.generation_type[0], des: m.domain === "desecrated", l: m.required_level, bad: lines.filter((l) => !reward(l)), good: Object.fromEntries(lines.map(reward).filter(Boolean)) });
  }
}
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "juice");
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "game.json"), JSON.stringify({ version: process.argv[3] ?? "", nodes, edges: [...edges].map((e) => e.split("-").map(Number)), tablets, waystone }));
console.log(Object.keys(nodes).length, "nós,", edges.size, "ligações,", tablets.length, "mods de tablet,", waystone.length, "mods de waystone");
