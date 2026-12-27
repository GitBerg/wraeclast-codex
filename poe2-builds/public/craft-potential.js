// Um item mágico com 1 ou 2 mods vale a pena continuar? Sem DOM: roda na tela e nos testes.
import * as E from "./vendor/crafted-exile/engine.js";
import { CLASS_GROUPS, RECIPES } from "./craft-text.js";

// o que costuma decidir o preço de uma peça, do mais disputado pro menos
export const PRIZED = [/Movement Speed$/, /to Spirit$|increased Spirit$/, /to Level of all/, /^\+# to maximum Life$/, /(Attack|Cast) Speed$/, /increased Physical Damage$|increased Spell Damage$/, /as Extra .* Damage$/, /Critical (Hit Chance|Damage Bonus)/, /to (Fire|Cold|Lightning|Chaos) Resistance$|all Elemental Resistances/, /maximum Energy Shield$|increased (Armour|Evasion|Energy Shield)/, /Rarity of Items/];
export const CRAFTABLE = new Set(CLASS_GROUPS.flatMap(([, l]) => l));
export const plain = (t) => String(t).replace(/\d+(?:\.\d+)?/g, "#").replace(/#-#/g, "#").toLowerCase();

/** Famílias de mod da base, com os tiers que o nível do item libera (T1 = melhor). */
export function ladders(gd, base, ilvl) {
  const key = gd.bases[base].p, map = new Map();
  for (const [i] of gd.page(base).pool) {
    const m = gd.mods[i];
    if (m.g !== "prefix" && m.g !== "suffix") continue;
    const k = gd.typeKey(i);
    if (!map.has(k)) map.set(k, { key: k, norm: gd.norm(i), family: m.f[0], side: m.g, tiers: [] });
    map.get(k).tiers.push({ i, tier: gd.tier(key, i)?.tier ?? 1, ok: m.l <= ilvl });
  }
  for (const f of map.values()) {
    f.n = f.tiers.length;
    f.best = Math.min(...f.tiers.filter((t) => t.ok).map((t) => t.tier));
  }
  return map;
}
export const third = (n) => Math.max(1, Math.ceil(n / 3));

export function potential(gd, text, { wants = [] } = {}) {
  let p;
  try { p = E.parseItemText(gd, text); } catch { return null; }
  const it = p.item;
  if (it.rarity !== "magic" || it.corrupted || it.mirrored || it.sanctified || !it.mods.length || it.mods.length > 2) return null;
  if (!CRAFTABLE.has(gd.bases[it.base].c) || p.warnings.some((w) => /Unrecognised modifier/.test(w))) return null;
  const all = ladders(gd, it.base, it.ilvl);
  const asked = new Set(wants.map(plain));
  const good = [];
  for (const r of it.mods) {
    const f = r.m >= 0 && all.get(gd.typeKey(r.m));
    if (!f) continue;
    const tier = gd.tier(gd.bases[it.base].p, r.m)?.tier ?? 99;
    const build = asked.has(plain(f.norm));
    // da build: terço de cima dos tiers. Fora dela só conta mod disputado, e nos dois melhores
    if (build ? tier <= third(f.n) : tier <= Math.min(2, third(f.n)) && PRIZED.some((x) => x.test(f.norm))) good.push({ key: f.key, norm: f.norm, family: f.family, side: f.side, tier, build, minTier: Math.max(tier, Math.min(third(f.n), f.n)), text: E.modLines(gd, r).join(" / ") });
  }
  if (!good.length) return null;
  // o que buscar junto: o que a build pede; depois o de receitas da mesma classe; depois o que todo mundo procura
  // família que já está no item, mesmo fraca, não entra de novo
  const out = [], used = new Set(it.mods.flatMap((r) => (r.m >= 0 ? gd.mods[r.m].f : [])));
  const add = (f, from) => {
    if (!f || used.has(f.family) || !Number.isFinite(f.best) || out.length >= 5) return;
    used.add(f.family);
    out.push({ key: f.key, norm: f.norm, family: f.family, side: f.side, minTier: Math.max(f.best, Math.ceil(f.n / 2)), build: from === "build", on: false });
  };
  const list = [...all.values()];
  for (const w of asked) add(list.find((f) => plain(f.norm) === w), "build");
  const cls = gd.bases[it.base].c;
  for (const r of RECIPES.filter((x) => gd.bases[gd.findBase(x.base)]?.c === cls)) for (const [n] of r.mods) add(list.find((f) => f.norm === n));
  for (const re of PRIZED) add(list.find((f) => re.test(f.norm)));
  // já vem marcado o bastante pra dar 3 mods, no máximo 3 de cada lado
  const [mp, ms] = E.maxAffixes(gd, { ...it, rarity: "rare" });
  const room = { prefix: mp, suffix: ms };
  for (const g of good) room[g.side]--;
  let need = 3 - good.length;
  for (const x of out) if (need > 0 && room[x.side] > 0) { x.on = true; room[x.side]--; need--; }
  return { item: it, base: gd.bases[it.base].n, good, extra: out, room: [mp, ms] };
}
export const condsOf = (p) => [...p.good, ...p.extra.filter((x) => x.on)].map(({ family, norm, side, minTier }) => ({ family, norm, side, minTier }));
export const fits = (p, x) => [...p.good, ...p.extra.filter((y) => y.on)].filter((y) => y.side === x.side).length < p.room[x.side === "prefix" ? 0 : 1];
