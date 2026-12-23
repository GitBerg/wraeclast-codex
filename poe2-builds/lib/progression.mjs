import { alignSets } from "./variants.mjs";
import { template, modValue, classifyMod, resistBreakdown, summarizeItems } from "./mods.mjs";
import { game } from "./gamedata.mjs";

const ACTS = [
  [/\bact(?:o)?\s*1\b|\ba1\b/, 1, 16],
  [/\bact(?:o)?\s*2\b|\ba2\b/, 16, 30],
  [/\bact(?:o)?\s*3\b|\ba3\b/, 30, 42],
  [/\bact(?:o)?\s*4\b|\ba4\b/, 42, 52],
  [/\bact(?:o)?\s*5\b|\ba5\b/, 52, 58],
  [/\bact(?:o)?\s*6\b|\ba6\b/, 58, 64],
  [/interlude|interl[uú]dio/, 50, 62],
  [/chase|mirror|\bbis\b|end ?state/, 97, 100],
  [/early ?(?:end ?game|maps?)|endgame inicial|in[ií]cio do endgame/, 65, 79],
  [/mid ?(?:end ?game|maps?)|meio do endgame/, 80, 88],
  [/late ?(?:end ?game|maps?)|fim do endgame/, 89, 100],
  [/campaign|campanha|leveling|levelling/, 1, 60],
  [/early ?map|white ?map|t1|mapas? iniciais/, 62, 75],
  [/\bmap|yellow|red|t1[0-6]|end ?game|final|bis|endgame|pinnacle/, 75, 100],
];

export function stageLevels(title, idx, count) {
  const t = (title ?? "").toLowerCase();
  const lv = /(?:lv|lvl|level|n[ií]vel)\.?\s*(\d{1,3})(?:\s*[-–a]\s*(\d{1,3}))?/.exec(t) ?? /\b(\d{1,2})\s*[-–]\s*(\d{1,3})\b/.exec(t);
  if (lv) return { from: Number(lv[1]), to: Number(lv[2] ?? lv[1]), guessed: false };
  for (const [re, from, to] of ACTS) if (re.test(t)) return { from, to, guessed: true };
  const span = 100 / Math.max(1, count);
  return { from: Math.round(idx * span) || 1, to: Math.round((idx + 1) * span), guessed: true };
}

const SLOT_WEIGHT = {
  Attack: { "Weapon 1": 3, "Weapon 2": 1.2, Gloves: 1.3, "Ring 1": 1.2, "Ring 2": 1.2, Amulet: 1.6, Helmet: 1, "Body Armour": 1.4, Boots: 1.3, Belt: 0.9 },
  Spell: { "Weapon 1": 2.6, "Weapon 2": 1.8, Gloves: 1, "Ring 1": 1.1, "Ring 2": 1.1, Amulet: 1.6, Helmet: 1.1, "Body Armour": 1.5, Boots: 1.3, Belt: 0.9 },
  Minion: { "Weapon 1": 2.2, "Weapon 2": 1.5, Gloves: 1, "Ring 1": 1, "Ring 2": 1, Amulet: 1.4, Helmet: 1.4, "Body Armour": 1.6, Boots: 1.3, Belt: 0.9 },
};

const MOD_WEIGHT = { "skill-level": 3, damage: 1.5, life: 1.3, es: 1.3, resist: 1.1, movement: 2, spirit: 1.4, defence: 0.9, attribute: 0.6, mana: 0.5, loot: 0.1, other: 0.4 };

const REASON = { "skill-level": "+nível de skill", damage: "dano", life: "vida", es: "energy shield", resist: "resistência", movement: "velocidade de movimento", spirit: "spirit", defence: "defesa", attribute: "atributo", mana: "mana" };

const archetype = (build) => (build.mainSkillType === "Minion" ? "Minion" : build.mainSkillType === "Spell" ? "Spell" : "Attack");

export const slotWeight = (build, slot) => SLOT_WEIGHT[archetype(build)][slot] ?? 0.8;

export { MOD_WEIGHT };

export const gearOf = (build, setIdx = build.activeItemSet) => {
  const set = build.itemSets[setIdx] ?? { slots: {} };
  const out = {};
  for (const [slot, id] of Object.entries(set.slots)) if (build.items[id]) out[slot] = build.items[id];
  return out;
};

