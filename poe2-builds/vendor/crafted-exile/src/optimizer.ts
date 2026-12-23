// Craft planner / optimiser.
//
// Given a base + item level + a target (list of wanted modifiers, or "make this copied item"),
// it searches over a family of crafting strategies and estimates, by Monte-Carlo simulation
// with current prices, which one reaches the target cheapest.
//
// A strategy is a *policy*: at every step it looks at the item, works out which target mods
// are already there ("good"), which mods are in the way ("junk"), and picks the next currency
// the way a careful player would (exalt with a side omen into an open side that still needs a
// mod, annul/chaos the junk on a full side, use an essence for a guaranteed mod...). The
// optimiser tunes the policy's knobs: how to start, which currency tier, omens or not, how to
// remove junk, how many good mods to collect on the magic item before regal.

import type { GameData } from './data';
import { OMEN_BY_ID, essenceKind } from './crafting';
import { Item, ModRoll, counts, maxAffixes, newItem, sideOf } from './item';
import { CraftEngine, CraftSession } from './session';
import { DEFAULT_PRICES, PriceTable, priceOf, totalCost } from './prices';
import { makeRng } from './rng';
import { ModCond, modMatches } from './sim';

// ---------------------------------------------------------------- target analysis
export interface PlanTarget { conds: ModCond[] }

interface CondInfo {
  cond: ModCond;
  side: 0 | 1 | -1; // which side matching modifiers live on
  mods: number[]; // pool modifiers that satisfy it
  desecratedOnly: boolean;
  magicEss: string[]; // magic->rare essences that guarantee it
  rareEss: string[]; // perfect/corrupted essences & alloys (remove 1 + add) that guarantee it
  chance: number; // weight share among its side's pool (rough difficulty)
}

export interface TargetInfo { infos: CondInfo[]; problems: string[] }

function modSatisfies(gd: GameData, base: number, mi: number, c: ModCond): boolean {
  const it: Item = { base, ilvl: 100, rarity: 'rare', quality: 0, implicits: [], mods: [{ m: mi, v: gd.mods[mi].r.map((r) => r[1]) }], enchants: [] };
  return modMatches(gd, it, 0, c);
}

export function analyseTarget(gd: GameData, base: number, ilvl: number, t: PlanTarget): TargetInfo {
  const page = gd.page(base);
  const problems: string[] = [];
  const sideW: [number, number] = [0, 0];
  for (const [i, w] of page.pool) if (gd.mods[i].l <= ilvl) sideW[gd.mods[i].g === 'prefix' ? 0 : 1] += w;
  const infos = t.conds.map((cond) => {
    const fromPool = page.pool.filter(([i]) => gd.mods[i].l <= ilvl && modSatisfies(gd, base, i, cond));
    const fromDes = page.des.filter(([i]) => gd.mods[i].l <= ilvl && modSatisfies(gd, base, i, cond));
    const mods = [...fromPool.map(([i]) => i), ...fromDes.map(([i]) => i)];
    const sides = new Set(mods.map((i) => (gd.mods[i].g === 'prefix' ? 0 : 1)));
    const side = sides.size === 1 ? ([...sides][0] as 0 | 1) : -1;
    const ess = Object.entries(page.ess).filter(([, mi]) => modSatisfies(gd, base, mi, cond)).map(([n]) => n);
    const w = fromPool.reduce((s, [, x]) => s + x, 0);
    if (!mods.length) problems.push(`Nothing on this base/item level can roll: ${describeCond(gd, cond)}`);
    return {
      cond, side, mods,
      desecratedOnly: !fromPool.length && fromDes.length > 0,
      magicEss: ess.filter((n) => essenceKind(n) === 'magic'),
      rareEss: ess.filter((n) => essenceKind(n) === 'rare'),
      chance: side >= 0 ? w / (sideW[side as 0 | 1] || 1) : 0,
    } as CondInfo;
  });
  const [mp, ms] = gd.bases[base].cat === 'jewel' ? [2, 2] : [3, 3];
  if (infos.filter((x) => x.side === 0).length > mp) problems.push(`Target needs more than ${mp} prefixes`);
  if (infos.filter((x) => x.side === 1).length > ms) problems.push(`Target needs more than ${ms} suffixes`);
  return { infos, problems };
}

export type { CondInfo };

/** Resolve loose text ("maximum life") to the single best-matching modifier family on this base:
 *  the shortest modifier text that contains it (so "maximum life" -> "+# to maximum Life",
 *  not "Recover #% of maximum Life on Kill"). */
