// Procura a rota de craft mais barata para um alvo, por simulação.
// Sem DOM: roda no worker do site e no Node (testes).
import { analyseTarget, evaluate, essenceKind, forgeMaterial, newItem, priceOf, runPlan, makeRng, assign, OMEN_BY_ID, counts, maxAffixes } from "./vendor/crafted-exile/engine.js";

const SIDE_OMENS = ["sinistral_exaltation", "dextral_exaltation", "sinistral_coronation", "dextral_coronation", "sinistral_annulment", "dextral_annulment", "sinistral_erasure", "dextral_erasure", "sinistral_crystallisation", "dextral_crystallisation", "sinistral_necromancy", "dextral_necromancy", "whittling", "light"];
const BONE = { weapon: "Jawbone", quiver: "Jawbone", armour: "Rib", jewellery: "Collarbone", jewel: "Cranium" };
export const FORGE_NAME = { raw_bloodstone: "Raw Bloodstone", vermilion_gold: "Vermilion Gold", auric_gold: "Auric Gold", eternal_gold: "Eternal Gold", scarlet_hide: "Scarlet Hide", incurable_hide: "Incurable Hide", undying_hide: "Undying Hide", crimson_iron: "Crimson Iron", sanguine_iron: "Sanguine Iron", sovereign_iron: "Sovereign Iron" };

const keyOf = (p) => JSON.stringify({ ...p, ban: 0 });
export const costOf = (r) => (r.missing?.length ? Infinity : r.costPerSuccessEx);
const better = (a, b) => costOf(a) - costOf(b) || b.successRate - a.successRate;

export function knobs(gd, base, ilvl, info, prices) {
  const priced = (n) => priceOf(prices, n) !== undefined;
  const ban = SIDE_OMENS.filter((o) => !priced(OMEN_BY_ID.get(o).name));
  const n = info.infos.length;
  const starts = ["transmute", "alch"];
  if (priced("Greater Orb of Transmutation")) starts.push("gtransmute");
  if (priced("Perfect Orb of Transmutation")) starts.push("ptransmute");
  for (const c of info.infos) for (const e of c.magicEss) if (priced(e) && !starts.includes(`ess:${e}`)) starts.push(`ess:${e}`);
  const forge = [[0, 0]];
  const b = gd.bases[base];
  if (b.cat !== "flask" && b.cat !== "charm" && info.infos.some((c) => !c.desecratedOnly)) {
    for (const k of [1, 2, 3]) {
      if ((k === 1 && b.c !== "Jewel" && ilvl > 64) || (b.c === "Jewel" && k > 1)) continue;
      if (!priced(FORGE_NAME[forgeMaterial(gd, base, k)])) continue;
      for (let at = 1; at <= Math.min(3, n); at++) forge.push([k, at]);
    }
  }
  // osso: preenche um espaço escolhendo 1 entre 3 mods. Serve pra mod comum também, não só pros exclusivos do Abyss.
  const kind = BONE[b.cat];
  const bones = [["", 0]];
  if (kind) for (const g of ["preserved", "ancient"]) if (priced(`${g === "ancient" ? "Ancient" : "Preserved"} ${kind}`)) for (let at = 1; at <= Math.min(3, n); at++) bones.push([g, at]);
  const fracs = priced("Fracturing Orb") && n > 1 ? [0, 1, 2].filter((k) => k < n) : [0];
  const tiers = [""];
  if (priced("Greater Exalted Orb")) tiers.push("g");
  if (priced("Perfect Exalted Orb")) tiers.push("p");
  const removals = [["annul", ""], ["chaos", ""]];
  if (priced("Greater Chaos Orb")) removals.push(["chaos", "g"]);
  if (priced("Perfect Chaos Orb")) removals.push(["chaos", "p"]);
  if (!ban.includes("whittling")) removals.push(["whittle", ""]);
  const scraps = [...new Set([n, Math.max(1, n - 1), 0])];
  return { ban, n, starts, bones, fracs, forge, tiers, removals, scraps, rareEss: info.infos.some((c) => c.rareEss.some(priced)) };
}

