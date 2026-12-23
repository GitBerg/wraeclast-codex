import test from "node:test";
import assert from "node:assert/strict";
import { pickPlan } from "../lib/season.mjs";
import { gainOf } from "../lib/doctor.mjs";

const L = (id, gain, priceEx, need) => ({ id, gain, priceEx, need });

test("a compra usa o dinheiro no que mais rende, não no mais barato", () => {
  const p = pickPlan([{ slot: "Arma", listings: [L("a", 5, 4), L("b", 30, 50)] }, { slot: "Luvas", listings: [L("c", 10, 10)] }], 60);
  assert.deepEqual(p.map((x) => x.id).sort(), ["b", "c"]);
});
test("não passa do dinheiro e respeita uma oferta por slot", () => {
  const p = pickPlan([{ slot: "A", listings: [L("a", 9, 30), L("b", 8, 30)] }, { slot: "B", listings: [L("c", 7, 31)] }], 60);
  assert.deepEqual(p.map((x) => x.id), ["a"]);
});
test("a mesma oferta não entra em dois slots", () => {
  const p = pickPlan([{ slot: "Ring 1", listings: [L("x", 9, 5), L("y", 4, 5)] }, { slot: "Ring 2", listings: [L("x", 8, 5), L("y", 6, 5)] }], 60);
  assert.deepEqual(p.map((x) => [x.slot, x.id]).sort(), [["Ring 1", "x"], ["Ring 2", "y"]]);
});
test("oferta que quebra requisito, sem preço ou sem ganho fica fora", () => {
  assert.deepEqual(pickPlan([{ slot: "A", listings: [L("a", 9, 5, { dex: 12 }), L("b", 9, null), L("c", 0, 1)] }], 60), []);
});
test("requisito perdido aparece no ganho; o que já faltava não conta", () => {
  const base = { Dex: 100, ReqDex: 120, Str: 50, ReqStr: 50, SpiritUnreserved: 0 };
  assert.deepEqual(gainOf(base, { ...base, Dex: 90, SpiritUnreserved: -30 }).need, { dex: 10, spirit: 30 });
  assert.equal(gainOf(base, { ...base, Dex: 110 }).need, undefined);
});