export function resolveText(gd: GameData, base: number, text: string, minTier?: number): ModCond {
  const q = text.toLowerCase();
  let best: { t: string; f: string; g: string; i: number } | null = null;
  for (const [i] of gd.page(base).pool) {
    const m = gd.mods[i];
    if (!m.t.toLowerCase().includes(q)) continue;
    if (!best || m.t.length < best.t.length) best = { t: m.t, f: m.f[0], g: m.g, i };
  }
  if (!best) return { text, minTier };
  return { family: best.f, norm: gd.norm(best.i), side: best.g === 'prefix' ? 'prefix' : 'suffix', minTier };
}
export function describeCond(gd: GameData, c: ModCond): string {
  const what = (c.text ?? c.norm ?? c.family ?? c.id ?? 'modifier').replace(/\{\d+\}/g, '#').replace(/\n/g, ' / ');
  return `${what}${c.minTier ? ` (tier ${c.minTier} or better)` : ''}`;
}

/** Turn a (pasted) item into a target: every explicit modifier at its tier or better. */
export function targetFromItem(gd: GameData, it: Item, tierSlack = 0): PlanTarget {
  const page = gd.bases[it.base].p;
  const conds: ModCond[] = [];
  for (const r of it.mods) {
    if (r.m < 0) continue;
    const m = gd.mods[r.m];
    const t = gd.tier(page, r.m);
    conds.push({
      family: m.f[0], norm: gd.norm(r.m),
      side: m.g === 'prefix' ? 'prefix' : m.g === 'suffix' ? 'suffix' : undefined,
      minTier: t ? Math.min(t.of, t.tier + tierSlack) : undefined,
    });
  }
  return { conds };
}

// ---------------------------------------------------------------- policy
export type StartKind = 'transmute' | 'gtransmute' | 'ptransmute' | 'alch' | `ess:${string}`;
export interface PlanParams {
  start: StartKind;
  tier: '' | 'g' | 'p'; // aug / regal / exalt tier
  chaosTier: '' | 'g' | 'p'; // chaos tier (when chaos is used to remove junk)
  omens: boolean; // side omens when ADDING (exaltation, necromancy, coronation): usually cheap
  omRem: boolean; // side omens when REMOVING (annulment, erasure, crystallisation): usually expensive
  ban?: string[]; // omens without a known price: never used
  scrap: number; // stuck with junk on a needed side and fewer good mods than this: start over on a fresh base
  aug1?: boolean; // magic item: give a bad first mod a second chance with an Augmentation, and accept one junk mod next to a good one
  forge: 0 | 1 | 2 | 3; // finish with Forgemarks: 1 normal, 2 Greater, 3 Perfect (0 = never)
  forgeAt: number; // go to the Reforging Bench when at most this many target mods are missing
  remove: 'annul' | 'chaos' | 'whittle';
  magicGood: 1 | 2; // target mods wanted on the magic item before upgrading to rare
  rareEss: boolean; // use perfect/corrupted essences & alloys for guaranteed mods
  rebase: boolean; // throw bad magic/alch results away and start on a fresh base instead of annulling
  bone?: '' | 'preserved' | 'ancient'; // desecrate to fill a normal target mod too (choose 1 of 3)
  boneAt?: number; // ...when at most this many target mods are missing
  boneOm?: boolean; // Necromancy omen with that bone (often dearer than the bone itself)
  light?: boolean; // desecrated mod missed: Annul + Omen of Light and desecrate again
  frac?: 0 | 1 | 2; // lock a good mod with a Fracturing Orb once this many are on the item (0 = never)
  alchKeep: 1 | 2; // with an Alchemy start: target mods required to keep the item
}

interface Assignment { good: Set<number>; unmet: CondInfo[] }

export function assign(gd: GameData, it: Item, infos: CondInfo[]): Assignment {
  const good = new Set<number>();
  const unmet: CondInfo[] = [];
  // hardest conditions first so a mod that could satisfy two conds goes where it is needed most
  for (const ci of [...infos].sort((a, b) => a.mods.length - b.mods.length)) {
    const i = it.mods.findIndex((r, k) => !good.has(k) && !r.un && r.m >= 0 && modMatches(gd, it, k, ci.cond));
    if (i >= 0) good.add(i); else unmet.push(ci);
  }
  return { good, unmet };
}

