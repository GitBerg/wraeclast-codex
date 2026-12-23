import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./paths.mjs";
import { ENGINE_DIR } from "./engine.mjs";
// Únicos do Path of Building 2: um texto traz todas as versões do item (0.1, 0.4, 1.0...). Aqui fica só a de hoje.
const FLAG = /\{(\w+):([^}]*)\}/g;
const flagsOf = (l) => Object.fromEntries([...l.matchAll(FLAG)].map((m) => [m[1], m[2]]));
const ids = (s) => (s ? s.split(",").map(Number) : null);
const clean = (l) => l.replace(/\{\w+:[^}]*\}/g, "").replace(/[{}]/g, "").replace(/\b(unique|normal)(?=[A-Z])/g, "").trim();
const HEAD = /^(Source|League|Limited to|Radius|LevelReq|Requires|Sockets|Item Class|Upgrade|Has no Sockets|Energy Shield|Armour|Evasion|Quality)\b.*:/;
const isOld = (n) => /^Pre\b|\(Pre\b/.test(n);

export function currentUnique(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const list = (k) => lines.filter((l) => l.startsWith(`${k}: `)).map((l) => l.slice(k.length + 2).trim());
  const versions = list("Version"), variants = list("Variant");
  const at = Number(list("Selected Version")[0]) || (versions.indexOf("Current") + 1) || versions.length;
  // formato antigo: “Variant: Pre 0.4.0 / Current” também é versão, não escolha
  const cur = variants.indexOf("Current") + 1;
  const plain = variants.length && variants.every((v) => isOld(v) || v === "Current" || /^[\d.]+$/.test(v));
  const picks = variants.map((name, i) => ({ name, i: i + 1 })).filter((v) => !plain && !isOld(v.name) && v.name !== "Current");
  const alts = lines.filter((l) => /^Has Alt Variant/.test(l)).length;
  const keep = [];
  let implicits = Number(list("Implicits")[0]) || 0, seen = 0, body = 0, cutImplicits = 0;
  let started = false;
  const head = [];
  for (const l of lines.slice(1)) {
    if (/^Implicits: /.test(l)) { started = true; continue; }
    if (/^(Version|Variant|Selected [\w ]+|Has Alt Variant(?: \w+)?|Allow Duplicate Variants|Base Type Id|Crafted|Prefix|Suffix): /.test(l)) continue;
    const f = flagsOf(l);
    const v = ids(f.version), va = ids(f.variant);
    const implicit = started && seen < implicits;
    if (started) seen++;
    const live = (!v || !versions.length || v.includes(at)) && (!va || (cur && va.includes(cur)) || (plain && !cur ? va.includes(variants.length) : va.some((x) => picks.some((p) => p.i === x))));
    if (!live) { if (implicit) cutImplicits++; continue; }
    const choice = va && !(cur && va.includes(cur)) ? picks.filter((p) => va.includes(p.i)).map((p) => picks.indexOf(p) + 1) : null;
    const t = clean(l);
    if (!t) continue;
    if (!body && !HEAD.test(t) && !choice) { head.unshift(t); body = 1; continue; } // a base
    const out = `${choice?.length ? `{variant:${choice.join(",")}}${f.group ? `{group:${f.group}}` : ""}` : ""}${t}`;
    (started ? keep : head).push(out);
  }
  // sem linha “Implicits” os mods vêm logo depois do cabeçalho
  const mods = started ? keep : head.splice(1).filter((l) => (HEAD.test(l) ? (keep.push(l), false) : true));
  const top = started ? head.slice(1) : keep;
  const n = picks.length ? (alts ? alts + (cur ? 0 : 1) : 1) : 0;
  return [lines[0], head[0] ?? "", ...top, ...picks.map((p) => `Variant: ${p.name}`), ...(n ? [`Random: ${n}`] : []), `Implicits: ${implicits - cutImplicits}`, ...mods].join("\n");
}

const key = (t) => String(t ?? "").toLowerCase().replace(/[^a-z]/g, "");
// Separa o que o item sempre tem do que é sorteado. `wanted` é o que o guia pede (“Morior Invictus (global defences)”).
export function readUnique(flat, wanted = null) {
  const lines = flat.split("\n");
  const names = lines.filter((l) => l.startsWith("Variant: ")).map((l) => l.slice(9));
  const n = Number(/^Random: (\d+)$/m.exec(flat)?.[1]) || 0;
  let implicits = Number(/^Implicits: (\d+)$/m.exec(flat)?.[1]) || 0;
  const total = implicits;
  const i = lines.findIndex((l) => l.startsWith("Implicits: "));
  const fixed = [], pools = new Map();
  lines.slice(i + 1).forEach((l, k) => {
    const f = flagsOf(l);
    if (!f.variant) return void fixed.push(l);
    if (k < total) implicits--;
    for (const g of f.group ? f.group.split(",") : ["0"]) {
      const pool = pools.get(g) ?? pools.set(g, new Map()).get(g);
      for (const v of ids(f.variant)) pool.set(v, [...(pool.get(v) ?? []), clean(l)]);
    }
  });
  const rolls = [];
  for (const [g, pool] of pools) {
    const from = [...pool].map(([v, t]) => ({ name: names[v - 1] ?? "", text: t.join(" / ") }));
    const take = g === "0" ? n : 1;
    const hit = wanted ? from.find((v) => key(v.name).includes(key(wanted)) || key(wanted).includes(key(v.name))) : null;
    if (hit) { fixed.push(...hit.text.split(" / ")); hit.want = true; }
    if (take - (hit ? 1 : 0) > 0) rolls.push({ n: take - (hit ? 1 : 0), from: from.filter((v) => !v.want) });
  }
  const top = lines.slice(0, i).filter((l) => !/^(Variant|Random): /.test(l));
  return { text: [...top, `Implicits: ${implicits}`, ...fixed].join("\n"), shown: { implicits: fixed.slice(0, implicits), explicits: fixed.slice(implicits) }, rolls };
}

let cache = null;
// Quando o motor é atualizado, os únicos vêm dele; sem motor, da cópia que acompanha o app.
export function uniques() {
  const ver = join(ENGINE_DIR, "pob2", ".version");
  const tag = existsSync(ver) ? readFileSync(ver, "utf8").trim() : "";
  if (cache?.tag === tag) return cache.all;
  const f = join(ROOT, "data", "game", "uniques.json");
  const all = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {};
  const dir = join(ENGINE_DIR, "pob2", "src", "Data", "Uniques");
  // antes da 0.27 os textos do PoB ainda eram os de antes da 1.0
  const [a, b] = tag.replace(/^v/, "").split(".").map(Number);
  if (existsSync(dir) && (a > 0 || b >= 27)) for (const file of readdirSync(dir).filter((x) => x.endsWith(".lua"))) for (const m of readFileSync(join(dir, file), "utf8").matchAll(/\[\[\r?\n([\s\S]*?)\]\]/g)) {
    const text = m[1].trim();
    const name = text.split(/\r?\n/)[0]?.trim();
    try { if (name) all[name] = currentUnique(text); } catch {}
  }
  cache = { tag, all };
  return all;
}
