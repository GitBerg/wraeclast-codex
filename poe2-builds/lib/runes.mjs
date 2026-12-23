// Runas, soul cores e talismãs: efeito por tipo de item, lido da tabela do Path of Building 2 (Data/ModRunes.lua).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ENGINE_DIR } from "./engine.mjs";

let art = null;
const artOf = (name) => {
  art ??= JSON.parse(readFileSync(new URL("../data/game/rune-art.json", import.meta.url), "utf8"));
  return art[name] ?? null;
};

let table = null;
const slugOf = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function load() {
  if (table) return table;
  table = { byName: {}, bySlug: {} };
  const f = join(ENGINE_DIR, "pob2", "src", "Data", "ModRunes.lua");
  if (!existsSync(f)) return table;
  let name = null;
  let key = null;
  let entry = null;
  let bonded = false;
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    let m;
    if ((m = /^\t\["(.+)"\] = \{$/.exec(line))) {
      name = m[1];
      table.byName[name] = { name, kinds: {} };
      table.bySlug[slugOf(name)] = table.byName[name];
      continue;
    }
    if (!name) continue;
    if ((m = /^\t\t\["(.+)"\] = \{$/.exec(line))) {
      key = m[1];
      entry = { type: "", mods: [], bonded: [] };
      table.byName[name].kinds[key] = entry;
      bonded = false;
      continue;
    }
    if (!entry) continue;
    if (/^\t\t\t\tbonded = \{/.test(line)) bonded = true;
    else if (bonded && /^\t\t\t\t\},?$/.test(line)) bonded = false;
    else if ((m = /^\t\t\t\ttype = "(\w+)"/.exec(line))) entry.type = m[1];
    else if ((m = /^\t{4,5}"(.+)",?$/.exec(line))) (bonded ? entry.bonded : entry.mods).push(m[1].replace(/\\"/g, '"'));
  }
  return table;
}

const KIND_FOR = (slot, itemType = "") => {
  const t = itemType.toLowerCase();
  const s = slot.toLowerCase();
  const list = [];
  if (/helmet/.test(s)) list.push("helmet");
  if (/body/.test(s)) list.push("body armour");
  if (/gloves/.test(s)) list.push("gloves");
  if (/boots/.test(s)) list.push("boots");
  if (/shield|buckler|focus/.test(t)) list.push(t, "armour");
  if (/mainhand|offhand|weapon/.test(s)) {
    if (t) list.push(t);
    if (/wand|staff|sceptre/.test(t)) list.push("caster");
    list.push("weapon");
  }
  list.push("armour");
  return list;
};

// slug do Mobalytics ("greater-iron-rune") → { name, mods[], bonded[] } para o encaixe certo
export function runeInfo(slug, slot, itemType) {
  const r = load().bySlug[slug];
  if (!r) return { name: slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "), mods: [], bonded: [] };
  const kinds = KIND_FOR(slot, itemType);
  const e = kinds.map((k) => r.kinds[k]).find(Boolean) ?? Object.values(r.kinds)[0];
  return { name: r.name, art: artOf(r.name), type: e?.type ?? "", mods: e?.mods ?? [], bonded: e?.bonded ?? [] };
}

// O item vem do jogo só com o texto dos efeitos. Aqui achamos quais runas dão exatamente esse texto.
// Runa que não dá pra ter certeza fica de fora: o encaixe aparece cheio, sem desenho.
const nums = (t) => (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
const tmpl = (t) => t.replace(/\d+(?:\.\d+)?/g, "#").trim().toLowerCase();
export function identifyRunes(item, slot) {
  // O arquivo do PoB/poe.ninja traz o nome de cada runa: aí não há o que adivinhar.
  if (item?.runeNames?.length) {
    const ks = KIND_FOR(slot.replace(/ (Swap|Set 3)$/, ""), item.itemType ?? "");
    return item.runeNames.slice(0, 6).map((name) => {
      const r = load().byName[name];
      const e = r && (ks.map((k) => r.kinds[k]).find(Boolean) ?? Object.values(r.kinds)[0]);
      return { name, art: artOf(name), type: e?.type ?? "Rune", mods: e?.mods ?? [], bonded: e?.bonded ?? [] };
    });
  }
  if (!item?.sockets || !item.runes?.length) return null;
  const lines = item.runes.filter((t) => !/^Bonded:/i.test(t));
  const bonded = item.runes.filter((t) => /^Bonded:/i.test(t)).map((t) => t.replace(/^Bonded:\s*/i, ""));
  const kinds = KIND_FOR(slot.replace(/ (Swap|Set 3)$/, ""), item.itemType ?? "");
  const times = (mod, line) => {
    if (tmpl(mod) !== tmpl(line)) return 0;
    const a = nums(mod), b = nums(line);
    if (!a.length) return 1;
    const k = b[0] / a[0];
    return Number.isInteger(k) && k >= 1 && k <= item.sockets && a.every((x, i) => Math.abs(x * k - b[i]) < 0.01) ? k : 0;
  };
  const left = new Set(lines);
  const out = [];
  for (const line of lines) {
    if (!left.has(line)) continue;
    const cand = [];
    for (const r of Object.values(load().byName)) {
      const e = kinds.map((k) => r.kinds[k]).find(Boolean);
      if (!e?.mods.length) continue;
      const k = e.mods.map((m) => times(m, line)).find(Boolean);
      if (!k) continue;
      const used = e.mods.map((m) => [...left].find((l) => times(m, l) === k));
      if (used.some((u) => !u)) continue;
      const bond = e.bonded.filter((m) => bonded.some((l) => times(m, l) === k)).length;
      if (bonded.length && e.bonded.length && !bond) continue;
      cand.push({ r, e, k, used, score: used.length * 10 + bond * 3 - k });
    }
    cand.sort((a, b) => b.score - a.score);
    if (!cand.length || (cand[1] && cand[1].score === cand[0].score)) continue;
    const { r, e, k, used } = cand[0];
    used.forEach((u) => left.delete(u));
    for (let i = 0; i < k; i++) out.push({ name: r.name, art: artOf(r.name), type: e.type, mods: e.mods, bonded: e.bonded });
  }
  return out.length && out.length <= item.sockets ? out : null;
}

// runa pelo nome, com o efeito no encaixe pedido (runas tatuadas do Martial Artist)
export function runeByName(name, slot) {
  const r = load().byName[name];
  const e = r && (KIND_FOR(slot, "").map((k) => r.kinds[k]).find(Boolean) ?? Object.values(r.kinds)[0]);
  return { name, art: artOf(name), type: e?.type ?? "Rune", mods: e?.mods ?? [], bonded: e?.bonded ?? [] };
}