const SIDE_OMEN = {
  exalt: ['sinistral_exaltation', 'dextral_exaltation'],
  regal: ['sinistral_coronation', 'dextral_coronation'],
  annul: ['sinistral_annulment', 'dextral_annulment'],
  chaos: ['sinistral_erasure', 'dextral_erasure'],
  ess: ['sinistral_crystallisation', 'dextral_crystallisation'],
  bone: ['sinistral_necromancy', 'dextral_necromancy'],
} as const;

const BONES: Record<string, string> = { weapon: 'preserved_jawbone', quiver: 'preserved_jawbone', armour: 'preserved_rib', jewellery: 'preserved_collarbone', jewel: 'preserved_cranium' };

export interface PolicyAction { c: string; o?: string[]; p?: number }

/** Forgemark material (kind 1..3) for this base */
export function forgeMaterial(gd: GameData, base: number, kind: 1 | 2 | 3): string {
  const b = gd.bases[base];
  if (b.c === 'Jewel') return 'raw_bloodstone';
  if (b.c === 'Ring' || b.c === 'Amulet') return ['vermilion_gold', 'auric_gold', 'eternal_gold'][kind - 1];
  if (b.cat === 'armour' || b.c === 'Belt') return ['scarlet_hide', 'incurable_hide', 'undying_hide'][kind - 1];
  return ['crimson_iron', 'sanguine_iron', 'sovereign_iron'][kind - 1];
}

