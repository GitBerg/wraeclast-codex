// Quanto custa um item parecido: monta os filtros a partir do texto do jogo, procura no trade e estima o preço.
import { readGameItem, gameToPob } from "./check.mjs";
import { parseItemText } from "./pob.mjs";
import { game } from "./gamedata.mjs";
import { uniques } from "./uniques.mjs";
import { modValue, resistBreakdown, template } from "./mods.mjs";
import { bounds, RANGES } from "../public/range.js";
import { baseQuery, fetchListings, findStat, search, stats, tradeUrl } from "./trade.mjs";

const NAMES = { exalted: "Exalted Orb", divine: "Divine Orb", chaos: "Chaos Orb", annul: "Orb of Annulment", alch: "Orb of Alchemy", regal: "Regal Orb", vaal: "Vaal Orb", transmute: "Orb of Transmutation", aug: "Orb of Augmentation", mirror: "Mirror of Kalandra", chance: "Orb of Chance" };
// mods que quase nunca mexem no preço: entram desligados, a pessoa liga se quiser
const MINOR = /light radius|attribute requirements|stun threshold|ailment threshold|thorns|life regeneration|per enemy killed|flask|stun buildup|freeze buildup|accuracy|mana regeneration/i;
const LOCAL_DEF = /^(\+?\d+ to |\d+% increased )(armour|evasion rating|maximum energy shield|energy shield|evasion|armour(, | and )[a-z ,]+)$/i;
const LOCAL_DMG = /^(adds \d+ to \d+ (physical|fire|cold|lightning|chaos) damage|\d+% increased physical damage|\d+% increased attack speed)$/i;
const MARTIAL = /^(One Hand|Two Hand|Bow|Crossbow|Spear|Dagger|Claw|Flail|Talisman|Staff)/;

// joia, charm e frasco: o nível do item quase não pesa no preço e esconderia ofertas
const SMALL = /^(Jewel|Charm|Flask)$/;
const line = (text, re) => text.map((l) => re.exec(l)).find(Boolean);
const avg = (s) => { const n = String(s).split(",").map((x) => x.match(/(\d+)-(\d+)/)).filter(Boolean); return n.reduce((t, m) => t + (Number(m[1]) + Number(m[2])) / 2, 0); };

// que tipo de coisa é: decide por onde o trade procura
function kindOf(g) {
  const name = g.names.at(-1) ?? "";
  const tab = /\b([A-Z]\w+ )(?:Precursor )?Tablet\b/.exec(name);
  if (tab || /tablet/i.test(g.cls)) return { kind: "tablet", type: tab ? tab[0] : null, category: "map.tablet" };
  const way = /Waystone \(Tier (\d+)\)/.exec(name);
  if (way || /waystone/i.test(g.cls)) return { kind: "way", type: null, category: "map.waystone", tier: Number(way?.[1]) || null };
  return { kind: "gear" };
}

/** Únicos que podem ser este, quando o jogo ainda só mostra a base. */
export function uniquesOn(base) {
  const names = Object.entries(uniques()).filter(([, t]) => t.split("\n")[1]?.trim() === base).map(([n]) => n.replace(/\s*\([^)]*\)\s*$/, ""));
  return [...new Set(names)].sort();
}
// Não identificado: não há mods pra comparar. O que dá preço é a base, o tier e o nível do item.
function unidRows(g, k) {
  const unique = g.rarity === "UNIQUE", rows = [{ key: "unid", label: { MAGIC: "Mágico não identificado", RARE: "Raro não identificado", UNIQUE: "Único não identificado" }[g.rarity] ?? "Não identificado", value: null, on: true, locked: true, state: true }];
  if (k.kind === "gear") rows.push({ key: "base", label: `Mesma base: ${g.base}`, value: null, on: true, locked: unique, state: true });
  if (g.unidTier) rows.push({ key: "utier", label: `Tier ${g.unidTier}${g.unidTier < 5 ? " ou maior" : ""}`, value: g.unidTier, on: true, state: true });
  if (k.tier) rows.push({ key: "tier", label: `Waystone Tier ${k.tier}`, value: k.tier, tier: true, on: true, locked: true });
  if (g.ilvl && k.kind === "gear") rows.push({ key: "ilvl", label: `Nível do item ${g.ilvl} ou maior`, value: g.ilvl, ilvl: true, on: !unique && g.ilvl >= 75 && !SMALL.test(game().bases[g.base]?.type) });
  return rows;
}

