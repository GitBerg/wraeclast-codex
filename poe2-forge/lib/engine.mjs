export const CLASS_PT = { Witch: "Bruxa", Ranger: "Patrulheira", Duelist: "Duelista", Shadow: "Sombra", Warrior: "Guerreiro", Sorceress: "Feiticeira", Huntress: "Caçadora", Mercenary: "Mercenário", Monk: "Monge", Druid: "Druida" };

// Machado, garra e mangual têm base no client da 1.0, mas não caem nem têm skill: entram aqui quando o jogo liberar.
export const WEAPONS = [
  { id: "Quarterstaff", label: "Quarterstaff", base: { type: "Staff", sub: "Warstaff" }, martial: true, melee: true },
  { id: "Staff", label: "Cajado", base: { type: "Staff", sub: null }, caster: true },
  { id: "Wand", label: "Varinha", caster: true, offhand: "Focus" },
  { id: "Sceptre", label: "Cetro", caster: true, offhand: "Focus" },
  { id: "Bow", label: "Arco", martial: true, offhand: "Quiver" },
  { id: "Crossbow", label: "Besta", martial: true },
  { id: "Spear", label: "Lança", martial: true, melee: true, offhand: "Shield" },
  { id: "One Hand Mace", label: "Maça de uma mão", martial: true, melee: true, offhand: "Shield" },
  { id: "Two Hand Mace", label: "Maça de duas mãos", martial: true, melee: true },
  { id: "One Hand Sword", label: "Espada de uma mão", martial: true, melee: true, offhand: "Shield" },
  { id: "Two Hand Sword", label: "Espada de duas mãos", martial: true, melee: true },
  { id: "Dagger", label: "Adaga", martial: true, melee: true },
  { id: "Talisman", label: "Talismã", martial: true, melee: true },
];

const CLASS_WEAPONS = {
  Witch: ["Wand", "Sceptre", "Staff"],
  Sorceress: ["Staff", "Wand"],
  Monk: ["Quarterstaff"],
  Warrior: ["Two Hand Mace", "One Hand Mace"],
  Ranger: ["Bow"],
  Huntress: ["Spear"],
  Mercenary: ["Crossbow"],
  Druid: ["Talisman", "Staff"],
  Duelist: ["One Hand Sword", "Two Hand Sword"],
  Shadow: ["Dagger"],
};

export const TAGS = {
  fogo: { label: "Fogo", gem: ["fire"], words: ["fire", "ignite", "burn"], elem: "fire" },
  gelo: { label: "Gelo", gem: ["cold"], words: ["cold", "freez", "chill", "frost", "ice"], elem: "cold" },
  raio: { label: "Raio", gem: ["lightning"], words: ["lightning", "shock", "electrocut"], elem: "lightning" },
  caos: { label: "Caos", gem: ["chaos"], words: ["chaos", "wither"], elem: "chaos" },
  fisico: { label: "Físico", gem: ["physical"], words: ["physical"], elem: "physical" },
  veneno: { label: "Veneno", gem: [], words: ["poison"], elem: "chaos", ailment: true },
  sangramento: { label: "Sangramento", gem: [], words: ["bleed"], elem: "physical", ailment: true },
  minions: { label: "Minions", gem: ["minion"], words: ["minion"] },
  critico: { label: "Crítico", gem: [], words: ["critical"] },
  projetil: { label: "Projétil", gem: ["projectile"], words: ["projectile"] },
  area: { label: "Área", gem: ["area"], words: ["area"] },
  melee: { label: "Corpo a corpo", gem: ["melee"], words: ["melee"] },
  spell: { label: "Spell", gem: ["spell"], words: ["spell"] },
  ataque: { label: "Ataque", gem: ["attack"], words: ["attack"] },
  canalizar: { label: "Canalizar", gem: ["channelling"], words: ["channel"] },
  totem: { label: "Totem", gem: ["totem"], words: ["totem"] },
  armadilha: { label: "Armadilha", gem: ["trap"], words: ["trap"] },
};

const TEXT_TAGS = [
  [/fogo|chama|meteor|brasa|queim|incend/, "fogo"],
  [/gelo|frio|congel|neve|inverno/, "gelo"],
  [/raio|trov|eletric|choque|tempest/, "raio"],
  [/caos|sombra|praga|peste/, "caos"],
  [/veneno/, "veneno"],
  [/sangr/, "sangramento"],
  [/minion|lacaio|invoca|zumbi|esqueleto|exercito|exército/, "minions"],
  [/flecha|projet|projét/, "projetil"],
  [/critic|crític/, "critico"],
  [/totem/, "totem"],
  [/armadilha/, "armadilha"],
];

const MAIN_TYPES = new Set(["Spell", "Attack", "Minion", "Channelling", "Trap", "Totem"]);
const MECHANIC_TAGS = ["area", "projectile", "duration", "minion", "melee", "attack", "spell", "channelling", "totem", "trap", "chaining", "curse", "strike", "slam", "warcry", "mark", "grenade", "ammunition", "herald", "persistent", "nova", "remnant", "hazard", "detonator", "stages", "storm"];
const ELEMENT_TAGS = ["fire", "cold", "lightning", "chaos", "physical"];
const ATTRS = ["strength", "dexterity", "intelligence"];
const ROMAN = / (I|II|III|IV|V)$/;
const OFFENSE_DEF = ["maximum life", "armour", "evasion", "energy shield", "resistance", "block", "recover", "damage taken", "stun threshold", "ailment threshold", "deflect"];