export function nextAction(eng: CraftEngine, it: Item, infos: CondInfo[], P: PlanParams): PolicyAction | null {
  const gd = eng.gd;
  if (it.corrupted || it.sanctified || it.mirrored) return null;
  const { good, unmet } = assign(gd, it, infos);
  if (!unmet.length) return null;
  const ok = (a: PolicyAction) => {
    if (a.o && P.ban?.length) { const o = a.o.filter((x) => !P.ban!.includes(x)); a = { ...a, o: o.length ? o : undefined }; }
    return eng.check(it, a.c, a.o ?? []) ? null : a;
  };
  const t = P.tier;
  const junkIdx = it.mods.map((_, i) => i).filter((i) => !good.has(i) && !it.mods[i].fr);
  const sideOfIdx = (i: number) => sideOf(gd, it.mods[i]);

  if (it.rarity === 'normal') {
    if (P.start === 'alch') return ok({ c: 'alch' });
    if (P.start.startsWith('ess:')) return ok({ c: 'transmute' });
    return ok({ c: P.start });
  }

  if (it.rarity === 'magic') {
    const essName = P.start.startsWith('ess:') ? P.start.slice(4) : null;
    if (essName) {
      // a mod that shares the essence's family would block the essence: treat it as junk
      const em = gd.page(it.base).ess[essName];
      const ef = em !== undefined ? gd.mods[em].f : [];
      it.mods.forEach((r, i) => { if (r.m >= 0 && gd.mods[r.m].f.some((f) => ef.includes(f)) && !junkIdx.includes(i)) { junkIdx.push(i); good.delete(i); } });
    }
    if (junkIdx.length && P.rebase) {
      if (!P.aug1) return { c: 'rebase' };
      if (it.mods.length === 1) return ok({ c: t + 'aug' }) ?? ok({ c: 'aug' }) ?? { c: 'rebase' };
      if (good.size < P.magicGood) return { c: 'rebase' };
      junkIdx.length = 0; // one good + one junk is good enough to go rare
    }
    if (junkIdx.length) {
      // annul the junk; with one good + one junk the omen makes it deterministic
      const js = sideOfIdx(junkIdx[0]);
      const o = P.omRem && good.size > 0 && js >= 0 ? [SIDE_OMEN.annul[js as 0 | 1]] : undefined;
      if (good.size === 0 && it.mods.length === 1 && !essName) return ok({ c: t + 'aug' }) ?? ok({ c: 'annul' });
      return ok({ c: 'annul', o });
    }
    if (it.mods.length < 2 && good.size < P.magicGood && unmet.some((u) => u.side === -1 || openSideMagic(gd, it, u.side))) return ok({ c: t + 'aug' }) ?? ok({ c: 'aug' });
    if (essName) {
      const a = ok({ c: 'ess:' + essName });
      if (a) return a; // otherwise (its mod is already on the item, no room...) fall back to a regal
    }
    // regal: steer to the side that still needs mods
    const needSides = new Set(unmet.map((u) => u.side));
    let o: string[] | undefined;
    if (P.omens && needSides.size === 1 && !needSides.has(-1)) o = [SIDE_OMEN.regal[[...needSides][0] as 0 | 1]];
    return ok({ c: t + 'regal', o }) ?? ok({ c: 'regal', o }) ?? ok({ c: 'regal' });
  }

  if (it.rarity !== 'rare') return null;
  if (P.start === 'alch' && P.rebase && good.size < P.alchKeep && it.mods.length === 4 && !it.mods.some((r) => r.fr)) return { c: 'rebase' };
  const [mp, ms] = maxAffixes(gd, it);
  const [p, s] = counts(gd, it);
  const open: [boolean, boolean] = [p < mp, s < ms];

  // reveal pending desecrations first
  if (it.mods.some((r) => r.un)) return ok({ c: 'reveal', p: -1 });

  // a junk mod got locked by the Fracturing Orb: the item is lost
  if (P.frac && it.mods.some((r, i) => r.fr && !r.fm && !good.has(i))) return { c: 'rebase' };
  if (P.frac && good.size >= P.frac && !it.mods.some((r) => r.fr)) { const a = ok({ c: 'fracture' }); if (a) return a; }

  // Forgemarks: marks already on the item -> keep marking the junk that shares a side with a missing mod, then reforge
  const marked = it.mods.some((r) => r.fm && r.fm < 4);
  if (P.forge && !it.mods.some((r) => r.fr) && (marked || unmet.length <= P.forgeAt)) {
    const mat = forgeMaterial(gd, it.base, P.forge as 1 | 2 | 3);
    const need = new Set(unmet.filter((u) => !u.desecratedOnly).map((u) => u.side));
    const j = junkIdx.find((i) => it.mods[i].m >= 0 && !it.mods[i].fm && (need.has(-1) || need.has(sideOfIdx(i) as 0 | 1)));
    if (j !== undefined && need.size) { const a = ok({ c: mat, p: j }); if (a) return { ...a, p: j }; }
    if (marked) return ok({ c: 'reforge' });
  }

  // 1) a missing mod whose side has room -> add it
  const addable = unmet.filter((u) => (u.side === -1 ? open[0] || open[1] : open[u.side as 0 | 1]));
  if (addable.length) {
    const u = addable[0];
    if (u.desecratedOnly) {
      const bone = BONES[gd.bases[it.base].cat];
      if (bone && !it.mods.some((r) => r.ds)) {
        const o = P.omens && u.side >= 0 && open[0] && open[1] ? [SIDE_OMEN.bone[u.side as 0 | 1]] : undefined;
        const a = ok({ c: bone, o });
        if (a) return a;
      }
    }
    if (P.bone && unmet.length <= (P.boneAt ?? 1) && !it.mods.some((r) => r.ds)) {
      const base = BONES[gd.bases[it.base].cat], id = base && (P.bone === 'ancient' ? base.replace('preserved', 'ancient') : base);
      const steer = P.boneOm && u.side >= 0 && open[0] && open[1] && !unmet.some((x) => x.side !== u.side);
      const a = id && eng.byId.has(id) ? ok({ c: id, o: steer ? [SIDE_OMEN.bone[u.side as 0 | 1]] : undefined }) : null;
      if (a) return a;
    }
    const otherOpen = u.side >= 0 && open[u.side === 1 ? 0 : 1];
    const otherNeeds = unmet.some((x) => x !== u && x.side !== u.side);
    const o = P.omens && u.side >= 0 && otherOpen && !otherNeeds ? [SIDE_OMEN.exalt[u.side as 0 | 1]] : undefined;
    if (P.rareEss && u.rareEss.length && junkIdx.length) {
      // guaranteed mod, removing junk (crystallisation omen picks the junk side)
      const js = sideOfIdx(junkIdx[0]);
      const allJunkOneSide = js >= 0 && junkIdx.every((i) => sideOfIdx(i) === js) && ![...good].some((i) => sideOfIdx(i) === js);
      const a = ok({ c: 'ess:' + u.rareEss[0], o: P.omRem && allJunkOneSide ? [SIDE_OMEN.ess[js as 0 | 1]] : undefined });
      if (a) return a;
    }
    return ok({ c: t + 'exalt', o }) ?? ok({ c: 'exalt', o }) ?? ok({ c: 'exalt' });
  }

  // 2) the side we need is full: make room by removing junk there
  const u = unmet[0];
  const sideNeeded: 0 | 1 = u.side === -1 ? (junkIdx.length ? (sideOfIdx(junkIdx[0]) as 0 | 1) : 0) : u.side;
  const junkHere = junkIdx.filter((i) => sideOfIdx(i) === sideNeeded);
  if (!junkHere.length) return P.scrap || P.forge ? { c: 'rebase' } : null; // nothing left to remove on that side
  const goodHere = [...good].some((i) => sideOfIdx(i) === sideNeeded);
  if (P.scrap && good.size < P.scrap) return { c: 'rebase' };
  if (P.light && P.bone && junkHere.some((i) => it.mods[i].ds)) { const a = ok({ c: 'annul', o: ['light'] }); if (a?.o) return a; }
  const so = P.omRem ? sideNeeded : undefined;
  if (P.rareEss && u.rareEss.length) {
    const a = ok({ c: 'ess:' + u.rareEss[0], o: so !== undefined ? [SIDE_OMEN.ess[so]] : undefined });
    if (a) return a;
  }
  if (P.remove === 'whittle') {
    const cand = it.mods.map((_, i) => i).filter((i) => !it.mods[i].fr && sideOfIdx(i) === sideNeeded);
    const lvl = (i: number) => (it.mods[i].m >= 0 ? gd.mods[it.mods[i].m].l : 0);
    const lo = Math.min(...cand.map(lvl));
    if (cand.filter((i) => lvl(i) === lo).every((i) => !good.has(i))) {
      const o = ['whittling', ...(so !== undefined ? [SIDE_OMEN.chaos[so]] : [])];
      const a = ok({ c: P.chaosTier + 'chaos', o }) ?? ok({ c: 'chaos', o });
      if (a) return a;
    }
  }
  if (P.remove === 'annul' || (P.remove === 'whittle' && goodHere)) {
    return ok({ c: 'annul', o: so !== undefined ? [SIDE_OMEN.annul[so]] : undefined }) ?? ok({ c: 'annul' });
  }
  return ok({ c: P.chaosTier + 'chaos', o: so !== undefined ? [SIDE_OMEN.chaos[so]] : undefined }) ?? ok({ c: 'chaos' });
}

