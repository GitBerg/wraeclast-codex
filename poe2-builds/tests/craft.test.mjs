import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "../public/vendor/crafted-exile/engine.js";
import { search, outlook, analyseTarget } from "../public/craft-search.js";
import { RECIPES, CLASS_PT } from "../public/craft-text.js";

const raw = JSON.parse(readFileSync(new URL("../data/craft/game.json", import.meta.url)));
const snap = JSON.parse(readFileSync(new URL("../data/craft/prices-snapshot.json", import.meta.url)));
const gd = new E.GameData(raw);
const eng = new E.CraftEngine(gd);
const prices = { league: "", updated: "", source: "", ex: { ...Object.fromEntries(Object.entries(snap.items).map(([k, v]) => [k, v.ex])), "Fresh base": 1 } };
const rare = (name, ilvl, mods = []) => {
  const it = E.newItem(gd, gd.findBase(name), ilvl);
  it.rarity = "rare";
  for (const [norm, tier] of mods) {
    const p = gd.bases[it.base].p;
    const i = gd.page(it.base).pool.map(([k]) => k).find((k) => gd.norm(k) === norm && gd.tier(p, k).tier === tier);
    assert.ok(i !== undefined, `${norm} T${tier}`);
    it.mods.push(E.rollValues(gd, i));
  }
  return it;
};
const LIFE = "+# to maximum Life";
const res = (e) => `+#% to ${e} Resistance`;

test("chances somam 100% e batem com o sorteio de verdade", () => {
  const it = rare("Ruby Ring", 82, [[LIFE, 3]]);
  const rows = E.addChances(gd, it);
  assert.ok(Math.abs(rows.reduce((t, r) => t + r.chance, 0) - 1) < 1e-9);
  const fire = rows.filter((r) => gd.norm(r.mod) === res("Fire")).reduce((t, r) => t + r.chance, 0);
  const N = 40000;
  let hit = 0;
  for (let n = 0; n < N; n++) if (gd.norm(eng.run(it, { c: "exalt", n }, 5).item.mods.at(-1).m) === res("Fire") || eng.run(it, { c: "exalt", n }, 5).item.mods.some((m) => gd.norm(m.m) === res("Fire"))) hit++;
  assert.ok(Math.abs(hit / N - fire) < 4 * Math.sqrt((fire * (1 - fire)) / N), `${hit / N} x ${fire}`);
});

test("não repete família e respeita 3 prefixos + 3 sufixos", () => {
  let it = rare("Ruby Ring", 82);
  for (let n = 0; n < 6; n++) it = eng.run(it, { c: "exalt", n }, 9).item;
  assert.deepEqual(E.counts(gd, it), [3, 3]);
  const fams = it.mods.flatMap((m) => gd.mods[m.m].f);
  assert.equal(new Set(fams).size, fams.length);
  assert.ok(eng.check(it, "exalt"));
});

test("nível mínimo corta tiers, mas nunca some com um tipo de mod", () => {
  for (const base of ["Ruby Ring", "Quickslip Shoes", "Warbow"]) for (const ilvl of [40, 60, 82]) {
    const it = rare(base, ilvl);
    const kinds = (o) => new Set(E.addChances(gd, it, o).map((r) => gd.typeKey(r.mod)));
    assert.deepEqual([...kinds({ minLevel: 50 })].sort(), [...kinds({})].sort(), `${base} ${ilvl}`);
  }
  const ms = E.addChances(gd, rare("Quickslip Shoes", 82), { minLevel: 50 }).filter((r) => gd.norm(r.mod) === "#% increased Movement Speed").map((r) => gd.mods[r.mod].l);
  assert.deepEqual(ms.sort((a, b) => a - b), [65, 82]);
});

test("mods com número fixo no texto formam uma escada só", () => {
  const p = "Boots_dex_int";
  const t = gd.raw.pages[p].pool.map(([i]) => i).filter((i) => gd.norm(i) === "#% increased Movement Speed").map((i) => gd.tier(p, i).tier);
  assert.deepEqual(t.sort(), [1, 2, 3, 4, 5, 6]);
});

test("peso sem medida nunca vira chance minúscula", () => {
  for (const p of Object.values(raw.pages)) for (const [, w, q] of p.pool) assert.ok(q === 2 ? w === 0 : w > 1);
  const lvl = E.addChances(gd, rare("Runic Fork", 82)).filter((r) => gd.norm(r.mod) === "+# to Level of all Spell Skills");
  assert.ok(lvl.every((r) => gd.origin("Wands", r.mod) === 2 && r.chance > 0.001));
});

test("regras da 1.0: ossos, fratura e Forgemark", () => {
  const full = rare("Ruby Ring", 82, [[LIFE, 3], ["+# to maximum Mana", 5], ["+# to Evasion Rating", 5], [res("Fire"), 5], [res("Cold"), 5], [res("Lightning"), 5]]);
  assert.equal(eng.check(full, "preserved_collarbone"), null);
  const d = eng.run(full, { c: "preserved_collarbone", n: 1 }, 3).item;
  assert.equal(d.mods.length, 6);
  assert.equal(d.mods.filter((m) => m.un).length, 1);
  assert.ok(eng.check(d, "preserved_collarbone"), "só um mod desecrated por item");
  assert.ok(eng.check(full, "gnawed_collarbone"), "Gnawed para no 64");
  assert.ok(eng.check(full, "vermilion_gold"), "Forgemark comum para no 64");
  assert.equal(eng.check(full, "auric_gold"), null);
  const four = rare("Ruby Ring", 82, [[LIFE, 3], [res("Fire"), 5], [res("Cold"), 5], [res("Lightning"), 5]]);
  assert.equal(eng.check(four, "fracture"), null);
  four.mods[0].ds = 1;
  assert.ok(eng.check(four, "fracture"), "mod desecrated não conta pra fraturar");
  let f = eng.run(full, { c: "auric_gold", n: 1, p: 1 }, 1).item;
  f = eng.run(f, { c: "auric_gold", n: 2, p: 2 }, 1).item;
  f = eng.run(f, { c: "reforge", n: 3 }, 1).item;
  assert.equal(f.mods.filter((m) => m.fr).length, 2);
  assert.ok(eng.check(f, "auric_gold"), "item fraturado não aceita marca");
});

