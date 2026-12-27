import { request, HttpError } from "./net.mjs";
import { template, modValue, resistBreakdown } from "./mods.mjs";
import { game, ROOT } from "./gamedata.mjs";
import { existsSync, readFileSync } from "node:fs";
import { learnIcon } from "./icons.mjs";
import { listingText } from "./pobxml.mjs";
import { join } from "node:path";

const BASE = process.env.CODEX_TRADE_BASE || "https://www.pathofexile.com";
const DAY = 24 * 3600 * 1000;

const CATEGORY = {
  Ring: "accessory.ring",
  Amulet: "accessory.amulet",
  Belt: "accessory.belt",
  Helmet: "armour.helmet",
  "Body Armour": "armour.chest",
  Gloves: "armour.gloves",
  Boots: "armour.boots",
  Shield: "armour.shield",
  Focus: "armour.focus",
  Quiver: "armour.quiver",
  Jewel: "jewel",
  Bow: "weapon.bow",
  Crossbow: "weapon.crossbow",
  Wand: "weapon.wand",
  Sceptre: "weapon.sceptre",
  Spear: "weapon.spear",
  "One Hand Mace": "weapon.onemace",
  "Two Hand Mace": "weapon.twomace",
  "One Hand Sword": "weapon.onesword",
  "Two Hand Sword": "weapon.twosword",
  Trap: "weapon.trap",
  "One Hand Axe": "weapon.oneaxe",
  "Two Hand Axe": "weapon.twoaxe",
  Dagger: "weapon.dagger",
  Claw: "weapon.claw",
  Flail: "weapon.flail",
  Talisman: "weapon.talisman",
};

export const categoryOf = (item) => {
  const b = game().bases[item.base];
  if (!b) return null;
  if (b.type === "Staff") return b.sub === "Warstaff" ? "weapon.warstaff" : "weapon.staff";
  return CATEGORY[b.type] ?? null;
};

const itemTests = (item) => {
  const b = game().bases[item?.base];
  const t = new Set();
  if (item?.rarity === "UNIQUE") t.add("Unique");
  if (item?.name) t.add(item.name);
  if (!b) return t;
  if (b.w) t.add("WEAPON");
  if (b.d || ["Shield", "Focus"].includes(b.type)) t.add("ARMOUR");
  t.add(b.type);
  return t;
};

const EL_NAME = { fire: "Fire", cold: "Cold", lightning: "Lightning", chaos: "Chaos" };
const HYBRIDS = [["fire", "cold"], ["fire", "lightning"], ["cold", "lightning"], ["fire", "chaos"], ["cold", "chaos"], ["lightning", "chaos"]];
const round3 = (v) => Math.round(v * 1000) / 1000;

export async function resistWeightFilters(w, item = null) {
  const idx = await stats();
  const out = new Map();
  const add = (text, weight, kinds) => {
    if (!(weight > 0)) return;
    for (const k of kinds) {
      const id = findStat(idx, text, k, item);
      if (id && !out.has(id)) out.set(id, weight);
    }
  };
  for (const e of Object.keys(EL_NAME)) add(`+#% to ${EL_NAME[e]} Resistance`, w[e], ["explicit", "implicit", "desecrated", "fractured"]);
  add("+#% to all Elemental Resistances", (w.fire || 0) + (w.cold || 0) + (w.lightning || 0), ["explicit", "implicit", "desecrated"]);
  for (const [a, b] of HYBRIDS) add(`+#% to ${EL_NAME[a]} and ${EL_NAME[b]} Resistances`, (w[a] || 0) + (w[b] || 0), ["explicit"]);
  return [...out].map(([id, weight]) => ({ id, value: { weight: round3(weight) } }));
}

const TOO_COMPLEX = /complex/i;
const LIMIT = 196;

export function complexity(q) {
  let c = 0;
  for (const [k, g] of Object.entries(q.filters ?? {})) c += Object.keys(g?.filters ?? {}).length * (k === "type_filters" ? 2 : 3);
  for (const g of q.stats ?? []) c += (/^weight/.test(g.type) ? 54 : 4) + (g.filters?.length ?? 0) * 4;
  if (q.name) c += 2;
  if (q.type) c += 2;
  return c;
}