function openSideMagic(gd: GameData, it: Item, side: 0 | 1) {
  const [p, s] = counts(gd, it);
  return side === 0 ? p < 1 : s < 1;
}

// ---------------------------------------------------------------- simulation
export function runPlan(eng: CraftEngine, start: Item, infos: CondInfo[], P: PlanParams, seed: number, maxActions = 1500, prices?: PriceTable, costCap = Infinity, fast = true) {
  const ses = new CraftSession(eng, start, seed);
  ses.fast = fast;
  let cost = 0;
  const priceCache = new Map<string, number>();
  const pr = (n: string) => { let v = priceCache.get(n); if (v === undefined) { v = prices ? priceOf(prices, n) ?? 0 : 0; priceCache.set(n, v); } return v; };
  for (let k = 0; k < maxActions; k++) {
    if (cost > costCap) break;
    const a = nextAction(eng, ses.item, infos, P);
    if (!a) break;
    const extra: { p?: number } = {};
    if (a.p !== undefined && a.c !== 'reveal') extra.p = a.p;
    if (a.c === 'reveal') {
      // choose the option that satisfies an unmet condition
      const opts = ses.revealChoices();
      const { unmet } = assign(eng.gd, ses.item, infos);
      let pick = 0;
      opts.forEach((mi, i) => { if (unmet.some((u) => u.mods.includes(mi))) pick = i; });
      extra.p = pick;
    }
    try {
      const st = ses.apply(a.c, a.o ?? [], extra);
      if (prices) for (const u of st.used) cost += pr(u);
    } catch { break; }
  }
  const success = assign(eng.gd, ses.item, infos).unmet.length === 0;
  return { session: ses, success };
}

export interface PlanResult {
  params: PlanParams;
  label: string;
  steps: string[];
  runs: number;
  successRate: number;
  costPerSuccessEx: number; // expected spend per finished item (failed attempts included)
  medianEx: number;
  p90Ex: number;
  avgActions: number;
  avgUsage: Record<string, number>; // per finished item
  sampleSeed?: number; // a successful run, to replay in the UI
  costs: number[]; // cost of each finished item, sorted
  spent: number; // everything spent, failures included
  missing: string[]; // currencies used without a known price (cost is understated)
}

