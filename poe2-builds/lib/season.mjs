import { alignSets } from "./variants.mjs";
import { template, modValue, classifyMod, resistBreakdown } from "./mods.mjs";
import { uniqueSearch } from "./trade.mjs";
import { buildPlan, runPlan } from "./budget.mjs";
import { coverage, gearOf, slotWeight, MOD_WEIGHT } from "./progression.mjs";
import { engineStatus, swapItems, swapSet } from "./engine.mjs";
import { buildToXml } from "./pobxml.mjs";
import { gainOf } from "./doctor.mjs";

async function engineRank(me, slot, listings, weights) {
  if (!engineStatus().installed || !listings.length) return null;
  try {
    const xml = buildToXml(me);
    const items = listings.map((l) => l.pob ?? "");
    const r = await swapItems(xml, slot, items);
    return listings.map((l, i) => {
      const st = r.results[i]?.stats;
      return st ? gainOf(r.base, st, weights ?? undefined) : null;
    });
  } catch (e) {
    return { error: e.message };
  }
}

// texto de cada oferta vista, pra calcular depois as escolhidas juntas (o navegador só recebe o id)
const seen = new Map();
const keep = (listings) => {
  for (const l of listings) if (l.pob) seen.set(l.id, l.pob);
  while (seen.size > 600) seen.delete(seen.keys().next().value);
};

// Uma oferta por slot, o maior ganho total que cabe no dinheiro (mochila com escolha única).
// Quem quebra requisito fica fora, e a mesma oferta nunca entra em dois slots (dois anéis, duas adagas).
export function pickPlan(slots, budget) {
  if (!(budget > 0)) return [];
  const UNITS = 400;
  const ban = new Set();
  for (let guard = 0; guard < 50; guard++) {
    let best = Array(UNITS + 1).fill(null);
    best[0] = { gain: 0, picks: [] };
    for (const s of slots) {
      const opts = s.listings.filter((l) => l.gain > 0 && l.priceEx != null && l.priceEx <= budget && !l.need && !ban.has(`${s.slot}:${l.id}`));
      const next = best.slice();
      for (let u = 0; u <= UNITS; u++) {
        if (!best[u]) continue;
        for (const l of opts) {
          const spent = best[u].picks.reduce((t, x) => t + x.priceEx, 0) + l.priceEx;
          if (spent > budget) continue;
          const v = Math.min(UNITS, Math.ceil((spent / budget) * UNITS));
          const gain = best[u].gain + l.gain;
          if (!next[v] || gain > next[v].gain) next[v] = { gain, picks: [...best[u].picks, { slot: s.slot, id: l.id, gain: l.gain, priceEx: l.priceEx }] };
        }
      }
      best = next;
    }
    const top = best.filter(Boolean).reduce((a, b) => (b.gain > a.gain + 1e-9 ? b : a));
    const picks = top.picks.sort((a, b) => b.gain / Math.max(1, b.priceEx) - a.gain / Math.max(1, a.priceEx));
    const dup = picks.find((x, i) => picks.findIndex((y) => y.id === x.id) < i);
    if (!dup) return picks;
    const twins = picks.filter((x) => x.id === dup.id).sort((a, b) => a.gain - b.gain);
    ban.add(`${twins[0].slot}:${dup.id}`);
  }
  return [];
}

// Monta a compra e calcula os itens juntos: resistência acima do limite não conta duas vezes.
export async function planHunt({ me, slots, budget, weights }) {
  // com o motor, o ganho de um slot sem cálculo está em outra escala: não dá pra comparar
  const anyEng = slots.some((s) => s.engine);
  let pool = anyEng ? slots.filter((s) => s.engine) : slots;
  let picks = pickPlan(pool, budget);
  const out = () => ({ picks, spent: picks.reduce((t, x) => t + x.priceEx, 0), total: null, engine: false });
  if (!anyEng || !picks.length || !engineStatus().installed) return out();
  try {
    const xml = buildToXml(me);
    for (let round = 0; round < 10 && picks.length; round++) {
      if (picks.some((x) => !seen.has(x.id))) return out();
      const r = await swapSet(xml, picks.map((x) => seen.get(x.id)), picks.map((x) => x.slot));
      if (r.steps.some((s) => !s.stats)) return out();
      let prev = r.base;
      const steps = r.steps.map((s) => { const g = gainOf(prev, s.stats, weights ?? undefined); prev = s.stats; return g; });
      const total = gainOf(r.base, prev, weights ?? undefined);
      // o que não soma nada depois dos outros (ou quebra requisito) sai, e o dinheiro procura outro lugar
      const bad = steps.findIndex((g) => g.score <= 0.05 || g.need);
      if (bad < 0) return { picks: picks.map((x, i) => ({ ...x, eng: steps[i] })), spent: picks.reduce((t, x) => t + x.priceEx, 0), total, engine: true };
      const b = picks[bad];
      pool = pool.map((s) => (s.slot === b.slot ? { ...s, listings: s.listings.filter((l) => l.id !== b.id) } : s));
      if (round >= 2) picks = picks.filter((_, i) => i !== bad);
      else picks = pickPlan(pool, budget);
    }
    return out();
  } catch (e) {
    return { ...out(), error: e.message };
  }
}