const lower = (s) => String(s || "").toLowerCase();
const clean = (s) => String(s || "").replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1").replace(/\s+/g, " ").trim();
const shortText = (text, sentences, max) => {
  const parts = String(text || "").match(/[^.!?]+[.!?]+/g) || [String(text || "")];
  const out = parts.slice(0, sentences).join(" ").trim();
  return out.length > max ? `${out.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : out;
};
const family = (name) => name.replace(ROMAN, "");
const romanRank = (name) => ({ I: 1, II: 2, III: 3, IV: 4, V: 5 })[name.match(ROMAN)?.[1]] || 0;
const slug = (s) => lower(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Cor da gema: os dados marcam toda gema híbrida (50/50) como branca; no jogo ela tem a cor do primeiro atributo.
const ATTR_COLOR = { strength: "r", dexterity: "g", intelligence: "b" };
export function gemColor(data, tags = []) {
  if (data?.c && data.c !== "w") return data.c;
  const rq = data?.rq || {};
  const top = Math.max(0, ...Object.values(rq));
  if (top > 0) {
    const first = tags.find((t) => ATTR_COLOR[t] && rq[t] === top) || Object.keys(rq).find((k) => rq[k] === top);
    if (ATTR_COLOR[first]) return ATTR_COLOR[first];
  }
  const tagged = tags.find((t) => ATTR_COLOR[t]);
  return tagged ? ATTR_COLOR[tagged] : data?.c || "w";
}

export function prepareGame(raw) {
  const gems = [];
  for (const [name, meta] of Object.entries(raw.gemsMeta || {})) {
    if (!meta.tier || name.includes("{") || name.includes(":")) continue;
    const data = raw.gemData?.gems?.[name] || {};
    const skill = raw.gemData?.skills?.[data.sk?.[0]] || null;
    const text = lower([meta.tags.join(" "), skill?.d, (skill?.ty || []).join(" "), data.st].join(" "));
    gems.push({ name, type: meta.type, tags: meta.tags, tier: meta.tier, weapon: meta.weapon || null, c: gemColor(data, meta.tags || []), i: data.i || null, rq: data.rq || {}, rec: data.rec || [], st: data.st || "", desc: clean(skill?.d), types: skill?.ty || [], text, spirit: skill?.res?.spirit ?? null });
  }
  const byName = new Map(gems.map((g) => [g.name, g]));

  const nodes = new Map();
  for (const [key, n] of Object.entries(raw.tree?.nodes || {})) {
    if (n.asc || n.k === "o" || typeof n.x !== "number") continue;
    nodes.set(Number(key), { id: Number(key), name: n.n, k: n.k, stats: n.s || [], cls: n.cls || null, adj: [], text: lower((n.s || []).join(" ")) });
  }
  for (const [key, n] of Object.entries(raw.tree?.nodes || {})) {
    const a = nodes.get(Number(key));
    if (!a) continue;
    for (const e of n.e || []) {
      const b = nodes.get(Number(Array.isArray(e) ? e[0] : e));
      if (!b || b === a) continue;
      if (!a.adj.includes(b.id)) a.adj.push(b.id);
      if (!b.adj.includes(a.id)) b.adj.push(a.id);
    }
  }
  const asc = {};
  const paths = ascPaths(raw.tree?.nodes || {});
  for (const [key, n] of Object.entries(raw.tree?.nodes || {})) {
    if (!n.asc || n.k !== "n") continue;
    (asc[n.asc] ||= []).push({ id: Number(key), name: n.n, stats: n.s || [], text: lower((n.s || []).join(" ")), path: paths.get(Number(key)) || [Number(key)] });
  }
  const classes = (raw.tree?.classes || []).map((c) => ({ name: c.name, label: CLASS_PT[c.name] || c.name, attrs: c.attrs || {}, ascendancies: (c.ascendancies || []).map((a) => a.name).filter((a) => asc[a]?.length) }));
  const mods = new Set((raw.tradeStats || []).filter((x) => x[1]?.explicit).map((x) => x[0]));
  const uniques = parseUniques(raw.uniques || {}, raw.bases || {});
  return { gems, byName, nodes, asc, classes, bases: raw.bases || {}, mods, uniques, craft: craftIndex(raw.craft), art: raw.art || null, cuts: new Set(raw.cuts ?? []) };
}

// Caminho de cada passiva de ascendência a partir do começo: pegar uma obriga a pegar as que vêm antes.
function ascPaths(raw) {
  const adj = new Map(), starts = [];
  for (const [key, n] of Object.entries(raw)) if (n.asc) { adj.set(Number(key), []); if (n.k === "as") starts.push(Number(key)); }
  for (const [key, n] of Object.entries(raw)) for (const e of n.asc ? n.e || [] : []) {
    const a = Number(key), b = Number(Array.isArray(e) ? e[0] : e);
    if (raw[b]?.asc === n.asc) { adj.get(a).push(b); adj.get(b).push(a); }
  }
  const out = new Map(starts.map((s) => [s, []]));
  const queue = [...starts];
  for (let i = 0; i < queue.length; i++) for (const nb of adj.get(queue[i])) if (!out.has(nb)) { out.set(nb, [...out.get(queue[i]), nb]); queue.push(nb); }
  return out;
}

// Afixos que cada base aceita de verdade (dados do Guia de Craft do Codex). Sem isso a Forja sugeria
// mod que a peça nem pode ter: "+nível de Fire Spell Skills" em amuleto, "Adds … to Attacks" em arma.
const modKey = (t) => lower(t).replace(/^\+/, "").replace(/\{\d+\}|\d+(\.\d+)?/g, "#").replace(/#-#/g, "#").trim();
function craftIndex(craft) {
  if (!craft?.pages) return null;
  const pages = new Map();
  for (const [name, page] of Object.entries(craft.pages)) {
    const pool = new Map();
    for (const [i] of page.pool) {
      const m = craft.mods[i];
      if (!m || m.d !== "item" || m.t.includes("\n")) continue;
      const k = modKey(m.t);
      const e = pool.get(k) || { side: m.g, fam: m.f?.[0] || k, tiers: [] };
      e.tiers.push(m);
      pool.set(k, e);
    }
    pages.set(name, pool);
  }
  return new Map(craft.bases.map((b) => [b.n, pages.get(b.p)]));
}
export const canRoll = (game, base, text) => !game.craft?.get(base) || game.craft.get(base).has(modKey(text));
// Ainda cabe este afixo na peça? (3 prefixos e 3 sufixos, sem repetir família)
export function hasRoom(game, base, mods, text) {
  const pool = game.craft?.get(base);
  if (!pool) return mods.length < 5;
  const e = pool.get(modKey(text));
  const have = mods.map((m) => pool.get(modKey(m))).filter(Boolean);
  return !!e && !have.some((x) => x.fam === e.fam) && have.filter((x) => x.side === e.side).length < 3;
}
// Valor de referência: o maior tier até o nível 65 (peça boa, mas comprável), no meio da faixa.
export function refMod(game, base, text) {
  const e = game.craft?.get(base)?.get(modKey(text));
  const m = e?.tiers.filter((x) => x.l <= 65).sort((a, b) => b.l - a.l)[0];
  if (!m) return null;
  const mid = ([a, b]) => { const v = (a + b) / 2; return Number.isInteger(a) && Number.isInteger(b) ? Math.round(v) : Math.round(v * 10) / 10; };
  return m.t.replace(/\{(\d+)\}/g, (_, i) => mid(m.r[i] ?? [1, 1]));
}
// Escolhe os primeiros da lista de preferência que a base aceita (até 3 prefixos e 3 sufixos, uma vez cada família).
function pickMods(game, base, prefs, n = 4) {
  const pool = game.craft?.get(base);
  const out = [];
  const side = { prefix: 0, suffix: 0 };
  const fams = new Set();
  for (const t of prefs.filter(Boolean)) {
    if (out.length >= n) break;
    const e = pool?.get(modKey(t));
    if (pool && (!e || side[e.side] >= 3 || fams.has(e.fam))) continue;
    if (!pool && !game.mods.has(t)) continue;
    if (e) {
      side[e.side]++;
      fams.add(e.fam);
    }
    out.push(/^#%? (to|Surpassing)/.test(t) ? `+${t}` : t);
  }
  return out;
}

function parseUniques(raw, bases) {
  const out = [];
  const skip = /^(Variant|Implicits|Source|League|Version|Sockets|Has Alt Variant|Selected|Allow Duplicate|Limited to|Radius|Crafted|Left ring slot|Right ring slot)\b/;
  for (const [name, text] of Object.entries(raw)) {
    const lines = String(text).split("\n");
    const baseName = lines[1];
    const base = bases[baseName];
    if (!base) continue;
    const variants = lines.filter((l) => l.startsWith("Variant:"));
    const currentIdx = variants.findIndex((v) => /current/i.test(v));
    const current = currentIdx >= 0 ? currentIdx + 1 : variants.length;
    const mods = [];
    for (const line of lines.slice(2)) {
      if (!line.trim() || skip.test(line)) continue;
      const vm = line.match(/\{variant:([\d,]+)\}/);
      if (vm && variants.length && !vm[1].split(",").map(Number).includes(current)) continue;
      const clean = line.replace(/\{[^}]*\}/g, "").trim();
      if (clean) mods.push(clean);
    }
    out.push({ name, base: baseName, type: base.type, sub: base.sub || null, mods, text: lower(mods.join(" ")) });
  }
  return out;
}

export function artCrop(game, kind, name) {
  const a = game.art?.[kind]?.[name];
  const sprite = a && game.art.sprites?.[a.file];
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // recorte pronto (scripts/cut-art.py): a folha inteira tem 4500x3000 e travava a tela
  if (a && game.cuts?.has(slug)) return { url: `art/class/cut/${slug}.webp`, sm: `art/class/cut/${slug}-s.webp`, ...(kind === "classes" ? { bg: `art/class/cut/${slug}-bg.webp` } : {}), x: 0, y: 0, s: 900, w: 900, h: 900 };
  return a && sprite ? { url: `art/class/${a.file}`, x: a.x, y: a.y, s: a.s, w: sprite.w, h: sprite.h } : null;
}

export function forgeOptions(game) {
  return {
    classes: game.classes.map((c) => ({
      ...c,
      weapons: CLASS_WEAPONS[c.name] || [],
      art: artCrop(game, "classes", c.name),
      ascendancies: c.ascendancies.map((a) => ({ name: a, art: artCrop(game, "asc", a), teaser: (game.asc[a] || []).slice(0, 4).map((n) => n.name) })),
    })),
    weapons: WEAPONS.map((w) => ({ id: w.id, label: w.label })),
    tags: Object.entries(TAGS).map(([id, t]) => ({ id, label: t.label, group: t.elem && t.gem.length ? "elem" : ["veneno", "sangramento", "critico"].includes(id) ? "status" : "mech" })),
  };
}

const KIND_PT = { Spell: "Spell", Attack: "Ataque", Minion: "Invocação", Channelling: "Canalização", Trap: "Armadilha", Totem: "Totem", Support: "Suporte", Buff: "Buff", Warcry: "Grito de guerra", Mark: "Marca" };
const MECH_PT = { area: "em área", projectile: "com projéteis", chaining: "que encadeia entre inimigos", channelling: "canalizada", sustained: "contínua", duration: "com duração", nova: "em anel ao seu redor", storm: "que cria uma tempestade", slam: "de pancada no chão", strike: "de golpe", stages: "que acumula estágios", payoff: "que finaliza combos", detonator: "que detona", hazard: "que deixa perigo no chão", totem: "via totem", trap: "via armadilha", travel: "que te move", remnant: "que gera remanescentes", curse: "de maldição", minion: "de minions", herald: "de arauto", grenade: "de granada", melee: "corpo a corpo" };

export function gemSummaryPT(g) {
  if (!g) return "";
  const elems = g.tags.filter((t) => ELEMENT_TAGS.includes(t)).map((t) => ELEM_PT[t]);
  const elemTxt = elems.length ? ` de ${elems.length > 1 ? `${elems.slice(0, -1).join(", ")} e ${elems.at(-1)}` : elems[0]}` : "";
  const mech = g.tags.filter((t) => MECH_PT[t] && !(t === "melee" && g.type !== "Attack")).map((t) => MECH_PT[t]).slice(0, 3);
  let kind = KIND_PT[g.type] || g.type;
  if (g.type === "Attack") kind = g.tags.includes("melee") ? "Ataque corpo a corpo" : g.tags.includes("projectile") ? "Ataque à distância" : "Ataque";
  if (g.type === "Support") return `Suporte${elemTxt}${mech.length ? ` pra skills ${mech.join(", ")}` : ""}.`;
  return `${kind}${elemTxt}${mech.length ? ` ${mech.filter((m) => m !== "corpo a corpo").join(", ")}` : ""}.`.replace(/\s+\./, ".");
}

export function gemInfo(game, name) {
  const s = lower(name).trim();
  const g = game.byName.get(name) || game.gems.find((x) => lower(x.name) === s || lower(x.name) === s.replace(/ support$/, ""));
  if (!g) return null;
  return { name: g.name, c: g.c, i: g.i, type: g.type, k: g.type === "Support" ? "support" : "active", tier: g.tier, tags: g.tags.filter((t) => !ATTRS.includes(t)), pt: gemSummaryPT(g), game: g.type === "Support" ? clean(g.st) : shortText(g.desc, 3, 420), rq: g.rq };
}

function matchReq(req, w) {
  if (req === w.id) return true;
  switch (req) {
    case "Any Martial Weapon":
      return !!w.martial;
    case "Any Melee Martial Weapon":
    case "Any Melee Martial Weapon or Unarmed":
      return !!(w.martial && w.melee);
    case "Any non-Talisman Melee Martial Weapon":
      return !!(w.martial && w.melee && w.id !== "Talisman");
    case "Any non-Talisman Martial Weapon":
      return !!(w.martial && w.id !== "Talisman");
    case "Dual Swords":
      return w.id === "One Hand Sword";
    case "Dual Daggers":
    case "Dagger & Parrying Shield":
      return w.id === "Dagger";
    default:
      return false;
  }
}

function weaponOk(gem, w) {
  if (!gem.weapon) return gem.type !== "Attack" || gem.tags.includes("trap") || !!w.martial;
  return gem.weapon.split(", ").some((r) => matchReq(r, w));
}

function resolveInput(game, input) {
  const cls = game.classes.find((c) => c.name === input.class) || game.classes[0];
  const weapon = WEAPONS.find((w) => w.id === input.weapon) || WEAPONS.find((w) => w.id === (CLASS_WEAPONS[cls.name] || [])[0]) || WEAPONS[0];
  const tags = new Set((input.tags || []).filter((t) => TAGS[t]));
  const intentText = lower(`${input.clear || ""} ${input.boss || ""}`);
  for (const [re, tag] of TEXT_TAGS) if (re.test(intentText)) tags.add(tag);
  return { cls, weapon, tags: [...tags], bossSkill: input.bossSkill || null, clearSkill: input.clearSkill || null };
}

function tagScore(gem, tags) {
  let s = 0;
  for (const t of tags) {
    const def = TAGS[t];
    if (def.gem.some((g) => gem.tags.includes(g))) s += 4;
    else if (def.words.some((w) => gem.text.includes(w))) s += def.ailment ? 4 : 1.5;
  }
  return s;
}

function attrScore(gem, cls) {
  const main = Object.entries(cls.attrs).sort((a, b) => b[1] - a[1]);
  const top = { str: "strength", dex: "dexterity", int: "intelligence" };
  const need = ATTRS.filter((a) => (gem.rq[a] || 0) > 0);
  if (!need.length) return 0;
  const a1 = top[main[0]?.[0]];
  const a2 = main[1] && main[1][1] === main[0][1] ? top[main[1][0]] : null;
  return need.some((a) => a === a1 || a === a2) ? 1.5 : -1.5;
}

function roleScore(gem, role, other) {
  const has = (t) => gem.tags.includes(t);
  let s = 0;
  if (role === "clear") {
    if (has("area")) s += 3;
    if (has("projectile")) s += 2.5;
    if (has("chaining")) s += 2;
    if (has("nova")) s += 1;
    if (has("storm")) s += 1;
    if (has("minion")) s += 1;
    if (has("channelling")) s -= 3;
    if (has("payoff") || has("detonator")) s -= 1;
  } else {
    if (gem.tier >= 9) s += 2;
    if (has("channelling")) s += 2.5;
    if (has("stages")) s += 2;
    if (has("payoff")) s += 2;
    if (has("detonator")) s += 1.5;
    if (has("sustained")) s += 1;
    if (has("duration")) s += 0.5;
    if (has("nova")) s -= 1;
    if (other) {
      if (ELEMENT_TAGS.some((t) => has(t) && other.tags.includes(t))) s += 2;
      s += has("spell") === other.tags.includes("spell") ? 3 : -3;
    }
  }
  return s;
}

function baseScore(gem, ctx) {
  const { weapon, tags, cls } = ctx;
  let s = tagScore(gem, tags) + attrScore(gem, cls) + Math.min(gem.tier, 13) * 0.08;
  // Veneno/sangramento contam como o elemento delas (skills de veneno vêm marcadas como caos), sem punir quem aplica.
  const wantedElems = tags.flatMap((t) => (TAGS[t].elem && (TAGS[t].gem.length || TAGS[t].ailment) ? (TAGS[t].gem.length ? TAGS[t].gem : [TAGS[t].elem]) : []));
  if (tags.some((t) => TAGS[t].ailment && TAGS[t].words.some((w) => gem.text.includes(w)))) wantedElems.push(...gem.tags.filter((t) => ELEMENT_TAGS.includes(t)));
  const gemElems = gem.tags.filter((t) => ELEMENT_TAGS.includes(t));
  if (gem.type === "Attack" && !gemElems.length) gemElems.push("physical");
  const minionPick = gem.tags.includes("minion") && tags.includes("minions");
  if (wantedElems.length && !minionPick && !wantedElems.some((e) => gemElems.includes(e))) s -= 5;
  if (minionPick) s += 4;
  if (weapon.caster && gem.type === "Spell") s += 2;
  if (weapon.martial && gem.type === "Attack") s += 1;
  // arma marcial não dá nada pra spell: só entra se a pessoa pediu
  if (weapon.martial && gem.tags.includes("spell") && !tags.includes("spell") && !tags.includes("minions")) s -= weapon.id === "Talisman" ? 1 : 5;
  if (gem.weapon && gem.weapon.split(", ").includes(weapon.id)) s += 1.5;
  for (const [t, key] of [["minion", "minions"], ["totem", "totem"], ["trap", "armadilha"]]) if (gem.tags.includes(t) && !tags.includes(key)) s -= 4;
  if (gem.tags.includes("shapeshift") && weapon.id !== "Talisman") s -= 6;
  if (gem.tags.includes("plant") && cls.name !== "Druid") s -= 3;
  return s;
}

function actives(game, ctx) {
  return game.gems.filter((g) => MAIN_TYPES.has(g.type) && !["buff", "curse", "mark", "warcry"].some((t) => g.tags.includes(t)) && (!g.tags.includes("persistent") || (g.tags.includes("minion") && ctx.tags.includes("minions"))) && weaponOk(g, ctx.weapon));
}

// O que a Forja escolhe sozinha é mais restrito que o que você pode escolher: estilo minions só com minion,
// arma de ataque só com ataque, armadilha e totem só se pedidos.
function autoActives(game, ctx) {
  const all = actives(game, ctx);
  const want = (t) => ctx.tags.includes(t);
  const pick = (allowSpell) =>
    all.filter((g) => {
      const has = (t) => g.tags.includes(t);
      if (want("minions")) return has("minion");
      if (has("minion") || (has("trap") && !want("armadilha")) || (has("totem") && !want("totem"))) return false;
      return allowSpell || !(ctx.weapon.martial && ctx.weapon.id !== "Talisman" && has("spell") && !want("spell"));
    });
  // poucas skills pra essa arma? abre pra spell antes de abrir pra armadilha
  const list = [pick(false), pick(true)].find((l) => l.length > 1) || all;
  return list;
}

export function skillCandidates(game, input, limit = 30) {
  const ctx = resolveInput(game, input);
  const q = lower(input.q);
  return actives(game, ctx)
    .filter((g) => !q || lower(g.name).includes(q))
    .map((g) => ({ g, s: baseScore(g, ctx) + Math.max(roleScore(g, "clear"), roleScore(g, "boss")) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map(({ g }) => gemInfo(game, g.name));
}

function pickSkills(game, ctx, chosenName) {
  const pool = autoActives(game, ctx);
  const best = (role, other, exclude) =>
    pool
      .filter((g) => !exclude.has(g.name))
      .map((g) => ({ g, s: baseScore(g, ctx) + roleScore(g, role, other) }))
      .sort((a, b) => b.s - a.s)[0]?.g || null;
  const chosen = chosenName ? game.byName.get(chosenName) : null;
  const forcedClear = ctx.clearSkill ? game.byName.get(ctx.clearSkill) : null;
  const forcedBoss = ctx.bossSkill ? game.byName.get(ctx.bossSkill) : null;
  if (chosen) {
    const asClear = roleScore(chosen, "clear") >= roleScore(chosen, "boss");
    if (asClear) return { clear: chosen, boss: forcedBoss && forcedBoss !== chosen ? forcedBoss : best("boss", chosen, new Set([chosen.name])) };
    return { clear: best("clear", null, new Set([chosen.name])), boss: chosen };
  }
  const clear = forcedClear || best("clear", null, new Set());
  return { clear, boss: forcedBoss && forcedBoss !== clear ? forcedBoss : best("boss", clear, new Set([clear?.name])) };
}

// Candidatas a skill de limpeza, da mais indicada pra menos. Vazio quando o usuário escolheu a skill.
export function clearCandidates(game, input, n = 4) {
  if (input.skill) return [];
  const ctx = resolveInput(game, input);
  const ranked = autoActives(game, ctx)
    .filter((g) => !g.tags.includes("travel") && !/ Warp$|^Blink|Dash$/.test(g.name))
    .map((g) => ({ g, s: baseScore(g, ctx) + roleScore(g, "clear") }))
    .sort((a, b) => b.s - a.s);
  return ranked.filter((x) => x.s >= (ranked[0]?.s ?? 0) - 6).slice(0, n).map(({ g }) => g.name);
}

// Candidatas a skill de boss (a primeira é a que a heurística escolheria). Vazio quando o usuário escolheu a skill de boss.
export function bossCandidates(game, input, n = 4) {
  const ctx = resolveInput(game, input);
  const picked = pickSkills(game, ctx, input.skill || null);
  if (!picked.clear || !picked.boss) return [];
  const chosen = input.skill ? game.byName.get(input.skill) : null;
  if (chosen && chosen === picked.boss) return [];
  // Fora: skill de deslocamento (o PoB calcula dano de Lightning Warp, mas ninguém mata boss teleportando).
  // Com estilo minions, só skill de minion; e nada muito abaixo da melhor nota da heurística (respeita o estilo marcado).
  const travel = (g) => g.tags.includes("travel") || / Warp$|^Blink|Dash$/.test(g.name);
  const ranked = autoActives(game, ctx)
    .filter((g) => g !== picked.clear && !travel(g) && (!ctx.tags.includes("minions") || g.tags.includes("minion")))
    .map((g) => ({ g, s: baseScore(g, ctx) + roleScore(g, "boss", picked.clear) }))
    .sort((a, b) => b.s - a.s);
  const top = ranked[0]?.s ?? 0;
  const list = ranked.filter((x) => x.s >= top - 7).slice(0, n).map(({ g }) => g.name);
  if (!list.includes(picked.boss.name)) list.unshift(picked.boss.name);
  return list.slice(0, n);
}

const WHY = [
  [/magnified area|expand|concentrated area/, "Área maior"],
  [/penetration/, "Fura a resistência do inimigo"],
  [/exposure/, "Inimigo perde resistência"],
  [/mastery|attunement/, "Mais dano do elemento"],
  [/prolonged duration|persistence/, "Efeito dura mais"],
  [/controlled destruction/, "Mais dano, menos crítico"],
  [/rapid casting|considered casting/, "Conjura mais rápido"],
  [/rapid attacks|martial tempo/, "Ataca mais rápido"],
  [/multishot|scattershot|spell cascade|fork|chain/, "Acerta mais alvos de uma vez"],
  [/crescendo|momentum/, "Bônus por usar em sequência"],
  [/ignite|searing|burn|flamma/, "Queimadura mais forte"],
  [/shock|conduction/, "Choque mais forte"],
  [/freez|chill|frost|ice bite|deep freeze/, "Congela e desacelera"],
  [/poison|venom/, "Veneno mais forte"],
  [/bleed|haemorrhage/, "Sangramento mais forte"],
  [/crit|deadly|supercritical/, "Mais crítico"],
  [/brutality|heft|physical/, "Mais dano físico"],
  [/minion|feeding frenzy|meat shield/, "Minions mais fortes"],
  [/close combat/, "Mais dano de perto"],
  [/overabundance|zenith/, "Mais dano enquanto a condição vale"],
  [/elemental|elementalism/, "Mais dano elemental"],
  [/pierce|projectile acceleration/, "Projétil atravessa e voa mais"],
];

function supportWhy(sup) {
  const name = lower(sup.name);
  for (const [re, text] of WHY) if (re.test(name)) return text;
  const elem = sup.tags.find((t) => ELEMENT_TAGS.includes(t));
  if (elem) return `Mais dano de ${ELEM_PT[elem]}`;
  if (sup.tags.includes("area")) return "Área maior";
  if (sup.tags.includes("projectile")) return "Projéteis mais fortes";
  if (sup.tags.includes("duration")) return "Efeito dura mais";
  if (sup.tags.includes("minion")) return "Minions mais fortes";
  if (sup.tags.includes("melee") || sup.tags.includes("strike") || sup.tags.includes("slam")) return "Golpe mais forte";
  const st = lower(sup.st);
  for (const [re, text] of WHY) if (re.test(st)) return text;
  return "Reforça a skill";
}

function supportFits(sup, skill) {
  const skillTags = new Set([...skill.tags, ...skill.types.map(lower)]);
  const mech = sup.tags.filter((t) => MECHANIC_TAGS.includes(t) && t !== "support");
  if (mech.some((t) => !skillTags.has(t))) return false;
  const elems = sup.tags.filter((t) => ELEMENT_TAGS.includes(t));
  if (elems.length && !elems.some((t) => skillTags.has(t))) return false;
  return true;
}

function pickSupports(game, skill, ctx, count = 5, maxTier = 99) {
  if (!skill) return [];
  // A recomendação do jogo cita uma versão ("Brutality I"); vale pra família toda, e entre as versões
  // liberadas nesta faixa fica a mais alta (II, III são a mesma gema mais forte).
  const recIndex = new Map();
  skill.rec.forEach((n, i) => !recIndex.has(family(n)) && recIndex.set(family(n), i));
  const pool = game.gems.filter((g) => g.type === "Support" && g.tier <= maxTier && supportFits(g, skill));
  const top = new Map();
  for (const g of pool) {
    const f = family(g.name);
    if (!top.has(f) || romanRank(g.name) > romanRank(top.get(f).name)) top.set(f, g);
  }
  const scored = [...top.values()]
    .map((g) => {
      const fi = recIndex.get(family(g.name));
      const rec = fi !== undefined ? 3 + ((skill.rec.length - fi) / skill.rec.length) * 2 : 0;
      const overlap = g.tags.filter((t) => t !== "support" && skill.tags.includes(t)).length;
      return { g, s: rec + overlap * 0.8 + tagScore(g, ctx.tags) * 0.6 + romanRank(g.name) * 0.1 };
    })
    .sort((a, b) => b.s - a.s);
  const out = [];
  const families = new Set();
  for (const { g } of scored) {
    if (families.has(family(g.name))) continue;
    families.add(family(g.name));
    out.push(g);
    if (out.length >= count) break;
  }
  return out;
}

// Gema nível 20 pede ~150 de atributo: fora dos atributos fortes da classe ela custa anéis inteiros.
function attrOk(gem, cls) {
  const map = { strength: "str", dexterity: "dex", intelligence: "int" };
  const top = Math.max(...Object.values(cls.attrs));
  return ATTRS.every((a) => !(gem.rq[a] > 0) || (cls.attrs[map[a]] || 0) >= top * 0.7);
}

function pickUtility(game, ctx, main) {
  const used = new Set(main.map((g) => g?.name));
  const elems = new Set(main.flatMap((g) => g?.tags.filter((t) => ELEMENT_TAGS.includes(t)) || []));
  const curses = game.gems.filter((g) => (g.tags.includes("curse") || g.tags.includes("mark")) && g.type !== "Support" && g.tier > 0 && !g.tags.includes("persistent") && attrOk(g, ctx.cls) && weaponOk(g, ctx.weapon));
  const curseScore = (g) => (g.name === "Elemental Weakness" && ["fire", "cold", "lightning"].some((e) => elems.has(e)) ? 5 : 0) + (g.name === "Despair" && elems.has("chaos") ? 5 : 0) + (g.name === "Vulnerability" && elems.has("physical") ? 5 : 0) + (g.name === "Enfeeble" ? 1 : 0) + (g.tags.includes("mark") && ctx.weapon.martial ? 2 : 0) + (/critical/i.test(g.desc) && ctx.tags.includes("critico") ? 2 : 0);
  const curse = curses.sort((a, b) => curseScore(b) - curseScore(a))[0] || null;
  const helperPool = game.gems.filter((g) => !used.has(g.name) && g !== curse && ["Spell", "Attack", "Buff", "Warcry", "Totem"].includes(g.type) && weaponOk(g, ctx.weapon) && attrOk(g, ctx.cls) && !g.tags.includes("curse") && !g.tags.includes("mark") && !g.tags.includes("persistent") && !g.tags.includes("travel") && !/ Warp$|^Blink|Dash$/.test(g.name));
  const helperScore = (g) => {
    let s = tagScore(g, ctx.tags) * 0.6 + attrScore(g, ctx.cls);
    if (g.tags.includes("herald")) s += 3;
    if (g.tags.includes("hazard") || g.tags.includes("remnant")) s += 2;
    if (g.tags.includes("duration")) s += 1;
    if ([...elems].some((e) => g.tags.includes(e))) s += 3;
    else if (ELEMENT_TAGS.some((e) => g.tags.includes(e))) s -= 4; // bomba de gelo não ajuda build física
    if (g.tags.includes("minion") && !ctx.tags.includes("minions")) s -= 5;
    if (g.tags.includes("shapeshift")) s -= 6;
    return s;
  };
  const helper = helperPool.sort((a, b) => helperScore(b) - helperScore(a))[0] || null;
  const out = [];
  if (curse) out.push({ gem: curse, why: curse.tags.includes("mark") ? "Marca: o alvo marcado rende mais pra você" : curse.name === "Despair" ? "Maldição que derruba resistência de caos" : curse.name === "Vulnerability" ? "Maldição que aumenta o dano físico recebido" : curse.name === "Elemental Weakness" ? "Maldição que derruba resistências elementais" : "Maldição que enfraquece o boss" });
  if (helper) out.push({ gem: helper, why: helper.tags.includes("herald") ? "Arauto: mata em cadeia enquanto você limpa" : helper.tags.includes("hazard") || helper.tags.includes("remnant") ? "Deixa perigo no chão onde o boss pisa" : "Apoio pra manter o dano rolando" });
  return out;
}

function chooseAscendancy(game, ctx, words, wanted) {
  const options = ctx.cls.ascendancies;
  const ascWords = [...words];
  if (["fire", "cold", "lightning"].some((e) => words.includes(e))) ascWords.push("elemental");
  if (ctx.tags.includes("critico")) ascWords.push("critical");
  const scoreNode = (n) => ascWords.reduce((s, w) => s + (n.text.includes(w) ? 1 : 0), 0) + (/grants skill/.test(n.text) ? 0.3 : 0);
  const ranked = options.map((name) => planAscendancy(game.asc[name] || [], scoreNode)).map((p, i) => ({ name: options[i], ...p }));
  const pick = ranked.find((r) => r.name === wanted) || ranked.sort((a, b) => b.total - a.total)[0];
  return pick ? { name: pick.name, nodes: pick.nodes.map((n) => ({ name: n.name, effect: clean([...n.stats, ...(n.free ? [`Masteries de graça: ${n.free.map((f, i) => `${f.name.replace("Weapon Mastery: ", "")} no set ${["I", "II", "III"][i]}`).join(", ")}`] : [])].join(" · ")), ...(n.free ? { free: n.free.map((f) => f.name) } : {}) })) } : null;
}

const ASC_POINTS = 8;
/** Escolhe até 4 notáveis que cabem nos 8 pontos, sempre com as que o caminho exige. */
function planAscendancy(all, scoreNode) {
  const byId = new Map(all.map((n) => [n.id, n]));
  const isMastery = (n) => /^Weapon Mastery:/.test(n.name);
  // Smith's Masterwork proíbe peitoral com mods, e a Forja recomenda um: esse ramo fica de fora
  const banned = new Set(all.filter((n) => /only use a normal body armour/.test(n.text)).map((n) => n.id));
  const masteries = all.filter(isMastery).map((n) => ({ ...n, s: scoreNode(n) })).sort((a, b) => b.s - a.s).slice(0, 3);
  const third = (n) => /additional weapon set/.test(n.text);
  const value = (n) => scoreNode(n) + (third(n) ? masteries.reduce((t, m) => t + m.s, 0.5) : 0);
  const pool = all.filter((n) => !isMastery(n) && !n.path.some((id) => banned.has(id)));
  const taken = new Set(), nodes = [];
  let total = 0;
  for (;;) {
    let best = null;
    for (const n of pool) {
      if (taken.has(n.id)) continue;
      const add = n.path.filter((id) => !taken.has(id));
      const got = add.map((id) => byId.get(id)).filter(Boolean);
      if (taken.size + add.length > ASC_POINTS || nodes.length + got.length > 4) continue;
      const s = got.reduce((t, x) => t + value(x), 0) / got.length;
      if (!best || s > best.s) best = { s, add, got };
    }
    if (!best) break;
    best.add.forEach((id) => taken.add(id));
    for (const n of best.got) { nodes.push(third(n) ? { ...n, free: masteries } : n); total += value(n); }
  }
  return { nodes, total };
}

function classStart(game, className) {
  for (const n of game.nodes.values()) if (n.cls?.includes(className)) return n.id;
  return null;
}

function bfs(game, owned, maxDepth) {
  const dist = new Map();
  const parent = new Map();
  const queue = [];
  for (const id of owned) {
    dist.set(id, 0);
    queue.push(id);
  }
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    const d = dist.get(id);
    if (d >= maxDepth) continue;
    for (const nb of game.nodes.get(id).adj) {
      if (dist.has(nb)) continue;
      dist.set(nb, d + 1);
      parent.set(nb, id);
      queue.push(nb);
    }
  }
  return { dist, parent };
}

function grow(game, seed, scoreFn, { budget, maxPicks, kinds = ["n"], maxDepth = 16, pathScore = null }) {
  const owned = new Set(seed);
  const picks = [];
  const costs = [];
  let spent = 0;
  while (picks.length < maxPicks) {
    const { dist, parent } = bfs(game, owned, maxDepth);
    let best = null;
    for (const [id, d] of dist) {
      if (d === 0 || spent + d > budget) continue;
      const n = game.nodes.get(id);
      if (!kinds.includes(n.k) || !n.name) continue;
      const s = pathScore ? pathScore(game, n, parent, owned) : scoreFn(n);
      if (s <= (pathScore ? 0.5 : 0)) continue;
      const value = s / Math.pow(d, pathScore ? 1 : 0.7);
      if (!best || value > best.value) best = { id, d, value };
    }
    if (!best) break;
    let cur = best.id;
    while (!owned.has(cur)) {
      owned.add(cur);
      cur = parent.get(cur);
    }
    spent += best.d;
    picks.push(game.nodes.get(best.id).name);
    costs.push(spent);
  }
  return { picks, costs, owned, spent };
}

const countWords = (text, words) => words.reduce((s, w) => s + (text.includes(w) ? 1 : 0), 0);

function buildWords(ctx, skills) {
  const words = new Set();
  for (const t of ctx.tags) TAGS[t].words.forEach((w) => words.add(w));
  for (const g of skills) {
    if (!g) continue;
    for (const t of g.tags) if (ELEMENT_TAGS.includes(t)) words.add(t);
    if (g.tags.includes("spell")) words.add("spell");
    if (g.tags.includes("attack")) words.add("attack");
    if (g.tags.includes("minion")) words.add("minion");
    if (g.tags.includes("projectile")) words.add("projectile");
    if (g.tags.includes("area")) words.add("area");
  }
  if (ctx.weapon.martial && skills.some((g) => g?.tags.includes("attack"))) words.add(lower(ctx.weapon.id.replace(/^(One|Two) Hand /, "")));
  return [...words];
}

function planTree(game, ctx, words) {
  const start = classStart(game, ctx.cls.name);
  if (start == null) return null;
  const off = (n) => countWords(n.text, words);
  const def = (n) => countWords(n.text, OFFENSE_DEF);
  const core = grow(game, [start], (n) => off(n) * 3 + def(n), { budget: 62, maxPicks: 9 });
  const branch = (fn, budget = 16, picks = 4, kinds = ["n"]) => grow(game, core.owned, fn, { budget, maxPicks: picks, kinds, maxDepth: 24 }).picks;
  const defensiva = branch((n) => def(n) * 3 + off(n) * 0.5);
  const ofensiva = branch((n) => off(n) * 3 + countWords(n.text, ["critical", "speed", "penetrat"]));
  const mista = [...new Set([...defensiva.slice(0, 2), ...ofensiva.slice(0, 2)])];
  const exoticKey = grow(game, core.owned, (n) => (n.text.includes("unarmed") ? 0 : off(n) * 2 + def(n)), { budget: 24, maxPicks: 1, kinds: ["k"], maxDepth: 26 }).picks[0] || null;
  const exotica = exoticKey ? [exoticKey, ...branch((n) => off(n) * 2, 10, 2)] : branch((n) => off(n) * 2 + 1, 20, 3);
  const keystone = exoticKey ? [...game.nodes.values()].find((n) => n.name === exoticKey) : null;
  const taken = new Set([...core.picks, ...defensiva, ...ofensiva]);
  const weaponSet = grow(game, core.owned, (n) => (taken.has(n.name) ? 0 : off(n) * 2 + def(n)), { budget: 20, maxPicks: 4, maxDepth: 20 }).picks;
  return { core: core.picks, coreCosts: core.costs, coreSpent: core.spent, branches: { defensiva, ofensiva, mista, exotica }, keystone, weaponSet };
}

function defenseProfile(ctx, gems) {
  const sum = { strength: 0, dexterity: 0, intelligence: 0 };
  const map = { str: "strength", dex: "dexterity", int: "intelligence" };
  for (const [k, v] of Object.entries(ctx.cls.attrs)) sum[map[k]] += v * 25; // a árvore perto do início favorece a defesa da classe
  for (const g of gems) if (g) for (const a of ATTRS) sum[a] += g.rq[a] || 0;
  const ranked = ATTRS.map((a) => [a, sum[a]]).sort((a, b) => b[1] - a[1]);
  const DEF = { strength: "Armour", dexterity: "Evasion", intelligence: "Energy Shield" };
  const picked = [ranked[0][0]];
  if (ranked[1][1] >= ranked[0][1] * 0.45) picked.push(ranked[1][0]);
  const order = ["Armour", "Evasion", "Energy Shield"];
  const subs = picked.map((a) => DEF[a]).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const pt = { Armour: "armadura", Evasion: "evasão", "Energy Shield": "ES" };
  return { sub: subs.join("/"), label: subs.map((s) => pt[s]).join(" + "), attr: { strength: "Força", dexterity: "Destreza", intelligence: "Inteligência" }[ranked[0][0]] };
}

function pickBase(game, type, { sub, imp } = {}) {
  const list = Object.entries(game.bases).filter(([name, b]) => {
    if (b.type !== type) return false;
    if (sub !== undefined && b.sub !== sub) return false;
    if ((b.tags || []).some((t) => ["demigods", "not_for_sale", "runeforged"].includes(t))) return false;
    if (/^(Golden|Enriched) /.test(name)) return false; // raras demais pra servir de sugestão
    if (["Amulet", "Ring", "Belt"].includes(type) && b.imp && /Modifier|Socketed|Quality|Skill Slot|Rarity|Converted|Runic Ward|Grants Skill/.test(b.imp)) return false;
    return true;
  });
  if (!list.length) return null;
  if (imp) {
    const scored = list.map(([name, b]) => ({ name, s: imp.reduce((s, [w, v]) => s + (lower(b.imp).includes(w) ? v : 0), 0) + (b.lvl || 0) * 0.001 })).sort((a, b) => b.s - a.s);
    return scored[0].name;
  }
  return list.sort((a, b) => (b[1].lvl || 0) - (a[1].lvl || 0))[0][0];
}

const ELEM_PT = { fire: "fogo", cold: "gelo", lightning: "raio", chaos: "caos", physical: "físico" };
const WORD_PT = { ...ELEM_PT, ignite: "ignite", burn: "queimadura", freez: "congelamento", chill: "lentidão", frost: "gelo", ice: "gelo", shock: "choque", electrocut: "eletrocutar", wither: "definhar", poison: "veneno", bleed: "sangramento", minion: "minions", critical: "crítico", projectile: "projétil", area: "área", melee: "corpo a corpo", spell: "dano de spell", attack: "dano de ataque", channel: "canalização", totem: "totem", trap: "armadilha" };

const ELEM_EN = { fire: "Fire", cold: "Cold", lightning: "Lightning", chaos: "Chaos", physical: "Physical" };
const ATTR_EN = { Força: "Strength", Destreza: "Dexterity", Inteligência: "Intelligence" };

function pickUnique(game, item, words, isSpell) {
  const w = item.slot === "weapon" || item.slot === "offhand";
  const pool = game.uniques.filter((u) => u.type === item.baseType && (!w || item.baseSub === undefined || u.sub === item.baseSub));
  const ranked = pool
    .map((u) => {
      const useful = u.mods.filter((m) => !/resistance|cannot be|taken|avoid|on you|reflected|thorns|reduced presence|allies in your presence|cannot evade/i.test(m));
      const text = lower(useful.join(" "));
      return { u, useful, s: countWords(text, words) * 2 + (isSpell && text.includes("spell") ? 1 : 0) - (!isSpell && text.includes("spell") ? 2 : 0) - (isSpell && /attack/.test(text) && !/spell/.test(text) ? 2 : 0) };
    })
    .sort((a, b) => b.s - a.s);
  const best = ranked[0];
  if (!best || best.s < 4) return null;
  const key = best.useful.filter((m) => words.some((wd) => lower(m).includes(wd)));
  return { name: best.u.name, base: best.u.base, mods: (key.length ? key : best.u.mods).slice(0, 3) };
}

function planItems(game, ctx, skills, prof, elem, words) {
  const isMinion = skills.clear?.tags.includes("minion");
  const isSpell = !isMinion && skills.clear?.tags.includes("spell");
  const crit = ctx.tags.includes("critico");
  const E = ELEM_EN[elem] || null;
  const hasElem = ["Fire", "Cold", "Lightning"].includes(E);
  const attr = `# to ${ATTR_EN[prof.attr] || "Intelligence"}`;
  const w = ctx.weapon;
  const life = "# to maximum Life";
  const res = (el) => `#% to ${el} Resistance`;
  const allRes = "#% to all Elemental Resistances";
  const def = ["Armour, Evasion and Energy Shield", "Armour and Evasion", "Armour and Energy Shield", "Evasion and Energy Shield", "Armour", "Evasion Rating", "Energy Shield"].map((x) => `#% increased ${x}`);
  const ailment = ctx.tags.includes("veneno") ? "#% increased Magnitude of Poison you inflict" : ctx.tags.includes("sangramento") ? "#% increased Magnitude of Bleeding you inflict" : null;
  const level = isMinion ? "# to Level of all Minion Skills" : isSpell ? "# to Level of all Spell Skills" : w.melee ? "# to Level of all Melee Skills" : "# to Level of all Projectile Skills";
  const adds = [hasElem ? `Adds # to # ${E} damage to Attacks` : null, "Adds # to # Physical Damage to Attacks"];
  const items = [];
  const add = ({ prefs, branchPrefs, n = 4, ...item }) => {
    item.mods = pickMods(game, item.base, prefs, n);
    const refs = {};
    if (branchPrefs) item.branch = Object.fromEntries(Object.entries(branchPrefs).map(([k, list]) => [k, pickMods(game, item.base, list, n)]).filter(([, l]) => l.length));
    for (const m of [item.mods, ...Object.values(item.branch || {})].flat()) refs[m] = refMod(game, item.base, m);
    item.refs = refs;
    item.unique = pickUnique(game, item, words, isSpell);
    delete item.baseType;
    delete item.baseSub;
    items.push(item);
  };

  const wType = w.base?.type || w.id;
  const wSub = w.base ? w.base.sub : undefined;
  const extra = hasElem ? `Gain #% of Damage as Extra ${E} Damage` : null;
  let weapon;
  if (isMinion) weapon = [level, "Allies in your Presence deal #% increased Damage", "Minions have #% increased maximum Life", "#% increased Spirit", "# to maximum Mana", attr];
  else if (isSpell) weapon = [E ? `# to Level of all ${E} Spell Skills` : null, level, "#% more Spell Damage", crit ? "#% increased Critical Hit Chance for Spells" : "#% increased Cast Speed", extra, "#% increased Critical Hit Chance for Spells", "#% increased Spirit", "# to maximum Mana", "#% increased Mana Regeneration Rate", attr];
  else if (hasElem) weapon = [`Adds # to # ${E} Damage`, "#% increased Elemental Damage with Attacks", ailment, crit ? "#% increased Critical Hit Chance" : "#% increased Attack Speed", level, "#% increased Attack Speed"];
  else weapon = ["#% increased Physical Damage", "Adds # to # Physical Damage", ailment, crit ? "#% increased Critical Hit Chance" : "#% increased Attack Speed", level, "#% increased Attack Speed"];
  const weaponCrit = isSpell ? ["#% increased Critical Hit Chance for Spells", "#% increased Critical Spell Damage Bonus"] : ["#% to Critical Damage Bonus", "#% increased Critical Hit Chance"];
  const useless = (isSpell || isMinion) && w.martial;
  add({
    slot: "weapon", label: "Arma", base: pickBase(game, wType, wSub !== undefined ? { sub: wSub } : {}), baseType: wType, baseSub: wSub,
    why: useless ? `Os afixos de ${w.label.toLowerCase()} são de ataque e não ajudam ${isMinion ? "minion" : "spell"}: não gaste nela, ponha a moeda em amuleto e anéis` : w.id === "Sceptre" && !isMinion ? "Cetro dá Spirit pras auras; o dano de spell vem do foco e do amuleto" : `${w.label} com o maior dano base disponível`,
    prefs: useless ? [attr, "#% reduced Attribute Requirements"] : weapon, n: useless ? 2 : 4,
    ...(useless || isMinion ? {} : { branchPrefs: { ofensiva: [weapon[0], ...weapon.slice(1, 3), ...weaponCrit, ...weapon.slice(3)] } }),
  });

  if (w.offhand) {
    const shieldSub = prof.sub.includes("Energy Shield") ? "Armour/Energy Shield" : prof.sub === "Armour/Evasion" ? "Armour/Evasion" : prof.sub.includes("Evasion") ? "Evasion" : "Armour";
    const base = w.offhand === "Shield" ? pickBase(game, "Shield", { sub: shieldSub }) || pickBase(game, "Shield") : pickBase(game, w.offhand);
    const prefs = w.offhand === "Focus" ? [level, "#% more Spell Damage", "#% increased Cast Speed", "#% increased Energy Shield", "# to maximum Energy Shield", res("Fire")] : w.offhand === "Quiver" ? ["#% increased Damage with Bow Skills", ...adds, "#% increased Attack Speed", level, "#% increased Critical Hit Chance for Attacks"] : [life, ...def, res("Fire"), "#% increased Block chance", res("Cold")];
    add({ slot: "offhand", label: w.offhand === "Focus" ? "Foco" : w.offhand === "Quiver" ? "Aljava" : "Escudo", base, baseType: w.offhand, why: w.offhand === "Focus" ? "Mão livre vira ES e dano de spell" : w.offhand === "Quiver" ? "Dano extra pro arco" : "Bloqueio e defesa na outra mão", prefs });
  }

  const armour = (type, slot, label, prefs, why) => add({ slot, label, base: pickBase(game, type, { sub: prof.sub }) || pickBase(game, type), baseType: type, why, prefs });
  armour("Helmet", "helmet", "Elmo", [life, ...def, isMinion ? level : null, crit ? "#% increased Critical Hit Chance" : null, res("Fire"), res("Cold")], `${prof.label} pela ${prof.attr}`);
  armour("Body Armour", "body", "Peitoral", [life, ...def, "# to Spirit", res("Cold"), res("Lightning")], "Maior pedaço da sua defesa");
  armour("Gloves", "gloves", "Luvas", isSpell || isMinion ? [life, ...def, res("Lightning"), res("Fire"), attr] : [life, ...adds, "#% increased Attack Speed", w.melee ? level : null, res("Lightning"), res("Fire")], isSpell || isMinion ? "Slot de defesa e resistência" : "Dano e velocidade de ataque");
  armour("Boots", "boots", "Botas", ["#% increased Movement Speed", life, res("Chaos"), res("Cold")], "Velocidade primeiro, sempre");
  add({ slot: "belt", label: "Cinto", base: pickBase(game, "Belt", { imp: isSpell ? [["cast speed", 3]] : [["life recovery", 2], ["armour", 1]] }), baseType: "Belt", why: isSpell ? "Velocidade de conjuração no implícito" : "Vida e frascos", prefs: [life, res("Fire"), res("Lightning"), "#% increased Flask Charges gained"] });

  const amulet = isMinion ? [level, "# to Spirit", life, attr, allRes] : isSpell ? [level, "#% increased Spell Damage", "# to Spirit", crit ? "#% increased Critical Hit Chance" : "#% increased Cast Speed", life] : [level, "# to Spirit", life, crit ? "#% increased Critical Hit Chance" : "#% increased Critical Damage Bonus", attr];
  add({ slot: "amulet", label: "Amuleto", base: pickBase(game, "Amulet", { imp: isMinion ? [["spirit", 3]] : isSpell ? [["energy shield", 2], ["spirit", 1]] : [["maximum life", 2], ["all attributes", 1]] }), baseType: "Amulet", why: "Nível de skill e Spirit: o slot com mais poder", prefs: amulet, branchPrefs: { defensiva: [level, life, "#% increased maximum Life", allRes, attr] } });

  const ringImp = isSpell ? [["cast speed", 3]] : elem === "chaos" ? [["chaos damage", 3]] : elem === "physical" ? [["physical damage", 3]] : [["all elemental", 3]];
  const dmg = isMinion ? [] : isSpell ? [E ? `#% increased ${E} Damage` : null, "#% increased Cast Speed"] : adds;
  add({ slot: "ring", label: "Anéis", base: pickBase(game, "Ring", { imp: [...ringImp, ["resistance", 1]] }), baseType: "Ring", why: "Tapam buraco de resistência", prefs: [life, ...dmg.slice(0, 1), allRes, ...dmg.slice(1), res("Chaos"), attr], branchPrefs: { defensiva: [life, allRes, res("Chaos"), res("Fire")] } });
  return items;
}

