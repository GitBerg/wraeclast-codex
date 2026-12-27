import test from "node:test";
import assert from "node:assert/strict";
import { readGameItem, gameToPob, slotsFor, checkItem } from "../lib/check.mjs";
import { parseItemText } from "../lib/pob.mjs";

export const RING = `Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Requirements:
Level: 62
--------
Item Level: 79
--------
+27% to Cold Resistance (implicit)
--------
{ Prefix Modifier "Virile" (Tier: 3) — Life }
+95(85-99) to maximum Life
{ Suffix Modifier "of the Walrus" (Tier: 4) — Elemental, Cold, Resistance }
+31(31-35)% to Cold Resistance
{ Fractured Suffix Modifier "of the Drake" (Tier: 4) }
+33% to Fire Resistance (fractured)
--------
Corrupted
--------
Note: ~b/o 3 exalted`;
const CHEST = `Item Class: Body Armours
Rarity: Rare
Beast Ward
Superior Slipstrike Vest
--------
Quality: +20% (augmented)
Evasion Rating: 1200 (augmented)
--------
Requires: Level 70, 160 Dex
--------
Sockets: S S
--------
Item Level: 81
--------
36% increased Armour, Evasion and Energy Shield (rune)
--------
+110 to maximum Life
--------
Corrupted`;
test("anel copiado com Alt: mods sem cabeçalho nem faixa, implícito separado", () => {
  const g = readGameItem(RING);
  assert.equal(g.base, "Sapphire Ring");
  assert.deepEqual(g.implicits, ["+27% to Cold Resistance"]);
  assert.deepEqual(g.explicits.map((m) => m.text), ["+95 to maximum Life", "+31% to Cold Resistance", "+33% to Fire Resistance"]);
  assert.ok(g.corrupted && g.ilvl === 79 && g.level === 62);
  const it = parseItemText(gameToPob(g));
  assert.equal(it.name, "Doom Loop");
  assert.equal(it.explicits.length, 3);
  assert.equal(it.explicits[2].fractured, true);
  assert.equal(it.levelReq, 62);
});
test("peitoral: qualidade, encaixes e runa", () => {
  const g = readGameItem(CHEST);
  assert.equal(g.base, "Slipstrike Vest");
  assert.deepEqual([g.quality, g.sockets, g.level], [20, 2, 70]);
  assert.equal(g.runes.length, 1);
  assert.deepEqual(g.explicits.map((m) => m.text), ["+110 to maximum Life"]);
});
test("moeda devolve o preço da pilha; texto qualquer é recusado", async () => {
  const eco = { items: { "Chaos Orb": { ex: 5, change: 2 } }, updated: "x" };
  const r = await checkItem("Item Class: Stackable Currency\nRarity: Currency\nChaos Orb\n--------\nStack Size: 12/20\n--------\nRemoves a random modifier", { eco });
  assert.deepEqual([r.kind, r.ex, r.stack], ["price", 5, 12]);
  await assert.rejects(checkItem("oi", {}));
});
test("slots: anel tenta os dois dedos, escudo vai na mão secundária, joia não tem slot", () => {
  assert.deepEqual(slotsFor("Ring"), ["Ring 1", "Ring 2"]);
  assert.deepEqual(slotsFor("Shield"), ["Weapon 2"]);
  assert.deepEqual(slotsFor("Dagger", { "Weapon 2": { itemType: "Claw" } }), ["Weapon 1", "Weapon 2"]);
  assert.deepEqual(slotsFor("Jewel"), []);
});