export function trimQuery(q, limit = LIMIT) {
  let removed = 0;
  while (complexity(q) > limit) {
    const groups = (q.stats ?? []).filter((g) => (g.filters?.length ?? 0) > 1);
    if (!groups.length) break;
    const g = groups.sort((a, b) => b.filters.length - a.filters.length)[0];
    let cut = g.filters.length - 1;
    if (/^weight/.test(g.type)) cut = g.filters.reduce((m, f, i, arr) => ((f.value?.weight ?? 0) < (arr[m].value?.weight ?? 0) ? i : m), 0);
    g.filters.splice(cut, 1);
    if (g.type === "count" && g.value?.min > g.filters.length) g.value.min = g.filters.length;
    removed++;
  }
  return removed;
}

// O jogo escreve "an additional Shrine" e o trade "# additional Shrines": compara sem plural e com o número no lugar do artigo.
const loose = (text) => template(text).replace(/\ban additional\b/g, "# additional").replace(/\b([a-z]{3,}?)e?s\b/g, "$1").replace(/\b([a-z]{3,})e\b/g, "$1");
let statIndex = null;

export async function leagues() {
  const d = await request(`${BASE}/api/trade2/data/leagues`, { ttl: 6 * 3600 * 1000 });
  return (d.result ?? []).filter((l) => !l.realm || l.realm === "poe2").map((l) => ({ id: l.id, text: l.text ?? l.id }));
}

export function pickCurrentLeague(list) {
  const temp = list.filter((l) => !/^(standard|hardcore)$/i.test(l.id) && !/ssf|hardcore|\bhc\b|solo self/i.test(l.id));
  return (temp[0] ?? list[0])?.id ?? "Standard";
}

const addEntry = (idx, text, ids, local, test) => {
  const key = template(text);
  if (!idx.has(key)) idx.set(key, []);
  idx.get(key).push({ ids, local, test });
};

export async function stats() {
  if (statIndex && statIndex.exp > Date.now()) return statIndex.idx;
  const idx = new Map();
  let fromTrade = false;
  let tradeError = null;
  try {
    const d = await request(`${BASE}/api/trade2/data/stats`, { ttl: 2 * DAY });
    const grouped = new Map();
    for (const group of d.result ?? []) {
      for (const e of group.entries ?? []) {
        if (e.option) continue;
        const local = /\(local\)\s*$/i.test(e.text);
        const k = template(e.text) + "|" + local;
        if (!grouped.has(k)) grouped.set(k, { text: e.text, local, ids: {} });
        const kind = e.id.split(".")[0];
        (grouped.get(k).ids[kind] ??= []).push(e.id);
      }
    }
    for (const g of grouped.values()) addEntry(idx, g.text, g.ids, g.local, null);
    fromTrade = true;
  } catch (e) {
    tradeError = e;
  }
  const fb = join(ROOT, "data", "game", "trade-stats.json");
  if (existsSync(fb)) for (const [text, ids, test] of JSON.parse(readFileSync(fb, "utf8"))) addEntry(idx, text, ids, test === "WEAPON" || test === "ARMOUR", test);
  if (!idx.size) throw tradeError ?? new Error("Sem dados de stats do trade.");
  idx.loose = new Map();
  for (const [k, l] of idx) { const x = loose(k); idx.loose.set(x, [...(idx.loose.get(x) ?? []), ...l]); }
  statIndex = { idx, exp: Date.now() + (fromTrade ? DAY : 10 * 60 * 1000) };
  return idx;
}

// Rarity, Spirit e Runic Ward: número que aparece em tradeHashes dos mods de item no PoB
const GEAR = new Set(["3917489142", "3981240776", "3336230913"]);
export const findStat = (idx, text, kind, item) => {
  const list = idx.get(template(text)) ?? idx.loose?.get(loose(text));
  if (!list) return null;
  const tests = itemTests(item);
  const wantLocal = tests.has("WEAPON") || tests.has("ARMOUR");
  const score = (e) => (e.test ? (tests.has(e.test) ? 3 : -10) : 0) + (e.local === wantLocal ? 1 : 0);
  const ok = list.filter((e) => e.ids[kind]?.length && score(e) > -5).sort((a, b) => score(b) - score(a));
  // vários filtros com o mesmo texto: fica com o que os mods de equipamento usam, não com o primeiro da lista
  for (const e of ok) if (score(e) === score(ok[0])) { const id = e.ids[kind].find((x) => GEAR.has(x.split("_").pop())); if (id) return id; }
  return ok[0]?.ids[kind][0] ?? null;
};