export const STAGE_POINTS = [16, 42, 75];

function stageLeveling(game, ctx, skills, supports, ascNodes, corePicks, coreCosts = []) {
  const STAGES = [
    { range: [1, 15], tier: 3, title: "Primeiros passos", count: 2 },
    { range: [15, 35], tier: 7, title: "Ganhando ritmo", count: 3 },
    { range: [35, 60], tier: 11, title: "A build toma forma", count: 3 },
    { range: [60, 90], tier: 14, title: "Reta final", count: 3 },
  ];
  const pool = autoActives(game, ctx);
  const finals = new Set([skills.clear?.name, skills.boss?.name]);
  const prof = ctx.prof;
  const limits = [0, ...STAGE_POINTS];
  const splits = [0, 1, 2].map((i) => corePicks.filter((_, k) => (coreCosts[k] ?? Infinity) > limits[i] && (coreCosts[k] ?? Infinity) <= limits[i + 1]));
  splits[2].push(...corePicks.filter((_, k) => (coreCosts[k] ?? Infinity) > STAGE_POINTS[2]));
  splits.push([]);
  let prev = new Set();
  return STAGES.map((st, i) => {
    const ranked = pool
      .filter((g) => g.tier <= st.tier)
      .map((g) => ({ g, s: baseScore(g, ctx) + roleScore(g, "clear") * 0.6 + (prev.has(g.name) ? 1.5 : 0) + (finals.has(g.name) ? 4 : 0) }))
      .sort((a, b) => b.s - a.s)
      .slice(0, st.count)
      .map(({ g }) => g);
    const lead = ranked[0];
    const sup = i === STAGES.length - 1 ? supports.slice(0, 3) : pickSupports(game, lead, ctx, 3, st.tier <= 3 ? 1 : st.tier <= 7 ? 2 : 3);
    const fresh = ranked.filter((g) => !prev.has(g.name));
    prev = new Set(ranked.map((g) => g.name));
    const gear = [
      `${ctx.weapon.label} com o melhor dano que aparecer; vida e resistências`,
      `${prof.label} nas armaduras; resistências começam a importar`,
      "Resistências no cap antes de mais dano",
      "Itens finais da variante escolhida",
    ][i];
    const tip = [
      fresh[0] ? `Comece com ${fresh[0].name} assim que tiver a primeira gema.` : "Pegue a primeira skill de dano que aparecer.",
      ascNodes[0] ? `Primeira ascendência: ${ascNodes[0].name}.` : `${fresh[0]?.name || lead?.name || "A skill nova"} assume a limpeza.`,
      ascNodes[1] ? `Segunda ascendência: ${ascNodes[1].name}${ascNodes[2] ? `, depois ${ascNodes[2].name}` : ""}.` : "Monte os suportes finais conforme as gemas aparecem.",
      "Os passivos desta faixa seguem a variante que você escolher logo adiante.",
    ][i];
    const maxTier = st.tier <= 3 ? 1 : st.tier <= 7 ? 2 : 3;
    const skillSupports = Object.fromEntries(ranked.map((g) => [g.name, (g === lead ? sup : pickSupports(game, g, ctx, 3, i === STAGES.length - 1 ? 99 : maxTier)).map((x) => x.name)]));
    return { range: st.range, title: st.title, skills: ranked.map((g) => g.name), supports: sup.map((g) => g.name), skillSupports, nodes: splits[i], gear, tip };
  });
}

