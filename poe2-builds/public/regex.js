// Gerador de regex pra busca dos vendedores (e do baú) do PoE2.
// No jogo: Ctrl+F na janela do vendedor e cole. Tudo entre aspas, opções separadas por | → destaca o item que tiver QUALQUER uma.
// Os pedaços são trechos curtos do texto do item em inglês (o jogo ignora maiúsculas).

// Número ≥ n (1–99) em regex curta: 15 → (1[5-9]|[2-9]\d)
export function atLeast(n) {
  n = Math.max(0, Math.min(99, Math.floor(Number(n) || 0)));
  if (n <= 1) return "\\d+";
  if (n < 10) return `([${n}-9]|\\d\\d)`;
  const t = Math.floor(n / 10);
  const u = n % 10;
  const parts = [];
  if (u === 0) parts.push(t === 9 ? "9\\d" : `[${t}-9]\\d`);
  else {
    parts.push(u === 9 ? `${t}9` : `${t}[${u}-9]`);
    if (t < 9) parts.push(t + 1 === 9 ? "9\\d" : `[${t + 1}-9]\\d`);
  }
  return parts.length > 1 ? `(${parts.join("|")})` : parts[0];
}

export const GROUPS = [
  { id: "weapon", label: "Tipo de arma", hint: "Destaca a arma pelo tipo (aparece no item).", opts: [
    ["w-sword", "Espada", "sword"], ["w-mace", "Maça", "mace"], ["w-dagger", "Adaga", "dagger"],
    ["w-spear", "Lança", "spear"], ["w-quarterstaff", "Cajado de luta", "rterst"], ["w-bow", "Arco", "(^|[^s])bow"], ["w-crossbow", "Besta", "sbow"],
    ["w-wand", "Varinha", "wand"], ["w-sceptre", "Cetro", "ptre"], ["w-staff", "Cajado", "(^|[^r])staff"], ["w-talisman", "Talismã", "isman"],
    ["w-focus", "Foco", "focus"], ["w-shield", "Escudo", "shield"], ["w-buckler", "Broquel", "buckl"],
  ] },
  { id: "move", label: "Botas", hint: "Movimento é o upgrade nº 1 na campanha.", opts: [["move", "Velocidade de movimento", null]] },
  { id: "dmg", label: "Dano", opts: [
    ["d-phys", "% de dano físico (arma)", "d ph"], ["d-added", "Dano adicionado (arma)", "ds .+da"], ["d-attacks", "Dano adicionado a ataques (luva/anel/aljava)", "to att"],
    ["d-aspd", "Velocidade de ataque", "ck spe"], ["d-cspd", "Velocidade de conjuração", "st spe"], ["d-crit", "Crítico", "crit"],
    ["d-spell", "Dano de feitiço", "spell dam"], ["d-ele", "Dano elemental", "elemental dam"], ["d-minion", "Dano de lacaio", "nion dam"],
  ] },
  { id: "lvl", label: "Nível de skill (+ níveis)", hint: "Arma/amuleto com +nível das suas skills: enorme ganho de dano.", opts: [
    ["l-melee", "Skills corpo a corpo", "ee skills"], ["l-proj", "Skills de projétil", "ile skills"], ["l-spell", "Skills de feitiço", "ell skills"],
    ["l-minion", "Skills de lacaio", "ion skills"], ["l-all", "Todas as skills", "all skills"],
  ] },
  { id: "def", label: "Defesa", opts: [
    ["f-life", "Vida máxima", "m li"], ["f-mana", "Mana máxima", "m ma"], ["f-es", "Energy shield", "y sh"], ["f-armour", "Armadura", "armour"],
    ["f-evasion", "Evasão", "evas"], ["f-spirit", "Spirit", "spiri"], ["f-regen", "Regeneração de vida", "life reg"],
  ] },
  { id: "res", label: "Resistências", opts: [
    ["r-any", "Qualquer resistência", "resi"], ["r-fire", "Fogo", "fire res"], ["r-cold", "Frio", "cold res"], ["r-light", "Raio", "ng res"], ["r-chaos", "Caos", "aos res"], ["r-all", "Todas elementais", "all ele"],
  ] },
  { id: "attr", label: "Atributos", opts: [
    ["a-str", "Força", "to str"], ["a-dex", "Destreza", "to dex"], ["a-int", "Inteligência", "to int"], ["a-all", "Todos", "all att"],
  ] },
];

const BY_KEY = new Map(GROUPS.flatMap((g) => g.opts.map((o) => [o[0], o])));

