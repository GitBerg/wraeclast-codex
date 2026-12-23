// Busca por orçamento: "o item mais perto do guia que cabe no bolso".
// plano = uma linha por coisa que importa no item do guia (mod, total pseudo, DPS, defesa),
// cada uma com alvo, modo (precisa / pontua / ignora), mínimo e importância 0–3.
import { template, modValue, classifyMod, resistBreakdown } from "./mods.mjs";
import { game } from "./gamedata.mjs";
import { stats, findStat, categoryOf, search, fetchListings, tradeUrl, complexity } from "./trade.mjs";

const IMP = { "skill-level": 3, movement: 3, damage: 2, life: 2, es: 2, resist: 2, spirit: 2, defence: 1, attribute: 1, mana: 1, loot: 0, other: 1 };
const GROUP_PT = { "skill-level": "nível de skill", movement: "movimento", damage: "dano", life: "vida", es: "energy shield", resist: "resistência", spirit: "spirit", defence: "defesa", attribute: "atributo", mana: "mana", loot: "loot", other: "outro" };

const r1 = (v) => Math.round(v * 10) / 10;
const tplOf = (t) => template(String(t ?? ""));

// ---------- alvo de arma e de armadura a partir da base + mods locais ----------
function weaponTarget(item) {
  const b = game().bases[item.base];
  if (!b?.w) return null;
  let inc = 0;
  let addMin = 0;
  let addMax = 0;
  let ias = 0;
  const ele = [];
  const used = new Set();
  for (const m of item.explicits ?? []) {
    const t = tplOf(m.text);
    const n = (m.text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
    if (t === "#% increased physical damage") (inc += n[0]), used.add(m.text);
    else if (t === "adds # to # physical damage") (addMin += n[0]), (addMax += n[1]), used.add(m.text);
    else if (t === "#% increased attack speed") (ias += n[0]), used.add(m.text);
    else if (/^adds # to # (fire|cold|lightning) damage$/.test(t)) ele.push((n[0] + n[1]) / 2), used.add(m.text);
  }
  const aps = b.w.aps * (1 + ias / 100);
  const pdps = (((b.w.min + addMin + b.w.max + addMax) / 2) * (1 + inc / 100)) * aps;
  const edps = ele.reduce((t, v) => t + v, 0) * aps;
  return { pdps: Math.round(pdps), edps: Math.round(edps), aps: Math.round(aps * 100) / 100, crit: b.w.crit, used, base: b.w };
}

const DEF_LOCAL = [
  [/^#% increased armour$/, ["ar"]],
  [/^#% increased evasion rating$/, ["ev"]],
  [/^#% increased energy shield$/, ["es"]],
  [/^#% increased armour and evasion$/, ["ar", "ev"]],
  [/^#% increased armour and energy shield$/, ["ar", "es"]],
  [/^#% increased evasion and energy shield$/, ["ev", "es"]],
];
const DEF_FLAT = [
  [/^# to armour$/, "ar"],
  [/^# to evasion rating$/, "ev"],
  [/^# to maximum energy shield$/, "es"],
];
const DEF_PT = { ar: "Armadura", ev: "Evasão", es: "Energy shield" };

function defenceTarget(item) {
  const b = game().bases[item.base];
  if (!b?.d) return null;
  const inc = { ar: 0, ev: 0, es: 0 };
  const flat = { ar: 0, ev: 0, es: 0 };
  const used = new Set();
  for (const m of item.explicits ?? []) {
    const t = tplOf(m.text);
    const v = modValue(m.text) ?? 0;
    for (const [re, keys] of DEF_LOCAL) if (re.test(t)) (keys.forEach((k) => (inc[k] += v)), used.add(m.text));
    for (const [re, k] of DEF_FLAT) if (re.test(t)) (flat[k] += v), used.add(m.text);
  }
  const out = {};
  for (const k of ["ar", "ev", "es"]) {
    const v = Math.round(((b.d[k] ?? 0) + flat[k]) * (1 + inc[k] / 100));
    if (v > 0) out[k] = v;
  }
  return Object.keys(out).length ? { ...out, used } : null;
}

// ---------- plano ----------
const PSEUDO = {
  ele: "+#% total Elemental Resistance",
  chaos: "+#% total to Chaos Resistance",
  life: "+# total maximum Life",
  mana: "+# total maximum Mana",
  es: "+# total maximum Energy Shield",
  attr: "+# total to Attributes",
  move: "#% increased Movement Speed",
};

const attrTotal = (text) => {
  const t = tplOf(text);
  const v = modValue(text) ?? 0;
  if (t === "# to all attributes") return v * 3;
  if (/^# to (strength|dexterity|intelligence)$/.test(t)) return v;
  if (/^# to (strength|dexterity|intelligence) and (strength|dexterity|intelligence)$/.test(t)) return v * 2;
  return 0;
};

export async function buildPlan(item) {
  const idx = await stats();
  const b = game().bases[item.base] ?? null;
  const isArmour = !!b?.d;
  const rows = [];
  const notes = [];
  const unique = item.rarity === "UNIQUE";
  const plan = {
    item: { name: item.name, base: item.base, rarity: item.rarity, type: b?.type ?? item.itemType ?? "", levelReq: item.levelReq || b?.lvl || 0, mods: (item.explicits ?? []).map((m) => m.text), partial: !!item.fromGuide },
    category: categoryOf(item),
    unique,
    rows,
    notes,
  };
  if (unique) return plan;

  const weapon = weaponTarget(item);
  const defence = weapon ? null : defenceTarget(item);
  if (weapon?.pdps) rows.push({ key: "eq:pdps", kind: "equip", field: "pdps", label: "DPS físico", group: "damage", target: weapon.pdps, mode: "need", min: Math.round(weapon.pdps * 0.75), imp: 3, note: `calculado: base ${item.base} + mods do guia (sem qualidade)` });
  if (weapon?.edps) rows.push({ key: "eq:edps", kind: "equip", field: "edps", label: "DPS elemental", group: "damage", target: weapon.edps, mode: "score", min: Math.round(weapon.edps * 0.6), imp: 2 });
  if (defence) for (const k of ["ar", "ev", "es"]) if (defence[k]) rows.push({ key: `eq:${k}`, kind: "equip", field: k, label: DEF_PT[k], group: "defence", target: defence[k], mode: "off", min: Math.round(defence[k] * 0.7), imp: 1, note: "base + mods locais do guia" });

  const res = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
  const resMods = [];
  let life = 0;
  let mana = 0;
  let attr = 0;
  const attrMods = [];
  for (const m of item.explicits ?? []) {
    const text = m.text;
    const t = tplOf(text);
    const v = modValue(text);
    if (weapon?.used.has(text)) {
      rows.push({ key: `x:${t}`, kind: "explicit", text, label: text, group: "damage", target: v, mode: "off", min: v ? Math.floor(Math.abs(v) * 0.7) : null, imp: 0, statId: findStat(idx, text, "explicit", item), covered: "DPS físico", note: "já entra no DPS físico" });
      continue;
    }
    const r = resistBreakdown(text);
    if (r.fire || r.cold || r.lightning || r.chaos) {
      for (const k of Object.keys(res)) res[k] += r[k];
      resMods.push(text);
      continue;
    }
    if (t === "# to maximum life") {
      life += v ?? 0;
      continue;
    }
    if (t === "# to maximum mana") {
      mana += v ?? 0;
      continue;
    }
    const a = attrTotal(text);
    if (a) {
      attr += a;
      attrMods.push(text);
      continue;
    }
    const group = classifyMod(text);
    const kinds = ["explicit", ...(m.desecrated ? ["desecrated"] : []), ...(m.fractured ? ["fractured"] : []), "implicit"];
    let statId = null;
    let negative = false;
    for (const k of kinds) statId ??= findStat(idx, text, k, item);
    if (!statId) {
      const flipped = text.replace(/\breduced\b/, "increased").replace(/\bless\b/, "more");
      if (flipped !== text) for (const k of kinds) statId ??= findStat(idx, flipped, k, item);
      negative = !!statId;
    }
    const isDef = defence?.used.has(text);
    rows.push({
      key: `x:${t}`, kind: "explicit", text, label: text, group, statId, negative, target: v, min: v ? Math.floor(Math.abs(v) * 0.7) : null,
      mode: !statId || !v ? "off" : group === "skill-level" ? "need" : "score",
      imp: isDef ? 1 : IMP[group] ?? 1,
      note: !statId ? "o trade não tem esse mod (ou o texto do guia está diferente)" : !v ? "sem número pra comparar" : isDef ? "mod local de defesa" : undefined,
      unmatched: !statId,
    });
    if (group === "skill-level" && v) rows.at(-1).min = Math.max(1, v - 1);
  }
  const ele = res.fire + res.cold + res.lightning;
  const pseudoRow = (key, label, text, target, imp, group, from) => {
    if (!target) return;
    const statId = findStat(idx, text, "pseudo", item);
    rows.push({ key, kind: "pseudo", text, label, group, statId, target, min: Math.floor(target * 0.7), mode: statId ? "score" : "off", imp, from, note: statId ? "total: conta implícito, explícito e runas" : "pseudo indisponível nos dados do trade", unmatched: !statId });
  };
  const elsTxt = ["fire", "cold", "lightning"].filter((e) => res[e]).map((e) => ({ fire: "fogo", cold: "frio", lightning: "raio" })[e]).join(" + ");
  pseudoRow("p:ele", `Resistência elemental total (${elsTxt})`, PSEUDO.ele, ele, 2, "resist", resMods.filter((x) => !/chaos/i.test(x)));
  pseudoRow("p:chaos", "Resistência a caos total", PSEUDO.chaos, res.chaos, 2, "resist", resMods.filter((x) => /chaos/i.test(x)));
  pseudoRow("p:life", "Vida máxima total", PSEUDO.life, life, 2, "life");
  pseudoRow("p:mana", "Mana máxima total", PSEUDO.mana, mana, 1, "mana");
  pseudoRow("p:attr", "Atributos (soma)", PSEUDO.attr, attr, 1, "attribute", attrMods);

  // ordem: o que mais pesa primeiro
  const order = { need: 0, score: 1, off: 2 };
  rows.sort((a, z) => order[a.mode] - order[z.mode] || z.imp - a.imp);
  if (item.fromGuide) notes.push("O guia só descreve os mods principais do item; os alvos vêm do texto dele.");
  return plan;
}

// ---------- consulta ----------
// Peso no trade = importância × 100 / alvo. Com alvo pequeno (ex.: +4% caos) o peso explode e um único mod
// domina a soma; o piso usa um valor "normal" pra esse tipo de mod.
const FLOOR = { "p:ele": 60, "p:chaos": 15, "p:life": 70, "p:mana": 50, "p:attr": 20 };
const GROUP_FLOOR = { movement: 15, "skill-level": 1, resist: 15, life: 40, es: 30, spirit: 20 };
export const weightOf = (r) => {
  const t = Math.max(Math.abs(r.target || 0), FLOOR[r.key] ?? 0, r.kind === "explicit" ? GROUP_FLOOR[r.group] ?? 0 : 0);
  return Math.round(((r.imp * 100) / (t || 1)) * 1000) / 1000;
};
const scoreRows = (rows) => rows.filter((r) => r.mode === "score" && r.kind !== "equip" && r.statId && r.target && r.imp > 0);
export const fullScore = (rows) => rows.filter((r) => r.mode !== "off" && r.target && r.imp > 0).reduce((t, r) => t + r.imp * 100, 0);

// Estratégias, da melhor pra mais simples. O trade do PoE2 recusa soma por peso em categorias grandes
// ("query too complex") mesmo com poucos mods; aí cai pra "tem pelo menos N dos mods" e depois só os obrigatórios.
export const STRATEGIES = ["weight", "count", "need"];
export const STRATEGY_PT = {
  weight: "soma por peso no trade",
  count: "o trade recusou a soma por peso; busquei pelo degrau mais exigente que achou itens e o Codex deu a nota",
  need: "o trade recusou as buscas com mods opcionais; busquei só pelos obrigatórios e o Codex deu a nota",
  base: "o trade recusou as buscas com mods; busquei a base pelo preço e o Codex deu a nota",
};

export function planQuery(plan, opts = {}, strategy = "weight") {
  const { status = "online", baseMode = "category", maxLevel, maxPriceEx, minScorePct = 0, corrupted = "any", item } = opts;
  const rows = plan.rows;
  const q = { status: { option: status }, stats: [], filters: {} };
  const tf = {};
  if (plan.unique) {
    q.name = plan.item.name;
    q.type = plan.item.base;
    tf.rarity = { option: "unique" };
  } else {
    if (baseMode === "exact" || !plan.category) q.type = plan.item.base;
    else tf.category = { option: plan.category };
    tf.rarity = { option: "nonunique" };
  }
  q.filters.type_filters = { filters: tf };
  if (maxLevel) q.filters.req_filters = { filters: { lvl: { max: Number(maxLevel) } } };
  if (maxPriceEx) q.filters.trade_filters = { filters: { price: { max: Math.round(Number(maxPriceEx) * 100) / 100 } } };
  if (corrupted === "no") q.filters.misc_filters = { filters: { corrupted: { option: "false" } } };
  const eq = {};
  for (const r of rows) if (r.kind === "equip" && r.mode === "need" && r.min > 0) eq[r.field] = { min: r.min };
  if (Object.keys(eq).length) q.filters.equipment_filters = { filters: eq };

  if (!plan.unique) {
    const sr = scoreRows(rows);
    if (sr.length && strategy === "count") {
      // degrau da escada: cada mod com pelo menos `frac` do alvo, e pelo menos `share` dos mods
      const frac = opts.ladder?.frac ?? 0.5;
      const share = opts.ladder?.share ?? Math.max(0.5, Math.min(1, (Number(minScorePct) || 0) / 100));
      const f = sr.map((r) => ({ id: r.statId, value: r.negative ? { max: -Math.floor(Math.abs(r.target) * frac) } : { min: Math.floor(Math.abs(r.target) * frac) || undefined } })).filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
      const need = Math.max(1, Math.ceil(f.length * share));
      q.stats.push(need >= f.length ? { type: "and", filters: f } : { type: "count", filters: f, value: { min: need } });
    } else if (sr.length && strategy === "weight") {
      const total = sr.reduce((t, r) => t + weightOf(r) * Math.abs(r.target), 0);
      const g = { type: "weight", filters: sr.map((r) => ({ id: r.statId, value: { weight: weightOf(r) } })), value: {} };
      // dedup (dois mods podem cair no mesmo stat)
      g.filters = g.filters.filter((f, i, a) => a.findIndex((x) => x.id === f.id) === i);
      if (minScorePct > 0) g.value.min = Math.round(total * (minScorePct / 100));
      else g.value.min = 1;
      q.stats.push(g);
    }
    const need = rows.filter((r) => r.mode === "need" && r.kind !== "equip" && r.statId);
    if (need.length) q.stats.push({ type: "and", filters: need.map((r) => ({ id: r.statId, value: r.negative ? { max: -Math.abs(r.min ?? 0) } : r.min ? { min: Number(r.min) } : {} })) });
  }
  const hasWeight = strategy === "weight" && q.stats[0]?.type === "weight";
  const sort = opts.sort === "price" || !hasWeight ? { price: "asc" } : { "statgroup.0": "desc" };
  return { query: q, sort };
}

// ---------- nota de cada oferta ----------
const listingPseudo = (l) => {
  const all = [...(l.implicits ?? []), ...(l.explicits ?? []), ...(l.runes ?? [])];
  const res = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
  let life = 0;
  let mana = 0;
  let attr = 0;
  for (const m of all) {
    const r = resistBreakdown(m);
    for (const k of Object.keys(res)) res[k] += r[k];
    const t = tplOf(m);
    if (t === "# to maximum life") life += modValue(m) ?? 0;
    if (t === "# to maximum mana") mana += modValue(m) ?? 0;
    attr += attrTotal(m);
  }
  return { "p:ele": res.fire + res.cold + res.lightning, "p:chaos": res.chaos, "p:life": life, "p:mana": mana, "p:attr": attr };
};

export function rowValue(l, r, pseudo = listingPseudo(l)) {
  if (r.kind === "equip") return l.equip?.[r.field] ?? null;
  if (r.kind === "pseudo") return pseudo[r.key] ?? 0;
  const want = tplOf(r.text);
  const flip = tplOf(r.text.replace(/\breduced\b/, "increased").replace(/\bless\b/, "more"));
  for (const m of [...(l.explicits ?? []), ...(l.implicits ?? []), ...(l.runes ?? [])]) {
    const t = tplOf(m);
    if (t === want || t === flip) return modValue(m);
  }
  return null;
}

export function scoreListing(l, rows) {
  const pseudo = listingPseudo(l);
  const active = rows.filter((r) => r.mode !== "off" && r.target && r.imp > 0);
  const full = active.reduce((t, r) => t + r.imp * 100, 0) || 1;
  let pts = 0;
  let extra = 0;
  let below = 0;
  const hits = [];
  for (const r of rows) {
    if (r.mode === "off") continue;
    const v = rowValue(l, r, pseudo);
    const ratio = v && r.target ? Math.abs(v) / Math.abs(r.target) : 0;
    // % do guia: cada mod conta no máximo 100% (passar do alvo num mod não tapa buraco de outro);
    // o excedente só desempata.
    if (r.target && r.imp > 0) {
      pts += Math.min(1, ratio) * r.imp * 100;
      extra += Math.max(0, Math.min(0.5, ratio - 1)) * r.imp * 100;
    }
    const isBelow = r.mode === "need" && (v === null || (r.min && Math.abs(v) < Math.abs(r.min)));
    if (isBelow) below++;
    hits.push({ key: r.key, label: r.label, value: v === null ? null : r1(v), target: r.target, ratio: Math.round(ratio * 100) / 100, need: r.mode === "need", min: r.mode === "need" ? r.min : undefined, below: isBelow || undefined });
  }
  return { score: Math.round(pts + extra), pct: Math.round((pts / full) * 100), below, hits };
}

export async function runPlan(league, plan, opts = {}, rates = null) {
  let r = null;
  let body = null;
  let used = null;
  let exact = false;
  let emptyFrom = null;
  let lastEmpty = null;
  const tried = [];
  // escada do plano B: do mais exigente pro mais solto; o primeiro degrau com resultado é o melhor que o dinheiro compra
  const LADDER = [{ frac: 0.75, share: 0.75 }, { frac: 0.5, share: 0.6 }, { frac: 0.35, share: 0.5 }];
  const steps = plan.unique ? [["weight"]] : [["weight"], ...LADDER.map((l) => ["count", l]), ["need"]];
  let ladderUsed = null;
  for (const [strategy, ladder] of steps) {
    const { query, sort } = planQuery(plan, { ...opts, ladder }, strategy);
    if (exact) {
      delete query.filters.type_filters.filters.category;
      query.type = plan.item.base;
    }
    if (!plan.unique && !query.stats.length && !query.filters.equipment_filters) {
      if (strategy === "weight" && !plan.rows.some((x) => x.mode !== "off")) throw Object.assign(new Error("Marque pelo menos um mod como “Pontua” ou “Precisa”."), { status: 400 });
      if (strategy !== "need") continue;
      // último recurso: a base/categoria pelo preço, e o Codex dá a nota
    }
    // mesma consulta da estratégia anterior (ex.: sem mods opcionais) não adianta repetir
    const sig = JSON.stringify(query);
    if (tried.includes(sig)) continue;
    tried.push(sig);
    body = { query, sort };
    try {
      r = await search(league, body, { trim: false });
    } catch (e) {
      if (e.categoryProblem && !exact) {
        exact = true;
        delete query.filters.type_filters.filters.category;
        query.type = plan.item.base;
        try {
          r = await search(league, body, { trim: false });
        } catch (e2) {
          if (!e2.tooComplex) throw e2;
          continue;
        }
      } else if (e.tooComplex) continue;
      else throw e;
    }
    const isLast = strategy === "need";
    if (!(r.total > 0) && !isLast && !plan.unique) {
      emptyFrom ??= strategy;
      lastEmpty = { r, body };
      r = null;
      continue;
    }
    used = strategy === "need" && !query.stats.length && !query.filters.equipment_filters ? "base" : strategy;
    ladderUsed = ladder ?? null;
    break;
  }
  if (!r && lastEmpty) {
    ({ r, body } = lastEmpty);
    used = "empty";
  }
  if (!r) throw Object.assign(new Error("O trade recusou até a busca mais simples (só os mods obrigatórios). Tente trocar algum “Precisa” por “Ignora”, ou “Só a mesma base”."), { status: 400 });
  const cx = complexity(body.query);
  const many = used === "weight" ? Number(opts.count) || 20 : 30;
  if (r.total === 0) return { id: r.id, total: 0, url: tradeUrl(league, r.id), complexity: complexity(body.query), query: body, listings: [], full: fullScore(plan.rows), strategy: used, strategyNote: emptyFrom ? "nem a busca mais aberta achou algo nesse orçamento e nível — aumente o orçamento ou o nível máximo" : null };
  const ids = (r.result ?? []).slice(0, Math.min(30, many));
  const listings = [];
  for (let i = 0; i < ids.length; i += 10) listings.push(...(await fetchListings(r.id, ids.slice(i, i + 10))));
  const toEx = (p) => {
    if (!p) return null;
    if (p.currency === "exalted") return p.amount;
    if (p.currency === "divine" && rates?.divine) return p.amount * rates.divine;
    if (p.currency === "chaos" && rates?.chaos) return p.amount * rates.chaos;
    return null;
  };
  const scored = listings.map((l) => {
    const s = scoreListing(l, plan.rows);
    const priceEx = toEx(l.price);
    return { ...l, ...s, priceEx, perEx: priceEx ? Math.round((s.pct / Math.max(1, priceEx)) * 100) / 100 : null };
  });
  return { id: r.id, total: r.total ?? 0, url: tradeUrl(league, r.id), complexity: cx, query: body, listings: scored, full: fullScore(plan.rows), strategy: used, ladder: ladderUsed, strategyNote: used === "count" && ladderUsed ? `${emptyFrom && emptyFrom !== "weight" ? "a busca mais exigente não achou nada nesse orçamento" : "o trade recusou a soma por peso"}; o melhor degrau que achou itens foi “${Math.round(ladderUsed.share * 100)}% dos mods com ${Math.round(ladderUsed.frac * 100)}%+ do alvo” e o Codex deu a nota` : used === "weight" ? null : used === "empty" ? "nem a busca mais aberta achou algo nesse orçamento e nível — aumente o orçamento ou troque alguns “Precisa” por “Pontua”" : emptyFrom ? STRATEGY_PT[used].replace(/^o trade recusou[^;]*/, "a busca com os mods não achou nada nesse orçamento") : STRATEGY_PT[used] };
}

// Seu item atual no mesmo formato de oferta, pra comparar.
export function asListing(item) {
  if (!item) return null;
  const w = weaponTarget(item);
  const d = w ? null : defenceTarget(item);
  return {
    name: item.name,
    base: item.base,
    rarity: item.rarity,
    implicits: item.implicits ?? [],
    explicits: (item.explicits ?? []).map((m) => (typeof m === "string" ? m : m.text)),
    runes: item.runes ?? [],
    equip: w ? { pdps: w.pdps, edps: w.edps, aps: w.aps } : d ? { ar: d.ar ?? 0, ev: d.ev ?? 0, es: d.es ?? 0 } : null,
  };
}
