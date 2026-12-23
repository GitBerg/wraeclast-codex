import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROOMS, KEYS, GOALS, evaluate, toGrid, problems, generate, buildOrder, linksWith, idxOf, keyOf, neighbours } from "../public/temple.js";

const place = (o) => Object.fromEntries(Object.entries(o).map(([k, r]) => [k, typeof r === "string" ? { r } : r]));
const ev = (o, bonus = {}) => { const { g, man, plus } = toGrid(place(o)); return evaluate(g, { man, plus, bonus }); };
const tier = (o, k, b) => ev(o, b).tier[idxOf(k)];

test("Commander: o tier é o número de Garrisons ao lado", () => {
  const c = { "4,8": "path", "4,7": "commander" };
  assert.equal(tier({ ...c, "3,7": "garrison" }, "4,7"), 1);
  assert.equal(tier({ ...c, "3,7": "garrison", "5,7": "garrison" }, "4,7"), 2);
  assert.equal(tier({ ...c, "3,7": "garrison", "5,7": "garrison", "4,6": "garrison" }, "4,7"), 3);
});
test("energia segue o caminho: alcance 3 no T1 e 5 no T3", () => {
  const line = { "4,8": "path", "4,7": "path", "4,6": "path", "4,5": "path", "4,4": "path", "4,3": "path", "3,8": "generator" };
  assert.equal(tier({ ...line, "5,6": "smithy" }, "5,6"), 2);
  assert.equal(tier({ ...line, "5,5": "smithy" }, "5,5"), 1);
  assert.equal(tier({ ...line, "5,4": "smithy", "2,8": "sacrificial", "3,7": "thaumaturge" }, "5,4"), 2);
});
test("Golem Works pede dois Generators; Flesh Surgeon copia o Synthflesh", () => {
  const o = { "4,8": "path", "4,7": "path", "3,8": "generator", "5,8": "generator", "3,7": "golem", "5,7": "synthflesh", "6,7": "surgeon" };
  assert.equal(tier(o, "3,7"), 3);
  assert.equal(tier(o, "5,7"), 3);
  assert.equal(tier(o, "6,7"), 3);
});
test("salas sem relação não se ligam, e sala solta não soma", () => {
  assert.equal(linksWith("garrison", "smithy"), false);
  assert.equal(linksWith("armoury", "smithy"), true);
  const e = ev({ "4,8": "path", "4,7": "garrison", "4,6": "smithy", "0,0": "garrison" });
  assert.equal(e.linked[idxOf("4,6")], 0);
  assert.equal(e.total["pacotes de monstros"], 8);
});
test("nós do atlas entram na conta", () => {
  assert.ok(Math.abs(ev({ "4,8": "path", "4,7": "garrison" }, { relays: true }).total["pacotes de monstros"] - 8.8) < 1e-9);
});
test("o gerador respeita as regras em todo objetivo", () => {
  for (const goal of Object.keys(GOALS)) {
    const { cells } = generate({ goal, budget: 28 }, { seed: 5, ms: 500 });
    const { g, man, plus } = toGrid(cells);
    const e = evaluate(g, { man, plus });
    assert.equal(problems(g).length, 0, goal);
    assert.ok(Object.keys(cells).length <= 28, goal);
    assert.ok(e.reach, `${goal}: não chega na Atziri`);
    for (const k of Object.keys(cells)) assert.ok(e.linked[idxOf(k)], `${goal}: ${k} solta`);
    const main = GOALS[goal].key;
    if (main.length) assert.ok(Object.values(cells).some((c) => main.includes(c.r)), goal);
  }
});
test("o gerador mantém o que já existe e leva caminho ao Architect", () => {
  const fixed = place({ "4,8": "path", "3,8": "armoury", "7,3": "architect" });
  const { cells } = generate({ goal: "moeda", budget: 25, fixed }, { seed: 2, ms: 700 });
  assert.equal(cells["3,8"].r, "armoury");
  assert.equal(cells["7,3"].r, "architect");
  const { g } = toGrid(cells);
  assert.ok(evaluate(g).linked[idxOf("7,3")]);
});
test("a ordem de montagem sempre encosta no que já foi feito", () => {
  const { cells } = generate({ goal: "xp", budget: 30 }, { seed: 9, ms: 500 });
  const order = buildOrder(cells);
  assert.equal(order.length, Object.keys(cells).length);
  const done = new Set();
  order.forEach((k, i) => {
    if (i) assert.ok(neighbours(idxOf(k)).some((j) => done.has(keyOf(j)) && linksWith(cells[keyOf(j)].r, cells[k].r)), k);
    done.add(k);
  });
});
const gen = JSON.parse(readFileSync(new URL("../data/juice/genesis.json", import.meta.url)));
test("Genesis Tree: 248 nós, todos ligados e com texto", () => {
  assert.equal(Object.keys(gen.nodes).length, 248);
  for (const n of Object.values(gen.nodes)) if (["N", "S"].includes(n.k)) assert.ok(n.pt.length && n.en.length && !/#|undefined/.test(n.pt.join() + n.en.join()), n.n);
});
test("planos da Genesis Tree existem, cabem nos pontos e ficam ligados", async () => {
  const { loadGenesis, PLANS, BRANCH, GROUPS, solvePlan, cut } = await import("../public/genesis.js");
  await loadGenesis(gen);
  for (const [b, plans] of Object.entries(PLANS)) for (const p of plans) {
    for (const n of [...p.t, ...p.f]) assert.ok(Object.values(gen.nodes).some((x) => x.b === b && x.n === n), `${b}/${p.id}: ${n}`);
    const { nodes, missed } = solvePlan(b, p, BRANCH[b].cap);
    assert.deepEqual(missed, [], `${b}/${p.id}`);
    assert.ok(nodes.length <= BRANCH[b].cap && new Set(nodes).size === nodes.length);
    assert.equal(cut(b, nodes, -1).length, nodes.length, `${b}/${p.id}: nó solto`);
    assert.ok(cut(b, nodes, nodes[0]).length < nodes.length);
  }
  for (const [n] of GROUPS) assert.ok(Object.values(gen.nodes).some((x) => x.n === n), n);
});
