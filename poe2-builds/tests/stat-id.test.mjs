// Dois filtros do trade com o mesmo texto: só um deles é o dos mods de equipamento.
import test from "node:test";
import assert from "node:assert/strict";
import { findStat } from "../lib/trade.mjs";

const item = { rarity: "RARE", base: "Gold Amulet", explicits: [] };
test("Rarity e Spirit usam o filtro certo, em qualquer ordem", () => {
  for (const [text, good, bad] of [["#% increased Rarity of Items found", "3917489142", "2306002879"], ["# to Spirit", "3981240776", "2704225257"]]) {
    for (const ids of [[good, bad], [bad, good]]) {
      const e = (l) => ({ ids: { explicit: l.map((i) => `explicit.stat_${i}`) }, local: false, test: null });
      const idx = { get: () => [e(ids)] }, split = { get: () => ids.map((i) => e([i])) };
      assert.equal(findStat(idx, text.replace("#", "18"), "explicit", item), `explicit.stat_${good}`);
      assert.equal(findStat(split, text.replace("#", "18"), "explicit", item), `explicit.stat_${good}`);
    }
  }
});
