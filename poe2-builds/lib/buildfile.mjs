import { readUnique, uniques } from "./uniques.mjs";
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { plannerDir, fileHash, commonTitle } from "./folders.mjs";
import { game, ROOT } from "./gamedata.mjs";
import { parseItemText, findBase } from "./pob.mjs";
import { gemNameById, gemIdByName, gemKind } from "./gems.mjs";
import { buildEntriesOfZip } from "./zip.mjs";

const SLOT_MAP = {
  Weapon1: ["Weapon 1", "Weapon 2"],
  Weapon2: ["Weapon 1 Swap", "Weapon 2 Swap"],
  Offhand1: ["Weapon 2"],
  Offhand2: ["Weapon 2 Swap"],
  Weapon3: ["Weapon 1 Set 3", "Weapon 2 Set 3"],
  Offhand3: ["Weapon 2 Set 3"],
  AssassinCoin1: ["Prospero's Coin 1"],
  AssassinCoin2: ["Prospero's Coin 2"],
  Helm1: ["Helmet"],
  BodyArmour1: ["Body Armour"],
  Gloves1: ["Gloves"],
  Boots1: ["Boots"],
  Amulet1: ["Amulet"],
  Ring1: ["Ring 1"],
  Ring2: ["Ring 2"],
  Ring3: ["Ring 3"],
  Belt1: ["Belt"],
  Flask1: ["Flask 1", "Flask 2"],
  Charm1: ["Charm 1", "Charm 2", "Charm 3", "Charm 4", "Charm 5", "Charm 6"],
};
const SLOT_BACK = Object.fromEntries(Object.entries(SLOT_MAP).flatMap(([inv, slots]) => slots.map((s, x) => [s, { inventory_id: inv, slot_x: x }])));

// "Morior Invictus (global defences)": o guia põe a variante entre parênteses
const uniqueText = (name) => { const u = uniques(); return u[name] ?? u[String(name).replace(/\s*\([^)]*\)\s*$/, "")] ?? null; };

let sidMap = null;
const nodeBySid = (sid) => {
  if (!sidMap) {
    sidMap = new Map();
    for (const [id, n] of Object.entries(game().tree.nodes)) if (n.sid) sidMap.set(n.sid, Number(id));
  }
  return sidMap.get(sid) ?? null;
};

export const stripMarkup = (s) => String(s ?? "").replace(/<[^>]*>\{([^}]*)\}/g, "$1").replace(/<[^>]*>/g, "").replace(/\r/g, "");

export const looksLikeBuildFile = (text) => {
  const t = String(text ?? "").trim();
  if (!t.startsWith("{")) return false;
  try {
    const d = JSON.parse(t);
    return !!d && typeof d === "object" && (Array.isArray(d.passives) || Array.isArray(d.skills) || Array.isArray(d.inventory_slots));
  } catch {
    return false;
  }
};

const resolveAscendancy = (code) => {
  const tree = game().tree;
  const c = String(code ?? "").trim();
  for (const cl of tree.classes) {
    for (const a of cl.ascendancies) if (a.iid === c || a.name === c || a.id === c) return { className: cl.name, ascendancy: a.name };
  }
  const cl = tree.classes.find((x) => x.name.toLowerCase() === c.toLowerCase().replace(/\d+$/, ""));
  return cl ? { className: cl.name, ascendancy: "" } : { className: "", ascendancy: "" };
};

const inInterval = (e, lv) => {
  const iv = Array.isArray(e?.level_interval) ? e.level_interval : [1, 100];
  return (iv[0] ?? 1) <= lv && lv <= (iv[1] ?? 100);
};

// Texto de item do guia. Formatos vistos:
//  Mobalytics: "Greatsword\n1. 155% increased Physical Damage\n2. Adds 21 to 36 Physical Damage"
//  SebBuildPOE2 / outros: "Arma: Greatsword | 155% increased Physical Damage | …"
const LIST_MARK = /^\s*(?:\d{1,2}[.)]|[-–•*·]|mod\s*\d+:)\s*/i;
const looksLikeMod = (l) => /\d/.test(l) && /%|\bto\b|\badds\b|\bincreased\b|\breduced\b|\bmore\b|\bless\b|\bgain\b|\bper\b|\bchance\b/i.test(l);