/** Soma dois mods iguais num texto só: 98% + 38% increased Armour and Evasion = 136%. */
export function sumText(a, b) {
  const NUM = /(?<!\b(?:per|every) )\d+(?:\.\d+)?/gi, other = b.match(NUM) ?? [];
  let i = 0;
  return a.replace(NUM, (n) => String(Number((Number(n) + Number(other[i++] ?? 0)).toFixed(2))));
}

export async function priceRows(text) {
  const g = readGameItem(text);
  if (!g) throw Object.assign(new Error("Isso não parece um item copiado do jogo."), { status: 400 });
  const k = kindOf(g);
  const base = game().bases[g.base];
  const item = k.kind === "gear" ? parseItemText(gameToPob(g)) : { rarity: g.rarity, name: g.names[0], base: k.type ?? "", explicits: g.explicits.map((m) => ({ text: m.text, [m.flag || "x"]: true })), implicits: g.implicits };
  if (k.kind === "gear" && !base) return null;
  if (g.unidentified) return { g, k, item, rows: unidRows(g, k) };
  const idx = await stats();
  const rows = [];
  const add = (r) => {
    const old = rows.find((x) => x.key === r.key);
    if (!old) return void rows.push({ on: true, ...r });
    // o mesmo mod duas vezes (puro e híbrido): o jogo mostra somado, e o trade também compara a soma
    if (old.value == null || r.value == null || !!old.neg !== !!r.neg) return;
    old.label = sumText(old.label, r.label);
    old.value = Number((old.value + r.value).toFixed(2));
  };
  const unique = g.rarity === "UNIQUE";

  if (base?.w && MARTIAL.test(base.type)) {
    const aps = Number(line(g.text, /^Attacks per Second: ([\d.]+)/)?.[1]) || 0;
    const phys = Math.round(avg(line(g.text, /^Physical Damage: (.+)/)?.[1] ?? "") * aps);
    const ele = Math.round(g.text.filter((l) => /^(Elemental|Fire|Cold|Lightning) Damage: /.test(l)).reduce((t, l) => t + avg(l), 0) * aps);
    if (phys && aps) add({ key: "pdps", label: "DPS físico", value: phys, eq: "pdps", on: !unique && phys >= ele * 0.4 });
    if (ele && aps) add({ key: "edps", label: "DPS elemental", value: ele, eq: "edps", on: !unique && ele >= phys * 0.4 });
  }
  if (base?.d) for (const [re, key, label] of [[/^Armour: (\d+)/, "ar", "Armour"], [/^Evasion(?: Rating)?: (\d+)/, "ev", "Evasion"], [/^Energy Shield: (\d+)/, "es", "Energy Shield"]]) {
    const v = Number(line(g.text, re)?.[1]) || 0;
    if (v) add({ key, label, value: v, eq: key, on: !unique && !["Shield"].includes(base.type) && item.explicits.some((m) => LOCAL_DEF.test(m.text)) });
  }
  const uses = Number(line(g.text, /(\d+) uses? remaining/i)?.[1]);
  if (uses) add({ key: "uses", label: "Usos restantes", value: uses, id: "pseudo.pseudo_number_of_uses_remaining", exact: true });

  const mods = [...item.explicits];
  let ele = 0, chaos = 0;
  const res = [];
  for (let i = 0; i < mods.length; i++) {
    const m = mods[i];
    const r = resistBreakdown(m.text);
    const sum = r.fire + r.cold + r.lightning;
    if (k.kind === "gear" && !unique && (sum || r.chaos) && /^\+\d+% to /.test(m.text)) {
      ele += sum;
      chaos += r.chaos;
      res.push(m.text);
      continue;
    }
    const kinds = ["explicit", ...(m.fractured ? ["fractured"] : []), ...(m.desecrated ? ["desecrated"] : [])];
    let shown = m.text, id = null, neg = false;
    // mod escrito em duas linhas no jogo é um só no trade
    for (const t of [m.text, mods[i + 1] ? `${m.text}\n${mods[i + 1].text}` : null].filter(Boolean)) {
      for (const kd of kinds) id ??= findStat(idx, t, kd, item);
      if (id) { if (t !== m.text) i++; shown = t; break; }
    }
    if (!id) {
      const flip = m.text.replace(/\breduced\b/, "increased").replace(/\bless\b/, "more");
      if (flip !== m.text) for (const kd of kinds) id ??= findStat(idx, flip, kd, item);
      neg = !!id;
    }
    const local = (base?.d && LOCAL_DEF.test(m.text)) || (base?.w && MARTIAL.test(base.type) && LOCAL_DMG.test(m.text));
    add({ key: id ?? `x:${template(shown)}`, label: shown, value: modValue(shown) ?? (/\ban additional\b/i.test(shown) ? 1 : null), id, neg, on: !!id && !local && !unique && !MINOR.test(shown), local });
  }
  // resistências entram somadas: ninguém paga menos porque veio raio no lugar de fogo
  if (ele) add({ key: "ele", label: `${ele}% de resistências elementais somadas`, value: ele, id: "pseudo.pseudo_total_elemental_resistance" });
  if (chaos) add({ key: "chaos", label: `${chaos}% de resistência a caos`, value: chaos, id: "pseudo.pseudo_total_chaos_resistance" });
  if (k.tier) add({ key: "tier", label: `Tier ${k.tier}`, value: k.tier, tier: true, locked: true });
  if (g.ilvl && ["NORMAL", "MAGIC"].includes(g.rarity) && k.kind === "gear") add({ key: "ilvl", label: `Nível do item ${g.ilvl}`, value: g.ilvl, ilvl: true, on: g.ilvl >= 75 && !SMALL.test(base.type) });
  return { g, k, item, rows };
}