function bossSteps(skills, utility) {
  const steps = [];
  const isCurse = (u) => u.gem.tags.includes("curse") || u.gem.tags.includes("mark");
  const curse = utility.find(isCurse);
  const helper = utility.find((u) => !isCurse(u));
  if (curse) steps.push(`${curse.gem.name} no boss`);
  if (helper) steps.push(helper.gem.tags.includes("herald") ? `${helper.gem.name} ativo antes da luta` : `${helper.gem.name} embaixo dele`);
  if (skills.clear) steps.push(`${skills.clear.name} nos adds e pra aplicar status`);
  const b = skills.boss;
  if (b) steps.push(b.tags.includes("channelling") ? `Canalize ${b.name} até o máximo` : b.tags.includes("stages") ? `${b.name} até o último estágio` : b.tags.includes("payoff") || b.tags.includes("detonator") ? `${b.name} pra detonar tudo` : `${b.name} em cima do boss`);
  steps.push(curse ? `Renove ${curse.gem.name} quando acabar e repita` : "Repita a sequência");
  return steps;
}

function paletteFor(ctx, skills, asc) {
  if (asc === "Infernalist") return "infernal";
  for (const t of ctx.tags) if (TAGS[t].elem) return { fire: "fire", cold: "cold", lightning: "lightning", chaos: "chaos", physical: "physical" }[TAGS[t].elem];
  for (const g of [skills.clear, skills.boss]) for (const e of ELEMENT_TAGS) if (g?.tags.includes(e)) return e;
  return "physical";
}

