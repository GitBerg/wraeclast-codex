// Craft de um item que a pessoa só tem um: nunca joga fora, sabe quando parar e lê o mesmo item de novo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "../public/vendor/crafted-exile/engine.js";
import * as O from "../public/craft-own.js";

const load = (f) => JSON.parse(readFileSync(new URL(`../data/craft/${f}`, import.meta.url)));
const gd = new E.GameData(load("game.json")), eng = new E.CraftEngine(gd), items = load("prices-snapshot.json").items;
const prices = { ex: { ...Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.ex])), "Fresh base": 1 } }, div = items["Divine Orb"].ex;
const RING = `Item Class: Rings
Rarity: Rare
Gloom Hold
Prismatic Ring
--------
Requires: Level 60
--------
Item Level: 81
--------
+10% to all Elemental Resistances (implicit)
--------
39% increased Chaos Damage
18% increased Rarity of Items found
+28 to Dexterity
+29% to Fire Resistance`;

test("ficha: o que guardar, espaço livre e o mod que existe dos dois lados", () => {
  const s = O.readSheet(gd, RING);
  assert.deepEqual(s.rows.map((r) => [r.side, r.tier, r.keep]), [["prefix", 1, true], ["suffix", 1, true], ["suffix", 2, true], ["suffix", 4, false]]);
  assert.equal(s.rows[1].twin.side, "prefix");
  assert.deepEqual([O.spaces(s).prefix.free, O.spaces(s).suffix.free], [2, 0]);
  O.flipSide(gd, s, 1);
  assert.deepEqual([O.spaces(s).prefix.free, O.spaces(s).suffix.free], [1, 1]);
  assert.ok(O.readSheet(gd, "qualquer coisa").error);
});

test("rota segura nunca tira um mod bom, e o item nunca é descartado", () => {
  const s = O.readSheet(gd, RING), g = O.goals(s)[0], conds = O.condsOf(s, g.want);
  const list = O.ownSearch(eng, { item: s.item, conds, prices, budget: 80 * div, maxMs: 2500, finalRuns: 200 });
  assert.ok(list[0].chance > 0.7, `chance ${list[0].chance}`);
  assert.ok(list.every((r) => !r.use["Fresh base"] && r.params.own));
  const safe = list.find((r) => r.params.safe);
  assert.equal(safe.lose, 0);
  assert.ok(list.every((r) => r.avg <= 80 * div));
});

test("um destes serve: dois espaços pedem dois mods diferentes", () => {
  const s = O.readSheet(gd, RING), conds = O.condsOf(s, { prefix: 2, suffix: 0 }), life = `39% increased Chaos Damage\n+110 to maximum Life`;
  const one = E.parseItemText(gd, RING.replace("39% increased Chaos Damage", life)).item;
  O.reconcile(gd, s.item, one);
  const infos = E.analyseTarget(gd, one.base, one.ilvl, { conds }).infos;
  assert.equal(E.assign(gd, one, infos).unmet.length, 1);
  assert.equal(O.lostOf(gd, one, conds).length, 0);
  const gone = E.parseItemText(gd, RING.replace("39% increased Chaos Damage\n", "")).item;
  O.reconcile(gd, s.item, gone);
  assert.equal(O.lostOf(gd, gone, conds).length, 1);
});

test("ler de novo mantém o lado que a pessoa corrigiu", () => {
  const s = O.readSheet(gd, RING);
  O.flipSide(gd, s, 1);
  const again = E.parseItemText(gd, RING).item;
  O.reconcile(gd, s.item, again);
  assert.equal(E.sideOf(gd, again.mods[1]), 0);
});

test("parar ou continuar: orçamento, prejuízo, chance baixa, perda e o caminho livre", () => {
  const why = (o) => O.decide({ spent: 10, budget: 100, chance: 0.6, avg: 20, now: 10, done: 200, start: 0.6, ...o }).why;
  assert.equal(why({}), "go");
  assert.equal(why({ spent: 100 }), "over");
  assert.equal(why({ chance: 0 }), "dead");
  assert.equal(why({ done: 30 }), "loss");
  assert.equal(why({ chance: 0.05, done: null }), "slim");
  assert.equal(why({ lost: ["x"] }), "lost");
  assert.equal(why({ spent: 80 }), "near");
  assert.equal(why({ spent: 45, chance: 0.2 }), "worse");
});

test("gastar divine pra receber exalted não é recomendado", () => {
  const ex = 1, d = 300;
  const g = (chance, avg, value) => ({ chance, avg, value, gain: O.gainOf({ chance, avg }, value, ex) });
  const no = O.verdict([g(0.57, 6.4 * d, 5), g(0.027, 89, 4 * d)], ex);
  assert.equal(no.kind, "no");
  assert.equal(no.best.chance, 0.57);
  assert.ok(no.need > 11 * d);
  assert.equal(O.verdict([g(0.57, 6.4 * d, 40 * d)], ex).kind, "yes");
  assert.equal(O.verdict([g(0.05, d, 80 * d)], ex).kind, "bet");
  assert.equal(O.verdict([g(0.57, d, null)], ex).kind, "maybe");
  assert.equal(O.verdict([g(0, d, null)], ex).kind, "none");
});
test("parecido caro vira modelo: só o que falta, só o que cabe", () => {
  const s = O.readSheet(gd, RING), mine = ["39% increased Chaos Damage", "18% increased Rarity of Items found", "+28 to Dexterity"];
  const { list, same } = O.models(gd, s, [
    { ex: 9000, ilvl: 82, mods: [...mine, "+110 to maximum Life"] },
    { ex: 7000, ilvl: 82, mods: [...mine, "+112 to maximum Life", "+7% to Fire Resistance"] }, // resistência fraca não conta
    { ex: 5000, ilvl: 82, mods: mine },
    { ex: 1e6, ilvl: 82, mods: ["Texto que não existe"] },
  ]);
  assert.equal(same, 2);
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].ex, list[0].n, list[0].miss.map((m) => m.side)], [7000, 2, ["prefix"]]);
  assert.match(list[0].miss[0].norm, /maximum Life/);
  const [r] = O.ownSearch(eng, { item: s.item, conds: list[0].conds, prices, budget: 80 * div, maxMs: 1500, finalRuns: 100 });
  assert.ok(r.chance > 0.2, String(r.chance));
});