const okRange = (x) => (RANGES.includes(Number(x)) ? Number(x) : 0);
const filterOf = (r, pct) => {
  const { lo, hi } = bounds(r, r.range, pct);
  return r.neg ? { ...(hi == null ? {} : { min: -hi }), max: -lo } : { min: lo, ...(hi == null ? {} : { max: hi }) };
};
function buildQuery({ g, k, item, rows }, { pct, need, status, skip = [] }) {
  if (g.unidentified) {
    const on = (key) => rows.some((r) => r.key === key && r.on) && !skip.includes(key);
    const f = { rarity: { option: g.rarity.toLowerCase() } }, q = { status: { option: status }, stats: [], filters: { type_filters: { filters: f } } };
    if (k.kind !== "gear") { f.category = { option: k.category }; if (k.type) q.type = k.type; }
    else if (on("base")) q.type = item.base;
    else Object.assign(f, baseQuery({ item: { ...item, rarity: "RARE" } }).filters.type_filters.filters, { rarity: f.rarity });
    if (on("ilvl")) f.ilvl = { min: g.ilvl };
    if (k.tier) q.filters.map_filters = { filters: { map_tier: { min: k.tier, max: k.tier } } };
    q.filters.misc_filters = { filters: { identified: { option: "false" }, ...(on("utier") ? { unidentified_tier: { min: g.unidTier } } : {}) } };
    q.filters.trade_filters = { filters: { price: { option: "exalted_divine" } } };
    return q;
  }
  const q = k.kind === "gear" ? baseQuery({ status, item, exactBase: ["NORMAL", "MAGIC"].includes(g.rarity) || game().bases[item.base]?.type === "Jewel" }) : { status: { option: status }, stats: [], filters: { type_filters: { filters: { category: { option: k.category }, rarity: { option: g.rarity === "UNIQUE" ? "unique" : "nonunique" } } } }, ...(k.type ? { type: k.type } : {}), ...(g.rarity === "UNIQUE" ? { name: g.names[0] } : {}) };
  if (g.rarity === "NORMAL") q.filters.type_filters.filters.rarity = { option: "normal" };
  const on = rows.filter((r) => r.on);
  const filters = on.filter((r) => r.id).map((r) => ({ id: r.id, value: r.value == null ? {} : filterOf(r, pct) }));
  if (filters.length) q.stats.push(need >= filters.length ? { type: "and", filters } : { type: "count", filters, value: { min: need } });
  for (const r of on) {
    if (r.eq) (q.filters.equipment_filters ??= { filters: {} }).filters[r.eq] = filterOf(r, pct);
    if (r.tier) q.filters.map_filters = { filters: { map_tier: { min: r.value, max: r.value } } };
    if (r.ilvl) q.filters.type_filters.filters.ilvl = { min: r.value };
  }
  // sem isto a lista abre com “1 transmute”: isca, não preço
  q.filters.trade_filters = { filters: { price: { option: "exalted_divine" } } };
  return q;
}