export function generateBuild(game, input) {
  const ctx = resolveInput(game, input);
  const skills = pickSkills(game, ctx, input.skill || null);
  if (!skills.clear || !skills.boss) throw new Error("nenhuma skill compatível com essa arma e tags");
  const clearSup = pickSupports(game, skills.clear, ctx, 5);
  const bossSup = pickSupports(game, skills.boss, ctx, 5);
  const utility = pickUtility(game, ctx, [skills.clear, skills.boss]);
  const combo = pickCombo(game, ctx, [skills.clear, skills.boss], new Set(utility.map((u) => u.gem.name)));
  const spirit = pickSpirit(game, ctx, [skills.clear, skills.boss, ...combo.map((c) => c.gem)]);
  const words = buildWords(ctx, [skills.clear, skills.boss]);
  const asc = chooseAscendancy(game, ctx, words, input.ascendancy);
  const tree = planTree(game, ctx, words);
  ctx.prof = defenseProfile(ctx, [skills.clear, skills.boss]);
  const palette = paletteFor(ctx, skills, asc?.name);
  const elem = ELEMENT_TAGS.find((e) => skills.clear.tags.includes(e)) || ELEMENT_TAGS.find((e) => skills.boss.tags.includes(e)) || null;
  const items = planItems(game, ctx, skills, ctx.prof, elem, words);
  const warnings = [];
  for (const t of ctx.tags) {
    if (t === "critico") continue; // crítico vem de suporte, passiva e item, não da skill
    const fits = [skills.clear, skills.boss].some((g) => tagScore(g, [t]) > 0);
    const supFits = [...clearSup, ...bossSup].some((g) => tagScore(g, [t]) > 0);
    if (fits) continue;
    const others = actives(game, ctx).filter((g) => tagScore(g, [t]) > 0).sort((a, b) => baseScore(b, ctx) - baseScore(a, ctx)).slice(0, 4).map((g) => g.name);
    const lbl = TAGS[t].label.toLowerCase();
    if (others.length) warnings.push(`As skills principais desta build não usam ${lbl}${input.skill ? ` (você escolheu ${input.skill})` : ""}. Com ${ctx.weapon.label}, as de ${lbl} são: ${others.join(", ")}.`);
    else warnings.push(supFits ? `Quase não há skill de ${lbl} pra ${ctx.weapon.label}: a Forja puxou ${lbl} pelos suportes.` : `Não achei skill de ${lbl} que combine com ${ctx.weapon.label}; a build seguiu pelos outros estilos.`);
  }
  const leveling = stageLeveling(game, ctx, skills, clearSup, asc?.nodes || [], tree?.core || [], tree?.coreCosts || []);
  const classLabel = ctx.cls.label;
  const tagLabels = [...new Set([...ctx.tags.map((t) => TAGS[t].label), ...skills.clear.tags.filter((t) => ELEMENT_TAGS.includes(t)).map((t) => ELEM_PT[t][0].toUpperCase() + ELEM_PT[t].slice(1))])].slice(0, 6);
  const skillDef = (g, role, sups) => ({ name: g.name, role, tags: g.tags.filter((t) => !ATTRS.includes(t)), text: gemSummaryPT(g), gameText: shortText(g.desc, 2, 260), supports: sups.map((s) => ({ name: s.name, why: supportWhy(s) })) });
  const keystone = tree?.keystone;
  const branches = tree
    ? [
        { id: "defensiva", label: "Defensiva", tone: "Mais vida e defesa pra aguentar pináculo", dps: null, ehp: null, nodes: tree.branches.defensiva, gear: `${ctx.prof.label} e resistências antes de dano` },
        { id: "ofensiva", label: "Ofensiva", tone: "Mais dano, menos margem de erro", dps: null, ehp: null, nodes: tree.branches.ofensiva, gear: "Dano e crítico em todo slot que der" },
        { id: "mista", label: "Mista", tone: "Equilíbrio pra mapa alto", dps: null, ehp: null, nodes: tree.branches.mista, gear: "Metade defesa, metade dano; resist no cap" },
        { id: "exotica", label: keystone ? `Exótica: ${keystone.name}` : "Exótica", tone: keystone ? shortText(clean(keystone.stats[0] || ""), 1, 110) : "Caminho alternativo mais longe do início", dps: null, ehp: null, nodes: tree.branches.exotica, gear: keystone ? `Itens que aproveitam ${keystone.name}` : "Itens que reforçam o caminho escolhido" },
      ].filter((b) => b.nodes.length)
    : [];
  const title = skills.clear.name;
  const id = `gerada-${slug(skills.clear.name)}-${slug(asc?.name || ctx.cls.name)}-${Date.now().toString(36)}`;
  return {
    id,
    title,
    subtitle: `${classLabel} ${asc?.name || ""} com ${ctx.weapon.label}: ${skills.clear.name} limpa a tela e ${skills.boss.name} derruba boss`.replace(/\s+/g, " "),
    source: "gerada",
    engineRev: ENGINE_REV,
    generatedAt: new Date().toISOString(),
    input: { class: ctx.cls.name, ascendancy: input.ascendancy || null, weapon: ctx.weapon.id, skill: input.skill || null, bossSkill: input.bossSkill || null, tags: ctx.tags, clear: input.clear || "", boss: input.boss || "" },
    palette,
    class: { name: ctx.cls.name, label: classLabel, ascendancy: asc?.name || null },
    weapon: { type: ctx.weapon.id, label: ctx.weapon.label },
    intent: { clear: input.clear || `Limpar a tela com ${skills.clear.name}`, boss: input.boss || `Derrubar boss com ${skills.boss.name}`, tags: tagLabels },
    skills: { clear: skillDef(skills.clear, "Limpeza de tela", clearSup), boss: skillDef(skills.boss, "Dano em boss", bossSup), utility: utility.map((u) => ({ name: u.gem.name, why: u.why })), combo: combo.map((c) => ({ name: c.gem.name, role: c.role, key: c.key, why: c.why })), spirit },
    ascendancy: asc || { name: null, nodes: [] },
    warnings,
    tree: { core: tree?.core || [], weaponSet: tree?.weaponSet || [], stagePoints: STAGE_POINTS, summary: `${tree?.core.length || 0} notáveis perto do seu início, puxando ${[...new Set(words.map((w) => WORD_PT[w] || w))].slice(0, 4).join(", ")} e um pouco de defesa.` },
    branches,
    leveling,
    items,
    boss: { title: "Como lutar contra boss", steps: bossSteps(skills, utility) },
  };
}