function guideItem(text, fallbackName) {
  const plain = stripMarkup(text).trim();
  const lines = plain.split(/\n+|\s*\|\s*/).map((l) => l.trim()).filter(Boolean);
  const req = /Req(?:uires)?\s*(?:Lv\.?|Level)\s*(\d+)/i.exec(plain);
  const augments = [];
  let head = "";
  const mods = [];
  for (const [i, raw] of lines.entries()) {
    const l = raw.replace(LIST_MARK, "").trim();
    const aug = /^Augments?:\s*(.+)$/i.exec(l);
    if (aug) {
      augments.push(...aug[1].split(/\s*[,;]\s*/).filter(Boolean));
      continue;
    }
    if (/^Req(?:uires)?\s/i.test(l)) continue;
    if (i === 0 && !LIST_MARK.test(raw) && (!looksLikeMod(l) || findBase(l))) {
      head = l.replace(/^[^:]{1,24}:\s*/, "");
      continue;
    }
    if (/\d/.test(l) && l.length <= 160) mods.push(l);
  }
  const base = findBase(head) ?? findBase(plain) ?? "";
  const headName = head.split(/\s*[(:]/)[0].trim();
  const named = headName && headName !== base && !findBase(headName) ? headName : "";
  const it = { rarity: base ? "RARE" : "NORMAL", name: named || base || headName || fallbackName, base, ilvl: 0, levelReq: req ? Number(req[1]) : 0, quality: 0, implicits: [], explicits: mods.map((t) => ({ text: t, crafted: false, fractured: false, desecrated: false })), runes: augments, enchants: [], corrupted: false, sockets: 0 };
  if (!mods.length && base) it.rarity = "NORMAL";
  const b = game().bases[base];
  if (b) {
    it.itemType = b.type;
    if (!it.levelReq) it.levelReq = b.lvl;
  }
  return it;
}

// Moeda de Prospero do guia: o Mobalytics dá só os códigos dos mods, os mesmos do Path of Building
let coinMods = null;
export function coinItem(c) {
  coinMods ??= JSON.parse(readFileSync(join(ROOT, "data", "game", "coin-mods.json"), "utf8"));
  const base = "Prospero's Coin";
  const shown = (c.ids ?? []).flatMap((id) => coinMods[id] ?? []);
  const it = parseItemText(["Rarity: MAGIC", base, "Implicits: 0", ...shown].join("\n"));
  it.explicits.forEach((m, i) => { if (/\(-?[\d.]+-/.test(shown[i] ?? "")) m.shown = shown[i]; });
  return { ...it, name: base, base, fromGuide: true };
}

// peça que o guia mostra no site, mas o .build não traz (conjunto III, Escudeiro)
export function siteItem(x, slot) {
  const it = slotItem(x.unique ? { unique_name: x.name } : { additional_text: [x.name, ...(x.mods ?? [])].join("\n1. ") }, slot);
  return it && { ...it, guide: undefined };
}

// defesas ou dano da base, como o jogo mostra no topo do item
const propsOf = (base) => {
  const b = game().bases[base];
  if (b?.d) return [["Armour", b.d.ar], ["Evasion Rating", b.d.ev], ["Energy Shield", b.d.es]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  if (b?.w) return [b.w.max ? `Physical Damage: ${b.w.min}-${b.w.max}` : null, b.w.crit ? `Critical Hit Chance: ${b.w.crit}%` : null, b.w.aps ? `Attacks per Second: ${b.w.aps}` : null].filter(Boolean);
  return [];
};

function slotItem(entry, slotName) {
  const note = stripMarkup(entry.additional_text ?? "").trim();
  let it = null;
  if (entry.unique_name) {
    const txt = uniqueText(entry.unique_name);
    // “Morior Invictus (global defences)”: o parêntese diz qual dos mods sorteados o guia quer
    const u = txt && readUnique(txt, /\(([^)]+)\)\s*$/.exec(entry.unique_name)?.[1]);
    it = u ? parseItemText(`Rarity: UNIQUE\n${u.text}`) : { rarity: "UNIQUE", name: entry.unique_name, base: "", ilvl: 0, levelReq: 0, quality: 0, implicits: [], explicits: [], runes: [], enchants: [], corrupted: false, sockets: 0 };
    if (u) {
      // na conta vale o meio da faixa; na tela, a faixa inteira
      it.explicits.forEach((m, i) => { if (/\(-?[\d.]+-/.test(u.shown.explicits[i] ?? "")) m.shown = u.shown.explicits[i]; });
      it.implicitsShown = u.shown.implicits;
      it.props = propsOf(it.base);
      if (u.rolls.length) it.rolls = u.rolls;
    }
  } else if (note) it = guideItem(note, slotName);
  if (!it) return null;
  it.guide = note || undefined;
  it.fromGuide = true;
  return it;
}

const STAGE_ORDER = [
  [/\bact\s*(\d+)/i, (m) => Number(m[1])],
  [/(\d{1,3})\s*[-–]\s*(?:\d{1,3}|maps?\b)/i, (m) => 1 + (Number(m[1]) / 100) * 7],
  [/interlude|interl[uú]dio/i, () => 7],
  [/campaign|campanha|leveling/i, () => 8],
  [/early|inicial|start/i, () => 10],
  [/mid|m[eé]dio/i, () => 11],
  [/late|final|end ?game|endgame/i, () => 12],
  [/\bmaps?\b|mapas?\b/i, () => 10],
  [/chase|mirror|bis|high/i, () => 13],
];

const stageRank = (title) => {
  for (const [re, fn] of STAGE_ORDER) {
    const m = re.exec(title);
    if (m) return fn(m);
  }
  return 9;
};

function stagesOf(data) {
  const entries = [...(data.passives ?? []), ...(data.skills ?? []), ...(data.inventory_slots ?? [])];
  const starts = [...new Set(entries.map((e) => (Array.isArray(e.level_interval) ? e.level_interval[0] : 1)).filter((v) => v > 1))].sort((a, b) => a - b);
  const levels = [1, ...starts];
  return levels.map((lv, i) => ({ from: lv, to: (levels[i + 1] ?? 101) - 1, at: lv }));
}

// Guia com vários arquivos (Mobalytics, Maxroll…): cada arquivo já é uma etapa.
// A faixa vem do nome ("Lvl 1-23", "🔰22-40", "41-Maps"); sem faixa, ocupa o espaço até a próxima.
const titleRange = (t) => {
  const m = /(?:lv|lvl|level|n[ií]vel)?\.?\s*(\d{1,3})\s*[-–]\s*(\d{1,3}|maps?\b)/i.exec(t);
  if (!m) return null;
  const from = Number(m[1]);
  const to = /^\d/.test(m[2]) ? Number(m[2]) : null;
  return from >= 1 && from <= 100 && (to === null || to >= from) ? { from, to } : null;
};

function fileStages(parsed) {
  const raw = parsed.map((p) => titleRange(p.file || p.data.name || ""));
  const out = [];
  let prevTo = 0;
  for (let i = 0; i < parsed.length; i++) {
    const r = raw[i];
    const from = Math.min(100, r?.from ?? prevTo + 1);
    let to = r?.to ?? null;
    if (to === null) {
      const next = raw.slice(i + 1).findIndex((x) => x?.from);
      const nextFrom = next >= 0 ? raw[i + 1 + next].from : 101;
      const left = (next >= 0 ? next : parsed.length - i - 1) + 1;
      to = Math.max(from, Math.round(from + (nextFrom - from) / left) - 1);
    }
    to = Math.min(100, to);
    out.push({ from, to, at: i === parsed.length - 1 ? 100 : to });
    prevTo = to;
  }
  return out;
}

// O guia às vezes marca passivas sem as que ligam elas ao resto (ex.: Endgame do Cyclone no Mobalytics).
// Completa pelo caminho mais curto a partir do início da classe/ascendência.
let graph = null;
const treeGraph = () => {
  if (graph) return graph;
  const nodes = game().tree.nodes;
  graph = new Map();
  const add = (a, b) => {
    if (!graph.has(a)) graph.set(a, new Set());
    graph.get(a).add(b);
  };
  for (const [id, n] of Object.entries(nodes)) {
    if (n.k === "o" || n.x === null) continue;
    for (const [c] of n.e ?? []) {
      const m = nodes[c];
      if (!m || m.k === "o" || m.x === null || (m.asc ?? "") !== (n.asc ?? "")) continue;
      add(Number(id), Number(c));
      add(Number(c), Number(id));
    }
  }
  return graph;
};

export function connectNodes(list, className, ascendancy) {
  const nodes = game().tree.nodes;
  const g = treeGraph();
  const set = new Set(list.map(Number));
  const roots = Object.entries(nodes).filter(([, n]) => (n.k === "c" && (n.cls ?? []).includes(className)) || (n.k === "as" && ascendancy && n.asc === ascendancy)).map(([id]) => Number(id));
  if (!roots.length) return { nodes: [...set], added: [] };
  const added = [];
  const joined = new Set(roots);
  const grow = (start) => {
    const q = [start];
    for (let i = 0; i < q.length; i++) for (const y of g.get(q[i]) ?? []) if (set.has(y) && !joined.has(y)) {
      joined.add(y);
      q.push(y);
    }
  };
  roots.forEach(grow);
  for (let guard = 0; guard < 40; guard++) {
    const left = [...set].filter((id) => !joined.has(id) && g.has(id));
    if (!left.length) break;
    // BFS a partir de tudo que já está ligado até o pedaço solto mais perto
    const prev = new Map([...joined].map((id) => [id, null]));
    const q = [...joined];
    let hit = null;
    for (let i = 0; i < q.length && hit === null && i < 20000; i++) for (const y of g.get(q[i]) ?? []) {
      if (prev.has(y)) continue;
      prev.set(y, q[i]);
      if (set.has(y)) {
        hit = y;
        break;
      }
      const n = nodes[y];
      if (n.k === "c" || n.k === "as") continue;
      q.push(y);
    }
    if (hit === null) break;
    for (let x = prev.get(hit); x !== null && !joined.has(x); x = prev.get(x)) {
      set.add(x);
      added.push(x);
      joined.add(x);
    }
    joined.add(hit);
    grow(hit);
  }
  return { nodes: [...set], added };
}

// Suba quando a leitura de .build mudar: builds salvos são relidos do planner ao abrir.
export const PARSE_VERSION = 9;

const hasContent = (d) => (d.passives?.length ?? 0) + (d.skills?.length ?? 0) + (d.inventory_slots?.length ?? 0) > 0;
export const isPlaceholderBuild = (d) => !!d && typeof d === "object" && !hasContent(d) && !!(d.name || d.link || d.ascendancy);

export function parseBuildFiles(files) {
  files = files.flatMap((f) => (f.zip ? buildEntriesOfZip(Buffer.from(String(f.zip), "base64")) : [f]));
  const parsed = [];
  const placeholders = [];
  for (const f of files) {
    let data;
    try {
      data = typeof f.text === "string" ? JSON.parse(f.text.replace(/^\uFEFF/, "")) : f.data;
    } catch {
      throw Object.assign(new Error(`${f.name ?? "Arquivo"}: não é um .build válido (JSON).`), { status: 400 });
    }
    if (isPlaceholderBuild(data)) {
      placeholders.push({ file: String(f.name ?? ""), data });
      continue;
    }
    if (!data || typeof data !== "object" || !(data.passives || data.skills || data.inventory_slots)) throw Object.assign(new Error(`${f.name ?? "Arquivo"}: não parece um .build do Build Planner.`), { status: 400 });
    parsed.push({ file: String(f.name ?? "").replace(/\.build$/i, ""), data });
  }
  if (!parsed.length && placeholders.length) {
    const ph = placeholders[0];
    throw Object.assign(new Error(`"${ph.file || ph.data.name}" está vazio: é só a ficha do personagem que o ${/mobalytics/i.test(ph.data.link ?? "") ? "Mobalytics" : "site"} põe junto (nome e link, sem passivas, gemas ou itens). O guia está nos outros arquivos .build do mesmo .zip — arraste o .zip inteiro ou as etapas (Lvl…, Endgame…).`), { status: 400 });
  }
  if (!parsed.length) throw Object.assign(new Error("Nenhum arquivo .build."), { status: 400 });
  parsed.sort((a, b) => stageRank(a.file || a.data.name || "") - stageRank(b.file || b.data.name || "") || (a.file || "").localeCompare(b.file || "", undefined, { numeric: true }));

  const first = parsed[0].data;
  const who = resolveAscendancy(parsed.find((p) => p.data.ascendancy)?.data.ascendancy ?? "");
  const items = {};
  let nextItem = 1;
  const specs = [];
  const itemSets = [];
  const skillSets = [];
  const noteLines = [];
  const unknownPassives = new Set();
  const unknownGems = new Set();
  const filledPassives = new Set();
  const gemsDb = game().gems;

  const perFile = parsed.length > 1 ? fileStages(parsed) : null;
  for (const [fi, { file, data }] of parsed.entries()) {
    const ranges = perFile ? [perFile[fi]] : stagesOf(data);
    for (const r of ranges) {
      const base = data.name || file || "Etapa";
      const title = ranges.length > 1 || perFile ? `${base} · nível ${r.from}–${r.to}` : base;
      const nodes = [];
      const ws = { 1: [], 2: [], 3: [] };
      const sockets = [];
      for (const p of data.passives ?? []) {
        if (!inInterval(p, r.at)) continue;
        const id = nodeBySid(p.id);
        if (id === null) {
          unknownPassives.add(p.id);
          continue;
        }
        if (ws[p.weapon_set] && !ws[p.weapon_set].includes(id)) ws[p.weapon_set].push(id);
        if (nodes.includes(id)) continue;
        nodes.push(id);
        if (p.unique_name) {
          const it = slotItem({ unique_name: p.unique_name, additional_text: p.additional_text }, "Joia");
          if (it) {
            items[nextItem] = it;
            sockets.push({ node: id, item: nextItem++ });
          }
        }
      }
      const linked = connectNodes(nodes, who.className, who.ascendancy);
      if (linked.added.length) {
        nodes.splice(0, nodes.length, ...linked.nodes);
        for (const id of linked.added) filledPassives.add(id);
      }
      specs.push({ title, nodes, filled: linked.added.length ? linked.added : undefined, treeVersion: game().tree.version, ascendClassId: undefined, url: "", sockets, ws });
      const slots = {};
      const stageInv = (data.inventory_slots ?? []).filter((e) => inInterval(e, r.at));
      const swapAsMain = !stageInv.some((e) => e.inventory_id === "Weapon1");
      for (const e of stageInv) {
        const inv = swapAsMain && e.inventory_id === "Weapon2" ? "Weapon1" : e.inventory_id;
        const slotName = SLOT_MAP[inv]?.[e.slot_x ?? 0] ?? e.inventory_id;
        const it = slotItem(e, slotName);
        if (!it) continue;
        items[nextItem] = it;
        slots[slotName] = nextItem++;
      }
      // arma sozinha na mão secundária (o site deixa montar assim): no jogo ela vai na principal
      for (const x of ["", " Swap", " Set 3"]) {
        const off = slots[`Weapon 2${x}`];
        if (off && !slots[`Weapon 1${x}`] && !["Shield", "Focus", "Quiver"].includes(items[off].itemType) && items[off].itemType) { slots[`Weapon 1${x}`] = off; delete slots[`Weapon 2${x}`]; }
      }
      itemSets.push({ title, slots });
      const groups = [];
      for (const s of data.skills ?? []) {
        if (!inInterval(s, r.at) || /PlayerDefault/i.test(s.id ?? "")) continue;
        const mk = (g, support) => {
          const name = gemNameById(g.id);
          if (!name) unknownGems.add(g.id);
          const nm = name ?? String(g.id ?? "").split("/").pop().replace(/^(SkillGem|SupportGem)/, "");
          const info = gemsDb[nm];
          const kind = gemKind(nm);
          const isSupport = support || kind === "support";
          return { name: nm, level: isSupport ? 1 : 20, quality: 0, enabled: true, support: isSupport, type: info?.type ?? (isSupport ? "Support" : ""), tags: info?.tags ?? [], guessed: !isSupport };
        };
        const gems = [mk(s, false), ...(s.support_skills ?? []).filter((x) => inInterval(x, r.at)).map((x) => mk(x, true))];
        groups.push({ label: "", slot: "", enabled: true, gems, note: stripMarkup(s.additional_text ?? "").trim() || undefined });
      }
      skillSets.push({ title, groups });
      const lines = [];
      for (const s of data.skills ?? []) if (s.additional_text && inInterval(s, r.at)) lines.push(`• ${gemNameById(s.id) ?? s.id}: ${stripMarkup(s.additional_text).trim()}`);
      for (const p of data.passives ?? []) if (p.additional_text && inInterval(p, r.at)) lines.push(`• ${game().tree.nodes[nodeBySid(p.id)]?.n ?? p.id}: ${stripMarkup(p.additional_text).trim()}`);
      if (lines.length) noteLines.push(`== ${title} ==\n${[...new Set(lines)].join("\n")}`);
    }
  }

  const lastSkills = skillSets.at(-1)?.groups ?? [];
  // Principal = skill de dano com mais suportes. Buff persistente (auras, Remnants, Heralds) e spirit não contam.
  const DAMAGE = ["Attack", "Spell", "Minion", "Totem", "Trap", "Warcry", "Channelling", "Shapeshift", "Mark"];
  const isDamage = (x) => x && !x.support && DAMAGE.includes(x.type) && !(x.tags ?? []).some((t) => t === "persistent" || t === "buff");
  // Empate em suportes: a que o guia libera mais tarde (e mantém até o fim) costuma ser a principal; utilitárias vêm desde o começo.
  const startOf = new Map();
  for (const s of parsed.at(-1).data.skills ?? []) {
    const n = gemNameById(s.id);
    if (n) startOf.set(n, Array.isArray(s.level_interval) ? s.level_interval[0] ?? 1 : 1);
  }
  const sups = (g) => g.gems.filter((x) => x.support).length;
  const realLv = (g) => (g.gems[0]?.guessed ? 0 : g.gems[0]?.level ?? 0);
  const damageGroups = lastSkills.filter((g) => isDamage(g.gems[0])).sort((a, b) => sups(b) - sups(a) || realLv(b) - realLv(a) || (startOf.get(b.gems[0].name) ?? 1) - (startOf.get(a.gems[0].name) ?? 1));
  const mainGroup = lastSkills.find((g) => /main|principal|主/i.test(g.note ?? "")) ?? damageGroups[0] ?? lastSkills.find((g) => g.gems[0] && !g.gems[0].support) ?? lastSkills[0];
  const mainGem = mainGroup?.gems[0];
  const desc = stripMarkup(first.description ?? "").trim();
  const lastTo = (() => {
    if (perFile) return perFile.at(-1).to;
    const r = stagesOf(parsed.at(-1).data);
    return r.at(-1)?.to ?? 100;
  })();
  return {
    level: Math.min(100, lastTo),
    className: who.className,
    ascendancy: who.ascendancy,
    mainSkill: mainGem?.name ?? "",
    mainSkillTags: mainGem?.tags ?? [],
    mainSkillType: mainGem?.type ?? "",
    stats: {},
    notes: [desc, ...noteLines].filter(Boolean).join("\n\n"),
    specs,
    activeSpec: specs.length - 1,
    items,
    itemSets,
    activeItemSet: itemSets.length - 1,
    skillSets,
    activeSkillSet: skillSets.length - 1,
    source: { site: "Build Planner (.build)", link: first.link ?? "" },
    code: "",
    format: "build",
    plannerTitle: commonTitle(parsed.map((p) => p.data.name || p.file).filter(Boolean)),
    planner: parsed.map((p) => ({ file: p.file, data: p.data })),
    unknownPassives: [...unknownPassives],
    filledPassives: [...filledPassives],
    parseVersion: PARSE_VERSION,
    unknownGems: [...unknownGems],
    fileHashes: [...files].filter((f) => !placeholders.some((p) => p.file === String(f.name ?? ""))).map((f) => (typeof f.text === "string" ? fileHash(f.text.replace(/^\uFEFF/, "")) : null)).filter(Boolean),
  };
}

const ascCode = (b) => {
  for (const cl of game().tree.classes) for (const a of cl.ascendancies) if (a.name === b.ascendancy) return a.iid ?? a.name;
  return b.className ?? "";
};

const itemGuide = (it) => {
  const mods = [...(it.implicits ?? []), ...(it.explicits ?? []).map((m) => m.text), ...(it.runes ?? [])];
  const head = it.base && it.base !== it.name ? `${it.name} (${it.base})` : it.name;
  return [head, ...mods].filter(Boolean).join(" | ");
};

export function plannerStages(b) {
  if (b.planner?.length) return b.planner.map((p, i) => ({ title: p.data.name || p.file || `Etapa ${i + 1}`, data: p.data }));
  const count = Math.max(b.specs.length, b.itemSets.length, b.skillSets.length, 1);
  const out = [];
  const tree = game().tree;
  for (let i = 0; i < count; i++) {
    const spec = b.specs[Math.min(i, b.specs.length - 1)] ?? { nodes: [] };
    const set = b.itemSets[Math.min(i, b.itemSets.length - 1)] ?? { slots: {} };
    const ss = b.skillSets[Math.min(i, b.skillSets.length - 1)] ?? { groups: [] };
    const stageTitle = count > 1 ? spec.title || set.title || ss.title || `Etapa ${i + 1}` : "";
    const name = stageTitle ? `${b.title} - ${stageTitle}` : b.title;
    const passives = spec.nodes.map((id) => tree.nodes[id] && { ...tree.nodes[id], id: Number(id) }).filter((n) => n?.sid && n.k !== "c" && n.k !== "as" && n.k !== "o").flatMap((n) => { const on = [1, 2, 3].filter((k) => spec.ws?.[k]?.includes(n.id)); return (on.length ? on : [0]).map((k) => ({ id: n.sid, ...(k ? { weapon_set: k } : {}), level_interval: [1, 100] })); });
    const skills = [];
    for (const g of ss.groups ?? []) {
      if (g.enabled === false) continue;
      const active = g.gems.find((x) => !x.support && x.enabled !== false);
      const aid = active && gemIdByName(active.name);
      if (!aid) continue;
      const support_skills = g.gems.filter((x) => x.support && x.enabled !== false).map((x) => gemIdByName(x.name)).filter(Boolean).map((id) => ({ id, level_interval: [1, 100] }));
      skills.push({ id: aid, level_interval: [1, 100], ...(support_skills.length ? { support_skills } : {}) });
    }
    const inventory_slots = [];
    for (const [slot, itemId] of Object.entries(set.slots ?? {})) {
      const pos = SLOT_BACK[slot];
      const it = b.items[itemId];
      if (!pos || !it) continue;
      inventory_slots.push({ inventory_id: pos.inventory_id, slot_x: pos.slot_x, slot_y: 0, level_interval: [1, 100], ...(it.rarity === "UNIQUE" ? { unique_name: it.name } : { additional_text: itemGuide(it) }) });
    }
    out.push({ title: name, data: { name, author: "Wraeclast Codex", link: b.source?.link ?? "", description: String(b.notes ?? "").slice(0, 4000), ascendancy: ascCode(b), passives, skills, inventory_slots } });
  }
  return out;
}

export function plannerFolder() {
  return plannerDir();
}

export const safeFileName = (s) => String(s ?? "build").replace(/[<>:"/\\|?*\x00-\x1f]/g, "").replace(/\s+/g, " ").trim().replace(/^(.{0,90})[\s\S]*$/u, "$1") || "build";

export function writeToGame(b, stage) {
  const stages = plannerStages(b);
  const pick = stage === undefined || stage === null || stage === "all" ? stages : [stages[Number(stage)]].filter(Boolean);
  if (!pick.length) throw Object.assign(new Error("Etapa inválida."), { status: 400 });
  const dir = plannerFolder();
  mkdirSync(dir, { recursive: true });
  const files = pick.map((s) => {
    const file = `${safeFileName(s.title)}.build`;
    writeFileSync(join(dir, file), JSON.stringify(s.data, null, 2));
    return file;
  });
  return { folder: dir, files };
}