export const seedParams = (K, start, forge) => ({ start, tier: "", chaosTier: "", omens: !K.ban.includes("sinistral_exaltation"), omRem: false, ban: K.ban, remove: "annul", magicGood: 1, rareEss: K.rareEss, rebase: true, aug1: true, alchKeep: 1, scrap: K.n, forge: forge[0], forgeAt: forge[1], bone: "", boneAt: 0, boneOm: false, light: false, frac: 0 });

export function neighbours(K, p) {
  const out = [];
  const add = (x) => out.push({ ...p, ...x });
  for (const s of K.starts) if (s !== p.start) add({ start: s });
  for (const t of K.tiers) if (t !== p.tier) add({ tier: t });
  for (const [forge, forgeAt] of K.forge) if (forge !== p.forge || forgeAt !== p.forgeAt) add({ forge, forgeAt });
  for (const [bone, boneAt] of K.bones) if (bone !== p.bone || boneAt !== p.boneAt) add({ bone, boneAt, light: bone ? p.light : false, boneOm: bone ? p.boneOm : false });
  if (p.bone && !K.ban.includes("sinistral_necromancy")) add({ boneOm: !p.boneOm });
  if (p.bone && !K.ban.includes("light")) add({ light: !p.light });
  for (const frac of K.fracs) if (frac !== p.frac) add(frac ? { frac, forge: 0, forgeAt: 0 } : { frac });
  for (const s of K.scraps) if (s !== p.scrap) add({ scrap: s });
  if (p.scrap < K.n) for (const [remove, chaosTier] of K.removals) if (remove !== p.remove || chaosTier !== p.chaosTier) add({ remove, chaosTier });
  if (p.scrap < K.n) add({ omRem: !p.omRem });
  add({ omens: !p.omens });
  if (K.n > 1) add(p.start === "alch" ? { alchKeep: p.alchKeep === 1 ? 2 : 1 } : { magicGood: p.magicGood === 1 ? 2 : 1 });
  add({ rebase: !p.rebase });
  if (p.start !== "alch" && p.rebase) add({ aug1: !p.aug1 });
  if (K.rareEss) add({ rareEss: !p.rareEss });
  return out;
}

// rotas com o mesmo resultado são a mesma; e no máximo duas por tipo de começo, pra lista ter opções de verdade
function pickDistinct(list, max) {
  const same = new Set();
  const perStart = {};
  const out = [];
  for (const r of list) {
    const k = `${r.runs}|${r.costPerSuccessEx.toFixed(2)}|${r.avgActions.toFixed(2)}`;
    if (same.has(k) || (perStart[r.params.start] ?? 0) >= 2) continue;
    same.add(k);
    perStart[r.params.start] = (perStart[r.params.start] ?? 0) + 1;
    out.push(r);
    if (out.length >= max) break;
  }
  return out;
}

