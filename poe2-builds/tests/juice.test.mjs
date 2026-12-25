import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
globalThis.addEventListener ??= () => {};
const { STRATS, WAY_PT } = await import("../public/juice-data.js");
const { summarize, fragment } = await import("../public/juice.js");
const g = JSON.parse(readFileSync(new URL("../data/juice/game.json", import.meta.url)));
const items = JSON.parse(readFileSync(new URL("../data/craft/prices-snapshot.json", import.meta.url))).items;

test("todo nó, tablet e drop citado existe no client e na economia", () => {
  for (const s of STRATS) {
    for (const d of [...s.drops, s.icon]) assert.ok(items[d], `${s.id}: ${d}`);
    for (const [n] of [...s.nodes, ...s.skip]) assert.ok(Object.values(g.nodes).some((x) => x.n === n && x.t === s.tree), `${s.id}: ${n}`);
    for (const [t] of s.tablets) assert.ok(g.tablets.some((x) => x.id === t), `${s.id}: ${t}`);
    assert.ok(s.src.length && s.steps.length >= 4);
  }
  for (const w of g.waystone) assert.ok(WAY_PT[w.id.replace(/\d+$/, "")], w.id);
});
test("lucro por hora ignora sessão sem cronômetro", () => {
  const d = [{ name: "x", qty: 10, ex: 10 }];
  const m = summarize([{ maps: 10, minutes: 60, costEx: 20, drops: d }, { maps: 10, minutes: 0, costEx: 0, drops: d }]);
  assert.equal(m.perHour, 80);
  assert.equal(m.perMap, 9);
  assert.equal(summarize([{ maps: 1, minutes: 0, costEx: 0, drops: d }]).perHour, null);
});
test("pedaço da busca só aparece no mod certo", () => {
  const all = g.waystone.map((w) => w.bad.join(" "));
  g.waystone.forEach((w, i) => {
    const others = all.filter((_, k) => k !== i);
    const f = fragment(w.bad, others);
    assert.ok(f.length >= 6 && all[i].toLowerCase().includes(f), w.id);
    // único caso sem texto próprio: "additional Abysses" também está inteiro no mod de overrun (a tela avisa)
    const same = g.waystone.filter((x, k) => k !== i && all[k].toLowerCase().includes(f)).map((x) => x.id);
    assert.deepEqual(same, w.id === "MapAbyssalAdditionalPits" ? ["MapAbyssalOverrun"] : [], `${w.id}: ${f}`);
  });
});

test("tablet é julgado pela mecânica dele, com os valores do item", async () => {
  const { useGame, readPaste, judgeTablet } = await import("../public/juice.js");
  useGame(g);
  const S = "\n--------\n", breach = STRATS.find((s) => s.id === "breach");
  const tab = (base, mods) => readPaste(`Item Class: Tablet\nRarity: Rare\nEldritch Script\n${base}${S}Item Level: 80${S}10 uses remaining${S}${mods.join("\n")}${S}Can be used in a personal Map Device to add modifiers to a Map.`);
  const r = tab("Ritual Tablet", ["Monsters have 15% increased Effectiveness", "11% increased Rarity of Items found in Map", "Monsters Sacrificed at Ritual Altars in Map grant 21% increased Tribute", "Map has 76% increased chance to contain Azmeri Spirits"]);
  assert.equal(r.hits.length, 4);
  const j = judgeTablet(r, breach);
  assert.deepEqual([j.mech, j.strat.id, j.other, j.pts], ["Ritual", "ritual", true, 2]);
  assert.deepEqual(r.hits.map((h) => j.tag(h)).sort(), ["bom", "geral", "geral", "geral"]);
  assert.equal(r.said.TowerRitualTributeIncrease, "Monsters Sacrificed at Ritual Altars in Map grant 21% increased Tribute");
  // sem mod da mecânica, vale o nome da base
  assert.equal(judgeTablet(tab("Ritual Tablet", ["11% increased Rarity of Items found in Map"]), breach).mech, "Ritual");
  const b = judgeTablet(tab("Breach Tablet", ["45% increased Quantity of Hiveblood found in Map"]), breach);
  assert.deepEqual([b.other, b.lab[0]], [false, "ok"]);
  // sem nota pronta: não chama de fraco
  assert.equal(judgeTablet(tab("Overseer Tablet", ["Map Bosses grant 60% increased Experience"]), breach).strat, null);
  assert.equal(judgeTablet(tab("Irradiated Tablet", ["11% increased Rarity of Items found in Map"]), breach).strat, null);
});