export function pieceOf(key, params = {}) {
  if (key === "move") return `${atLeast(params.move ?? 10)}% i.+mov`;
  return BY_KEY.get(key)?.[2] ?? null;
}

export function buildRegex(keys, params = {}) {
  const pieces = [];
  for (const k of keys) {
    const p = pieceOf(k, params);
    if (p && !pieces.includes(p)) pieces.push(p);
  }
  // "resi" já cobre as resistências específicas
  const out = pieces.includes("resi") ? pieces.filter((p) => !/^(fire|cold|ng|aos) res$|^all ele$/.test(p)) : pieces;
  return out.length ? `"${out.join("|")}"` : "";
}

export function testRegex(rx, text) {
  if (!rx) return false;
  try {
    const re = new RegExp(rx.replace(/^"|"$/g, ""), "i");
    return String(text).split(/\n/).some((l) => re.test(l));
  } catch {
    return null;
  }
}

const WEAPON_KEY = [
  [/two hand sword|one hand sword|sword/i, "w-sword"], [/axe/i, "w-axe"], [/mace/i, "w-mace"], [/dagger/i, "w-dagger"], [/claw/i, "w-claw"], [/spear/i, "w-spear"],
  [/quarterstaff|warstaff/i, "w-quarterstaff"], [/flail/i, "w-flail"], [/crossbow/i, "w-crossbow"], [/bow/i, "w-bow"], [/wand/i, "w-wand"], [/sceptre/i, "w-sceptre"],
  [/staff/i, "w-staff"], [/talisman/i, "w-talisman"], [/focus/i, "w-focus"], [/buckler/i, "w-buckler"], [/shield/i, "w-shield"],
];

// Sugestão a partir da build que você segue e do seu personagem.
export function suggest({ build, me } = {}) {
  const keys = new Set(["move", "r-any", "f-life"]);
  const why = [];
  const params = {};
  const lv = me?.level ?? build?.level ?? 1;
  params.move = lv < 20 ? 10 : lv < 45 ? 15 : 20;
  why.push(`botas com ${params.move}%+ de movimento (nível ${lv})`);
  const gear = build?.gear ?? {};
  for (const slot of ["Weapon 1", "Weapon 2", "Weapon 1 Swap", "Weapon 2 Swap", "Weapon 1 Set 3", "Weapon 2 Set 3"]) {
    const t = gear[slot]?.itemType ?? gear[slot]?.base ?? "";
    const hit = WEAPON_KEY.find(([re]) => re.test(t));
    if (hit) {
      if (!keys.has(hit[1])) why.push(`${BY_KEY.get(hit[1])[1].toLowerCase()} (arma da build)`);
      keys.add(hit[1]);
    }
  }
  const tags = (build?.mainSkillTags ?? []).map((x) => String(x).toLowerCase());
  const type = String(build?.mainSkillType ?? "").toLowerCase();
  const isMinion = type === "minion" || tags.includes("minion");
  const isSpell = !isMinion && (type === "spell" || tags.includes("spell"));
  if (isMinion) ["l-minion", "d-minion", "f-spirit"].forEach((k) => keys.add(k));
  else if (isSpell) ["l-spell", "d-cspd", "d-spell"].forEach((k) => keys.add(k));
  else {
    ["d-phys", "d-added", "d-attacks", "d-aspd"].forEach((k) => keys.add(k));
    if (tags.includes("projectile") || /bow|crossbow|spear/i.test(Object.values(gear).map((g) => g?.itemType).join(" "))) keys.add("l-proj");
    if (tags.includes("melee") || (!tags.includes("projectile") && !tags.length)) keys.add("l-melee");
  }
  if (build?.mainSkill) why.push(`${build.mainSkill}: ${isMinion ? "lacaios" : isSpell ? "feitiço" : "ataque"}`);
  const defs = Object.values(gear).map((g) => String(g?.defence ?? "")).join(" ");
  if (/energy/i.test(defs)) keys.add("f-es");
  if (/evasion/i.test(defs)) keys.add("f-evasion");
  return { keys: [...keys], params, why };
}

// Qual linha do item bate (ou null): pra mostrar o porquê no testador.
export function matchLine(rx, text) {
  if (!rx) return null;
  let re;
  try {
    re = new RegExp(rx.replace(/^"|"$/g, ""), "i");
  } catch {
    return undefined;
  }
  return String(text).split(/\n/).map((l) => l.trim()).find((l) => re.test(l)) ?? null;
}
export const itemTitle = (text) => String(text).split(/\n/).map((l) => l.trim()).filter((l) => l && !/^(rarity|item class):/i.test(l) && !/^-+$/.test(l)).slice(0, 2).join(" · ");
