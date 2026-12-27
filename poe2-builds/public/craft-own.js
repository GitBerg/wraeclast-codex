// Craft de um item que a pessoa já tem e só tem um: nunca descarta, respeita o orçamento e compara metas.
// Sem DOM: roda na tela, no worker e nos testes.
import * as E from "./vendor/crafted-exile/engine.js";
import { CRAFTABLE, PRIZED, ladders, plain, third } from "./craft-potential.js";
import { analyseTarget, knobs, neighbours, seedParams } from "./craft-search.js";
import { RECIPES } from "./craft-text.js";

const sideName = (gd, r) => (E.sideOf(gd, r) === 1 ? "suffix" : "prefix");
/** Lê o item e propõe o que guardar e o que buscar. Devolve { error } quando não dá pra craftar. */
export function readSheet(gd, text, { wants = [] } = {}) {
  let p;
  try { p = E.parseItemText(gd, text); } catch { return { error: "Não reconheci a base deste item. O jogo precisa estar em inglês." }; }
  const it = p.item, b = gd.bases[it.base];
  if (it.rarity === "unique") return { error: "Item único não aceita craft." };
  if (it.corrupted) return { error: "Este item está corrompido: não aceita mais craft." };
  if (it.mirrored) return { error: "Item espelhado não aceita craft." };
  if (it.sanctified) return { error: "Item santificado não aceita mais craft." };
  if (/^Unidentified$/m.test(text)) return { error: "Identifique o item primeiro." };
  if (!CRAFTABLE.has(b.c)) return { error: "O craft passo a passo ainda não cobre este tipo de item." };
  const lost = p.warnings.filter((w) => /Unrecognised modifier/.test(w)).map((w) => /"(.*)"/.exec(w)?.[1] ?? w);
  const all = ladders(gd, it.base, it.ilvl), asked = new Set(wants.map(plain)), exact = /^\{ .*(Prefix|Suffix) Modifier/m.test(text);
  const rows = it.mods.map((r, i) => {
    if (r.un || r.m < 0) return { i, side: r.side ? "suffix" : "prefix", hidden: true, text: "Mod oculto do Abyss", keep: false };
    const f = all.get(gd.typeKey(r.m)), tier = gd.tier(b.p, r.m)?.tier ?? null, side = sideName(gd, r);
    const n = f?.n ?? null, build = !!f && asked.has(plain(f.norm)), prized = !!f && PRIZED.findIndex((x) => x.test(f.norm));
    // o mesmo texto pode ser prefixo ou sufixo (Rarity, por exemplo). Só o Ctrl+Alt+C do jogo diz qual é.
    const twin = !exact && f ? [...all.values()].find((o) => o.norm === f.norm && o.side !== side && o.tiers.some((t) => fitsMod(gd, t.i, r.v))) : null;
    const keep = !!f && !!tier && (r.fr ? true : build ? tier <= third(n) : tier <= Math.min(2, third(n)));
    return { i, m: r.m, side, tier, n, norm: f?.norm ?? gd.norm(r.m), family: f?.family ?? gd.mods[r.m].f[0], text: E.modLines(gd, r).join(" / "), build, prized: prized !== false && prized >= 0, fr: !!r.fr, ds: !!r.ds, keep: keep && !!f, known: !!f, twin: twin ? { side: twin.side } : null };
  });
  const [mp, ms] = E.maxAffixes(gd, { ...it, rarity: "rare" });
  const sheet = { item: it, base: b.n, cls: b.c, rows, lost, room: { prefix: mp, suffix: ms }, own: it.rarity === "rare", exact, extra: [] };
  sheet.extra = suggest(gd, sheet, asked);
  return sheet;
}
// os números do mod cabem num tier do outro lado?
const fitsMod = (gd, i, v) => gd.mods[i].r.every(([a, b], k) => v[k] === undefined || (v[k] >= Math.min(a, b) && v[k] <= Math.max(a, b)));

/** Troca um mod ambíguo de lado (Rarity prefixo ou sufixo). */
export function flipSide(gd, sheet, i) {
  const row = sheet.rows[i], r = sheet.item.mods[i];
  if (!row?.twin) return sheet;
  const all = ladders(gd, sheet.item.base, sheet.item.ilvl);
  const f = [...all.values()].find((o) => o.norm === row.norm && o.side === row.twin.side);
  const t = f.tiers.find((x) => fitsMod(gd, x.i, r.v));
  const count = sheet.rows.filter((x) => x.side === f.side).length;
  if (count >= sheet.room[f.side]) return sheet;
  sheet.item.mods[i] = { ...r, m: t.i };
  Object.assign(row, { twin: { side: row.side }, m: t.i, side: f.side, tier: t.tier, n: f.n, family: f.family });
  sheet.extra = suggest(gd, sheet, new Set(sheet.extra.filter((x) => x.build).map((x) => plain(x.norm))));
  return sheet;
}

// Mods que valem buscar neste tipo de item, do mais importante pro menos. A mesma família em lados diferentes conta duas vezes.
export function suggest(gd, sheet, asked = new Set()) {
  const it = sheet.item, all = [...ladders(gd, it.base, it.ilvl).values()];
  const used = new Set(sheet.rows.filter((r) => r.family).map((r) => r.family)), out = [];
  const add = (f, build = false) => {
    if (!f || used.has(f.family) || !Number.isFinite(f.best)) return;
    used.add(f.family);
    out.push({ key: `${f.side}|${f.norm}|${f.family}`, norm: f.norm, family: f.family, side: f.side, n: f.n, best: f.best, minTier: Math.min(f.n, Math.max(f.best, 2, third(f.n))), build, on: true });
  };
  for (const w of asked) for (const f of all.filter((x) => plain(x.norm) === w)) add(f, true);
  // em joia e afins, Rarity é o que mais segura preço, e ele existe dos dois lados
  if (["Ring", "Amulet"].includes(sheet.cls)) for (const f of all.filter((x) => /Rarity of Items/.test(x.norm))) add(f);
  for (const r of RECIPES.filter((x) => gd.bases[gd.findBase(x.base)]?.c === sheet.cls)) for (const [n] of r.mods) for (const f of all.filter((x) => x.norm === n)) add(f);
  for (const re of [/Rarity of Items/, ...PRIZED]) for (const f of all.filter((x) => re.test(x.norm))) add(f);
  return out.slice(0, 12);
}
const condOf = ({ family, norm, side, minTier }) => ({ family, norm, side, minTier });
const SIDES = ["prefix", "suffix"];
/** Quantos espaços de cada lado estão vazios e quantos têm mod que pode sair. */
export const spaces = (s) => Object.fromEntries(SIDES.map((k) => { const on = s.rows.filter((r) => r.side === k); return [k, { free: Math.max(0, s.room[k] - on.length), swap: on.filter((r) => !r.keep).length }]; }));
export const accepted = (s, side) => s.extra.filter((x) => x.side === side && x.on);
/** Alvo: os mods guardados, no tier que já têm, mais N mods quaisquer da lista aceita em cada lado. */
export const condsOf = (s, want) => [...s.rows.filter((r) => r.keep).map((r) => ({ ...condOf({ ...r, minTier: r.tier }), kept: true })), ...SIDES.flatMap((k) => { const any = accepted(s, k).map(condOf); return Array.from({ length: Math.min(want[k] ?? 0, any.length) }, () => (any.length === 1 ? any[0] : { any, side: k })); })];
/** As metas, da mais segura pra mais ambiciosa. Encher espaço vazio não põe nada em risco; trocar mod põe. */
export function goals(s) {
  const sp = spaces(s), cap = (k, n) => Math.min(n, accepted(s, k).length), out = [];
  const add = (id, name, note, want) => { const n = want.prefix + want.suffix; if (n && !out.some((g) => g.want.prefix === want.prefix && g.want.suffix === want.suffix)) out.push({ id, name, note, want, n }); };
  const fill = { prefix: cap("prefix", sp.prefix.free), suffix: cap("suffix", sp.suffix.free) }, all = { prefix: cap("prefix", sp.prefix.free + sp.prefix.swap), suffix: cap("suffix", sp.suffix.free + sp.suffix.swap) };
  if (fill.prefix) add("p1", "Mais um prefixo bom", "Usa um espaço vazio", { prefix: 1, suffix: 0 });
  else if (fill.suffix) add("s1", "Mais um sufixo bom", "Usa um espaço vazio", { prefix: 0, suffix: 1 });
  add("fill", "Encher os espaços vazios", "Todos com mod bom", fill);
  if (sp.prefix.swap + sp.suffix.swap) {
    if (!fill.prefix && !fill.suffix) add("one", "Trocar um mod fraco", "Tira um que pode sair", sp.suffix.swap && cap("suffix", 1) ? { prefix: 0, suffix: 1 } : { prefix: cap("prefix", 1), suffix: 0 });
    add("all", "Item inteiro bom", "Também troca o que pode sair", all);
  }
  return out;
}

// roda o plano muitas vezes, parando quando o dinheiro acaba
export function tryPlan(eng, item, infos, P, { prices, budget, runs = 60, seed = 5, value = null, now = null, ms = Infinity }) {
  const t0 = Date.now(), had = startMods(eng.gd, item, infos);
  const rng = E.makeRng(seed, 0, 41), costs = [], missing = new Set(), use = {};
  let spent = 0, ok = 0, n = 0, kept = 0;
  for (; n < runs && (n < 24 || Date.now() - t0 < ms); n++) {
    const { session, success } = E.runPlan(eng, item, infos, P, (rng.next() * 2 ** 32) >>> 0, 400, prices, budget);
    let c = 0;
    for (const [k, q] of Object.entries(session.pathCost())) { const v = E.priceOf(prices, k); if (v === undefined) missing.add(k); else c += v * q; use[k] = (use[k] ?? 0) + q; }
    // a última moeda pode ter passado do orçamento: não teria sido comprada
    const win = success && c <= budget;
    c = Math.min(c, budget);
    spent += c;
    if (win) { ok++; costs.push(c); }
    if (win || had.every((m) => session.item.mods.some((x) => x.m === m))) kept++;
  }
  costs.sort((a, b) => a - b);
  const chance = ok / n, avg = spent / n, lose = 1 - kept / n; // lose: terminou sem um dos mods bons que já tinha
  // sem saber quanto o item vale pronto, a melhor rota é a que mais chega lá; o custo só desempata
  const worth = value ?? budget * 5, floor = now ?? budget * 0.4;
  for (const k in use) use[k] /= n;
  return { params: P, runs: n, chance, avg, lose, median: costs[costs.length >> 1] ?? null, p90: costs[Math.floor(costs.length * 0.9)] ?? null, use, missing: [...missing], score: missing.size ? -Infinity : chance * worth - avg - lose * floor };
}
export const modKey = (e) => `${e.side}|${e.norm}`;
const startMods = (gd, item, infos) => [...E.assign(gd, item, infos).good].map((i) => item.mods[i].m);
const keyOf = (p) => JSON.stringify({ ...p, ban: 0 });
export function* ownSteps(eng, { item, conds, prices, budget, own = true, value = null, now = null, maxMs = 4500, finalRuns = 600 }) {
  const gd = eng.gd, info = analyseTarget(gd, item.base, item.ilvl, { conds });
  if (info.problems.length) throw new Error("Esse conjunto de mods não cabe neste item.");
  const K = knobs(gd, item.base, item.ilvl, info, prices), infos = info.infos, seen = new Map(), end = Date.now() + maxMs, total = 160;
  const fix = (p) => ({ ...p, own, rebase: !own && p.rebase, scrap: own ? 0 : p.scrap });
  const run = (p, runs, seed) => { const q = fix(p), k = keyOf(q), old = seen.get(k); if (old && old.runs >= runs) return old; const r = tryPlan(eng, item, infos, q, { prices, budget, runs, seed, value, now, ms: 120 }); seen.set(k, r); return r; };
  const best = (n) => [...seen.values()].sort((a, b) => b.score - a.score).slice(0, n);
  const base = seedParams(K, "transmute", [0, 0]), first = [];
  for (const [remove, chaosTier] of K.removals) for (const tier of K.tiers) first.push({ ...base, remove, chaosTier, tier });
  // osso com Omen of Light tenta de novo quantas vezes o bolso deixar, sem tocar nos mods bons: é a base de quase todo craft caro
  const light = !K.ban.includes("light"), fg = [[0, 0], ...K.forge.filter((f) => f[0] === 2 && f[1] === 1), ...K.forge.filter((f) => f[0] === 1 && f[1] === 1)].slice(0, 2);
  for (const [bone, boneAt] of K.bones.slice(1)) for (const [forge, forgeAt] of fg) for (const l of light ? [true, false] : [false]) first.push({ ...base, bone, boneAt, light: l, lightFirst: l, forge, forgeAt }, ...(l ? [{ ...base, bone, boneAt, light: l, forge, forgeAt }] : []));
  for (const f of K.fracs.slice(1)) first.push({ ...base, frac: f }, { ...base, frac: f, remove: "chaos" });
  for (const [forge, forgeAt] of K.forge.slice(1)) first.push({ ...base, forge, forgeAt });
  // cada caminho entra em duas versões: a que para antes de arriscar um mod bom e a que insiste
  const both = own ? [...first.map((p) => ({ ...p, safe: true })), ...first] : first;
  let done = 0;
  for (const p of both) { run(p, 30, 7); if (++done % 4 === 0) yield { done, total, stage: "Testando caminhos" }; if (Date.now() > end) break; }
  for (let round = 0; round < 5 && Date.now() < end; round++) {
    const before = best(1)[0]?.score;
    for (const f of best(round ? 2 : 3)) for (const p of [...neighbours(K, f.params), ...(own ? [{ ...f.params, safe: !f.params.safe }] : []), ...(f.params.light ? [{ ...f.params, lightFirst: !f.params.lightFirst }] : [])]) { run(p, 50, 19 + round); if (++done % 4 === 0) yield { done: Math.min(done, total - 6), total, stage: "Afinando moedas e omens" }; if (Date.now() > end) break; }
    if (best(1)[0]?.score <= before) break;
  }
  const final = [];
  for (const f of best(6)) { if (f.score === -Infinity) continue; final.push(tryPlan(eng, item, infos, f.params, { prices, budget, runs: finalRuns, seed: 4242, value, now, ms: 420 })); yield { done: total - 4, total, stage: "Confirmando com mais simulações" }; }
  final.sort((a, b) => b.score - a.score);
  const hit = final.filter((r) => r.chance > 0), safe = hit.find((r) => r.params.safe);
  // sempre oferece as duas posturas, se existirem
  const same = new Set();
  return [hit[0], safe, hit.find((r) => !r.params.safe), ...hit].filter((r) => { const k = r && `${r.chance.toFixed(3)}|${r.avg.toFixed(1)}`; return r && !same.has(k) && same.add(k); }).slice(0, 4);
}
export function ownSearch(eng, req) { const g = ownSteps(eng, req); for (;;) { const n = g.next(); if (n.done) return n.value; } }

/**
 * Itens caros à venda que têm quase os mesmos mods viram modelos: o que eles têm e falta no seu é a meta.
 * items: [{ ex, ilvl, mods: [texto] }]. Devolve os que cabem no item, do que pede menos mudanças pro que pede mais.
 */
export function models(gd, s, items) {
  const all = [...ladders(gd, s.item.base, s.item.ilvl).values()], sp = spaces(s), keep = s.rows.filter((r) => r.keep), map = new Map();
  let same = 0, far = 0;
  for (const x of items) {
    let it;
    try { it = E.parseItemText(gd, `Item Class: ${s.cls}\nRarity: Rare\nModelo\n${s.base}\n--------\nItem Level: ${Math.max(82, x.ilvl || 0)}\n--------\n${x.mods.join("\n")}`).item; } catch { continue; }
    const miss = [];
    let ok = true;
    for (const r of it.mods) {
      if (r.un || r.m < 0) continue;
      const norm = gd.norm(r.m), tier = gd.tier(gd.bases[s.item.base].p, r.m)?.tier ?? null, fams = all.filter((f) => f.norm === norm);
      if (!tier || !fams.length) { ok = ok && !PRIZED.some((q) => q.test(norm)); continue; }
      const mine = keep.find((k) => k.norm === norm);
      if (mine) continue;
      // mod fraco no item dos outros não é o que faz ele valer
      if (tier > Math.max(2, third(fams[0].n))) continue;
      const f = fams.filter((q) => q.best <= tier && !keep.some((k) => k.family === q.family && k.side === q.side)).sort((a, b) => sp[b.side].free - sp[a.side].free)[0];
      if (!f) { ok = false; break; }
      if (!miss.some((m) => m.family === f.family)) miss.push({ family: f.family, norm: f.norm, side: f.side, minTier: tier, n: f.n });
    }
    if (!ok || SIDES.some((k) => miss.filter((m) => m.side === k).length > sp[k].free + sp[k].swap)) { far++; continue; }
    if (!miss.length) { same++; continue; }
    const key = miss.map(modKey).sort().join("+"), old = map.get(key);
    if (!old) map.set(key, { key, miss, ex: x.ex, n: 1 });
    else { old.n++; if (x.ex < old.ex) Object.assign(old, { ex: x.ex, miss }); }
  }
  const conds = (m) => [...condsOf(s, {}), ...m.miss.map(condOf)];
  return { list: [...map.values()].map((m) => ({ ...m, conds: conds(m) })).sort((a, b) => a.miss.length - b.miss.length || b.n - a.n || b.ex - a.ex), same, far };
}
export const gainOf = (r, value, now) => (value == null ? null : r.chance * (value - (now ?? 0)) - r.avg);
/**
 * Vale a pena? goals: [{ chance, avg, value, gain }]. "no": toda meta com preço perde dinheiro. "maybe": falta preço pra dizer.
 * need: por quanto o item pronto teria que sair pra empatar na meta mais provável.
 */
export function verdict(list, now = null) {
  const on = list.filter((g) => g.chance > 0), known = on.filter((g) => g.gain != null).sort((a, b) => b.gain - a.gain), best = known[0] ?? null;
  if (!on.length) return { kind: "none", best: null };
  if (best?.gain > 0) return { kind: best.chance < 0.12 ? "bet" : "yes", best };
  if (known.length < on.length || !best) return { kind: "maybe", best };
  // tudo perde: explica com a meta mais provável, que é a que a pessoa tentaria
  const likely = [...known].sort((a, b) => b.chance - a.chance)[0];
  return { kind: "no", best: likely, need: likely.avg / likely.chance + (now ?? 0) };
}

/**
 * Continuar ou parar? Compara o que se espera ganhar continuando com vender como está.
 * now/done: valor de venda do item agora e pronto (null = não sabemos). chance e avg: daqui pra frente, com o que sobra.
 */
export function decide({ spent, budget, chance, avg, now = null, done = null, lost = [], start = null }) {
  const left = budget - spent, used = budget ? spent / budget : 1;
  const gain = done == null ? null : chance * done - avg - (now ?? 0) * chance;
  if (left <= 0) return { stop: true, tone: "bad", why: "over", gain };
  if (!chance) return { stop: true, tone: "bad", why: "dead", gain };
  if (gain != null && gain < 0) return { stop: true, tone: "bad", why: "loss", gain };
  if (chance < 0.12) return { stop: true, tone: "bad", why: "slim", gain };
  if (lost.length) return { stop: true, tone: "mid", why: "lost", gain };
  if (used >= 0.75) return { stop: true, tone: "mid", why: "near", gain };
  if (start != null && used >= 0.4 && chance < start * 0.5) return { stop: true, tone: "mid", why: "worse", gain };
  return { stop: false, tone: chance >= 0.5 ? "ok" : "mid", why: "go", gain };
}

/** Item recém-copiado contra o que estava aqui: o mod que não mudou continua do lado que a pessoa disse. */
export function reconcile(gd, old, fresh) {
  const left = [...old.mods], sideOf = (r) => E.sideOf(gd, r);
  for (const r of fresh.mods) {
    if (r.un || r.m < 0) continue;
    const k = left.findIndex((o) => o.m >= 0 && gd.norm(o.m) === gd.norm(r.m) && JSON.stringify(o.v) === JSON.stringify(r.v));
    if (k >= 0) { const o = left.splice(k, 1)[0]; r.m = o.m; if (o.ds) r.ds = 1; if (o.fr) r.fr = 1; }
  }
  // mod novo que cabe dos dois lados não pode estourar o limite de um deles
  const [mp, ms] = E.maxAffixes(gd, fresh), all = [...ladders(gd, fresh.base, fresh.ilvl).values()];
  for (const r of [...fresh.mods].reverse()) {
    const n = [0, 1].map((q) => fresh.mods.filter((z) => sideOf(z) === q).length);
    const over = n[0] > mp ? 0 : n[1] > ms ? 1 : -1;
    if (over < 0) break;
    if (r.m < 0 || sideOf(r) !== over) continue;
    const to = over ? "prefix" : "suffix", f = all.find((o) => o.norm === gd.norm(r.m) && o.side === to), t = f?.tiers.find((z) => fitsMod(gd, z.i, r.v));
    if (t) r.m = t.i;
  }
  return fresh;
}
/** Mods guardados que não estão mais no item. */
export const lostOf = (gd, item, conds) => conds.filter((c) => !c.any && c.kept && E.assign(gd, item, E.analyseTarget(gd, item.base, item.ilvl, { conds: [c] }).infos).unmet.length);