export function itemScore(item, slot, build) {
  const sw = SLOT_WEIGHT[archetype(build)][slot] ?? 0.8;
  const counts = {};
  let score = 0;
  for (const m of item.explicits) {
    const c = classifyMod(m.text);
    counts[c] = (counts[c] ?? 0) + 1;
    let w = MOD_WEIGHT[c] ?? 0.4;
    if (c === "movement" && slot !== "Boots") w = 0.5;
    score += w;
  }
  if (item.rarity === "UNIQUE") score += 3;
  const reasons = Object.entries(counts).filter(([c]) => REASON[c]).sort((a, b) => (MOD_WEIGHT[b[0]] ?? 0) * b[1] - (MOD_WEIGHT[a[0]] ?? 0) * a[1]).slice(0, 3).map(([c, n]) => (n > 1 ? `${n}× ${REASON[c]}` : REASON[c]));
  if (item.rarity === "UNIQUE") reasons.unshift("único da build");
  return { score: Math.round(score * sw * 10) / 10, reasons };
}

const nodeName = (id) => game().tree.nodes[id];

const specDiff = (prev, cur) => {
  const before = new Set(prev?.nodes ?? []);
  const added = cur.nodes.filter((n) => !before.has(n)).map(nodeName).filter((n) => n && (n.k === "n" || n.k === "k" || n.asc));
  return added.map((n) => ({ name: n.n, kind: n.asc ? "ascendência" : n.k === "k" ? "keystone" : "notável", stats: n.s }));
};

const gemSet = (build, idx) => new Set((build.skillSets[idx]?.groups ?? []).flatMap((g) => g.gems.filter((x) => x.enabled).map((x) => x.name)));

export function stagesFromBuild(build) {
  const count = Math.max(build.specs.length, build.itemSets.length, build.skillSets.length);
  if (count <= 1) return [];
  const stages = [];
  for (let i = 0; i < count; i++) {
    const spec = build.specs[Math.min(i, build.specs.length - 1)];
    const prevSpec = i > 0 ? build.specs[Math.min(i - 1, build.specs.length - 1)] : null;
    const setIdx = Math.min(i, build.itemSets.length - 1);
    const prevSetIdx = i > 0 ? Math.min(i - 1, build.itemSets.length - 1) : -1;
    const title = build.itemSets[setIdx]?.title || spec?.title || build.skillSets[Math.min(i, build.skillSets.length - 1)]?.title || `Etapa ${i + 1}`;
    const lv = stageLevels(title, i, count);
    const gear = gearOf(build, setIdx);
    const prevGear = prevSetIdx >= 0 ? gearOf(build, prevSetIdx) : {};
    const items = Object.entries(gear)
      .filter(([slot, it]) => !prevGear[slot] || prevGear[slot].name !== it.name || prevGear[slot].base !== it.base)
      .map(([slot, it]) => ({ slot, item: it, ...itemScore(it, slot, build) }))
      .sort((a, b) => b.score - a.score);
    const gemsNow = gemSet(build, Math.min(i, build.skillSets.length - 1));
    const gemsBefore = i > 0 ? gemSet(build, Math.min(i - 1, build.skillSets.length - 1)) : new Set();
    stages.push({
      title,
      from: lv.from,
      to: lv.to,
      guessed: lv.guessed,
      items,
      passives: spec && (i === 0 || spec !== prevSpec) ? specDiff(prevSpec && spec !== prevSpec ? prevSpec : null, spec).slice(0, 40) : [],
      points: spec?.nodes.length ?? 0,
      newGems: [...gemsNow].filter((g) => !gemsBefore.has(g)),
    });
  }
  return stages;
}