const DAGGER = `Item Class: Daggers
Rarity: Rare
Gloom Sever
Charged Dirk
--------
Physical Damage: 21-60 (augmented)
Lightning Damage: 10-120 (lightning)
Critical Hit Chance: 9.00%
Attacks per Second: 1.60
--------
Requires: Level 60, 80 (unmet) Dex
--------
Sockets: S
--------
Item Level: 60
--------
Leeches 7% of Physical Damage as Mana (rune)
Bonded: 5% increased maximum Mana (rune)
--------
{ Implicit Modifier — Attack, Critical }
20% increased Critical Damage Bonus
--------
{ Fractured Prefix Modifier "Electrocuting" (Tier: 2) — Damage, Lightning }
Adds 10(1-16) to 120(110-140) Lightning Damage
{ Suffix Modifier "of Acclaim" (Tier: 1) — Attack, Speed }
18(17-19)% increased Attack Speed
{ Suffix Modifier "of the Slayer" (Tier: 1) — Attack }
+3 to Level of all Melee Skills (desecrated)
--------
Fractured Item`;
test("copiado com Alt: o implícito vem só no cabeçalho e não pode tomar o lugar dos mods", () => {
  const g = readGameItem(DAGGER);
  assert.deepEqual(g.implicits, ["20% increased Critical Damage Bonus"]);
  assert.deepEqual(g.explicits.map((m) => [m.text, m.flag]), [["Adds 10 to 120 Lightning Damage", "fractured"], ["18% increased Attack Speed", ""], ["+3 to Level of all Melee Skills", "desecrated"]]);
  assert.equal(g.runes.length, 2);
});
test("item que a pessoa já usa não vira comparação com ele mesmo", async () => {
  const it = parseItemText(gameToPob(readGameItem(DAGGER)));
  const me = { level: 80, itemSets: [{ slots: { "Weapon 1": 1, "Weapon 2": 2 } }], activeItemSet: 0, items: { 1: { ...it, name: "Outra" }, 2: { ...it, name: "Gloöm Sever" } }, skillSets: [], activeSkillSet: 0 };
  const r = await checkItem(DAGGER, { me });
  assert.deepEqual([r.why, r.worn, r.options.length], ["worn", "Weapon 2", 0]);
});
test("preço: filtros do tablet e da arma, isca fora da conta", async () => {
  const { priceRows, estimate } = await import("../lib/pricecheck.mjs");
  const tab = `Item Class: Tablet\nRarity: Rare\nDoom Relic\nIrradiated Tablet\n--------\nItem Level: 80\n--------\n{ Implicit Modifier }\nAdds Irradiated to a Map\n10 uses remaining\n--------\n{ Prefix Modifier "a" (Tier: 1) }\nMap has 31(25-35)% increased number of Rare Monsters\n{ Suffix Modifier "b" (Tier: 1) }\nMap contains an additional Shrine\n{ Suffix Modifier "c" (Tier: 1) }\nMap has 2 additional random Modifiers`;
  const t = await priceRows(tab);
  assert.equal(t.k.type, "Irradiated Tablet");
  assert.ok(t.rows.length === 4 && t.rows.every((r) => r.on && r.id), JSON.stringify(t.rows));
  const d = await priceRows(DAGGER);
  const on = d.rows.filter((r) => r.on).map((r) => r.key);
  assert.ok(on.includes("edps") && d.rows.some((r) => /Melee Skills/.test(r.label) && r.on));
  const e = estimate([1, 90, 100, 100, 110, 112, 120, 125].map((ex) => ({ ex })), { exact: true, total: 40 });
  assert.equal(e.bait, 1);
  assert.ok(e.value === 90 && e.high === 112 && e.trust === "alta", JSON.stringify(e));
});
test("tablet copiado com Alt: todos os mods são reconhecidos na conferência", async () => {
  globalThis.addEventListener ??= () => {};
  const g = JSON.parse((await import("node:fs")).readFileSync(new URL("../data/juice/game.json", import.meta.url)));
  const { readPaste, useGame } = await import("../public/juice.js");
  useGame(g);
  const r = readPaste(`Item Class: Tablet\nRarity: Rare\nDoom Relic\nIrradiated Tablet\n--------\n{ Prefix Modifier "a" (Tier: 1) }\nMap has 31(25-35)% increased number of Rare Monsters\n{ Suffix Modifier "b" (Tier: 1) }\nMap contains an additional Shrine\n{ Suffix Modifier "c" (Tier: 1) }\nMap has 2 additional random Modifiers`);
  const ids = r.hits.map((h) => h.id);
  for (const id of ["TowerRarePackIncrease1", "TowerAdditionalShrine1", "TowerMapAdditionalModifier"]) assert.ok(ids.includes(id), `${id}: ${ids}`);
});

