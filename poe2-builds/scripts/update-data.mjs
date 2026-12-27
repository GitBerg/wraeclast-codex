import { currentUnique } from "../lib/uniques.mjs";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseLuaTable } from "../lib/lua.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "data", "game");
// node scripts/update-data.mjs [--tag=v0.28.0]: sem tag, usa a versão em desenvolvimento
const TAG = process.argv.find((a) => a.startsWith("--tag="))?.slice(6) || "dev";
const REPO = `https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/${TAG}/src`;
const API = `https://api.github.com/repos/PathOfBuildingCommunity/PathOfBuilding-PoE2/git/trees/${TAG}?recursive=1`;
const BASE_FILES = ["amulet", "axe", "belt", "body", "boots", "bow", "buckler", "claw", "coin", "crestshield", "crossbow", "dagger", "flail", "flask", "focus", "gloves", "helmet", "incursionlimb", "jewel", "mace", "quarterstaff", "quiver", "ring", "sceptre", "shield", "spear", "staff", "sword", "talisman", "targe", "towershield", "traptool", "wand"];

const get = async (url) => {
  const r = await fetch(url, { headers: { "user-agent": "poe2-builds-local" } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
};

const latestTreeVersion = async () => {
  const own = process.argv.find((a) => /^--arvore=\d+_\d+$/.test(a));
  if (own) return own.slice(9);
  const tree = JSON.parse(await get(API));
  const versions = tree.tree.map((e) => /^src\/TreeData\/(\d+_\d+)\/tree\.lua$/.exec(e.path)?.[1]).filter(Boolean);
  versions.sort((a, b) => {
    const [a1, a2] = a.split("_").map(Number);
    const [b1, b2] = b.split("_").map(Number);
    return a1 - b1 || a2 - b2;
  });
  return versions.at(-1);
};

const TREE_SHEETS = ["skills.webp", "frame.webp"];

const sheetSize = (coords) => {
  let w = 0;
  let h = 0;
  for (const c of Object.values(coords)) {
    w = Math.max(w, c.x + c.w);
    h = Math.max(h, c.y + c.h);
  }
  return { w, h };
};

const bgOf = (b) => (b?.image ? { img: b.image, x: Math.round(b.x), y: Math.round(b.y), w: b.width ?? 1500 } : null);

// Desde a 1.0.1 o PoB não publica mais a folha de ícones pronta: scripts/tree-sheet.py monta a nossa a partir das texturas dele.
// Aqui só fica guardado o caminho de cada ícone (iconPaths), que o script troca pelas posições.
const buildTree = (t, version, old) => {
  const angles = t.constants.orbitAnglesByOrbit;
  const radii = t.constants.orbitRadii;
  const groupOf = (gid) => (Array.isArray(t.groups) ? t.groups[gid - 1] : t.groups[gid]);
  const skillCoords = t.spriteCoords?.["skills.webp"] ?? {};
  const icons = [], paths = t.spriteCoords ? null : [];
  const iconIdx = new Map();
  const iconOf = (path) => {
    if (paths && path) {
      if (!iconIdx.has(path)) { iconIdx.set(path, paths.length); paths.push(path); }
      return iconIdx.get(path);
    }
    if (!path || !skillCoords[path]) return undefined;
    if (!iconIdx.has(path)) {
      const c = skillCoords[path];
      iconIdx.set(path, icons.length);
      icons.push([c.x, c.y, c.w, c.h]);
    }
    return iconIdx.get(path);
  };
  const nodes = {}, quest = [];
  for (const [id, n] of Object.entries(t.nodes)) {
    if (id === "root") continue;
    // bônus permanentes da campanha: o PoB põe no meio da árvore, mas não são pontos de passiva
    if (n.isQuestReward) { quest.push(Number(id)); continue; }
    const g = groupOf(n.group);
    let x = null;
    let y = null;
    if (g) {
      const a = angles[n.orbit]?.[n.orbitIndex] ?? 0;
      const r = radii[n.orbit] ?? 0;
      x = Math.round(g.x + r * Math.sin(a));
      y = Math.round(g.y - r * Math.cos(a));
    }
    let kind = "s";
    if (n.isOnlyImage) kind = "o";
    else if (n.isKeystone) kind = "k";
    else if (n.isNotable) kind = "n";
    else if (n.isJewelSocket) kind = "j";
    else if (n.classesStart) kind = "c";
    else if (n.isAscendancyStart) kind = "as";
    else if (n.isAttribute || /^(Strength|Dexterity|Intelligence|Attribute)$/.test(n.name ?? "")) kind = "a";
    const ic = iconOf(n.icon);
    nodes[id] = {
      n: n.name ?? "",
      ...(n.stringId ? { sid: n.stringId } : {}),
      k: kind,
      s: n.stats ?? [],
      x,
      y,
      ...(ic !== undefined ? { i: ic } : {}),
      ...(n.ascendancyName ? { asc: n.ascendancyName } : {}),
      ...(n.classesStart ? { cls: n.classesStart } : {}),
      ...(n.flavourText ? { f: n.flavourText } : {}),
      e: (n.connections ?? []).map((c) => (c.orbit ? [c.id, c.orbit] : [c.id])),
    };
  }
  const classes = (Array.isArray(t.classes) ? t.classes : Object.values(t.classes)).map((c) => ({
    name: c.name,
    id: c.integerId,
    attrs: { str: c.base_str ?? 0, dex: c.base_dex ?? 0, int: c.base_int ?? 0 },
    bg: bgOf(c.background),
    ascendancies: (c.ascendancies ?? []).map((a) => ({ id: a.id, name: a.name, ...(a.internalId ? { iid: a.internalId } : {}), bg: bgOf(a.background), ...(a.replace ? { replaces: a.replace } : {}) })),
  }));
  const frames = Object.fromEntries(Object.entries(t.spriteCoords?.["frame.webp"] ?? {}).map(([k, c]) => [k, [c.x, c.y, c.w, c.h]]));
  const sheets = Object.fromEntries(TREE_SHEETS.filter((f) => t.spriteCoords?.[f]).map((f) => [f.replace(".webp", ""), { url: `/art/tree/${f}`, ...sheetSize(t.spriteCoords[f]) }]));
  return { version, bounds: { minX: t.min_x, minY: t.min_y, maxX: t.max_x, maxY: t.max_y }, radii, classes, nodes, quest, icons, ...(paths ? { iconPaths: paths, frames: old.frames, sheets: old.sheets } : { frames, sheets }) };
};

const downloadTreeSheets = async (t, version) => {
  const dir = join(ROOT, "public", "art", "tree");
  mkdirSync(dir, { recursive: true });
  for (const f of TREE_SHEETS) {
    if (!t.spriteCoords?.[f]) continue;
    const r = await fetch(`${REPO}/TreeData/${version}/${f}`, { headers: { "user-agent": "poe2-builds-local" } });
    if (r.ok) writeFileSync(join(dir, f), Buffer.from(await r.arrayBuffer()));
  }
};

const REPOE = "https://repoe-fork.github.io/poe2";

const skillOut = (sk) => {
  const sets = sk.stat_sets ?? [];
  const levels = {};
  const lvKeys = new Set([...Object.keys(sk.per_level ?? {}), ...sets.flatMap((s) => Object.keys(s.per_level ?? {}))]);
  for (const lv of lvKeys) {
    const lines = [];
    sets.forEach((set, i) => {
      const st = set.static ?? {};
      const pl = set.per_level?.[lv] ?? {};
      const txt = { ...(st.stat_text ?? {}), ...(pl.stat_text ?? {}) };
      const order = st.tooltip_order ?? [];
      const keys = [...order.filter((k) => k in txt), ...Object.keys(txt).filter((k) => !order.includes(k))];
      if (i > 0 && keys.length) lines.push("");
      for (const k of keys) if (txt[k]) lines.push(txt[k]);
    });
    const cost = sk.per_level?.[lv]?.costs;
    levels[lv] = { t: lines, ...(cost && Object.keys(cost).length ? { c: cost } : {}) };
  }
  const st0 = sets[0]?.static ?? {};
  return {
    n: sk.active_skill?.display_name ?? "",
    d: sk.active_skill?.description ?? "",
    ty: sk.active_skill?.types ?? [],
    ct: sk.cast_time ?? null,
    cr: st0.crit_chance ?? null,
    q: (st0.quality_stats ?? []).map((x) => ({ s: x.stat, v: Object.values(x.stats ?? {})[0] ?? 0 })),
    res: sk.static?.reservations ?? null,
    lv: levels,
  };
};

const buildGemData = async () => {
  const gemsRaw = JSON.parse(await get(`${REPOE}/skill_gems.min.json`));
  const skillsRaw = JSON.parse(await get(`${REPOE}/skills.min.json`));
  const baseItems = JSON.parse(await get(`${REPOE}/base_items.min.json`));
  const nameById = {};
  for (const g of Object.values(gemsRaw)) if (g?.base_item?.display_name && g.base_item.release_state === "released") nameById[g.base_item.id] = g.base_item.display_name;
  const gems = {};
  const skills = {};
  const useSkill = (sid) => {
    if (!skills[sid] && skillsRaw[sid]) skills[sid] = skillOut(skillsRaw[sid]);
    return skills[sid] ? sid : null;
  };
  for (const g of Object.values(gemsRaw)) {
    const name = g?.base_item?.display_name;
    if (!name || g.base_item.release_state !== "released" || gems[name]) continue;
    gems[name] = {
      id: g.base_item.id,
      c: g.color ?? "w",
      k: g.gem_type ?? "active",
      i: g.icon_dds_file?.replace(/\/4k\//i, "/").replace(/\.dds$/i, "") ?? null,
      ga: baseItems[g.base_item.id]?.visual_identity?.dds_file?.replace(/\.dds$/i, "") ?? null,
      tg: (g.tags ?? []).filter((t) => t !== "grants_active_skill" && t !== "support"),
      rq: g.requirement_weights ?? null,
      ...(g.is_lineage ? { lin: true } : {}),
      ...(g.support_text ? { st: g.support_text } : {}),
      rec: (g.recommended_supports ?? []).map((id) => nameById[id]).filter(Boolean),
      sk: (g.grants_skills ?? []).map(useSkill).filter(Boolean),
    };
  }
  const byName = {};
  for (const [sid, sk] of Object.entries(skillsRaw)) {
    const n = sk.active_skill?.display_name;
    if (!n || gems[n] || byName[n] || !/Player$/.test(sid)) continue;
    if (useSkill(sid)) byName[n] = sid;
  }
  return { gems, skills, byName };
};

const buildUniques = async () => {
  const listing = JSON.parse(await get(API));
  const files = listing.tree.map((e) => e.path).filter((p) => /^src\/Data\/Uniques\/[^/]+\.lua$/.test(p));
  const out = {};
  for (const p of files) {
    let src;
    try {
      src = await get(`${REPO}/${p.replace(/^src\//, "")}`);
    } catch {
      continue;
    }
    for (const m of src.matchAll(/\[\[\r?\n([\s\S]*?)\]\]/g)) {
      const text = m[1].trim();
      const name = text.split(/\r?\n/)[0]?.trim();
      if (name && !out[name]) out[name] = currentUnique(text);
    }
  }
  return out;
};

const buildItemArt = async (bases) => {
  const art = (vi) => vi?.dds_file?.replace(/\.dds$/i, "") ?? null;
  const out = { bases: {}, uniques: {} };
  const bi = JSON.parse(await get(`${REPOE}/base_items.min.json`));
  for (const b of Object.values(bi)) {
    if (!b?.name || !bases[b.name] || out.bases[b.name]) continue;
    const a = art(b.visual_identity);
    if (a) out.bases[b.name] = { a, w: b.inventory_width ?? 1, h: b.inventory_height ?? 1 };
  }
  try {
    const un = JSON.parse(await get(`${REPOE}/uniques.min.json`));
    for (const u of Object.values(un)) {
      const a = art(u?.visual_identity);
      if (u?.name && a && !u.is_alternate_art && !out.uniques[u.name]) out.uniques[u.name] = { a, w: u.inventory_width ?? 1, h: u.inventory_height ?? 1 };
    }
  } catch {}
  return out;
};

// o PoB 0.28 separou escudos e bordões em tipos próprios; o Codex e o trade continuam com os de antes
const OLD_TYPE = { Buckler: ["Shield"], Targe: ["Shield"], "Crest Shield": ["Shield"], "Tower Shield": ["Shield"], Quarterstaff: ["Staff", "Warstaff"] };
const buildBases = async () => {
  const bases = {};
  for (const f of BASE_FILES) {
    let src;
    try {
      src = await get(`${REPO}/Data/Bases/${f}.lua`);
    } catch {
      continue;
    }
    const re = /itemBases\["[^"]*"\]\s*=\s*(\{[\s\S]*?\n\})/g;
    for (const m of src.matchAll(re)) {
      let b;
      try {
        b = parseLuaTable(m[1]);
      } catch {
        continue;
      }
      if (!b?.name || bases[b.name]) continue;
      const def = b.armour ?? {};
      bases[b.name] = {
        type: OLD_TYPE[b.type]?.[0] ?? b.type,
        sub: b.subType ?? OLD_TYPE[b.type]?.[1] ?? null,
        lvl: b.req?.level ?? 0,
        tags: Object.keys(b.tags ?? {}).filter((k) => k !== "default"),
        ...(b.implicit ? { imp: b.implicit } : {}),
        ...(b.weapon ? { w: { min: b.weapon.PhysicalMin ?? 0, max: b.weapon.PhysicalMax ?? 0, aps: b.weapon.AttackRateBase ?? 0, crit: b.weapon.CritChanceBase ?? 0 } } : {}),
        ...(b.armour ? { d: { ar: def.Armour ?? 0, ev: def.Evasion ?? 0, es: def.EnergyShield ?? 0 } } : {}),
      };
    }
  }
  return bases;
};

const buildGems = async () => {
  const raw = parseLuaTable(await get(`${REPO}/Data/Gems.lua`));
  const gems = {};
  for (const g of Object.values(raw)) {
    if (!g?.name || gems[g.name]) continue;
    gems[g.name] = {
      type: g.gemType ?? "",
      tags: Object.keys(g.tags ?? {}).filter((t) => t !== "grants_active_skill"),
      tier: g.Tier ?? 0,
      ...(g.weaponRequirements ? { weapon: g.weaponRequirements } : {}),
    };
  }
  return gems;
};

const buildTradeStats = async () => {
  const src = await get("https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/master/renderer/public/data/en/stats.ndjson");
  const out = [];
  const add = (st, test) => {
    const ids = st.trade?.ids;
    if (!ids) return;
    for (const m of st.matchers ?? []) {
      if (!m.string || m.negate || m.value !== undefined) continue;
      out.push([m.string, ids, test ?? null]);
    }
  };
  for (const line of src.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (e.stats && e.resolve?.strat === "select") e.stats.forEach((st, i) => add(st, typeof e.resolve.test?.[i] === "string" ? e.resolve.test[i] : null));
    else if (e.stats) e.stats.forEach((st) => add(st, null));
    else add(e, null);
  }
  return out;
};

const buildArt = async (t, version) => {
  const dir = join(ROOT, "public", "art");
  mkdirSync(dir, { recursive: true });
  const sprites = {};
  const pos = {};
  for (const [file, coords] of Object.entries(t.spriteCoords ?? {})) {
    if (!/^background-.+\.webp$/.test(file)) continue;
    const r = await fetch(`${REPO}/TreeData/${version}/${file}`, { headers: { "user-agent": "poe2-builds-local" } });
    if (!r.ok) continue;
    writeFileSync(join(dir, file), Buffer.from(await r.arrayBuffer()));
    let w = 0;
    let h = 0;
    for (const [key, c] of Object.entries(coords)) {
      w = Math.max(w, c.x + c.w);
      h = Math.max(h, c.y + c.h);
      pos[key] = { file, x: c.x, y: c.y, s: c.w };
    }
    sprites[file] = { url: `/art/${file}`, w, h };
  }
  const classes = {};
  const asc = {};
  for (const c of Array.isArray(t.classes) ? t.classes : Object.values(t.classes)) {
    if (c.background?.image && pos[c.background.image]) classes[c.name] = pos[c.background.image];
    for (const a of c.ascendancies ?? []) if (a.background?.image && pos[a.background.image]) asc[a.name] = pos[a.background.image];
  }
  return { sprites, classes, asc };
};

const CURRENCY_IDS = ["exalted", "divine", "chaos", "annul", "regal", "alch", "vaal", "transmute", "aug", "chance", "artificers", "mirror", "gcp", "bauble", "wisdom"];
const CURRENCY_EE2 = { exalted: "exa", divine: "divine", chaos: "chaos", annul: "annul", wisdom: "wisdom" };

const downloadCurrencyIcons = async () => {
  const dir = join(ROOT, "public", "art", "currency");
  mkdirSync(dir, { recursive: true });
  const got = new Set();
  try {
    const r = await fetch("https://www.pathofexile.com/api/trade2/data/static", { headers: { "user-agent": "poe2-builds-local" }, signal: AbortSignal.timeout(15000) });
    const d = await r.json();
    for (const e of d.result?.find((g) => g.id === "Currency")?.entries ?? []) {
      if (!CURRENCY_IDS.includes(e.id) || !e.image) continue;
      const img = await fetch(new URL(e.image, "https://www.pathofexile.com").href);
      if (!img.ok) continue;
      writeFileSync(join(dir, `${e.id}.png`), Buffer.from(await img.arrayBuffer()));
      got.add(e.id);
    }
  } catch {}
  for (const [id, f] of Object.entries(CURRENCY_EE2)) {
    if (got.has(id)) continue;
    try {
      const img = await fetch(`https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/master/renderer/public/images/${f}.png`);
      if (!img.ok) continue;
      writeFileSync(join(dir, `${id}.png`), Buffer.from(await img.arrayBuffer()));
      got.add(id);
    } catch {}
  }
  return [...got];
};

mkdirSync(OUT, { recursive: true });
try {
  console.log("ícones de moeda", (await downloadCurrencyIcons()).join(", "));
} catch (e) {
  console.log("ícones de moeda indisponíveis:", e.message);
}try {
  const ts = await buildTradeStats();
  writeFileSync(join(OUT, "trade-stats.json"), JSON.stringify(ts));
  console.log("stats do trade (reserva)", ts.length);
} catch (e) {
  console.log("stats do trade (reserva) indisponível:", e.message);
}
const gems = await buildGems();
writeFileSync(join(OUT, "gems.json"), JSON.stringify(gems));
console.log("gemas", Object.keys(gems).length);
const version = await latestTreeVersion();
console.log("árvore", version);
const rawTree = parseLuaTable(await get(`${REPO}/TreeData/${version}/tree.lua`));
const oldTree = existsSync(join(OUT, "tree.json")) ? JSON.parse(readFileSync(join(OUT, "tree.json"), "utf8")) : {};
const tree = buildTree(rawTree, version, oldTree);
writeFileSync(join(OUT, "tree.json"), JSON.stringify(tree));
const art = await buildArt(rawTree, version);
if (Object.keys(art.sprites).length) writeFileSync(join(OUT, "art.json"), JSON.stringify(art)); // sem folha nova, ficam os retratos que já temos
if (tree.iconPaths) console.log("ícones da árvore: rode python3 scripts/tree-sheet.py <pasta TreeData/" + version + " do Path of Building>");
await downloadTreeSheets(rawTree, version);
console.log("artes", Object.keys(art.sprites).length, "classes", Object.keys(art.classes).length, "ascendências", Object.keys(art.asc).length);
console.log("nós", Object.keys(tree.nodes).length, "ícones", tree.icons.length, "classes", tree.classes.map((c) => c.name).join(", "));
const bases = await buildBases();
writeFileSync(join(OUT, "bases.json"), JSON.stringify(bases));
console.log("bases", Object.keys(bases).length);
try {
  const src = await get(`${REPO}/Data/ModAssassinCoin.lua`), coin = {};
  for (const m of src.matchAll(/\["(Assassin\w+)"\] = \{ type = "\w+", affix = "[^"]*", (.*?), statOrder/g)) coin[m[1]] = [...m[2].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1].replace(/\\n/g, "\n"));
  if (Object.keys(coin).length) writeFileSync(join(OUT, "coin-mods.json"), JSON.stringify(coin));
} catch (e) { console.log("moedas de Prospero: mantive as que tinha", e.message); }
try {
  const itemArt = await buildItemArt(bases);
  writeFileSync(join(OUT, "item-art.json"), JSON.stringify(itemArt));
  console.log("arte de itens", Object.keys(itemArt.bases).length, "bases,", Object.keys(itemArt.uniques).length, "únicos");
} catch (e) {
  console.log("arte de itens indisponível:", e.message);
}
try {
  const uniques = await buildUniques();
  writeFileSync(join(OUT, "uniques.json"), JSON.stringify(uniques));
  console.log("únicos (PoB2)", Object.keys(uniques).length);
} catch (e) {
  console.log("únicos indisponíveis:", e.message);
}
try {
  const gemData = await buildGemData();
  writeFileSync(join(OUT, "gem-data.json"), JSON.stringify(gemData));
  console.log("gemas oficiais", Object.keys(gemData.gems).length, "skills", Object.keys(gemData.skills).length, "reserva por nome", Object.keys(gemData.byName).length);
} catch (e) {
  console.log("dados oficiais das gemas indisponíveis:", e.message);
}
