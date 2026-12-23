import { search, fetchListings, tradeUrl, stats, findStat } from "./trade.mjs";
import { buildPlan } from "./budget.mjs";
import { resistBreakdown, template, modValue } from "./mods.mjs";
import { game } from "./gamedata.mjs";

export const KIT_SLOTS = {
  helmet: { label: "Elmo", cat: "armour.helmet", armour: true },
  body: { label: "Peitoral", cat: "armour.chest", armour: true },
  gloves: { label: "Luvas", cat: "armour.gloves", armour: true },
  boots: { label: "Botas", cat: "armour.boots", armour: true },
  shield: { label: "Escudo", cat: "armour.shield", armour: true },
  focus: { label: "Foco", cat: "armour.focus" },
  belt: { label: "Cinto", cat: "accessory.belt" },
  amulet: { label: "Amuleto", cat: "accessory.amulet" },
  ring: { label: "Anel", cat: "accessory.ring" },
};

const DEF_TYPES = { str: ["ar"], dex: ["ev"], int: ["es"], strdex: ["ar", "ev"], strint: ["ar", "es"], dexint: ["ev", "es"] };
const ELEMENTS = ["fire", "cold", "lightning", "chaos"];

const toEx = (price, rates) => {
  if (!price) return null;
  if (price.currency === "exalted") return price.amount;
  if (price.currency === "divine" && rates?.divine) return price.amount * rates.divine;
  if (price.currency === "chaos" && rates?.chaos) return price.amount * rates.chaos;
  return null;
};

const resOf = (l) => {
  const out = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
  for (const m of [...l.implicits, ...l.explicits, ...l.runes]) {
    const r = resistBreakdown(m);
    for (const k of ELEMENTS) out[k] += r[k];
  }
  return out;
};

// tipo de defesa da base: Armadura = força, Evasão = destreza, Energy Shield = inteligência
export const defTypeOf = (base) => {
  const d = game().bases[base]?.d;
  if (!d) return null;
  const k = [d.ar > 0 ? "str" : "", d.ev > 0 ? "dex" : "", d.es > 0 ? "int" : ""].join("");
  return DEF_TYPES[k] ? k : null;
};
const DEF_LABEL = { str: "Armadura (força)", dex: "Evasão (destreza)", int: "Energy Shield (int.)", strdex: "Armadura + Evasão", strint: "Armadura + ES", dexint: "Evasão + ES" };

const defOk = (base, type) => {
  const want = DEF_TYPES[type];
  if (!want) return true;
  const d = game().bases[base]?.d;
  if (!d) return true;
  const has = { ar: d.ar > 0, ev: d.ev > 0, es: d.es > 0 };
  return ["ar", "ev", "es"].every((k) => has[k] === want.includes(k));
};

const PSEUDO_RES = { fire: "+#% total to Fire Resistance", cold: "+#% total to Cold Resistance", lightning: "+#% total to Lightning Resistance", chaos: "+#% total to Chaos Resistance" };
const ELE_TOTAL = "+#% total Elemental Resistance";

// Afixos essenciais do item da build nesse slot (vida, movimento, +nível de skill…), no máximo 2,
// pra a peça que fecha resistência não te tirar o que a build precisa.
// rótulo curto do afixo pra etiqueta: "Adds 4 to 8 Physical Damage to Attacks" → "dano físico nos ataques"
const SHORT = [[/maximum life|vida m[aá]xima/i, "vida"], [/maximum energy shield/i, "energy shield"], [/maximum mana/i, "mana"], [/movement speed/i, "velocidade"], [/physical damage to attacks/i, "dano físico"], [/(fire|cold|lightning) damage to attacks/i, "dano elemental"], [/attack speed/i, "vel. de ataque"], [/critical (hit )?chance/i, "chance de crítico"], [/critical damage/i, "dano crítico"], [/level of all/i, "+nível de skill"], [/dexterity/i, "destreza"], [/intelligence/i, "inteligência"], [/strength/i, "força"], [/rarity/i, "raridade"], [/evasion/i, "evasão"], [/armour/i, "armadura"], [/spirit/i, "spirit"]];
const shortLabel = (e) => SHORT.find(([re]) => re.test(`${e.label} ${e.text}`))?.[1] ?? e.label;

async function essentialsOf(target) {
  if (!target || target.rarity === "UNIQUE") return [];
  const plan = await buildPlan(target);
  return plan.rows
    .filter((r) => r.statId && r.target && r.group !== "resist" && r.kind !== "equip" && !r.covered && (r.imp >= 2 || r.key === "p:life" || r.group === "movement"))
    .sort((a, b) => b.imp - a.imp)
    .slice(0, 4)
    .map((r) => ({ id: r.statId, label: r.label, text: r.text, target: r.target, min: Math.max(1, Math.floor(Math.abs(r.target) * 0.3)), key: r.key, kind: r.kind }));
}

