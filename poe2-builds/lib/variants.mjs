// O que a ascendência e as keystones mudam nos espaços de equipamento. Lido do texto da passiva, não do nome,
// pra continuar valendo se o jogo renomear alguma.
import { game } from "./gamedata.mjs";

const RULES = {
  third: /additional Weapon Set/i, // Master at Arms: Manifold Master
  ring3: /^\+1 Ring Slot/im, // Ritualist: Unfurled Finger
  charm: /^\+1 Charm Slot/im, // Ritualist: Intricate Sigils
  coins: /equip up to 2 Prospero/i, // Assassin: Prospero's Blade
  bodyRunes: /tattoo Runes onto your body/i, // Martial Artist: Runic Meridians
  squire: /Summon Squire/i, // Knight: Esteemed Mentor
  normalBody: /only use a Normal Body Armour/i, // Smith of Kitava: Smith's Masterwork
  staffFocus: /Focus while wielding a Staff/i, // Disciple of Varashta: Instruments of Power
  bowWand: /Wand while wielding a Bow/i, // keystone Arcane Archery
  talismanSceptre: /Sceptre while wielding a Talisman/i, // keystone Lord of the Wilds
  giants: /Two-Handed Axes, Maces and Swords in one hand/i, // keystone Giant's Blood
};
let byNode = null;
const nodeRules = () => {
  if (byNode) return byNode;
  byNode = new Map();
  for (const [id, n] of Object.entries(game().tree.nodes)) {
    const t = (n.s ?? []).join("\n");
    const hit = Object.keys(RULES).filter((k) => RULES[k].test(t));
    if (hit.length) byNode.set(Number(id), hit);
  }
  return byNode;
};
export function rulesOf(b, specIdx = b?.activeSpec) {
  const out = {};
  for (const id of b?.specs?.[specIdx]?.nodes ?? []) for (const k of nodeRules().get(Number(id)) ?? []) out[k] = true;
  return out;
}

// conjuntos de arma: I, II e o III do Master at Arms, com os nomes que o Path of Building usa
export const SETS = ["", " Swap", " Set 3"];
export const baseSlot = (s) => String(s).replace(/ (Swap|Set 3)$/, "");
export const setOf = (s) => (/ Set 3$/.test(s) ? 3 : / Swap$/.test(s) ? 2 : 1);
export const isHand = (s) => /^Weapon [12]( Swap| Set 3)?$/.test(s);
export const inSet = (gear, n) => ({ ...Object.fromEntries(Object.entries(gear).filter(([s]) => !isHand(s))), ...Object.fromEntries(["Weapon 1", "Weapon 2"].filter((h) => gear[h + SETS[n - 1]]).map((h) => [h, gear[h + SETS[n - 1]]])) });

// O seu conjunto I pode ser o II do guia. Acha a ordem que mais casa os tipos de arma e devolve { slot do guia: slot seu }.
const PERMS = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 1, 0], [1, 2, 0], [2, 0, 1]];
export function alignSets(target, mine) {
  const type = (g, s) => g[s]?.itemType ?? null;
  let best = PERMS[0], top = -1;
  for (const p of PERMS) {
    let sc = 0;
    p.forEach((to, from) => ["Weapon 1", "Weapon 2"].forEach((h) => {
      const t = target[h + SETS[from]], m = mine[h + SETS[to]];
      if (t && m) sc += t.rarity === "UNIQUE" && t.name === m.name ? 3 : type(target, h + SETS[from]) === type(mine, h + SETS[to]) ? 2 : 0;
    }));
    if (sc > top) { top = sc; best = p; }
  }
  return Object.fromEntries(best.flatMap((to, from) => ["Weapon 1", "Weapon 2"].map((h) => [h + SETS[from], h + SETS[to]])));
}
export const BODY_RUNES = ["Helmet Rune #1", "Body Armour Rune #1", "Body Armour Rune #2", "Gloves Rune #1", "Boots Rune #1"];