const ELEMENTS = [
  ["fire", "FireResist", "fogo"],
  ["cold", "ColdResist", "frio"],
  ["lightning", "LightningResist", "raio"],
];
const ATTRS = [
  ["str", "Str", "ReqStr", "Strength", "Força"],
  ["dex", "Dex", "ReqDex", "Dexterity", "Destreza"],
  ["int", "Int", "ReqInt", "Intelligence", "Inteligência"],
];
const RES_CAP = 75;
const NO_RES_SLOTS = /^Weapon|Flask|Charm/;

const dpsOf = (s) => s.CombinedDPS || s.FullDPS || s.TotalDPS || 0;

export function needsOf(build, me) {
  const ms = me.stats ?? {};
  const ts = build.stats ?? {};
  const list = [];
  const boost = { fire: 0, cold: 0, lightning: 0, chaos: 0, life: 1, es: 1, spirit: 1, str: 0, dex: 0, int: 0, damage: 1, movement: 1 };
  for (const [k, key, pt] of ELEMENTS) {
    if (ms[key] === undefined) continue;
    const gap = Math.max(0, RES_CAP - ms[key]);
    boost[k] = gap ? 1 + Math.min(3, gap / 15) : 0.25;
    list.push({ id: `res-${k}`, kind: "resist", el: k, label: `Resistência a ${pt}`, mine: Math.round(ms[key]), target: RES_CAP, unit: "%", gap: Math.round(gap), severity: Math.min(1, gap / 40), ok: gap === 0 });
  }
  if (ms.ChaosResist !== undefined) {
    const want = Math.max(0, ts.ChaosResist ?? 0);
    const gap = Math.max(0, want - ms.ChaosResist);
    boost.chaos = gap ? 0.8 + Math.min(2, gap / 25) : 0.2;
    list.push({ id: "res-chaos", kind: "resist", el: "chaos", label: "Resistência a caos", mine: Math.round(ms.ChaosResist), target: Math.round(want), unit: "%", gap: Math.round(gap), severity: Math.min(0.6, gap / 60), ok: gap === 0 });
  }
  for (const [k, key, req, , pt] of ATTRS) {
    const need = ms[req] ?? 0;
    if (!need || ms[key] === undefined) continue;
    const gap = Math.max(0, need - ms[key]);
    if (gap) boost[k] = 1.5 + Math.min(2, gap / 20);
    list.push({ id: `attr-${k}`, kind: "attr", attr: k, label: pt, mine: Math.round(ms[key]), target: Math.round(need), gap: Math.round(gap), severity: gap ? 0.9 : 0, ok: gap === 0 });
  }
  const pair = (id, kind, key, label, sevK) => {
    if (!(ts[key] > 1) || ms[key] === undefined) return;
    const ratio = ms[key] / ts[key];
    const gap = Math.max(0, ts[key] - ms[key]);
    if (ratio < 0.95) boost[kind] = 1 + Math.min(2, (1 - ratio) * 2.5);
    list.push({ id, kind, label, mine: Math.round(ms[key]), target: Math.round(ts[key]), gap: Math.round(gap), ratio, severity: Math.max(0, Math.min(1, (1 - ratio) * sevK)), ok: ratio >= 0.9 });
  };
  pair("life", "life", "Life", "Vida", 1.4);
  pair("es", "es", "EnergyShield", "Energy Shield", 1.2);
  pair("spirit", "spirit", "Spirit", "Spirit", 2);
  const dm = dpsOf(ms);
  const dt = dpsOf(ts);
  if (dt && dm !== undefined) {
    const ratio = dm / dt;
    boost.damage = 1 + Math.min(1.5, Math.max(0, 1 - ratio));
    list.push({ id: "dps", kind: "damage", label: "Dano (DPS)", mine: Math.round(dm), target: Math.round(dt), ratio, severity: Math.max(0, Math.min(0.8, (1 - ratio) * 0.8)), ok: ratio >= 0.7, big: true });
  }
  if (ms.EffectiveMovementSpeedMod !== undefined) {
    const mine = Math.round((ms.EffectiveMovementSpeedMod - 1) * 100);
    const want = Math.round(((ts.EffectiveMovementSpeedMod ?? 1.25) - 1) * 100);
    const gap = Math.max(0, want - mine);
    if (gap) boost.movement = 1.5;
    list.push({ id: "move", kind: "movement", label: "Movimento", mine, target: want, unit: "%", gap, severity: Math.min(0.5, gap / 40), ok: gap <= 5 });
  }
  list.sort((a, b) => b.severity - a.severity);
  return { list, boost };
}