test("varinha não se compara com adaga", async () => {
  const w = (name, base, itemType) => ({ name, base, itemType, rarity: "RARE", explicits: [], implicits: [], runes: [] });
  const me = { level: 90, itemSets: [{ slots: { "Weapon 1": 1, "Weapon 2": 2 } }], activeItemSet: 0, items: { 1: w("A", "Ornate Knife", "Dagger"), 2: w("B", "Charged Dirk", "Dagger") }, skillSets: [], activeSkillSet: 0 };
  const r = await checkItem("Item Class: Wands\nRarity: Rare\nMiracle Gnarl\nGalvanic Wand\n--------\nItem Level: 82\n--------\nGain 30% of Damage as Extra Fire Damage\n36% more Spell Damage", { me });
  assert.deepEqual([r.why, r.type, r.uses, r.options.length], ["weapon", "Wand", ["Dagger"], 0]);
  assert.deepEqual(slotsFor("Wand", { "Weapon 2": { itemType: "Dagger" } }), ["Weapon 1"]);
});

test("faixa dos mods: mínimo, porcentagem pros dois lados e valores pequenos", async () => {
  const { bounds } = await import("../public/range.js");
  assert.deepEqual(bounds({ value: 100 }, 0), { lo: 90 });
  assert.deepEqual(bounds({ value: 100 }, 10), { lo: 90, hi: 110 });
  assert.deepEqual(bounds({ value: 100 }, 20), { lo: 80, hi: 120 });
  assert.deepEqual(bounds({ value: 87 }, 10), { lo: 78, hi: 96 });
  assert.deepEqual(bounds({ value: 1 }, 30), { lo: 1, hi: 2 });
  assert.deepEqual(bounds({ value: 4 }, 0), { lo: 4 });
  assert.deepEqual(bounds({ value: -25 }, 20), { lo: 20, hi: 30 });
  assert.deepEqual(bounds({ value: 6.5 }, 10), { lo: 5.8, hi: 7.2 });
  assert.deepEqual(bounds({ value: 10, exact: true }, 30), { lo: 10 });
});

test("não identificado: lê o tier, monta a busca certa e diz quais únicos podem ser", async () => {
  const { priceRows, uniquesOn } = await import("../lib/pricecheck.mjs");
  const { readGameItem } = await import("../lib/check.mjs");
  const T = "Item Class: Rings\nRarity: Rare\nSapphire Ring\n--------\nRequires: Level 40\n--------\nItem Level: 81\n--------\n+(20-30)% to Cold Resistance (implicit)\n--------\nUnidentified (Tier 4)";
  const g = readGameItem(T);
  assert.equal(g.unidentified, true);
  assert.equal(g.unidTier, 4);
  assert.equal(g.explicits.length, 0);
  assert.equal(readGameItem(T.replace(" (Tier 4)", "")).unidentified, true);
  const p = await priceRows(T);
  assert.deepEqual(p.rows.map((r) => [r.key, r.on]), [["unid", true], ["base", true], ["utier", true], ["ilvl", true]]);
  assert.equal(p.item.base, "Sapphire Ring");
  assert.ok(uniquesOn("Gold Amulet").includes("Bonemeld"));
});

test("joias: acha os encaixes abertos e não prende o preço no nível do item", async () => {
  const { jewelSockets } = await import("../lib/check.mjs");
  const { priceRows } = await import("../lib/pricecheck.mjs");
  const joia = { name: "Dread Spark", base: "Emerald", rarity: "RARE" };
  const me = { activeSpec: 0, items: { 7: joia }, specs: [{ nodes: [15438, 22613, 50042], sockets: [{ node: 15438, item: 7 }] }] };
  const l = jewelSockets(me);
  assert.deepEqual(l.map((x) => [x.slot, x.item?.name ?? null]), [["Jewel 15438", "Dread Spark"], ["Jewel 22613", null]]);
  assert.ok(l.every((x) => x.near));
  assert.deepEqual(jewelSockets({ activeSpec: 0, items: {}, specs: [{ nodes: [] }] }), []);
  const S = "\n--------\n";
  for (const [cls, name] of [["Jewels", "Ruby"], ["Charms", "Ruby Charm"], ["Life Flasks", "Ultimate Life Flask"]]) {
    const p = await priceRows(`Item Class: ${cls}\nRarity: Normal\n${name}${S}Item Level: 82`);
    assert.equal(p.rows.find((r) => r.key === "ilvl").on, false, name);
  }
  const ring = await priceRows(`Item Class: Rings\nRarity: Normal\nRuby Ring${S}Item Level: 82`);
  assert.equal(ring.rows.find((r) => r.key === "ilvl").on, true);
});