export async function modFilters(item, { pct = 0.8, useImplicits = false, foldResists = true } = {}) {
  const idx = await stats();
  const filters = [];
  const unmatched = [];
  const res = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
  const push = (id, v, negative = false) => {
    if (filters.some((f) => f.id === id)) return;
    const lim = v === null ? null : Math.floor(Math.abs(v) * pct * 100) / 100;
    filters.push({ id, value: lim === null ? {} : negative ? { max: -lim } : { min: lim } });
  };
  const mods = [...item.explicits.map((m) => ({ text: m.text, kind: m.desecrated ? "desecrated" : m.fractured ? "fractured" : "explicit" })), ...(useImplicits ? item.implicits.map((t) => ({ text: t, kind: "implicit" })) : [])];
  for (const m of mods) {
    const r = resistBreakdown(m.text);
    if (foldResists && Object.values(r).some(Boolean)) {
      for (const k of Object.keys(res)) res[k] += r[k];
      continue;
    }
    const kinds = m.kind === "implicit" ? ["implicit"] : ["explicit", m.kind];
    let id = null;
    for (const k of kinds) id ??= findStat(idx, m.text, k, item);
    if (id) {
      push(id, modValue(m.text));
      continue;
    }
    const flipped = m.text.replace(/\breduced\b/, "increased").replace(/\bless\b/, "more");
    if (flipped !== m.text) {
      for (const k of kinds) id ??= findStat(idx, flipped, k, item);
      if (id) {
        push(id, modValue(m.text), true);
        continue;
      }
    }
    unmatched.push(m.text);
  }
  return { filters, unmatched, res };
}

export const baseQuery = ({ status = "online", item, exactBase, maxLevel, maxPrice }) => {
  const q = { status: { option: status }, stats: [], filters: {} };
  const typeFilters = {};
  if (item.rarity === "UNIQUE") {
    q.name = item.name;
    q.type = item.base;
    typeFilters.rarity = { option: "unique" };
  } else {
    const cat = categoryOf(item);
    if (exactBase || !cat) q.type = item.base;
    else typeFilters.category = { option: cat };
    typeFilters.rarity = { option: "nonunique" };
  }
  q.filters.type_filters = { filters: typeFilters };
  if (maxLevel) q.filters.req_filters = { filters: { lvl: { max: maxLevel } } };
  if (maxPrice) q.filters.trade_filters = { filters: { price: { max: maxPrice } } };
  return q;
};

export const search = async (league, body, { trim = true } = {}) => {
  const url = `${BASE}/api/trade2/search/poe2/${encodeURIComponent(league)}`;
  if (!trim) {
    try {
      return await request(url, { method: "POST", body });
    } catch (e) {
      if (e instanceof HttpError && e.status === 400 && TOO_COMPLEX.test(`${e.message} ${e.body ?? ""}`)) throw Object.assign(new Error("complexa demais"), { status: 400, tooComplex: true });
      if (e instanceof HttpError && e.status === 400 && body.query.filters?.type_filters?.filters?.category) throw Object.assign(e, { categoryProblem: true });
      throw e;
    }
  }
  trimQuery(body.query);
  let limit = Math.min(LIMIT, complexity(body.query));
  for (let attempt = 0; ; attempt++) {
    try {
      return await request(url, { method: "POST", body });
    } catch (e) {
      const complex = e instanceof HttpError && e.status === 400 && TOO_COMPLEX.test(`${e.message} ${e.body ?? ""}`);
      if (complex && attempt < 4) {
        limit = Math.floor(limit * 0.75);
        if (trimQuery(body.query, limit) > 0) continue;
      }
      if (complex) throw Object.assign(new Error("O trade recusou a busca por ser complexa demais, mesmo com menos filtros. Desmarque alguns slots ou mods e tente de novo."), { status: 400 });
      if (e instanceof HttpError && e.status === 400 && body.query.filters?.type_filters?.filters?.category) throw Object.assign(e, { categoryProblem: true });
      throw e;
    }
  }
};