export function evaluate(eng: CraftEngine, start: Item, infos: CondInfo[], P: PlanParams, runs: number, seed: number, prices: PriceTable, maxActions = 1500, costCap = Infinity): PlanResult {
  const rng = makeRng(seed, 0, 99);
  let succ = 0, spent = 0, actions = 0;
  const costs: number[] = [];
  const usage: Record<string, number> = {};
  const missing = new Set<string>();
  let sampleSeed: number | undefined;
  const basePrice = start.rarity === 'normal' ? priceOf(prices, 'Fresh base') ?? 0 : 0;
  for (let r = 0; r < runs; r++) {
    const sd = (rng.next() * 2 ** 32) >>> 0;
    const { session, success } = runPlan(eng, start, infos, P, sd, maxActions, prices, costCap);
    const pc = session.pathCost();
    const tc = totalCost(prices, pc);
    for (const k of tc.missing) missing.add(k);
    const c = tc.ex + basePrice;
    spent += c; actions += session.steps.length;
    for (const [k, v] of Object.entries(pc)) usage[k] = (usage[k] ?? 0) + v;
    if (success) { succ++; costs.push(c); if (sampleSeed === undefined) sampleSeed = sd; }
  }
  costs.sort((a, b) => a - b);
  const per = succ ? 1 / succ : 0;
  for (const k of Object.keys(usage)) usage[k] *= per;
  return {
    params: P, label: labelFor(eng.gd, P), steps: describePlan(eng.gd, P, infos),
    runs, successRate: succ / runs,
    costPerSuccessEx: succ ? spent / succ : Infinity,
    medianEx: costs[Math.floor(costs.length / 2)] ?? Infinity,
    p90Ex: costs[Math.floor(costs.length * 0.9)] ?? Infinity,
    avgActions: actions / runs, avgUsage: usage, sampleSeed, costs, spent, missing: [...missing],
  };
}

// ---------------------------------------------------------------- search
export interface OptimiseRequest {
  base: number;
  ilvl: number;
  target: PlanTarget;
  start?: Item; // defaults to a fresh normal item
  prices?: PriceTable;
  seed?: number;
  quick?: boolean;
}

export function candidates(gd: GameData, base: number, info: TargetInfo, quick = false, prices?: PriceTable, ilvl = 82): PlanParams[] {
  const priced = (n: string) => !prices || priceOf(prices, n) !== undefined;
  const ban = Object.values(SIDE_OMEN).flat().filter((o) => !priced(OMEN_BY_ID.get(o)!.name)) as string[];
  if (!priced('Omen of Whittling')) ban.push('whittling');
  const n = info.infos.length;
  const starts: StartKind[] = ['transmute', 'alch'];
  const essSeen = new Set<string>();
  for (const ci of info.infos) for (const e of ci.magicEss) if (!essSeen.has(e) && priced(e)) { essSeen.add(e); starts.push(`ess:${e}`); }
  if (!quick) starts.push('ptransmute');
  const anyRareEss = info.infos.some((ci) => ci.rareEss.some(priced));
  const canWhittle = !ban.includes('whittling');
  const forges: [PlanParams['forge'], number][] = [[0, 0]];
  const cls = gd.bases[base];
  if (cls.cat !== 'flask' && cls.cat !== 'charm' && info.infos.some((c) => !c.desecratedOnly)) {
    for (const k of [1, 2, 3] as const) {
      if (k === 1 && ilvl > 64) continue;
      if (cls.c === 'Jewel' && k > 1) continue;
      const def = forgeMaterial(gd, base, k);
      const nm = FORGE_NAME[def];
      if (!priced(nm)) continue;
      forges.push([k, 1]);
      if (n > 1) forges.push([k, 2]);
      if (n > 2 && k === 1) forges.push([k, 3]);
    }
  }
  const scraps = [...new Set([0, n, Math.max(1, n - 1)])];
  const out: PlanParams[] = [];
  const omenSets: [boolean, boolean][] = [[true, false], [false, false], [true, true]];
  for (const start of starts) for (const tier of (quick ? ['', 'g'] : ['', 'g', 'p']) as PlanParams['tier'][]) {
    if (tier && !priced(tier === 'g' ? 'Greater Exalted Orb' : 'Perfect Exalted Orb')) continue;
    for (const [omens, omRem] of omenSets) for (const [forge, forgeAt] of forges) for (const scrap of scraps) {
      const removals: [PlanParams['remove'], PlanParams['chaosTier']][] = scrap >= n ? [['annul', '']] : [['annul', ''], ['chaos', '']];
      if (scrap < n && canWhittle && !quick) removals.push(['whittle', '']);
      if (scrap < n && tier && !quick) removals.push(['chaos', tier]);
      if (scrap >= n && omRem) continue;
      const keeps: [1 | 2, boolean, 1 | 2][] = start === 'alch'
        ? [[1, false, 1], [1, true, 1], ...(n > 1 ? [[1, true, 2]] as [1 | 2, boolean, 1 | 2][] : [])]
        : [[1, true, 1], ...(n > 1 ? [[2, true, 1]] as [1 | 2, boolean, 1 | 2][] : []), ...(quick ? [] : [[1, false, 1]] as [1 | 2, boolean, 1 | 2][])];
      for (const [remove, chaosTier] of removals) for (const [magicGood, rebase, alchKeep] of keeps) for (const rareEss of anyRareEss ? [false, true] : [false]) {
        out.push({ start, tier, chaosTier, omens, omRem, ban, remove, magicGood, rareEss, rebase, alchKeep, scrap, forge, forgeAt });
      }
    }
  }
  return out;
}

