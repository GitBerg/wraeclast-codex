import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "../public/vendor/crafted-exile/engine.js";
import { potential, condsOf } from "../public/craft-potential.js";
import { search } from "../public/craft-search.js";

const gd = new E.GameData(JSON.parse(readFileSync(new URL("../data/craft/game.json", import.meta.url), "utf8")));
const item = (name, cls, mods, { rarity = "Magic", ilvl = 82, tail = "" } = {}) => `Item Class: ${cls}\nRarity: ${rarity}\n${name}\n--------\nItem Level: ${ilvl}\n--------\n${mods.join("\n")}${tail}`;

test("mod alto que a build pede ganha o selo e o alvo sugerido vem da build", () => {
  const p = potential(gd, item("Bladed Shoes", "Boots", ["30% increased Movement Speed"]), { wants: ["35% increased Movement Speed", "+140 to maximum Life", "+38% to Cold Resistance"] });
  assert.equal(p.good.length, 1);
  assert.ok(p.good[0].build && p.good[0].tier <= 2);
  assert.deepEqual(p.extra.filter((x) => x.on).map((x) => x.norm), ["+# to maximum Life", "+#% to Cold Resistance"]);
  assert.equal(condsOf(p).length, 3);
});
test("sem guia, só mod disputado e nos melhores tiers", () => {
  assert.ok(potential(gd, item("Bladed Shoes", "Boots", ["35% increased Movement Speed"])));
  assert.equal(potential(gd, item("Bladed Shoes", "Boots", ["10% increased Movement Speed"])), null, "tier baixo");
  assert.equal(potential(gd, item("Ruby Ring", "Rings", ["+12 to maximum Life"])), null);
});
test("raro, corrompido e mod desconhecido ficam de fora", () => {
  const m = ["35% increased Movement Speed"];
  assert.equal(potential(gd, item("Dire Track\nBladed Shoes", "Boots", m, { rarity: "Rare" })), null);
  assert.equal(potential(gd, item("Bladed Shoes", "Boots", m, { tail: "\n--------\nCorrupted" })), null);
  assert.equal(potential(gd, item("Bladed Shoes", "Boots", [...m, "Turns enemies into frogs"])), null);
});
test("a rota parte do item, sem gastar base nem transmute no primeiro passo", () => {
  const p = potential(gd, item("Bladed Shoes", "Boots", ["35% increased Movement Speed"]));
  const eng = new E.CraftEngine(gd);
  const ex = { "Orb of Transmutation": 0.1, "Orb of Augmentation": 0.1, "Regal Orb": 0.3, "Exalted Orb": 1, "Orb of Annulment": 20, "Chaos Orb": 8, "Orb of Alchemy": 0.3, "Fresh base": 1 };
  const prices = { league: "", updated: "", source: "", ex };
  const req = { base: p.item.base, ilvl: p.item.ilvl, target: { conds: condsOf(p) }, prices, maxMs: 1500, finalRuns: 100, finalMs: 500 };
  const from = search(eng, { ...req, start: p.item }).results[0], zero = search(eng, req).results[0];
  assert.ok(from.costPerSuccessEx < zero.costPerSuccessEx, `${from.costPerSuccessEx} < ${zero.costPerSuccessEx}`);
  const next = E.nextAction(eng, p.item, E.analyseTarget(gd, p.item.base, p.item.ilvl, { conds: condsOf(p) }).infos, from.params);
  assert.ok(!/transmute|rebase|alch/.test(next.c), next.c);
});