// roda em lotes até juntar as simulações pedidas ou estourar o tempo (alvo muito raro)
export function confirm(eng, start, infos, params, prices, runs, ms, seed = 9001) {
  const t0 = Date.now();
  let acc = null;
  for (let i = 0; !acc || (acc.runs < runs && Date.now() - t0 < ms); i++) {
    const r = evaluate(eng, start, infos, params, acc ? 50 : 30, seed + i * 131, prices, 1500, Infinity);
    if (!acc) {
      acc = { ...r, ok: r.costs.length };
      continue;
    }
    const n = acc.runs + r.runs;
    const ok = acc.ok + r.costs.length;
    const usage = {};
    for (const k of new Set([...Object.keys(acc.avgUsage), ...Object.keys(r.avgUsage)])) usage[k] = ok ? ((acc.avgUsage[k] ?? 0) * Math.max(acc.ok, acc.ok ? 0 : 1) + (r.avgUsage[k] ?? 0) * Math.max(r.costs.length, r.costs.length ? 0 : 1)) / ok : 0;
    acc = { ...acc, runs: n, ok, spent: acc.spent + r.spent, costs: [...acc.costs, ...r.costs], avgActions: (acc.avgActions * acc.runs + r.avgActions * r.runs) / n, avgUsage: usage, sampleSeed: acc.sampleSeed ?? r.sampleSeed, missing: [...new Set([...acc.missing, ...r.missing])] };
  }
  acc.costs.sort((a, b) => a - b);
  acc.successRate = acc.ok / acc.runs;
  acc.costPerSuccessEx = acc.ok ? acc.spent / acc.ok : Infinity;
  acc.medianEx = acc.costs[acc.costs.length >> 1] ?? Infinity;
  acc.p90Ex = acc.costs[Math.floor(acc.costs.length * 0.9)] ?? Infinity;
  // alvo raro: muitas tentativas param no limite de ações, e olhar só as que deram certo mentiria pra menos.
  // Como cada recomeço é independente, a distribuição do custo é quase exponencial.
  if (acc.successRate < 0.97 && acc.ok) {
    acc.medianEx = acc.costPerSuccessEx * Math.LN2;
    acc.p90Ex = acc.costPerSuccessEx * Math.LN10;
  }
  // erro padrão relativo: poucas simulações com sucesso = número menos firme
  acc.shaky = acc.ok < 60;
  delete acc.costs;
  return acc;
}