// --- Ajuste pelo PoB2 ---------------------------------------------------------

// Ids dos nós alocados (com o início da classe) ligando os notáveis pelo caminho mais curto, na ordem dada.
export function pathIds(game, className, names) {
  const start = classStart(game, className);
  if (start == null) return new Set();
  const owned = new Set([start]);
  for (const name of names) {
    if (!name) continue;
    const prev = new Map([...owned].map((id) => [id, null]));
    const queue = [...owned];
    let hit = null;
    for (let i = 0; i < queue.length && hit == null; i++) {
      for (const nb of game.nodes.get(queue[i])?.adj || []) {
        if (prev.has(nb)) continue;
        prev.set(nb, queue[i]);
        if (game.nodes.get(nb)?.name === name) {
          hit = nb;
          break;
        }
        queue.push(nb);
      }
    }
    if (hit == null) continue;
    for (let cur = hit; cur != null && !owned.has(cur); cur = prev.get(cur)) owned.add(cur);
  }
  return owned;
}

// Notáveis e keystones ao alcance do núcleo (candidatos pras ramificações).
export function branchCandidates(game, build, maxDepth = 12) {
  const owned = pathIds(game, build.class?.name, build.tree?.core || []);
  const { dist } = bfs(game, owned, maxDepth);
  const out = [];
  for (const [id, d] of dist) {
    const n = game.nodes.get(id);
    if (d > 0 && n.k !== "a") out.push(id);
  }
  return out;
}