test("mod repetido entra somado no preço, como o jogo mostra", async () => {
  const { priceRows, sumText } = await import("../lib/pricecheck.mjs");
  const S = "\n--------\n";
  const helm = (mods) => `Item Class: Helmets\nRarity: Rare\nBlight Visage\nGladiatorial Helm${S}Quality: +20% (augmented)\nArmour: 628 (augmented)\nEvasion Rating: 570 (augmented)${S}Requires: Level 80, 63 Str, 63 Dex${S}Item Level: 81${S}${mods.join("\n")}`;
  const HY = "38% increased Armour and Evasion", LIFE = "+34 to maximum Life";
  const get = async (t) => Object.fromEntries((await priceRows(t)).rows.map((r) => [r.label, r.value]));
  // sem Alt
  const a = await get(helm([HY, LIFE, "98% increased Armour and Evasion", "+80 to maximum Life", "+147 to maximum Mana", "19.6 Life Regeneration per second"]));
  assert.equal(a["136% increased Armour and Evasion"], 136);
  assert.equal(a["+114 to maximum Life"], 114);
  assert.equal(a["+147 to maximum Mana"], 147);
  // com Alt, cada mod tem seu cabeçalho
  const b = await get(helm(['{ Prefix Modifier "Fencer\'s" (Tier: 3) }', "38(33-38)% increased Armour and Evasion", "+34(33-39) to maximum Life", '{ Prefix Modifier "Unmoving" (Tier: 2) }', "98(92-100)% increased Armour and Evasion"]));
  assert.equal(b["136% increased Armour and Evasion"], 136);
  assert.equal(b["+34 to maximum Life"], 34);
  assert.equal(sumText("Adds 10 to 20 Fire Damage", "Adds 3 to 5 Fire Damage"), "Adds 13 to 25 Fire Damage");
  assert.equal(sumText("1% increased Damage per 10 Strength", "2% increased Damage per 10 Strength"), "3% increased Damage per 10 Strength");
});
test("preço: quem pede caro não puxa a conta; barato parado é o teto", async () => {
  const { estimate, against } = await import("../lib/pricecheck.mjs");
  const now = Date.parse("2026-12-26T12:00:00Z"), at = (h) => new Date(now - h * 3600000).toISOString();
  const L = (ex, h, instant = true) => ({ ex, instant, indexed: at(h) });
  // caso real: 1, 1, 3, 3, 5, 5 e depois só sonhador
  const e = estimate([L(1, 96), L(1, 24), L(3, 96), L(3, 0.05), L(5, 24), L(5, 48), L(67, 30), L(150, 30), L(200, 90), L(375, 90)], { exact: true, total: 25, now });
  assert.ok(e.value === 1 && e.bait === 0 && e.stuck?.ex === 1 && e.top === 375, JSON.stringify(e));
  // barato que acabou de entrar vai sair logo; barato que depende de resposta é isca
  const f = estimate([L(2, 0.5), L(50, 40), L(55, 10), L(60, 10)], { exact: true, now });
  assert.ok(f.value === 50 && f.fresh === 1 && f.trust === "alta", JSON.stringify(f));
  assert.equal(estimate([L(2, 50, false), L(50, 4), L(55, 4)], { exact: true, now }).bait, 1);
  assert.equal(estimate([L(20, 1)], { exact: true, now }).trust, "baixa");
  assert.notEqual(estimate([L(20, 1), L(21, 1), L(22, 1)], { exact: false, now }).trust, "alta");
  const rows = [{ on: true, id: "a", label: "+100 to maximum Life", value: 100 }, { on: true, id: "b", label: "20% increased Rarity of Items found", value: 20 }];
  assert.equal(against(rows, ["+130 to maximum Life", "22% increased Rarity of Items found"]).tag, "better");
  assert.equal(against(rows, ["+100 to maximum Life"]).tag, "less");
  assert.equal(against(rows, ["+98 to maximum Life", "20% increased Rarity of Items found"]).tag, "same");
});