// Quanto pedir. Todo anúncio achado tem os mods marcados iguais ou melhores que os seus: o mais barato que dá pra comprar é o teto.
// Quem pede caro não entra na conta: pedir não é vender.
const HOUR = 3600000;
export function estimate(list, { exact, total, now = Date.now() }) {
  const v = list.filter((x) => x.ex > 0).map((x) => ({ ...x, age: x.indexed ? Math.max(0, now - Date.parse(x.indexed)) : null })).sort((a, b) => a.ex - b.ex);
  if (!v.length) return null;
  let i = 0, bait = 0, fresh = 0;
  while (i < v.length - 1 && i < 3) {
    const [a, b] = [v[i], v[i + 1]];
    if (a.ex >= b.ex * 0.5) break;
    // isca só existe quando o vendedor precisa responder; compra instantânea barata e parada é preço de verdade
    if (!a.instant) bait++;
    else if (a.age != null && a.age < 3 * HOUR) fresh++;
    else break;
    i++;
  }
  const ok = v.slice(i);
  const value = ok[0].ex;
  const near = ok.filter((x) => x.ex <= value * 1.5).length;
  const stuck = ok.find((x) => x.instant && x.age > 24 * HOUR && x.ex <= value * 1.5) ?? null;
  // acima do que está parado ninguém paga, nem com paciência
  const high = stuck ? Math.max(value, stuck.ex) : Math.max(...ok.slice(0, 5).map((x) => x.ex).filter((x) => x <= value * 2));
  const trust = exact && near >= 3 ? "alta" : near >= 2 || (exact && stuck) ? "média" : "baixa";
  return { value, high, trust, exact, bait, fresh, near, stuck: stuck && { ex: stuck.ex, age: stuck.age }, top: ok.at(-1).ex, total };
}

// Cada anúncio contra o seu item, só nos mods que entraram na busca
export function against(rows, mods) {
  let sum = 0, n = 0, miss = 0;
  const list = [];
  const num = new Map();
  for (const m of mods) { const k = template(m), x = modValue(m); if (x != null) num.set(k, (num.get(k) ?? 0) + x); }
  for (const r of rows) {
    if (!r.on || !r.id || r.value == null || r.exact || r.tier || r.key === "ele" || r.key === "chaos") continue;
    const his = num.get(template(r.label));
    if (his == null) { miss++; list.push({ label: r.label, mine: r.value, his: null }); continue; }
    list.push({ label: r.label, mine: r.value, his });
    if (r.value) { sum += ((r.neg ? r.value - his : his - r.value) / Math.abs(r.value)); n++; }
  }
  const d = n ? sum / n : null;
  return { list, tag: miss ? "less" : d == null ? null : d > 0.1 ? "better" : d < -0.1 ? "worse" : "same" };
}