// Todo nó ao alcance do início da classe: o PoB2 mede um por um e a árvore é refeita com o ganho real.
export function coreCandidates(game, build, maxDepth = 18) {
  const start = classStart(game, build.class?.name);
  if (start == null) return [];
  const { dist } = bfs(game, [start], maxDepth);
  return [...dist].filter(([id, d]) => d > 0 && game.nodes.get(id).k !== "a").map(([id]) => id);
}
const pathValue = (gains, w) => (g, n, parent, owned) => {
  let v = 0;
  for (let c = n.id; c != null && !owned.has(c); c = parent.get(c)) {
    const x = gains.get(c);
    if (x) v += x.dps * w.dps + x.ehp * w.ehp;
  }
  return v;
};
export function refineCore(game, build, gains) {
  const start = classStart(game, build.class?.name);
  if (start == null) return false;
  const value = pathValue(gains, { dps: 1, ehp: 0.7 });
  const core = grow(game, [start], () => 0, { budget: 62, maxPicks: 9, maxDepth: 18, pathScore: value });
  if (core.picks.length < 5) return false;
  build.tree.core = core.picks;
  const taken = new Set(core.picks);
  build.tree.weaponSet = grow(game, core.owned, () => 0, { budget: 20, maxPicks: 4, maxDepth: 20, pathScore: (g, n, p, o) => (taken.has(n.name) ? 0 : value(g, n, p, o)) }).picks;
  const limits = [0, ...STAGE_POINTS];
  (build.leveling || []).forEach((lv, i) => (lv.nodes = i > 2 ? [] : core.picks.filter((_, k) => core.costs[k] > limits[i] && (core.costs[k] <= limits[i + 1] || i === 2))));
  build.tree.summary = `${core.picks.length} notáveis perto do seu início, escolhidos um a um pelo que mais aumenta seu dano e sua defesa no PoB2.`;
  return true;
}

// Refaz defensiva/ofensiva/mista com o ganho real de cada notável (gains: id -> { dps, ehp } em % sobre o núcleo).
export function refineBranches(game, build, gains) {
  const owned = pathIds(game, build.class?.name, build.tree?.core || []);
  if (owned.size < 2) return build;
  const g = (n) => gains.get(n.id) || null;
  const run = (w, budget = 16, picks = 4) => grow(game, owned, () => 0, { budget, maxPicks: picks, maxDepth: 24, pathScore: pathValue(gains, w) }).picks;
  const defensiva = run({ dps: 0.15, ehp: 1 });
  const ofensiva = run({ dps: 1, ehp: 0.1 });
  const branches = { defensiva, ofensiva, mista: run({ dps: 1, ehp: 1 }) };
  // Exótica: a keystone ao alcance que o PoB2 diz que mais rende (dano + metade da defesa), se alguma render.
  const keyScore = (n) => {
    const x = g(n);
    const v = x ? x.dps + x.ehp * 0.5 : 0;
    return v > 1 ? v : 0;
  };
  const key = grow(game, owned, keyScore, { budget: 24, maxPicks: 1, kinds: ["k"], maxDepth: 26 }).picks[0];
  if (key) {
    const node = [...game.nodes.values()].find((n) => n.name === key);
    branches.exotica = [key, ...ofensiva.slice(0, 2)];
    const ex = (build.branches || []).find((b) => b.id === "exotica");
    if (ex) {
      ex.label = `Exótica: ${key}`;
      ex.tone = shortText(clean(node?.stats?.[0] || ""), 1, 110);
      ex.gear = `Itens que aproveitam ${key}`;
    }
  }
  for (const b of build.branches || []) if (branches[b.id]?.length) b.nodes = branches[b.id];
  build.tuned = { by: "pob2", branches: Object.keys(branches).filter((k) => branches[k].length) };
  return build;
}

// --- Atualização de builds antigas ------------------------------------------------
// Sobe quando a escolha de suportes/leveling muda; build gerada com número menor é atualizada ao abrir.
export const ENGINE_REV = 5;

export function refreshBuild(game, b) {
  if (b.source !== "gerada" || (b.engineRev || 0) >= ENGINE_REV) return false;
  const ctx = resolveInput(game, { class: b.class?.name, weapon: b.weapon?.type, tags: b.input?.tags || [], clear: b.input?.clear, boss: b.input?.boss });
  for (const role of ["clear", "boss"]) {
    const g = game.byName.get(b.skills?.[role]?.name);
    if (g) b.skills[role].supports = pickSupports(game, g, ctx, 5).map((x) => ({ name: x.name, why: supportWhy(x) }));
  }
  const tiers = [3, 7, 11, 14];
  (b.leveling || []).forEach((lv, i) => {
    const last = i === (b.leveling.length - 1);
    const maxTier = last ? 99 : (tiers[i] ?? 14) <= 3 ? 1 : (tiers[i] ?? 14) <= 7 ? 2 : 3;
    lv.skillSupports = Object.fromEntries(
      (lv.skills || []).map((n) => {
        const g = game.byName.get(n);
        const list = last && n === b.skills?.clear?.name ? b.skills.clear.supports.slice(0, 3).map((x) => x.name) : g ? pickSupports(game, g, ctx, 3, maxTier).map((x) => x.name) : [];
        return [n, list];
      }),
    );
    lv.supports = lv.skillSupports[lv.skills?.[0]] || lv.supports;
  });
  // Kit (rev 4): combos e spirit pra builds que não tinham.
  if (!b.skills.combo || !b.skills.spirit) {
    const mains = [game.byName.get(b.skills?.clear?.name), game.byName.get(b.skills?.boss?.name)].filter(Boolean);
    const combo = pickCombo(game, ctx, mains, new Set((b.skills.utility || []).map((u) => u.name)));
    b.skills.combo = combo.map((c) => ({ name: c.gem.name, role: c.role, key: c.key, why: c.why }));
    b.skills.spirit = pickSpirit(game, ctx, [...mains, ...combo.map((c) => c.gem)]);
    b.skills.utility = (b.skills.utility || []).filter((u) => !/ Warp$|^Blink|Dash$/.test(u.name));
  }
  // rev 5: itens só com afixos que a base aceita (antes saía mod impossível)
  try {
    b.items = generateBuild(game, { ...b.input, class: b.class?.name, ascendancy: b.class?.ascendancy, weapon: b.weapon?.type, skill: null, clearSkill: b.skills?.clear?.name, bossSkill: b.skills?.boss?.name }).items;
  } catch {}
  // Suportes mudaram: o número do PoB2 precisa ser refeito.
  delete b.calc;
  for (const br of b.branches || []) {
    br.dps = null;
    br.ehp = null;
    delete br.calc;
  }
  b.engineRev = ENGINE_REV;
  return true;
}

