import test from "node:test";
import assert from "node:assert/strict";
globalThis.addEventListener ??= () => {};
const { newerEngine, readStep } = await import("../lib/engine.mjs");
const { seenMin, seenPt } = await import("../public/ninja-panel.js");
const { measureAll, stageNow } = await import("../public/start.js");
const { summarize } = await import("../public/juice.js");
const { STAGES } = await import("../public/start-data.js");
const { NEWS } = await import("../public/news-data.js");
const { unseen } = await import("../public/news.js");
const { STRATS } = await import("../public/juice-data.js");
import { readFileSync } from "node:fs";

test("andamento do motor: cada linha vira etapa", () => {
  const j = {};
  readStep(j, "Baixando Path of Building 2 v0.28.0 (só o motor de cálculo, sem imagens)...");
  assert.deepEqual([j.stage, j.tag], ["down", "v0.28.0"]);
  readStep(j, "150/1300 arquivos");
  assert.deepEqual([j.done, j.total], [150, 1300]);
  assert.equal(readStep(j, "Trocando o motor antigo pelo novo...").stage, "swap");
  assert.equal(readStep(j, "Path of Building 2 v0.28.0 pronto.").stage, "check");
  assert.ok(newerEngine("v0.28.0", "v0.9.9") && !newerEngine("v0.28.0", "v0.28.0"));
});
test("há quanto tempo o poe.ninja leu o jogo", () => {
  assert.deepEqual(["just now", "2 minutes ago", "an hour ago", "3 days ago", "?"].map(seenMin), [0, 2, 60, 4320, null]);
  assert.equal(seenPt("3 hours ago"), "há 3 horas");
});
test("começo de endgame: mede do personagem e das sessões", () => {
  const now = Date.parse("2026-12-26T20:00:00Z"), at = (d) => new Date(now - d * 864e5).toISOString();
  const hist = [{ at: at(8), skill: "x", engine: "v", dps: 1000, ehp: 5000, res: [75, 75, 60, 10] }, { at: at(1), skill: "x", engine: "v", dps: 1500, ehp: 5000, res: [75, 75, 75, 20] }];
  const farm = [{ strategy: "abyss", maps: 12, minutes: 60, deaths: 1, tier: 15, costEx: 100, drops: [{ name: "a", qty: 1, ex: 400 }] }];
  const m = measureAll({ farm, hist, active: "abyss", now, summarize });
  assert.deepEqual(["fire", "light", "t15", "maps10", "maps30", "profit", "roi", "two", "power"].map((k) => m.checks[k].ok), [true, true, true, true, false, true, true, false, true]);
  assert.equal(m.nums.mapsHour, 12);
  assert.equal(m.nums.roi, 4);
  assert.equal(Math.round(m.nums.power * 100), 50);
  assert.equal(stageNow(m, {}), 0);
  assert.equal(stageNow(m, { botas: true, filtro: true }), 1);
  const empty = measureAll({ farm: [], hist: [], active: null, now, summarize });
  assert.equal(empty.checks.fire.ok, null);
  for (const s of STAGES) for (const c of s.checks) assert.ok(c.auto ? m.checks[c.auto] : c.id, c.t);
});
test("toda estratégia tem relato honesto e as novidades batem com a versão", () => {
  for (const s of STRATS) { assert.ok("SABC".includes(s.meta.tier) && s.meta.cost && s.meta.note, s.id); if (s.meta.rate) assert.ok(s.meta.by && s.meta.sample && s.meta.at, s.id); }
  const v = JSON.parse(readFileSync(new URL("../../wraeclast-app/package.json", import.meta.url))).version;
  assert.equal(NEWS[0].v, v, "escreva a novidade da versão em public/news-data.js");
  assert.deepEqual(unseen("1.4.6", v).map((n) => n.v), NEWS.filter((n) => n.v !== "1.4.6").map((n) => n.v));
  assert.equal(unseen("", v).length, 1);
  const ids = new Set(STRATS.map((s) => s.id));
  for (const n of NEWS) for (const i of n.items) if (i.go?.strat) assert.ok(ids.has(i.go.strat));
});