const cache = new Map();
export async function priceCheck({ text, league, on = null, range = 0, ranges = {}, eco }) {
  const p = await priceRows(text);
  if (!p) return { why: "unknown", rows: [] };
  const unid = p.g.unidentified;
  if (on) for (const r of p.rows) if (!r.locked) r.on = on.includes(r.key) && !!(r.id || r.eq || r.ilvl || r.state);
  // a faixa geral vale pra todos; a de um mod só manda nele
  for (const r of p.rows) r.range = okRange(ranges && Object.hasOwn(ranges, r.key) ? ranges[r.key] : range);
  const view = p.rows.map((r) => {
    const { key, label, value, on: o, id, eq, ilvl, tier, locked, exact } = r;
    const flex = !!(id || eq) && value != null && !exact && !tier && !ilvl;
    return { key, label, value, on: o, usable: !!(id || eq || ilvl || tier || r.state), locked: !!locked, ...(flex ? { flex, range: r.range, neg: !!r.neg, ...bounds(r, r.range) } : {}) };
  });
  const used = p.rows.filter((r) => r.on);
  // sem nenhum filtro a busca devolve o mercado inteiro: melhor dizer que não dá
  if (!unid && p.g.rarity !== "UNIQUE" && p.g.rarity !== "NORMAL" && !used.some((r) => r.id || r.eq)) return { why: "nofilter", rows: view };
  const key = JSON.stringify([league, text.trim(), used.map((r) => [r.key, r.range])]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 2 * 60000) return hit.out;

  const n = used.filter((r) => r.id).length;
  const least = Math.max(1, Math.ceil(n * 0.6));
  const steps = [{ status: "securable", need: n, pct: 0.9 }, { status: "any", need: n, pct: 0.9 }];
  // poucos iguais: abre mão do nível e depois da base, e a tela avisa
  if (unid && !on) {
    const has = (key) => used.some((r) => r.key === key && !r.locked);
    if (has("ilvl")) steps.push({ status: "any", skip: ["ilvl"] });
    if (has("base")) steps.push({ status: "any", skip: ["ilvl", "base"] });
  }
  if (!on && n) steps.push({ status: "any", need: Math.max(least, n - 1), pct: 0.8 }, { status: "any", need: least, pct: 0.7 });
  let best = null;
  for (const s of steps) {
    const q = buildQuery(p, s);
    const sig = JSON.stringify(q);
    if (best?.sig === sig) continue;
    let r;
    try { r = await search(league, { query: q, sort: { price: "asc" } }); } catch (e) { if (best) break; throw e; }
    const total = r.total ?? r.result?.length ?? 0;
    if (!best || total > best.total) best = { r, total, s, sig };
    if (total >= 5) break;
  }
  const rate = (c) => (c === "exalted" ? 1 : eco?.items?.[NAMES[c]]?.ex ?? null);
  const raw = best.total ? await fetchListings(best.r.id, best.r.result.slice(0, 10)) : [];
  const listings = raw.filter((x) => x.price).map((x) => ({ amount: x.price.amount, currency: x.price.currency, ex: rate(x.price.currency) == null ? null : x.price.amount * rate(x.price.currency), ilvl: x.ilvl, instant: x.instant, indexed: x.indexed, mods: x.explicits.slice(0, 8), vs: unid ? null : against(p.rows, x.explicits) }));
  const loose = !unid && best.s.need < n ? { need: best.s.need, of: n } : null;
  const out = { rows: view, listings, total: best.total, url: tradeUrl(league, best.r.id), loose, pct: best.s.pct, ...(unid ? { unid: true, skipped: best.s.skip ?? [], maybe: p.g.rarity === "UNIQUE" && p.k.kind === "gear" ? uniquesOn(p.item.base).slice(0, 12) : [] } : {}), est: estimate(listings, { exact: !loose && !best.s.skip, total: best.total }) };
  cache.set(key, { at: Date.now(), out });
  if (cache.size > 60) cache.delete(cache.keys().next().value);
  return out;
}