const FORGE_NAME: Record<string, string> = {
  raw_bloodstone: 'Raw Bloodstone', vermilion_gold: 'Vermilion Gold', auric_gold: 'Auric Gold', eternal_gold: 'Eternal Gold',
  scarlet_hide: 'Scarlet Hide', incurable_hide: 'Incurable Hide', undying_hide: 'Undying Hide',
  crimson_iron: 'Crimson Iron', sanguine_iron: 'Sanguine Iron', sovereign_iron: 'Sovereign Iron',
};

/** Successive halving: cheap screening of every candidate, then more runs on the best ones. */
export function* optimiseSteps(eng: CraftEngine, req: OptimiseRequest): Generator<{ done: number; total: number; best: PlanResult[] }, PlanResult[]> {
  const gd = eng.gd;
  const prices = req.prices ?? DEFAULT_PRICES;
  const info = analyseTarget(gd, req.base, req.ilvl, req.target);
  if (info.problems.length) throw new Error(info.problems.join('\n'));
  const start = req.start ?? newItem(gd, req.base, req.ilvl);
  let pool = candidates(gd, req.base, info, req.quick, prices, req.ilvl).map((params) => ({ params, res: null as PlanResult | null }));
  const rounds = req.quick ? [12, 80] : [16, 80, 400];
  const keep = [0.2, 0.25, 1];
  const total = pool.length + Math.ceil(pool.length * keep[0]) + Math.ceil(pool.length * keep[0] * keep[1]);
  let done = 0;
  let bestCost = Infinity;
  for (let r = 0; r < rounds.length; r++) {
    for (const c of pool) {
      // single attempts costing far more than the best strategy's expected cost are abandoned
      const cap = isFinite(bestCost) && r < rounds.length - 1 ? bestCost * 12 : Infinity;
      c.res = evaluate(eng, start, info.infos, c.params, rounds[r], (req.seed ?? 1) + r * 7919, prices, 2500, cap);
      if (r > 0 || c.res.successRate >= 0.5) bestCost = Math.min(bestCost, c.res.costPerSuccessEx);
      done++;
      if (done % 4 === 0) yield { done, total, best: rank(pool.map((x) => x.res!).filter(Boolean)).slice(0, 5) };
    }
    pool = rank(pool.map((x) => x.res!)).map((res) => ({ params: res.params, res }));
    if (r < rounds.length - 1) pool = pool.slice(0, Math.max(3, Math.ceil(pool.length * keep[r])));
  }
  return dedupe(rank(pool.map((x) => x.res!)));
}

export const ROUNDS = { full: { runs: [16, 80, 400], keep: [0.2, 0.25] }, quick: { runs: [12, 80], keep: [0.2] } };
export function rankResults(list: PlanResult[]) { return dedupe(rank(list)); }

export function optimise(eng: CraftEngine, req: OptimiseRequest): PlanResult[] {
  const g = optimiseSteps(eng, req);
  for (;;) { const n = g.next(); if (n.done) return n.value; }
}

/** simpler strategies win ties: fewer omens, plain currency, no essences */
function complexity(P: PlanParams) {
  return (P.omens ? 4 : 0) + (P.omRem ? 4 : 0) + (P.forge ? 2 : 0) + (P.scrap ? 0.2 : 0) + (P.tier ? 2 : 0) + (P.chaosTier ? 2 : 0) + (P.rareEss ? 1 : 0) + (P.remove === 'whittle' ? 1 : P.remove === 'chaos' ? 0.5 : 0) + (P.magicGood - 1) * 0.5;
}
function rank(list: PlanResult[]) {
  return [...list].sort((a, b) => (a.missing.length ? 1 : 0) - (b.missing.length ? 1 : 0) || a.costPerSuccessEx - b.costPerSuccessEx || b.successRate - a.successRate || complexity(a.params) - complexity(b.params));
}
function dedupe(list: PlanResult[]) {
  // identical simulated outcomes mean the extra knobs never mattered: keep the simplest variant
  const seen = new Set<string>();
  return list.filter((r) => {
    const k = `${r.costPerSuccessEx.toFixed(3)}|${r.successRate}|${r.avgActions.toFixed(2)}`;
    if (seen.has(k)) return false; seen.add(k); return true;
  });
}