// --- Combos: o que a skill principal precisa (preparo) ou o que ela habilita (finalizador) ------------
// Tudo lido do texto das gemas: "If the target is Poisoned", "Consumes your Power Charges", "Build Combo by Striking"...
const COMBO_KEYS = [
  { key: "poison", pt: "veneno", apply: (g) => /\bpoisons\b|\binflicts? poison\b|\bpoison(s|ing)? (enemies|targets|the target)\b|\bthat poisons\b/i.test(g.desc), need: (g) => /\bpoisoned\b|necrotic poison/i.test(g.desc) },
  { key: "impale", pt: "empalar", apply: (g) => /\bimpal(e|es|ing)\b/i.test(g.desc) && !/\bimpaled\b/i.test(g.desc), need: (g) => /\bimpaled\b|consum\w* impale/i.test(g.desc) },
  { key: "combo", pt: "Combo", apply: (g) => g.tags.includes("strike") && !/build combo/i.test(g.desc), need: (g) => /build combo|maximum combo/i.test(g.desc) },
  { key: "power", pt: "Power Charges", apply: (g) => /(gain|grant|generate)s? (a |an |\w+ )?power charges?/i.test(g.desc), need: (g) => /consum\w* (your |all )?power charges?/i.test(g.desc) },
  { key: "frenzy", pt: "Frenzy Charges", apply: (g) => /(gain|grant|generate)s? (a |an |\w+ )?frenzy charges?/i.test(g.desc), need: (g) => /consum\w* (your |all )?frenzy charges?/i.test(g.desc) },
  { key: "endurance", pt: "Endurance Charges", apply: (g) => /(gain|grant|generate)s? (a |an |\w+ )?endurance charges?/i.test(g.desc), need: (g) => /consum\w* (your |all )?endurance charges?/i.test(g.desc) },
  { key: "freeze", pt: "congelar", apply: (g) => /\bfreez(e|es|ing)\b/i.test(g.desc), need: (g) => /\bfrozen\b|\bshatter/i.test(g.desc) },
  { key: "shock", pt: "choque", apply: (g) => /\bshock(s|ing)?\b/i.test(g.desc), need: (g) => /\bshocked\b/i.test(g.desc) },
  { key: "ignite", pt: "incendiar", apply: (g) => /\bignit(e|es|ing)\b/i.test(g.desc), need: (g) => /\bignited\b/i.test(g.desc) },
  { key: "bleed", pt: "sangramento", apply: (g) => /\b(cause|inflict|apply)s? bleeding\b|\bbleed(s)? (enemies|targets)\b/i.test(g.desc), need: (g) => /\bbleeding (enemies|targets?)\b|\bblood loss\b/i.test(g.desc) },
  { key: "armour", pt: "quebrar armadura", apply: (g) => /break(s|ing)? (their |enemy )?armour|armour break/i.test(g.desc), need: (g) => /fully broken|broken armour/i.test(g.desc) },
  { key: "detonate", pt: "detonar", apply: (g) => g.tags.includes("detonator"), need: (g) => /\bdetonator\b/i.test(g.desc) && !g.tags.includes("detonator") },
  { key: "mark", pt: "marca", apply: (g) => g.tags.includes("mark"), need: (g) => /\bmarked\b/i.test(g.desc) },
];
const keyOf = (k) => COMBO_KEYS.find((x) => x.key === k);

export function pickCombo(game, ctx, mains, taken = new Set(), max = 2) {
  const main = mains.filter(Boolean);
  const used = new Set([...main.map((g) => g.name), ...taken]);
  const travel = (g) => g.tags.includes("travel") || / Warp$|^Blink|Dash$/.test(g.name);
  const pool = game.gems.filter((g) => ["Spell", "Attack", "Warcry", "Totem"].includes(g.type) && g.tier > 0 && weaponOk(g, ctx.weapon) && attrOk(g, ctx.cls) && !g.tags.includes("persistent") && !travel(g) && !used.has(g.name));
  const marks = game.gems.filter((g) => attrOk(g, ctx.cls) && g.tags.includes("mark") && g.type !== "Support" && !used.has(g.name));
  const out = [];
  const add = (gem, role, key, why) => {
    if (!gem || used.has(gem.name) || out.length >= max) return;
    used.add(gem.name);
    out.push({ gem, role, key, why });
  };
  // Mesmo tipo da principal (ataque com ataque, spell com spell) e, pra ailment elemental, do elemento da build.
  const mainTypes = new Set(main.map((g) => g.type));
  const buildElems = new Set([...main.flatMap((g) => g.tags.filter((t) => ELEMENT_TAGS.includes(t))), ...ctx.tags.map((t) => TAGS[t]?.elem).filter(Boolean)]);
  const ELEM_OF = { freeze: "cold", shock: "lightning", ignite: "fire" };
  const best = (list, key) =>
    list
      .filter((g) => !ELEM_OF[key] || buildElems.has(ELEM_OF[key]))
      .map((g) => ({ g, s: baseScore(g, ctx) + (mainTypes.has(g.type) ? 2 : -3) }))
      .sort((a, b) => b.s - a.s)[0]?.g || null;
  // 1) Preparo: a principal precisa de algo que nenhuma das principais aplica.
  for (const m of main) {
    for (const k of COMBO_KEYS) {
      if (!k.need(m) || main.some((x) => k.apply(x))) continue;
      const src = k.key === "mark" ? marks : pool;
      const g = best(src.filter((x) => k.apply(x) && !k.need(x)), k.key);
      if (g) add(g, "Preparo", k.key, `Aplica ${k.pt} pra ${m.name} render o máximo`);
    }
  }
  // 2) Finalizador: a principal aplica algo que uma skill forte da arma aproveita.
  for (const m of main) {
    for (const k of COMBO_KEYS) {
      if (!k.apply(m) || main.some((x) => k.need(x)) || ["shock", "freeze", "ignite"].includes(k.key)) continue;
      const g = best(pool.filter((x) => k.need(x) && x.tier >= 3 && baseScore(x, ctx) > -2), k.key);
      if (g) add(g, "Finalizador", k.key, `Aproveita ${k.pt} que ${m.name} aplica`);
    }
  }
  return out;
}

// --- Spirit: buffs persistentes + suportes de aura dentro do orçamento --------------------------------
const HERALDS = { "Herald of Ice": "freeze", "Herald of Thunder": "shock", "Herald of Ash": "ignite", "Herald of Plague": "poison", "Herald of Blood": "bleed" };
const AURA_SUP = [
  ["Precision", (k) => k.attack, "Mais precisão pros ataques"],
  ["Clarity", () => true, "Mana sobrando pra usar as skills"],
  ["Vitality", () => true, "Regeneração de vida"],
  ["Cannibalism", (k) => k.clear, "Vida ao matar no mapa"],
];

export function pickSpirit(game, ctx, kit, budget = 100) {
  const skills = kit.filter(Boolean);
  const attack = skills.some((g) => g.type === "Attack" || g.tags.includes("attack"));
  const elems = new Set(skills.flatMap((g) => g.tags.filter((t) => ELEMENT_TAGS.includes(t))));
  const applies = (key) => skills.some((g) => keyOf(key)?.apply(g)) || (key === "poison" && ctx.tags.includes("veneno")) || (key === "bleed" && ctx.tags.includes("sangramento"));
  const minions = ctx.tags.includes("minions") || skills.some((g) => g.tags.includes("minion"));
  const buffs = game.gems.filter((g) => g.tags.includes("persistent") && g.type !== "Support" && g.spirit && g.spirit <= budget && g.tier > 0 && !g.tags.includes("meta") && !g.tags.includes("curse") && attrOk(g, ctx.cls) && weaponOk(g, ctx.weapon) && (minions || g.type !== "Minion"));
  const scoreBuff = (g) => {
    let s = attrScore(g, ctx.cls) * 0.6;
    const her = HERALDS[g.name];
    if (her) s += applies(her) && (attack || !/attack/i.test(g.desc)) ? 6 : -9;
    if (g.type === "Minion") s += minions ? 4 : -9;
    for (const e of g.tags.filter((t) => ELEMENT_TAGS.includes(t))) s += elems.has(e) ? 1.5 : 0;
    if (/armour|evasion|energy shield|block|deflect|ward|barrier|life/i.test(g.desc)) s += 1;
    if (g.spirit > 30) s -= 1.5;
    return s;
  };
  const ranked = buffs.map((g) => ({ g, s: scoreBuff(g) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  const out = [];
  let used = 0;
  for (const { g } of ranked) {
    if (out.length >= 2 || used + g.spirit > budget) continue;
    if (out.some((o) => HERALDS[o.gem.name]) && HERALDS[g.name]) continue;
    out.push({ gem: g, supports: [] });
    used += g.spirit;
  }
  // Suportes de aura na primeira gema persistente (cada um custa spirit).
  if (out.length) {
    const host = out[0];
    const ctxK = { attack, clear: true };
    for (const [fam, ok, why] of AURA_SUP) {
      if (!ok(ctxK)) continue;
      const cands = game.gems.filter((g) => g.type === "Support" && family(g.name) === fam && g.spirit).sort((a, b) => romanRank(b.name) - romanRank(a.name));
      const pick = cands.find((g) => used + g.spirit <= budget);
      if (!pick) continue;
      host.supports.push({ name: pick.name, cost: pick.spirit, why });
      used += pick.spirit;
    }
  }
  const whyBuff = (g) => {
    const her = HERALDS[g.name];
    if (her) return `Arauto: ${keyOf(her).pt} vira explosão/propagação em cadeia`;
    if (g.type === "Minion") return "Minion permanente";
    if (/armour|evasion|energy shield|block|deflect|ward|barrier|life/i.test(g.desc)) return "Buff permanente de defesa";
    return "Buff permanente";
  };
  return { budget, used, gems: out.map((o) => ({ name: o.gem.name, cost: o.gem.spirit, why: whyBuff(o.gem), supports: o.supports })) };
}