export const tradeUrl = (league, id) => `${BASE}/trade2/search/poe2/${encodeURIComponent(league)}/${id}`;

export async function similarSearch(league, item, opts = {}) {
  const { pct = 0.8, minMods, exactBase = false, status = "online", maxLevel } = opts;
  const q = baseQuery({ status, item, exactBase, maxLevel });
  let unmatched = [];
  if (item.rarity !== "UNIQUE") {
    const mf = await modFilters(item, { pct });
    unmatched = mf.unmatched;
    if (mf.filters.length) {
      const need = Math.max(1, Math.min(mf.filters.length, minMods ?? Math.max(1, mf.filters.length - 1)));
      q.stats.push(need >= mf.filters.length ? { type: "and", filters: mf.filters } : { type: "count", filters: mf.filters, value: { min: need } });
    }
    const totalRes = mf.res.fire + mf.res.cold + mf.res.lightning + mf.res.chaos;
    if (totalRes > 0) {
      const w = Object.fromEntries(Object.entries(mf.res).map(([k, v]) => [k, v > 0 ? 1 : 0]));
      const rf = await resistWeightFilters(w, item);
      if (rf.length) q.stats.push({ type: "weight", filters: rf, value: { min: Math.floor(totalRes * pct) } });
    }
  }
  const body = { query: q, sort: { price: "asc" } };
  let r;
  try {
    r = await search(league, body);
  } catch (e) {
    if (!e.categoryProblem) throw e;
    delete q.filters.type_filters.filters.category;
    q.type = item.base;
    r = await search(league, body);
  }
  return { id: r.id, total: r.total ?? r.result?.length ?? 0, url: tradeUrl(league, r.id), unmatched, query: body, hashes: (r.result ?? []).slice(0, 10) };
}

export async function weightedSearch(league, { item, weights, maxPrice, maxLevel, status = "online", exactBase = false, extraTexts = [] }) {
  const idx = await stats();
  const q = baseQuery({ status, item: { ...item, rarity: "RARE" }, exactBase, maxLevel, maxPrice });
  const wf = [];
  const unmatched = [];
  const resW = {};
  for (const w of weights) {
    if (w.resEls?.length) {
      for (const e of w.resEls) resW[e] = Math.max(resW[e] ?? 0, w.weight);
      continue;
    }
    const id = w.id ?? findStat(idx, w.text, "explicit", item);
    if (!id) {
      unmatched.push(w.text);
      continue;
    }
    if (!wf.some((f) => f.id === id)) wf.push({ id, value: { weight: Math.round(w.weight * 1000) / 1000 } });
  }
  if (Object.keys(resW).length) for (const f of await resistWeightFilters(resW, item)) if (!wf.some((x) => x.id === f.id)) wf.push(f);
  for (const t of extraTexts) {
    const id = findStat(idx, t, "explicit", item);
    if (id) q.stats.push({ type: "and", filters: [{ id, value: { min: modValue(t) ?? undefined } }] });
  }
  if (!wf.length) throw new Error("Nenhum mod do item foi reconhecido no trade para montar a busca por peso.");
  // O trade do PoE2 recusa soma por peso em categorias grandes ("too complex").
  // Plano B: "tem pelo menos metade desses mods"; plano C: só a base/nível/preço. A nota é dada aqui depois.
  const extra = q.stats.slice();
  const attempts = [
    ["weight", () => ({ stats: [{ type: "weight", filters: wf, value: { min: 1 } }, ...extra], sort: { "statgroup.0": "desc" } })],
    ["count", () => ({ stats: [{ type: "count", filters: wf.map((f) => ({ id: f.id })), value: { min: Math.max(1, Math.ceil(wf.length / 2)) } }, ...extra], sort: { price: "asc" } })],
    ["base", () => ({ stats: [...extra], sort: { price: "asc" } })],
  ];
  let r = null;
  let used = null;
  let body = null;
  let emptyFrom = null;
  let lastEmpty = null;
  for (const [name, make] of attempts) {
    const m = make();
    q.stats = m.stats;
    body = { query: q, sort: m.sort };
    try {
      r = await search(league, body, { trim: false });
    } catch (e) {
      if (e.categoryProblem && q.filters.type_filters.filters.category) {
        delete q.filters.type_filters.filters.category;
        q.type = item.base;
        try {
          r = await search(league, body, { trim: false });
        } catch (e2) {
          if (e2.tooComplex) continue;
          throw e2;
        }
      } else if (e.tooComplex) continue;
      else throw e;
    }
    // sem nada: abre mais a busca (a última vale mesmo vazia)
    if (!(r.total > 0) && name !== attempts.at(-1)[0]) {
      emptyFrom ??= name;
      lastEmpty = r;
      r = null;
      continue;
    }
    used = name;
    break;
  }
  if (!r && lastEmpty) {
    r = lastEmpty;
    used = "base";
  }
  if (!r) throw Object.assign(new Error("O trade recusou até a busca mais simples desse slot."), { status: 400 });
  const take = used === "weight" ? 10 : 20;
  const ids = r.result ?? [];
  const listings = [];
  for (let i = 0; i < Math.min(take, ids.length); i += 10) listings.push(...(await fetchListings(r.id, ids.slice(i, Math.min(i + 10, take)))));
  const why = emptyFrom ? "a busca com mods não achou nada nesse orçamento" : "o trade recusou a soma por peso";
  const note = used === "count" ? `${why}; busquei itens com pelo menos metade dos mods e o Codex deu a nota` : used === "base" ? `${emptyFrom ? "as buscas com mods não acharam nada nesse orçamento" : "o trade recusou as buscas com mods"}; busquei a base pelo preço e o Codex deu a nota` : null;
  return { id: r.id, total: r.total ?? 0, url: tradeUrl(league, r.id), unmatched, listings, strategy: used, strategyNote: note };
}