export function* searchSteps(eng, req) {
  const gd = eng.gd;
  const info = analyseTarget(gd, req.base, req.ilvl, req.target);
  if (info.problems.length) throw new Error(info.problems.join("\n"));
  const start = req.start ?? newItem(gd, req.base, req.ilvl);
  const K = knobs(gd, req.base, req.ilvl, info, req.prices);
  const seen = new Map();
  let best = Infinity;
  let done = 0;
  const total = 230;
  const deadline = Date.now() + (req.maxMs ?? 10000);
  const run = (p, runs, seed) => {
    const k = keyOf(p);
    const old = seen.get(k);
    if (old && old.runs >= runs) return old;
    // tentativa que já custou muito mais que a melhor rota não precisa ir até o fim
    const cap = Number.isFinite(best) ? best * 8 : req.capEx ?? 3e5;
    const r = evaluate(eng, start, info.infos, p, runs, seed, req.prices, 700, cap);
    seen.set(k, r);
    if (r.successRate > 0 && costOf(r) < best && runs >= 24) best = costOf(r);
    done++;
    return r;
  };
  const ranked = () => [...seen.values()].sort(better);
  // 1) sementes: cada começo, com e sem forjar
  const forgeSeeds = [K.forge[0], ...K.forge.filter((f) => f[1] === 1)].slice(0, 4);
  for (const f of forgeSeeds) for (const s of K.starts) {
    run(seedParams(K, s, f), 24, 11);
    yield { done, total, stage: "Testando começos diferentes", best: ranked().slice(0, 4) };
    if (Date.now() > deadline) break;
  }
  // o osso muda tanto o custo que entra já na largada, junto de cada começo
  if (K.bones.length > 1) for (const s of K.starts) {
    run({ ...seedParams(K, s, [0, 0]), bone: "preserved", boneAt: Math.min(2, K.n) }, 24, 11);
    yield { done, total, stage: "Testando desecração", best: ranked().slice(0, 4) };
    if (Date.now() > deadline) break;
  }
  // 2) melhora um ajuste de cada vez a partir das três melhores
  let front = ranked().slice(0, 3);
  for (let round = 0; round < 4 && Date.now() < deadline; round++) {
    const before = costOf(front[0]);
    for (const f of front) for (const p of neighbours(K, f.params)) {
      run(p, 40, 23 + round);
      if (done % 3 === 0) yield { done: Math.min(done, total - 10), total, stage: "Ajustando orbs, omens e quando descartar", best: ranked().slice(0, 4) };
      if (Date.now() > deadline) break;
    }
    front = ranked().slice(0, round === 0 ? 3 : 2);
    if (costOf(front[0]) > before * 0.985) break;
  }
  // 3) confirma as finalistas com muitas simulações; a ordem final vem só daqui
  // Em alvo raro, 40 simulações erram a ordem: uma eliminatória com mais amostras decide quem vai pra final.
  // Entram também as variações da melhor que mais mudam o preço: com e sem osso, com e sem omen, descartar mais cedo ou mais tarde.
  const first = pickDistinct(ranked().filter((r) => r.successRate > 0), 6);
  if (!first.length) return { results: [], info };
  const pool = new Map(first.map((r) => [keyOf(r.params), r.params]));
  const plain = { ...first[0].params, light: false, boneOm: false, frac: 0 };
  for (const [bone, boneAt] of K.bones.some((x) => x[0] === "preserved") ? [["", 0], ["preserved", Math.min(2, K.n)]] : [["", 0]]) for (const omens of [true, false]) { const p = { ...plain, bone, boneAt, omens }; pool.set(keyOf(p), p); }
  for (const scrap of K.scraps) { const p = { ...first[0].params, scrap, ...(scrap && scrap < K.n ? { remove: "chaos", chaosTier: "" } : {}) }; if (scrap) pool.set(keyOf(p), p); }
  const heat = [];
  for (const p of pool.values()) {
    heat.push(confirm(eng, start, info.infos, p, req.prices, req.heatRuns ?? 200, Math.min(1000, req.finalMs ?? 1000)));
    yield { done: total - 8, total, stage: "Eliminatória entre as melhores rotas", best: [...heat].sort(better).slice(0, 4) };
  }
  const finalists = pickDistinct(heat.filter((r) => r.successRate > 0).sort(better), 4);
  if (!finalists.length) return { results: [], info };
  const out = [];
  for (const f of finalists) {
    out.push(confirm(eng, start, info.infos, f.params, req.prices, req.finalRuns ?? 600, req.finalMs ?? 2500, 77771));
    yield { done: total - finalists.length + out.length, total, stage: "Confirmando as melhores com mais simulações", best: [...out].sort(better) };
  }
  const shown = new Set();
  return { results: out.filter((r) => r.successRate > 0).sort(better).filter((r) => { const k = `${r.costPerSuccessEx.toFixed(1)}|${r.avgActions.toFixed(1)}`; return !shown.has(k) && shown.add(k); }), info };
}

export function search(eng, req) {
  const g = searchSteps(eng, req);
  for (;;) {
    const n = g.next();
    if (n.done) return n.value;
  }
}

/** Quanto falta gastar a partir do item atual, e a chance de terminar dentro do orçamento. */
export function outlook(eng, item, infos, params, prices, { budget = Infinity, runs = 400, seed = 77 } = {}) {
  const rng = makeRng(seed, 0, 5);
  const costs = [];
  let ok = 0;
  let spent = 0;
  let inBudget = 0;
  const missing = new Set();
  for (let i = 0; i < runs; i++) {
    const { session, success } = runPlan(eng, item, infos, params, (rng.next() * 2 ** 32) >>> 0, 1500, prices);
    let c = 0;
    for (const [k, n] of Object.entries(session.pathCost())) {
      const v = priceOf(prices, k);
      if (v === undefined) missing.add(k);
      else c += v * n;
    }
    spent += c;
    if (success) {
      ok++;
      costs.push(c);
      if (c <= budget) inBudget++;
    }
  }
  costs.sort((a, b) => a - b);
  return { successRate: ok / runs, inBudget: inBudget / runs, expected: ok ? spent / ok : Infinity, median: costs[costs.length >> 1] ?? Infinity, p90: costs[Math.floor(costs.length * 0.9)] ?? Infinity, missing: [...missing], runs };
}

export { analyseTarget, essenceKind, assign, counts, maxAffixes };