const BRACKETS = [
  { from: 1, to: 15, title: "Começo da campanha", tips: ["Troque de arma sempre que aparecer uma com mais dano — é o maior ganho de DPS nesse ponto.", "Botas com velocidade de movimento (10%+) assim que der.", "Mantenha as gemas de skill no nível máximo que seu nível permite."] },
  { from: 16, to: 35, title: "Meio da campanha", tips: ["Resistências elementais: comece a juntar em anéis, cinto e botas — não deixe nenhuma negativa.", "Arma nova a cada ~10 níveis; para magia, busque +nível de skills na arma/foco.", "Vida/energy shield em todas as peças de armadura."] },
  { from: 36, to: 55, title: "Fim da campanha", tips: ["Pegue os únicos baratos que a build usa e já estão liberados pelo nível.", "Mire em resistências perto do limite (75%) até o fim da campanha.", "Suportes principais da skill principal ligados e com nível alto."] },
  { from: 56, to: 70, title: "Entrada nos mapas", tips: ["Resistências 75% (fogo, frio, raio) antes dos primeiros mapas.", "Botas 25–30% de velocidade de movimento.", "Arma de endgame inicial: mesma base/classe da build final, com os 2–3 mods de dano principais."] },
  { from: 71, to: 100, title: "Endgame", tips: ["Siga a ordem de compra abaixo: as peças com maior impacto primeiro.", "Use a busca por orçamento para cada slot: ela ordena pela proximidade com o item da build.", "Resistência a caos e defesas extras quando o dano já estiver confortável."] },
];

export function levelPlan(build) {
  const gear = gearOf(build);
  const ranked = Object.entries(gear)
    .filter(([slot]) => !/flask|charm/i.test(slot))
    .map(([slot, item]) => ({ slot, item, ...itemScore(item, slot, build) }))
    .sort((a, b) => b.score - a.score);
  return BRACKETS.map((br) => {
    const unlocks = ranked.filter((r) => r.item.rarity === "UNIQUE" && r.item.levelReq >= br.from && r.item.levelReq <= br.to);
    const levelingSlots = br.to <= 70 ? ranked.filter((r) => r.item.rarity !== "UNIQUE").slice(0, br.to <= 35 ? 3 : 5).map((r) => ({ slot: r.slot, item: r.item, reasons: r.reasons, maxLevel: br.to })) : [];
    return { ...br, unlocks, leveling: levelingSlots };
  });
}

export function buyOrder(build) {
  const gear = gearOf(build);
  return Object.entries(gear)
    .map(([slot, item]) => ({ slot, item, ...itemScore(item, slot, build) }))
    .sort((a, b) => b.score - a.score);
}

export const coverage = (mine, target) => {
  if (!target) return { cov: 1, missing: [] };
  if (!mine) return { cov: 0, rows: target.rarity === "UNIQUE" ? [] : target.explicits.map((m) => ({ text: m.text, need: modValue(m.text) ?? null, have: null, rune: 0, ratio: 0 })), missing: target.rarity === "UNIQUE" ? [target.name] : target.explicits.map((m) => m.text) };
  if (target.rarity === "UNIQUE") return mine.name === target.name ? { cov: 1, missing: [] } : { cov: 0, missing: [target.name] };
  const mineMods = new Map();
  const runeMods = new Map(); // quanto do valor vem de runa (o texto do item mostra separado)
  let mineRes = 0;
  const rows = [];
  for (const m of mine.runes) if (!/^Bonded:/i.test(m)) runeMods.set(template(m), (runeMods.get(template(m)) ?? 0) + (modValue(m) ?? 0));
  for (const m of [...mine.explicits.map((x) => x.text), ...mine.implicits, ...mine.runes]) {
    const r = resistBreakdown(m);
    const ele = r.fire + r.cold + r.lightning + r.chaos;
    if (ele) mineRes += ele;
    else mineMods.set(template(m), (mineMods.get(template(m)) ?? 0) + (modValue(m) ?? 0));
  }
  let total = 0;
  let got = 0;
  let targetRes = 0;
  const missing = [];
  for (const m of target.explicits) {
    const r = resistBreakdown(m.text);
    const ele = r.fire + r.cold + r.lightning + r.chaos;
    if (ele) {
      targetRes += ele;
      continue;
    }
    const w = MOD_WEIGHT[classifyMod(m.text)] ?? 0.4;
    const tv = modValue(m.text);
    const mv = mineMods.get(template(m.text));
    const r1 = (x) => Math.round(x * 10) / 10;
    rows.push({ text: m.text, need: tv ?? null, have: mv === undefined ? null : r1(mv), rune: mv === undefined ? 0 : r1(runeMods.get(template(m.text)) ?? 0), ratio: mv === undefined ? 0 : tv ? Math.max(0, Math.min(1, mv / tv)) : 1 });
    total += w;
    if (mv !== undefined && tv) {
      const ratio = Math.max(0, Math.min(1, mv / tv));
      got += w * ratio;
      if (ratio < 0.7) missing.push(`${m.text} (tem ${Math.round(mv * 10) / 10})`);
    } else if (mv !== undefined) got += w;
    else missing.push(m.text);
  }
  if (targetRes) {
    total += MOD_WEIGHT.resist;
    const ratio = Math.min(1, mineRes / targetRes);
    got += MOD_WEIGHT.resist * ratio;
    rows.push({ text: `${targetRes}% de resistências somadas`, need: targetRes, have: mineRes || null, rune: 0, ratio });
    if (ratio < 0.7) missing.push(`resistências: ${mineRes}% de ${targetRes}%`);
  }
  return { cov: total ? got / total : 1, missing, rows };
};

