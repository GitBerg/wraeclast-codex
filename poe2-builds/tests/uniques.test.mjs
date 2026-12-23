import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { currentUnique, readUnique } from "../lib/uniques.mjs";
import { parseItemText } from "../lib/pob.mjs";
const U = JSON.parse(readFileSync(new URL("../data/game/uniques.json", import.meta.url)));
const B = JSON.parse(readFileSync(new URL("../data/game/bases.json", import.meta.url)));

test("todo único tem base conhecida e nenhum resto de versão antiga", () => {
  assert.ok(Object.keys(U).length > 480);
  for (const [n, t] of Object.entries(U)) {
    assert.ok(B[t.split("\n")[1]], n);
    assert.ok(!/\{(version|tags)|\(Pre |^Pre /m.test(t), n);
  }
});
test("Coward's Legacy sai com os mods da 1.0", () => {
  const r = readUnique(U["Coward's Legacy"]);
  assert.deepEqual(r.shown.explicits, ["5% increased Movement Speed", "-(20-10) to Strength", "+(20-30) to Dexterity", "(30-40)% increased Life and Mana Recovery from Flasks", "You are Cursed with Despair", "You count as on Low Life"]);
  assert.equal(r.shown.implicits.length, 2);
});
test("Morior Invictus: o que o guia pede vira mod, os outros dois ficam como sorteio", () => {
  const r = readUnique(U["Morior Invictus"], "global defences");
  assert.match(r.shown.explicits[1], /\(9-12\)% increased Global/);
  assert.deepEqual([r.rolls.length, r.rolls[0].n], [1, 2]);
  assert.equal(readUnique(U["Morior Invictus"]).rolls[0].n, 3);
});
test("versão antiga, base trocada e grupos de sorteio", () => {
  const t = currentUnique("X\n{version:1}Linen Belt\n{version:2}Mail Belt\nVersion: Pre 1.0.0\nVersion: Current\nVariant: A\nVariant: B\nImplicits: 2\n{version:1}velho\n{version:2}{tags:a,b}novo\n{variant:1}{group:1}+1\n{variant:2}{group:1}+2\nfixo");
  assert.equal(t.split("\n")[1], "Mail Belt");
  const r = readUnique(t);
  assert.deepEqual([r.shown.implicits, r.shown.explicits, r.rolls[0].from.length], [["novo"], ["fixo"], 2]);
});
test("item do PoB com várias variantes escolhidas mantém todas", () => {
  const it = parseItemText("Rarity: UNIQUE\nMorior Invictus\nGrand Regalia\nSelected Variant: 4\nHas Alt Variant: true\nSelected Alt Variant: 1\nSelected Alt Variant Two: 2\nVariant: a\nVariant: b\nVariant: c\nVariant: Current\nImplicits: 0\n{variant:4}base\n{variant:1}um\n{variant:2}dois\n{variant:3}três");
  assert.deepEqual(it.explicits.map((m) => m.text), ["base", "um", "dois"]);
});
test("filtro de loot: só destaca, usa nomes do client e entra por cima do filtro da pessoa", async () => {
  const dir = mkdtempSync(join(tmpdir(), "flt-"));
  process.env.CODEX_FILTER_DIR = dir;
  writeFileSync(join(dir, "Meu filtro.filter"), "Hide\n\tClass == \"Gloves\"\n");
  const { writeFilter, listFilters } = await import("../lib/lootfilter.mjs");
  const eco = { league: "L", updated: "2026-12-21", items: { "Divine Orb": { ex: 300 }, "Chaos Orb": { ex: 7 }, "Orb of Alchemy": { ex: 1 }, "Item Que Não Existe": { ex: 999 } } };
  const build = { title: "T", itemSets: [{ slots: { Belt: 1, Gloves: 2 } }], activeItemSet: 0, items: { 1: { name: "Coward's Legacy", base: "Mail Belt", rarity: "UNIQUE", explicits: [] }, 2: { name: "G", base: "Grand Bracers", rarity: "RARE", explicits: [] } } };
  const r = writeFilter({ build, me: null, eco, min: 5, way: 15 }, { base: "Meu filtro.filter" });
  const t = readFileSync(join(dir, r.name), "utf8");
  assert.match(t, /"Divine Orb"/);
  assert.ok(!/Item Que|Orb of Alchemy/.test(t));
  assert.match(t, /Rarity Unique\r\n\tBaseType == "Mail Belt"/);
  assert.match(t, /WaystoneTier >= 15/);
  const [ours, theirs] = t.split("filtro original");
  assert.ok(!/^Hide/m.test(ours) && /Hide/.test(theirs));
  assert.equal(readFileSync(join(dir, "Meu filtro.filter"), "utf8"), "Hide\n\tClass == \"Gloves\"\n");
  assert.ok(listFilters().files.find((f) => f.name === r.name).mine);
  assert.throws(() => writeFilter({ build, eco }, { base: "../x.filter" }));
});