test("preço que falta não é grátis", () => {
  const p = { ...prices, ex: { "Fresh base": 1, "Orb of Transmutation": 0.2, "Orb of Alchemy": 1, "Exalted Orb": 1, "Regal Orb": 1, "Orb of Augmentation": 0.2 } };
  const { results } = search(eng, { base: gd.findBase("Ruby Ring"), ilvl: 64, target: { conds: [{ norm: LIFE, side: "prefix", family: "IncreasedLife", minTier: 5 }] }, prices: p, maxMs: 3000, finalRuns: 60 });
  assert.ok(results[0].missing.length === 0 && Number.isFinite(results[0].costPerSuccessEx));
});

test("custo do craft mais simples bate com a conta na mão", () => {
  // Alchemy, descarta se não vier vida T5+: custo = (alch + base) / chance
  const base = gd.findBase("Ruby Ring");
  const infos = analyseTarget(gd, base, 64, { conds: [{ norm: LIFE, side: "prefix", family: "IncreasedLife", minTier: 5 }] }).infos;
  const params = { start: "alch", tier: "", chaosTier: "", omens: false, omRem: false, ban: [], remove: "annul", magicGood: 1, rareEss: false, rebase: true, alchKeep: 1, scrap: 1, forge: 0, forgeAt: 0 };
  let ok = 0;
  const N = 6000;
  const it = E.newItem(gd, base, 64);
  for (let n = 0; n < N; n++) if (eng.run(it, { c: "alch", n }, 21).item.mods.some((m) => infos[0].mods.includes(m.m))) ok++;
  const hand = (prices.ex["Orb of Alchemy"] + 1) / (ok / N);
  const o = outlook(eng, it, infos, params, prices, { runs: 3000 });
  assert.ok(Math.abs(o.expected + 1 - hand) / hand < 0.08, `${o.expected + 1} x ${hand}`);
});

test("lê o item copiado do jogo", () => {
  const { item, warnings } = E.parseItemText(gd, `Item Class: Rings\nRarity: Rare\nDoom Loop\nRuby Ring\n--------\nItem Level: 82\n--------\n+25% to Fire Resistance (implicit)\n--------\n+95 to maximum Life\n+38% to Cold Resistance\n+12% to Lightning Resistance`);
  assert.equal(warnings.length, 0);
  assert.equal(gd.bases[item.base].n, "Ruby Ring");
  assert.deepEqual(item.mods.map((m) => gd.norm(m.m)), [LIFE, res("Cold"), res("Lightning")]);
  assert.equal(item.ilvl, 82);
});

test("receitas prontas são possíveis e toda classe tem nome em português", () => {
  for (const b of gd.bases) assert.ok(CLASS_PT[b.c], b.c);
  for (const r of RECIPES) {
    const base = gd.findBase(r.base);
    const conds = r.mods.map(([norm, minTier]) => {
      const i = gd.page(base).pool.find(([k]) => gd.norm(k) === norm)?.[0];
      assert.ok(i !== undefined, `${r.id}: ${norm}`);
      return { family: gd.mods[i].f[0], norm, side: gd.mods[i].g, minTier };
    });
    assert.deepEqual(analyseTarget(gd, base, r.ilvl, { conds }).problems, [], r.id);
  }
});

test("desecração também serve pra mod comum, e o motor sabe escolher entre os três", () => {
  const base = gd.findBase("Quickslip Shoes");
  const conds = [["#% increased Movement Speed", 2], [LIFE, 4], [res("Fire"), 5]].map(([norm, minTier]) => { const i = gd.page(base).pool.find(([k]) => gd.norm(k) === norm)[0]; return { family: gd.mods[i].f[0], norm, side: gd.mods[i].g, minTier }; });
  const infos = analyseTarget(gd, base, 82, { conds }).infos;
  const P = { start: "transmute", tier: "", chaosTier: "", omens: false, omRem: false, ban: [], remove: "annul", magicGood: 1, rareEss: false, rebase: true, aug1: true, alchKeep: 1, scrap: 3, forge: 0, forgeAt: 0 };
  const it = rare("Quickslip Shoes", 82, [["#% increased Movement Speed", 2], [LIFE, 3]]);
  assert.match(E.nextAction(eng, it, infos, P).c, /exalt/);
  assert.equal(E.nextAction(eng, it, infos, { ...P, bone: "preserved", boneAt: 1 }).c, "preserved_rib");
  const hit = (p) => { let ok = 0; for (let n = 0; n < 3000; n++) { const r = E.runPlan(eng, it, infos, { ...P, ...p }, n * 7919 + 1, p.bone ? 2 : 1, undefined); ok += r.success; } return ok / 3000; };
  const [a, b] = [hit({ bone: "preserved", boneAt: 1 }), hit({})];
  assert.ok(a > b * 1.4, `${a} x ${b}: ` + "1 entre 3 acerta bem mais que 1 sorteado");
});