const KIND_BOOST = { life: "life", es: "es", spirit: "spirit", damage: "damage", "skill-level": "damage", movement: "movement" };

const RES_TEXT = { fire: "+#% total to Fire Resistance", cold: "+#% total to Cold Resistance", lightning: "+#% total to Lightning Resistance", chaos: "+#% total to Chaos Resistance" };
const RES_PT = { fire: "fogo", cold: "frio", lightning: "raio", chaos: "caos" };
const ATTR_TEXT = { str: "+# to Strength", dex: "+# to Dexterity", int: "+# to Intelligence" };

export function slotEntries(build, slot, target, needs) {
  const entries = [];
  const b = needs.boost;
  const res = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
  for (const m of target?.explicits ?? []) {
    const r = resistBreakdown(m.text);
    if (Object.values(r).some(Boolean)) {
      for (const k of Object.keys(res)) res[k] += r[k];
      continue;
    }
    const v = modValue(m.text);
    if (!v) continue;
    const cls = classifyMod(m.text);
    let imp = MOD_WEIGHT[cls] ?? 0.4;
    if (cls === "movement" && slot !== "Boots") imp = 0.5;
    if (cls === "attribute") {
      const a = /strength/i.test(m.text) ? "str" : /dexterity/i.test(m.text) ? "dex" : /intelligence/i.test(m.text) ? "int" : null;
      imp *= a && b[a] ? b[a] : 1;
    } else imp *= b[KIND_BOOST[cls]] ?? 1;
    entries.push({ text: m.text, tpl: template(m.text), target: Math.abs(v), imp, why: cls });
  }
  if (!NO_RES_SLOTS.test(slot)) {
    for (const k of Object.keys(res)) {
      const gapNeed = needs.list.find((n) => n.id === `res-${k}`)?.gap ?? 0;
      const want = Math.max(res[k], Math.min(gapNeed, 40));
      if (!want) continue;
      entries.push({ res: k, text: `${RES_TEXT[k].replace("#", Math.round(want))}`, label: `resistência a ${RES_PT[k]}`, target: want, imp: MOD_WEIGHT.resist * (b[k] || 0.25), why: "resist" });
    }
    for (const [k, text] of Object.entries(ATTR_TEXT)) {
      const gap = needs.list.find((n) => n.id === `attr-${k}`)?.gap ?? 0;
      if (!gap || entries.some((e) => e.tpl === template(text))) continue;
      entries.push({ text: text.replace("#", Math.min(gap, 30)), tpl: template(text), target: Math.min(gap, 30), imp: 0.9 * b[k], why: "attribute" });
    }
    const lifeNeed = needs.list.find((n) => n.id === "life");
    if (lifeNeed && !lifeNeed.ok && !entries.some((e) => e.why === "life")) entries.push({ text: "+60 to maximum Life", tpl: template("+1 to maximum Life"), target: 60, imp: MOD_WEIGHT.life * b.life * 0.8, why: "life" });
  }
  return entries;
}

const modsOf = (it) => [...(it?.implicits ?? []), ...(it?.explicits ?? []).map((m) => (typeof m === "string" ? m : m.text)), ...(it?.runes ?? []), ...(it?.enchants ?? [])];

export function scoreItem(item, entries) {
  if (!item) return 0;
  const mods = modsOf(item);
  const res = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
  const byTpl = new Map();
  for (const m of mods) {
    const r = resistBreakdown(m);
    for (const k of Object.keys(res)) res[k] += r[k];
    const t = template(m);
    byTpl.set(t, (byTpl.get(t) ?? 0) + Math.abs(modValue(m) ?? 0));
  }
  let score = 0;
  for (const e of entries) {
    const v = e.res ? res[e.res] : byTpl.get(e.tpl) ?? 0;
    if (v > 0 && e.target) score += Math.min(1.3, v / e.target) * e.imp * 100;
  }
  return Math.round(score);
}

// menos de 0,5% não é upgrade: some no arredondamento do cálculo
const worth = (g) => (g && Math.abs(g.score) >= 0.5 ? g.score : 0);
// quem quebra requisito vai pro fim: o ganho só vale se você conseguir usar
const usableFirst = (a, b) => (a.eng?.need ? 1 : 0) - (b.eng?.need ? 1 : 0) || b.gain - a.gain;
const inBudget = (l, budget) => !budget || l.priceEx == null || l.priceEx <= budget * 1.001;

const toEx = (price, rates) => {
  if (!price) return null;
  if (price.currency === "exalted") return price.amount;
  if (price.currency === "divine" && rates?.divine) return price.amount * rates.divine;
  if (price.currency === "chaos" && rates?.chaos) return price.amount * rates.chaos;
  return null;
};