export async function uniqueSearch(league, item, { maxPrice, maxLevel, status = "online" } = {}) {
  const q = baseQuery({ status, item, maxLevel, maxPrice });
  const r = await search(league, { query: q, sort: { price: "asc" } });
  const listings = r.result?.length ? await fetchListings(r.id, r.result.slice(0, 10)) : [];
  return { id: r.id, total: r.total ?? 0, url: tradeUrl(league, r.id), unmatched: [], listings, weights: [] };
}

// DPS e defesas da oferta, pelas propriedades do item (e "extended" quando o trade manda).
const gggTxt = (x) => String(x ?? "").replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1");
export function equipStats(raw) {
  const props = raw.properties ?? [];
  const find = (re) => props.find((p) => re.test(gggTxt(p.name)));
  const num = (v) => Number(String(v ?? "").replace(/[^\d.]/g, "")) || 0;
  const range = (p) => (p?.values ?? []).map((v) => String(v?.[0] ?? "").split("-").map(Number)).filter((r) => r.length === 2 && r.every(Number.isFinite));
  const aps = num(find(/^Attacks per Second$/i)?.values?.[0]?.[0]);
  const avg = (rs) => rs.reduce((t, [a, b]) => t + (a + b) / 2, 0);
  const phys = avg(range(find(/^Physical Damage$/i)));
  const ele = avg([...range(find(/^Elemental Damage$/i)), ...range(find(/^(Fire|Cold|Lightning) Damage$/i))]);
  const chaos = avg(range(find(/^Chaos Damage$/i)));
  const ex = raw.extended ?? {};
  const out = {
    pdps: ex.pdps ?? (aps && phys ? Math.round(phys * aps * 10) / 10 : 0),
    edps: ex.edps ?? (aps && ele ? Math.round(ele * aps * 10) / 10 : 0),
    aps,
    crit: num(find(/^Critical (Hit|Strike) Chance$/i)?.values?.[0]?.[0]),
    ar: ex.ar ?? num(find(/^Armour$/i)?.values?.[0]?.[0]),
    ev: ex.ev ?? num(find(/^Evasion Rating$/i)?.values?.[0]?.[0]),
    es: ex.es ?? num(find(/^Energy Shield$/i)?.values?.[0]?.[0]),
  };
  out.dps = ex.dps ?? Math.round((out.pdps + out.edps + (aps && chaos ? chaos * aps : 0)) * 10) / 10;
  return out;
}