// ---------------------------------------------------------------- explanation
const TIER_NAME = { '': '', g: 'Greater ', p: 'Perfect ' } as const;

export function labelFor(gd: GameData, P: PlanParams): string {
  const s = P.start === 'alch' ? 'Alchemy' : P.start.startsWith('ess:') ? P.start.slice(4) : P.start === 'transmute' ? 'Transmute' : P.start === 'gtransmute' ? 'Greater Transmute' : 'Perfect Transmute';
  const rem = P.remove === 'annul' ? 'annul' : `${TIER_NAME[P.chaosTier].toLowerCase()}${P.remove === 'chaos' ? 'chaos' : 'whittle-chaos'}`;
  void gd;
  const keep = P.start === 'alch' ? (P.rebase ? ` · reroll base unless ${P.alchKeep}+ hits` : '') : ` · ${P.magicGood} on magic${P.rebase ? ' (new base when bad)' : ''}`;
  return `${s} → ${TIER_NAME[P.tier]}exalt${P.omens ? ' + omens' : ''} → ${rem}${P.rareEss ? ' + perfect essences' : ''}${keep}`;
}

export function describePlan(gd: GameData, P: PlanParams, infos: CondInfo[]): string[] {
  const T = TIER_NAME[P.tier];
  const steps: string[] = [];
  const omen = P.omens;
  if (P.start === 'alch') {
    steps.push(`Orb of Alchemy on the normal base${P.rebase ? `; if it doesn't roll at least ${P.alchKeep} target modifier${P.alchKeep > 1 ? 's' : ''}, start over on a fresh base` : ''}.`);
  } else {
    const tr = P.start === 'gtransmute' ? 'Greater Orb of Transmutation' : P.start === 'ptransmute' ? 'Perfect Orb of Transmutation' : 'Orb of Transmutation';
    steps.push(`${tr} on the normal base.`);
    steps.push(P.rebase
      ? `Make the magic item hold ${P.magicGood === 2 ? 'two target modifiers' : 'a target modifier'}: ${T}Orb of Augmentation into the empty slot; if anything unwanted rolls, throw it away and transmute a fresh base.`
      : `Make the magic item hold ${P.magicGood === 2 ? 'two target modifiers' : 'a target modifier'}: ${T}Orb of Augmentation into empty slots, Orb of Annulment on anything you don't want${omen ? ' (Sinistral/Dextral Annulment to hit only the bad side once you have a keeper)' : ''}.`);
    if (P.start.startsWith('ess:')) steps.push(`${P.start.slice(4)} to upgrade to rare with its guaranteed modifier.`);
    else steps.push(`${T}Regal Orb${omen ? ' (Sinistral/Dextral Coronation towards the side that still needs a mod)' : ''}.`);
  }
  steps.push(`While a side that needs a mod has room: ${T}Exalted Orb${omen ? ' with Sinistral/Dextral Exaltation so nothing lands on the other side' : ''}.`);
  if (P.rareEss) steps.push('If a missing mod comes from a Perfect/Corrupted Essence or Alloy, use it instead (it removes one mod and adds the guaranteed one).');
  const rm = P.remove === 'annul'
    ? `Orb of Annulment${omen ? ' with Sinistral/Dextral Annulment on that side' : ''}`
    : P.remove === 'chaos'
      ? `${TIER_NAME[P.chaosTier]}Chaos Orb${omen ? ' with Sinistral/Dextral Erasure on that side' : ''}`
      : `${TIER_NAME[P.chaosTier]}Chaos Orb with Omen of Whittling when the lowest-level mod is junk${omen ? ' (+ Erasure for the side)' : ''}, otherwise annul`;
  steps.push(`When that side is full of unwanted mods: ${rm}, then go back to exalting.`);
  if (infos.some((i) => i.desecratedOnly)) steps.push('Desecrated-only targets: Preserved bone on the rare, reveal at the Well of Souls choosing the target mod.');
  return steps;
}