export function compareWithMe(build, me) {
  const target = gearOf(build);
  const mine = gearOf(me);
  const slots = [];
  const order = alignSets(target, mine); // o seu conjunto I pode ser o II do guia
  for (const [slot, t] of Object.entries(target)) {
    if (/flask|charm/i.test(slot)) continue;
    const mineSlot = order[slot] ?? slot;
    const m = mine[mineSlot];
    const { cov, missing, rows = [] } = coverage(m, t);
    const { score, reasons } = itemScore(t, slot, build);
    const levelOk = (t.levelReq ?? 0) <= me.level;
    slots.push({ slot, mineSlot, mine: m ?? null, target: t, coverage: Math.round(cov * 100), missing, rows, reasons, priority: Math.round(score * (1 - cov) * 10) / 10, levelOk });
  }
  slots.sort((a, b) => b.priority - a.priority);
  const ms = me.stats ?? {};
  const ts = build.stats ?? {};
  const mineSum = summarizeItems(Object.values(mine));
  const checks = [];
  const res = (k, label) => {
    const v = ms[k];
    if (v !== undefined) checks.push({ label, mine: Math.round(v), target: 75, ok: v >= 75, unit: "%" });
  };
  res("FireResist", "Resistência a fogo");
  res("ColdResist", "Resistência a frio");
  res("LightningResist", "Resistência a raio");
  if (ms.ChaosResist !== undefined) checks.push({ label: "Resistência a caos", mine: Math.round(ms.ChaosResist), target: Math.round(ts.ChaosResist ?? 0), ok: ms.ChaosResist >= (ts.ChaosResist ?? 0) * 0.8, unit: "%" });
  const pair = (k, label, ratio = 0.7) => {
    if (ts[k] > 1 && ms[k] !== undefined) checks.push({ label, mine: Math.round(ms[k]), target: Math.round(ts[k]), ok: ms[k] >= ts[k] * ratio });
  };
  pair("Life", "Vida");
  pair("EnergyShield", "Energy Shield");
  pair("TotalEHP", "EHP total");
  pair("Spirit", "Spirit", 1);
  const dpsM = ms.CombinedDPS || ms.FullDPS || ms.TotalDPS;
  const dpsT = ts.CombinedDPS || ts.FullDPS || ts.TotalDPS;
  if (dpsM !== undefined && dpsT) checks.push({ label: "DPS", mine: Math.round(dpsM), target: Math.round(dpsT), ok: dpsM >= dpsT * 0.5 });
  if (ms.EffectiveMovementSpeedMod !== undefined) checks.push({ label: "Velocidade de movimento", mine: Math.round((ms.EffectiveMovementSpeedMod - 1) * 100), target: Math.round(((ts.EffectiveMovementSpeedMod ?? 1.3) - 1) * 100), ok: ms.EffectiveMovementSpeedMod >= (ts.EffectiveMovementSpeedMod ?? 1.3) - 0.05, unit: "%" });
  const sameClass = me.className === build.className;
  const sameAsc = !build.ascendancy || me.ascendancy === build.ascendancy;
  const skillOk = (me.skillSets[me.activeSkillSet]?.groups ?? []).some((g) => g.gems.some((x) => x.name === build.mainSkill));
  const treeT = new Set(build.specs[build.activeSpec]?.nodes ?? []);
  const treeM = new Set(me.specs[me.activeSpec]?.nodes ?? []);
  const keyMissing = [...treeT].filter((n) => !treeM.has(n)).map(nodeName).filter((n) => n && (n.k === "k" || n.k === "n") && !n.asc).map((n) => n.n);
  return { level: me.level, sameClass, sameAsc, skillOk, slots, checks, itemSums: mineSum, missingNotables: keyMissing.slice(0, 30) };
}