export async function fetchListings(queryId, hashes) {
  if (!hashes.length) return [];
  const d = await request(`${BASE}/api/trade2/fetch/${hashes.join(",")}?query=${queryId}`);
  for (const r of d.result ?? []) {
    const it = r?.item;
    if (!it?.icon) continue;
    if (it.rarity === "Unique" || it.frameType === 3) learnIcon(`u:${it.name}`, it.icon);
    else learnIcon(`b:${it.baseType ?? it.typeLine}`, it.icon);
  }
  const txt = (a) => (a ?? []).map((m) => String(typeof m === "string" ? m : m?.description ?? "").replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1")).filter(Boolean);
  return (d.result ?? []).filter(Boolean).map((r) => ({
    id: r.id,
    name: r.item?.name ?? "",
    base: r.item?.typeLine ?? r.item?.baseType ?? "",
    ilvl: r.item?.ilvl ?? 0,
    icon: r.item?.icon ?? "",
    rarity: r.item?.rarity ?? r.item?.frameType,
    corrupted: !!r.item?.corrupted,
    implicits: txt(r.item?.implicitMods),
    explicits: [...txt(r.item?.fracturedMods), ...txt(r.item?.explicitMods), ...txt(r.item?.desecratedMods), ...txt(r.item?.craftedMods)],
    runes: txt(r.item?.runeMods),
    pob: r.item ? listingText(r.item) : null,
    equip: r.item ? equipStats(r.item) : null,
    reqLevel: (r.item?.requirements ?? []).find((q) => /level/i.test(q.name))?.values?.[0]?.[0] ?? null,
    price: r.listing?.price ? { amount: r.listing.price.amount, currency: r.listing.price.currency } : null,
    seller: r.listing?.account?.lastCharacterName ?? r.listing?.account?.name ?? "",
    online: !!r.listing?.account?.online,
    indexed: r.listing?.indexed ?? null,
    whisper: r.listing?.whisper ?? "",
    hideoutToken: r.listing?.hideout_token ?? null,
    // compra direta (no PoE2 tem taxa e se compra no hideout do vendedor): whisper não serve
    instant: !!(r.listing?.fee || r.listing?.hideout_token),
    whisperToken: r.listing?.whisper_token ?? null,
    method: r.listing?.method ?? "",
  }));
}

export function weightsFromItem(item) {
  const out = [];
  const res = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
  for (const m of item.explicits) {
    const r = resistBreakdown(m.text);
    if (r.fire || r.cold || r.lightning || r.chaos) {
      for (const k of Object.keys(res)) res[k] += r[k];
      continue;
    }
    const v = modValue(m.text);
    if (!v) continue;
    out.push({ text: m.text, weight: 100 / Math.abs(v), target: v });
  }
  const ele = res.fire + res.cold + res.lightning;
  if (ele) out.push({ resEls: ["fire", "cold", "lightning"].filter((e) => res[e] > 0), text: `+${ele}% resistências elementais`, weight: 100 / ele, target: ele });
  if (res.chaos) out.push({ resEls: ["chaos"], text: `+${res.chaos}% resistência a caos`, weight: 100 / res.chaos, target: res.chaos });
  return out;
}

// "Ir pro hideout" / "Whisper direto" do site: precisa do POESESSID da sua conta.
export async function travel(token, { league = "", queryId = "" } = {}) {
  const referer = queryId ? tradeUrl(league, queryId) : `${BASE}/trade2/search/poe2/${encodeURIComponent(league)}`;
  try {
    return await request(`${BASE}/api/trade2/whisper`, { method: "POST", body: { token }, headers: { "x-requested-with": "XMLHttpRequest", origin: BASE, referer } });
  } catch (e) {
    if (e instanceof HttpError && (e.status === 401 || e.status === 403)) throw Object.assign(new Error("O site recusou: sessão expirada ou POESESSID errado. Pegue um novo em Ajustes → Trade e dados."), { status: 401 });
    if (e instanceof HttpError && e.status === 400) throw Object.assign(new Error(`O site recusou a viagem (${e.message}). A oferta pode ter saído ou o link expirou — busque de novo.`), { status: 400 });
    throw e;
  }
}