// molde do texto pra comparar mods; pseudo ("+# total maximum Life") casa com o normal ("+# to maximum Life")
const normMod = (t) => template(String(t ?? "")).replace(/\b(total|pseudo)\s+/g, "").replace(/\bto\s+/g, "").replace(/^#\s*/, "");
const modsOf = (it) => [...(it?.implicits ?? []), ...(it?.explicits ?? [])].map((m) => (typeof m === "string" ? m : m?.text ?? "")).filter(Boolean);
// valor somado de um afixo num item (ex.: duas linhas de vida contam juntas)
const valueIn = (it, text) => {
  const want = normMod(text);
  let v = 0;
  for (const m of modsOf(it)) if (normMod(m) === want) v += Math.abs(modValue(m) ?? 0);
  return v;
};

export async function kitSlotSearch({ league, slot, type = "any", deficits, share, maxPriceEx, maxLevel, status = "online", rates, target = null, useEssentials = true, current = [], charLevel = 0 }) {
  const def = KIT_SLOTS[slot];
  if (!def) throw Object.assign(new Error("Slot inválido"), { status: 400 });
  const need = ELEMENTS.filter((e) => deficits[e] > 0);
  if (!need.length) throw Object.assign(new Error("Nenhuma resistência faltando."), { status: 400 });
  const idx = await stats();
  const resFilters = need.map((e) => ({ id: findStat(idx, PSEUDO_RES[e], "pseudo", null), value: { weight: 1 } })).filter((f) => f.id);
  const eleTotal = findStat(idx, ELE_TOTAL, "pseudo", null);
  if (!resFilters.length) throw Object.assign(new Error("Não achei as resistências na lista do trade."), { status: 502 });
  const ess0 = useEssentials ? await essentialsOf(target).catch(() => []) : [];
  // mínimo de cada afixo: perto do valor do guia (70%) e nunca abaixo do que você já tem no slot
  // (anéis: compara com o pior dos dois, que é o que você trocaria)
  const ess = ess0.map((e) => {
    const mine = current.length ? Math.min(...current.map((it) => valueIn(it, e.text))) : 0;
    const min = Math.max(1, Math.round(Math.abs(e.target) * 0.7), Math.round(mine));
    return { ...e, min, mine };
  });
  const filters = { type_filters: { filters: { category: { option: def.cat }, rarity: { option: "nonunique" } } } };
  if (maxPriceEx) filters.trade_filters = { filters: { price: { max: Math.ceil(maxPriceEx) } } };
  // personagem alto: nada de peça de começo de jogo (o nível exigido acompanha o tier dos afixos)
  const minLvl = charLevel >= 60 ? Math.min(65, charLevel - 15) : 0;
  if (maxLevel || minLvl) filters.req_filters = { filters: { lvl: { ...(minLvl ? { min: minLvl } : {}), ...(maxLevel ? { max: maxLevel } : {}) } } };
  const wanted = def.armour ? DEF_TYPES[type] : null;
  if (wanted) filters.equipment_filters = { filters: Object.fromEntries(wanted.map((k) => [k, { min: 1 }])) };
  // "pelo menos K destes afixos da build" (count), em vez de exigir todos: assim acha peça no orçamento
  let essNeed = Math.min(2, ess.length);
  const essGroup = ess.length ? [{ type: "count", value: { min: 1 }, filters: ess.map((e) => ({ id: e.id, value: { min: e.min } })) }] : [];
  const essWith = (k) => (essGroup.length ? [{ ...essGroup[0], value: { min: k } }] : []);
  const eleNeed = need.filter((e) => e !== "chaos");
  // do melhor pro mais simples; vazio ou "complexa demais" → próximo
  const attempts = [
    // mais barato primeiro entre as que dão pelo menos a parte desse slot (ordenar por "mais resistência"
    // trazia só peças carregadas e caras, e o kit estourava o limite)
    ["weight+ess", (min) => [{ type: "weight", filters: resFilters, value: { min } }, ...essWith(essNeed)], { price: "asc" }],
    ["weight", (min) => [{ type: "weight", filters: resFilters, value: { min } }], { price: "asc" }],
    ...(eleTotal && eleNeed.length ? [["total+ess", (min) => [{ type: "and", filters: [{ id: eleTotal, value: { min } }] }, ...essWith(essNeed)], { price: "asc" }], ["total", (min) => [{ type: "and", filters: [{ id: eleTotal, value: { min } }] }], { price: "asc" }]] : []),
  ].filter(([name]) => ess.length || !name.includes("ess"));
  // Poucas buscas por peça (o trade limita): por elemento c/ afixos → (vazio) sem afixos;
  // (recusou) total elemental c/ afixos → total. Só se nada achar, metade da resistência exigida.
  let r = null;
  let used = null;
  let threshold = Math.max(1, Math.round(share));
  const run = async (name, min) => {
    const a = attempts.find((x) => x[0] === name);
    if (!a) return "skip";
    const body = { query: { status: { option: status }, stats: a[1](min), filters }, sort: a[2] };
    try {
      const res = await search(league, body, { trim: false });
      r ??= res;
      if (res.total > 0) {
        r = res;
        used = name;
        threshold = min;
        return "ok";
      }
      return "empty";
    } catch (e) {
      if (e.tooComplex) return "complex";
      throw e;
    }
  };
  const order = async (min) => {
    const first = ess.length ? "weight+ess" : "weight";
    const a = await run(first, min);
    if (a === "ok") return;
    if (a === "empty") {
      // com 2 afixos não achou: tenta com pelo menos 1 antes de largar os afixos
      if (ess.length && essNeed > 1) {
        essNeed = 1;
        if ((await run("weight+ess", min)) === "ok") return;
      }
      if (ess.length && (await run("weight", min)) === "ok") return;
      return;
    }
    // recusou por elemento: total elemental
    const b = await run(ess.length ? "total+ess" : "total", min);
    if (b === "ok") return;
    if (b === "empty" && ess.length) await run("total", min);
  };
  await order(threshold);
  if (!used && threshold > 10) await order(Math.max(1, Math.round(threshold / 2)));
  if (!r) throw Object.assign(new Error("O trade recusou todas as formas de busca desse slot."), { status: 400 });
  const hashes = used ? r.result ?? [] : [];
  const raw = [...(hashes.length ? await fetchListings(r.id, hashes.slice(0, 10)) : []), ...(hashes.length > 10 ? await fetchListings(r.id, hashes.slice(10, 20)) : [])];
  const withEssSort = ess.length > 0;
  const listings = raw
    .filter((l) => !def.armour || type === "any" || defOk(l.base, type))
    .map((l) => ({ id: l.id, name: l.name, base: l.base, icon: l.icon, rarity: l.rarity, implicits: l.implicits, explicits: l.explicits, runes: l.runes, corrupted: l.corrupted, reqLevel: l.reqLevel, price: l.price, priceEx: toEx(l.price, rates), seller: l.seller, online: l.online, whisper: l.whisper, instant: l.instant, hideoutToken: l.hideoutToken, whisperToken: l.whisperToken, method: l.method, res: resOf(l) }))
    .filter((l) => need.some((e) => l.res[e] > 0))
    .map((l) => {
      // quais afixos da build essa peça tem
      // quais afixos da build a peça tem, com o valor dela e o seu atual
      const hits = ess.map((e) => ({ e, v: valueIn(l, e.text) })).filter((x) => x.v > 0).map(({ e, v }) => ({ label: shortLabel(e), v: Math.round(v), mine: Math.round(e.mine), worse: e.mine > 0 && v < e.mine }));
      return { ...l, essHits: hits };
    })
    .sort((a, b) => (withEssSort ? b.essHits.length - a.essHits.length : 0) || (a.priceEx ?? 1e9) - (b.priceEx ?? 1e9));
  const withEss = used?.includes("ess");
  let note = !used ? "nada nesse orçamento/nível" : ess.length && !withEss ? "Nenhuma peça nesse orçamento tem resistência e os afixos da build juntos: estas só fecham a resistência." : withEss && essNeed === 1 && ess.length > 1 ? "Com 2 afixos da build não achou nesse orçamento: estas têm pelo menos 1." : used.startsWith("total") ? "o trade recusou a busca por elemento; busquei pela resistência elemental total" : null;
  return { slot, label: def.label, queryId: r.id, url: tradeUrl(league, r.id), total: used ? r.total ?? 0 : 0, threshold, listings, essentials: ess.map((e) => ({ label: shortLabel(e), min: e.min, target: e.target, mine: Math.round(e.mine) })), essNeed: withEss ? essNeed : 0, withEssentials: !!withEss, minLvl: minLvl || null, charLevel, defLabel: def.armour ? DEF_LABEL[type] ?? "qualquer defesa" : "", note };
}