export async function huntSlot({ league, build, me, slot, budget, status = "online", rates, weights: engWeights = null }) {
  const target = gearOf(build)[slot];
  const myGear = gearOf(me);
  const mine = myGear[alignSets(gearOf(build), myGear)[slot] ?? slot] ?? null;
  if (!target) throw Object.assign(new Error(`A build não tem item em ${slot}.`), { status: 400 });
  const needs = needsOf(build, me);
  const sw = slotWeight(build, slot);
  const maxLevel = me.level < 100 ? me.level : undefined;
  if (target.rarity === "UNIQUE") {
    if (mine?.name === target.name) return { slot, unique: true, owned: true, listings: [], target: { name: target.name, base: target.base, rarity: target.rarity } };
    let r = await uniqueSearch(league, target, { maxPrice: budget || undefined, maxLevel, status });
    // nada no orçamento: diz quanto custa o mais barato, em vez de só "nada"
    let cheapest = null;
    if (budget && !r.listings.length) {
      const all = await uniqueSearch(league, target, { maxLevel, status });
      cheapest = all.listings.map((l) => ({ price: l.price, priceEx: toEx(l.price, rates) })).filter((l) => l.price)[0] ?? null;
      r = { ...all, listings: [] };
    }
    keep(r.listings);
    const gain = Math.round(100 * sw * 1.3);
    const eng = await engineRank(me, slot, r.listings, engWeights);
    const engOk = Array.isArray(eng) && eng.some(Boolean);
    return { slot, queryId: r.id, unique: true, url: r.url, total: r.total, cheapest, engine: engOk, engineError: eng?.error, target: { name: target.name, base: target.base, rarity: target.rarity }, mineScore: 0, targetScore: gain, listings: r.listings.map((l, i) => ({ ...l, pob: undefined, eng: engOk ? eng[i] : null, gain: engOk ? worth(eng[i]) : gain, priceEx: toEx(l.price, rates) })).filter((l) => inBudget(l, budget)).sort(usableFirst) };
  }
  const entries = slotEntries(build, slot, target, needs);
  // Mesmo motor da aba Orçamento: afixos do item da build (qualquer base do tipo), resistências/vida/atributos
  // pelos totais pseudo do trade (poucos filtros = o trade aceita), com plano B/C se recusar ou vier vazio.
  // O que te falta (needs) ganha mais importância.
  const plan = await buildPlan(target);
  const need = new Set(entries.map((e) => e.why));
  for (const row of plan.rows) {
    if (row.mode === "need" && row.kind !== "equip") row.mode = "score";
    if (need.has("resist") && row.group === "resist") row.imp = 3;
    if (need.has("life") && row.key === "p:life") row.imp = 3;
    if (need.has("attribute") && row.key === "p:attr") row.imp = Math.max(row.imp, 2);
  }
  const r = await runPlan(league, plan, { status, maxLevel, maxPriceEx: budget || undefined, minScorePct: 0, baseMode: "category", count: 20 }, rates);
  keep(r.listings);
  const mineScore = scoreItem(mine, entries);
  const targetScore = scoreItem(target, entries) || 1;
  // % "do item da build": a mesma conta do boneco de equipamento (pra bater nos dois lugares)
  const covOf = (it) => Math.round(coverage(it, target).cov * 100);
  const asItem = (l) => ({ rarity: /unique/i.test(l.rarity) || l.rarity === 3 ? "UNIQUE" : "RARE", name: l.name, base: l.base, implicits: l.implicits ?? [], runes: l.runes ?? [], explicits: (l.explicits ?? []).map((t) => ({ text: t })) });
  const minePct = mine ? covOf(mine) : 0;
  const eng = await engineRank(me, slot, r.listings, engWeights);
  const engOk = Array.isArray(eng) && eng.some(Boolean);
  return {
    engine: engOk,
    engineError: eng?.error,
    slot,
    queryId: r.id,
    url: r.url,
    total: r.total,
    unmatched: r.unmatched,
    strategyNote: r.strategyNote,
    target: { name: target.name, base: target.base, rarity: target.rarity },
    entries: entries.map((e) => ({ text: e.label ?? e.text, imp: Math.round(e.imp * 100) / 100, why: e.why })),
    mineScore,
    targetScore,
    minePct,
    listings: r.listings.map((l, i) => {
      const sc = scoreItem(l, entries);
      const e = engOk ? eng[i] : null;
      return { ...l, pob: undefined, eng: e, score: sc, pctTarget: covOf(asItem(l)), fitPct: Math.round((sc / targetScore) * 100), gain: engOk ? worth(e) : Math.round((sc - mineScore) * sw), priceEx: toEx(l.price, rates) };
    }).filter((l) => inBudget(l, budget)).sort(usableFirst),
  };
}
