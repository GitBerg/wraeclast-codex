import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { prepareGame, forgeOptions, generateBuild, canRoll } from "../lib/engine.mjs";

const dir = new URL("../../poe2-builds/data/", import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, dir)));
const skip = !existsSync(new URL("craft/game.json", dir)) && "precisa dos dados do Codex ao lado";
const G = (n) => read(`game/${n}.json`);
const game = skip ? null : prepareGame({ gemData: G("gem-data"), gemsMeta: G("gems"), tree: G("tree"), itemArt: G("item-art"), bases: G("bases"), tradeStats: G("trade-stats"), uniques: G("uniques"), art: G("art"), craft: read("craft/game.json") });
const all = [];
if (game) for (const c of forgeOptions(game).classes) for (const weapon of c.weapons) for (const tags of [[], ["fogo"], ["raio"], ["fisico"], ["veneno"], ["minions"], ["critico"]]) all.push(generateBuild(game, { class: c.name, weapon, tags }));

test("todo afixo sugerido existe na base sugerida", { skip }, () => {
  for (const b of all) for (const it of b.items) {
    assert.ok(it.base && it.mods.length, `${b.title}: ${it.slot} vazio`);
    for (const m of [...it.mods, ...Object.values(it.branch ?? {}).flat()]) {
      assert.ok(canRoll(game, it.base, m), `${b.title}: ${m} em ${it.base}`);
      assert.ok(it.refs[m] && !it.refs[m].includes("#"), `${m} sem valor de referência`);
    }
  }
});
test("a skill escolhida combina com a arma e o estilo", { skip }, () => {
  for (const b of all) {
    const tags = [b.skills.clear, b.skills.boss].map((s) => s.tags);
    if (b.input.tags.includes("minions")) assert.ok(tags.every((t) => t.includes("minion")), b.subtitle);
    else assert.ok(tags.every((t) => !t.includes("trap") && !t.includes("warcry") && !t.includes("minion")), b.subtitle);
    if (["Bow", "Crossbow", "Dagger", "Spear", "Quarterstaff", "One Hand Sword", "Two Hand Sword", "One Hand Mace", "Two Hand Mace"].includes(b.weapon.type) && !b.input.tags.includes("minions")) assert.ok(tags.every((t) => t.includes("attack")), b.subtitle);
  }
});
test("guia completo: árvore, variantes, leveling e passos de boss", { skip }, () => {
  for (const b of all) {
    assert.ok(b.tree.core.length >= 5 && b.branches.length >= 3 && b.leveling.length === 4 && b.boss.steps.length >= 3, b.id);
  }
});

test("ascendência respeita o caminho e as regras do jogo", { skip }, () => {
  const tree = G("tree").nodes;
  for (const c of forgeOptions(game).classes) for (const a of c.ascendancies) {
    const b = generateBuild(game, { class: c.name, weapon: c.weapons[0], tags: ["fisico"], ascendancy: a.name });
    const names = b.ascendancy.nodes.map((n) => n.name);
    assert.equal(b.ascendancy.name, a.name);
    assert.ok(names.length >= 2 && names.length <= 4, `${a.name}: ${names}`);
    const pts = new Set();
    names.forEach((n, i) => {
      const node = game.asc[a.name].find((x) => x.name === n);
      node.path.forEach((id) => { pts.add(id); if (tree[id].k === "n") assert.ok(names.indexOf(tree[id].n) <= i && names.includes(tree[id].n), `${a.name}: ${n} exige ${tree[id].n}`); });
      assert.ok(!/normal body armour/.test(node.text) && !/^Weapon Mastery:/.test(n), `${a.name}: ${n}`);
    });
    assert.ok(pts.size <= 8, `${a.name}: ${pts.size} pontos`);
    for (const n of b.ascendancy.nodes) if (n.free) assert.equal(n.free.length, 3);
  }
});
