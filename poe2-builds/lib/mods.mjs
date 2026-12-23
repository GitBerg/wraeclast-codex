export const template = (text) => text.toLowerCase().replace(/[+-]?\d+(?:\.\d+)?/g, "#").replace(/[+-]#/g, "#").replace(/\s*\(local\)\s*$/, "").replace(/\s+/g, " ").trim();

export const numbers = (text) => (text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

export const modValue = (text) => {
  const n = numbers(text);
  if (!n.length) return null;
  if (/adds # to #/.test(template(text)) && n.length >= 2) return (n[0] + n[1]) / 2;
  return n[0];
};

const ELE = ["fire", "cold", "lightning"];

export function classifyMod(text) {
  const t = text.toLowerCase();
  if (/to level of all .*skills|to level of all .*gems/.test(t)) return "skill-level";
  if (/movement speed/.test(t)) return "movement";
  if (/to all elemental resistances/.test(t)) return "resist";
  if (/resistances?$/.test(t) && /(fire|cold|lightning|chaos)/.test(t)) return "resist";
  if (/maximum life|life regeneration|life leech|life on kill|to maximum life/.test(t)) return "life";
  if (/energy shield/.test(t)) return "es";
  if (/armour|evasion|deflection|block chance|stun threshold|ailment threshold/.test(t)) return "defence";
  if (/spirit/.test(t)) return "spirit";
  if (/mana/.test(t)) return "mana";
  if (/to (strength|dexterity|intelligence|all attributes)/.test(t)) return "attribute";
  if (/damage|critical|attack speed|cast speed|penetrate|as extra|projectile speed|area of effect|minion|skill effect duration|chain/.test(t)) return "damage";
  if (/rarity|quantity|gold/.test(t)) return "loot";
  return "other";
}

export function resistBreakdown(text) {
  const t = text.toLowerCase();
  const v = modValue(text) ?? 0;
  const out = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
  if (!/resistance/.test(t) || /penetrat|enemies|reduced|ignore/.test(t)) return out;
  if (/all elemental resistances/.test(t)) {
    for (const e of ELE) out[e] += v;
    return out;
  }
  for (const k of Object.keys(out)) if (t.includes(k)) out[k] += v;
  return out;
}

export function summarizeItems(items) {
  const sum = { life: 0, es: 0, mana: 0, spirit: 0, fire: 0, cold: 0, lightning: 0, chaos: 0, movement: 0, skillLevels: 0 };
  for (const it of items) {
    if (!it) continue;
    const mods = [...it.implicits, ...it.explicits.map((m) => m.text), ...it.runes, ...it.enchants];
    for (const m of mods) {
      const t = m.toLowerCase();
      const v = modValue(m) ?? 0;
      const r = resistBreakdown(m);
      for (const k of ["fire", "cold", "lightning", "chaos"]) sum[k] += r[k];
      if (/^# to maximum life$/.test(template(m))) sum.life += v;
      if (/^# to maximum energy shield$/.test(template(m))) sum.es += v;
      if (/^# to maximum mana$/.test(template(m))) sum.mana += v;
      if (/^# to spirit$/.test(template(m))) sum.spirit += v;
      if (/increased movement speed/.test(t)) sum.movement += v;
      if (/to level of all .*skills/.test(t)) sum.skillLevels += v;
    }
  }
  return sum;
}
