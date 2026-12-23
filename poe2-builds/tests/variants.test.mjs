import test from "node:test";
import assert from "node:assert/strict";
import { game } from "../lib/gamedata.mjs";
import { rulesOf, alignSets, inSet } from "../lib/variants.mjs";
import { slotsFor, checkItem } from "../lib/check.mjs";
import { parseBuildFiles, coinItem, siteItem, plannerStages } from "../lib/buildfile.mjs";
import { characterToXml } from "../lib/account.mjs";
import { parseBuildXml } from "../lib/pob.mjs";
import { buildToXml } from "../lib/pobxml.mjs";
import { engineStatus, calcXml, stopEngine } from "../lib/engine.mjs";

const node = (name) => Number(Object.entries(game().tree.nodes).find(([, n]) => n.n === name)[0]);
const has = (...names) => ({ activeSpec: 0, specs: [{ nodes: names.map(node) }] });
test.after(() => stopEngine());

test("cada ascendência libera o que o jogo libera", () => {
  const all = { "Manifold Master": "third", "Unfurled Finger": "ring3", "Intricate Sigils": "charm", "Prospero's Blade": "coins", "Runic Meridians": "bodyRunes", "Esteemed Mentor": "squire", "Smith's Masterwork": "normalBody", "Instruments of Power": "staffFocus", "Arcane Archery": "bowWand", "Lord of the Wilds": "talismanSceptre", "Giant's Blood": "giants" };
  for (const [n, k] of Object.entries(all)) assert.deepEqual(rulesOf(has(n)), { [k]: true }, n);
  assert.deepEqual(rulesOf(has("Karui Artefacts")), {});
});
test("onde cada peça entra", () => {
  assert.deepEqual(slotsFor("Ring", {}, { ring3: true }), ["Ring 1", "Ring 2", "Ring 3"]);
  assert.deepEqual(slotsFor("Wand", { "Weapon 1": { itemType: "Bow" } }, { bowWand: true }), ["Weapon 2"]);
  assert.deepEqual(slotsFor("Sceptre", { "Weapon 1": { itemType: "Talisman" } }, { talismanSceptre: true }), ["Weapon 2"]);
  assert.deepEqual(slotsFor("Two Hand Sword", { "Weapon 2": { itemType: "Two Hand Axe" } }, { giants: true }), ["Weapon 1", "Weapon 2"]);
  assert.deepEqual(slotsFor("Two Hand Sword", { "Weapon 2": { itemType: "Shield" } }, { giants: true }), ["Weapon 1"]);
  assert.deepEqual(slotsFor("Prospero's Coin", {}, {}), []);
});
test("a ordem dos sets não importa pra comparar", () => {
  const S = { itemType: "Two Hand Sword" }, D = { itemType: "Dagger" }, E = { itemType: "Shield" };
  const guide = { "Weapon 1": D, "Weapon 1 Swap": S, "Weapon 2 Set 3": E }, mine = { "Weapon 1": S, "Weapon 2 Swap": E, "Weapon 1 Set 3": D };
  const m = alignSets(guide, mine);
  assert.deepEqual([m["Weapon 1"], m["Weapon 1 Swap"], m["Weapon 2 Set 3"]], ["Weapon 1 Set 3", "Weapon 1", "Weapon 2 Swap"]);
  assert.equal(alignSets({ "Weapon 1": S }, { "Weapon 1": S })["Weapon 1"], "Weapon 1");
  assert.deepEqual(inSet({ Belt: 1, "Weapon 1": 2, "Weapon 2 Set 3": 3 }, 3), { Belt: 1, "Weapon 2": 3 });
});
const sid = (n) => game().tree.nodes[node(n)].sid;
test(".build com pontos por set e arma no set III", () => {
  const b = parseBuildFiles([{ name: "x.build", text: JSON.stringify({ name: "x", ascendancy: "Duelist1", passives: [{ id: sid("Manifold Master") }, { id: "projectiles19", weapon_set: 1 }, { id: "projectiles19", weapon_set: 3 }], skills: [], inventory_slots: [{ inventory_id: "Weapon1", slot_x: 0, additional_text: "Lithe Blade\n1. 20% increased Attack Speed" }, { inventory_id: "Offhand3", slot_x: 0, additional_text: "Fortress Tower Shield\n1. +209 to Armour" }] }) }]);
  assert.equal(b.ascendancy, "Master at Arms");
  assert.equal(b.items[b.itemSets[0].slots["Weapon 2 Set 3"]].base, "Fortress Tower Shield");
  assert.equal(b.specs[0].ws[1].length, 1);
  assert.deepEqual(b.specs[0].ws[1], b.specs[0].ws[3]);
  assert.equal(b.specs[0].nodes.filter((n) => n === b.specs[0].ws[1][0]).length, 1);
  assert.match(buildToXml(b), /<WeaponSet3 nodes="\d+"/);
  const again = plannerStages({ ...b, planner: undefined })[0].data;
  assert.deepEqual(again.passives.filter((p) => p.weapon_set).map((p) => p.weapon_set), [1, 3]);
  assert.ok(again.inventory_slots.some((s) => s.inventory_id === "Offhand3" || s.inventory_id === "Weapon3"));
});
test("peças que só o site mostra", () => {
  const s = siteItem({ name: "Fortress Tower Shield", mods: ["+209 to Armour", "68 to 103 Physical Thorns damage"] }, "Weapon 2 Set 3");
  assert.deepEqual([s.itemType, s.explicits.length], ["Shield", 2]);
  assert.equal(siteItem({ name: "Crown of Eyes", unique: true }, "Helmet").rarity, "UNIQUE");
  const c = coinItem({ ids: ["AssassinCoinPrefixAttackDamage2", "AssassinCoinWeaponMasteryMalice1"] });
  assert.deepEqual(c.explicits.map((m) => m.shown ?? m.text), ["(18-30)% increased Attack Damage", "Hits with Empowered Attacks Impale"]);
});
const it = (inventoryId, base, mods = [], x = 0) => ({ inventoryId, x, frameType: 2, name: `Item ${inventoryId}`, typeLine: base, baseType: base, ilvl: 80, explicitMods: mods });
const duelist = (third = true) => {
  const g = (name) => ({ inventoryId: "SkillGem", frameType: 4, typeLine: name, baseType: name, properties: [{ name: "Level", values: [["19", 0]] }] });
  const xml = characterToXml([it("Weapon", "Dagger" in game().bases ? "Dagger" : "Glass Shank"), it("Offhand2", "Fortress Tower Shield"), it("Weapon3", "Lithe Blade", ["150% increased Physical Damage"]), g("Perforate")], { hashes: third ? [node("Manifold Master"), 34463, 62386] : [], specialisations: { set3: [5710] } }, { name: "Teste", class: "Master at Arms", level: 90 });
  return { ...parseBuildXml(xml), xml };
};
test("personagem com três sets, runas no corpo e moedas", () => {
  const me = duelist();
  assert.deepEqual(Object.keys(me.itemSets[0].slots).sort(), ["Weapon 1", "Weapon 1 Set 3", "Weapon 2 Swap"]);
  assert.deepEqual(me.specs[0].ws[3], [5710]);
  assert.ok(me.specs[0].nodes.includes(5710));
  const mk = parseBuildXml(characterToXml([it("Chakra", "Perfect Body Rune", [], 1), it("AssassinCoin1", "Prospero's Coin", ["20% increased Attack Damage"])], {}, { name: "M", class: "Martial Artist", level: 80 }));
  assert.deepEqual(mk.itemSets[0].bodyRunes, [{ slot: "Body Armour Rune #1", name: "Perfect Body Rune" }]);
  assert.ok(mk.itemSets[0].slots["Prospero's Coin 1"]);
});
test("o motor acha o set em que a skill bate, e a conferência compara com ele", { skip: !engineStatus().installed }, async () => {
  const me = duelist();
  const r = await calcXml(me.xml);
  assert.equal(r.set, 3);
  assert.ok(r.stats.TotalDPS > 0);
  const item = (cls, base, mods) => `Item Class: ${cls}\nRarity: Rare\nNova Peca\n${base}\n--------\nItem Level: 80\n--------\n${mods.join("\n")}`;
  const c = await checkItem(item("Two Hand Swords", "Lithe Blade", ["200% increased Physical Damage"]), { me });
  assert.equal(c.set, 3);
  assert.equal(c.options[0].cur.name, "Item Weapon3");
  assert.ok(c.options[0].gain.dps > 0.05, JSON.stringify(c.options[0].gain));
  const s = await checkItem(item("Shields", "Fortress Tower Shield", ["+100 to maximum Life"]), { me });
  assert.deepEqual([s.why, s.other?.set], ["otherset", 2]);
});
test("Smith's Masterwork não aceita peitoral raro", async () => {
  const me = { ...has("Smith's Masterwork"), level: 90, itemSets: [{ slots: {} }], activeItemSet: 0, items: {}, skillSets: [], activeSkillSet: 0 };
  assert.equal((await checkItem("Item Class: Body Armours\nRarity: Rare\nX Y\nOrnate Plate\n--------\nItem Level: 80\n--------\n+100 to maximum Life", { me })).why, "smith");
});
