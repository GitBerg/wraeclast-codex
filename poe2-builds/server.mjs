import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync, statSync } from "node:fs";
import { join, extname, normalize, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { game } from "./lib/gamedata.mjs";
import { ROOT, DATA, USER_DATA, CONFIG_FILE, WALLPAPERS, INSTALLED } from "./lib/paths.mjs";
import { economy } from "./lib/economy.mjs";
import { scanIcon, scanIcons } from "./lib/scanicons.mjs";
import { farm, crafts } from "./lib/store.mjs";
import { marketPrice } from "./lib/market.mjs";
import { request, setConfig, rateStatus } from "./lib/net.mjs";
import { loadBuild, parseBuildXml, identifyLink, decodeCode } from "./lib/pob.mjs";
import { engineStatus, installEngine, testEngine } from "./lib/engine.mjs";
import { scanPobBuilds, readPobBuild, pobFileMtime, scanBuildFiles, readLocalBuildFile, downloadsDir } from "./lib/folders.mjs";
import { diagnose, stageList } from "./lib/doctor.mjs";
import { importFromPage, mobalyticsExtras } from "./lib/guides.mjs";
import { defTypeOf } from "./lib/kits.mjs";
import { listFilters, makeFilter, writeFilter } from "./lib/lootfilter.mjs";
import { history } from "./lib/history.mjs";
import { versions } from "./lib/versions.mjs";
import { checkItem } from "./lib/check.mjs";
import { priceCheck } from "./lib/pricecheck.mjs";
import { runeInfo, identifyRunes, runeByName } from "./lib/runes.mjs";
import { inferTags } from "./lib/tags.mjs";
import { stagesFromBuild, levelPlan, buyOrder, compareWithMe, gearOf } from "./lib/progression.mjs";
import { needsOf, huntSlot, planHunt } from "./lib/season.mjs";
import { buildPlan, runPlan, asListing, scoreListing } from "./lib/budget.mjs";
import { myAccountName, listCharacters, fetchCharacter } from "./lib/account.mjs";
import { kitSlotSearch } from "./lib/kits.mjs";
import { buildGemCards } from "./lib/gems.mjs";
import { parseBuildFiles, looksLikeBuildFile, plannerStages, writeToGame, plannerFolder, safeFileName, isPlaceholderBuild, PARSE_VERSION, siteItem, coinItem } from "./lib/buildfile.mjs";
import { rulesOf, alignSets, BODY_RUNES } from "./lib/variants.mjs";
import { buildEntriesOfZip } from "./lib/zip.mjs";

const isPlaceholderText = (t) => {
  try {
    return isPlaceholderBuild(JSON.parse(String(t ?? "").replace(/^\uFEFF/, "")));
  } catch {
    return false;
  }
};
import { withArt, itemArt } from "./lib/icons.mjs";
import { leagues, pickCurrentLeague, similarSearch, weightedSearch, weightsFromItem, uniqueSearch, travel } from "./lib/trade.mjs";
import { usage, currency, ninjaCharLink, ninjaCharacter } from "./lib/ninja.mjs";
import { resistBreakdown } from "./lib/mods.mjs";

const BUILDS = join(USER_DATA, "builds");
const PUBLIC = join(ROOT, "public");
const ME_FILE = join(USER_DATA, "me.json");
const SEASON_FILE = join(USER_DATA, "season.json");
mkdirSync(BUILDS, { recursive: true });
if (!existsSync(CONFIG_FILE)) writeFileSync(CONFIG_FILE, JSON.stringify({ port: 4980, poesessid: "" }, null, 2));
const readConfigFile = () => JSON.parse(readFileSync(CONFIG_FILE, "utf8").replace(/^\uFEFF/, ""));
const config = readConfigFile();
// No aplicativo, o POESESSID vem do cofre do Windows (safeStorage) e nunca fica no arquivo.
const vault = process.parentPort ?? null;
if (vault) config.poesessid = process.env.CODEX_SESSION ?? "";
delete process.env.CODEX_SESSION;
setConfig(config);
const PORT = Number(process.env.PORT || config.port || 4980);

const fetchText = (url) => request(url, { type: "text" });

const readJson = (f, fallback = null) => {
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    return fallback;
  }
};

const buildFile = (id) => join(BUILDS, `${id.replace(/[^\w-]/g, "")}.json`);

const outdatedOf = (b) => {
  const spec = b.specs[b.activeSpec] ?? b.specs[0];
  const tv = spec?.treeVersion;
  const tree = game().tree;
  if (!tv || tv === tree.version) return null;
  return { version: tv.replace("_", "."), current: tree.version.replace("_", "."), missingNodes: (spec.nodes ?? []).filter((n) => !tree.nodes[n]).length };
};

const summary = (b) => ({
  id: b.id,
  title: b.title,
  className: b.className,
  ascendancy: b.ascendancy,
  mainSkill: b.mainSkill,
  level: b.level,
  tags: b.tags,
  source: b.source,
  addedAt: b.addedAt,
  dps: Math.round(b.stats.CombinedDPS || b.stats.FullDPS || b.stats.TotalDPS || 0),
  ehp: Math.round(b.stats.TotalEHP || 0),
  stages: Math.max(b.specs.length, b.itemSets.length),
  outdated: outdatedOf(b),
});

const listBuilds = () => (mkdirSync(BUILDS, { recursive: true }), readdirSync(BUILDS)).filter((f) => f.endsWith(".json")).map((f) => readJson(join(BUILDS, f))).filter(Boolean);

const guideLinks = (b) => {
  const q = encodeURIComponent(`poe2 ${b.ascendancy || b.className} ${b.mainSkill} build guide`);
  return [
    { label: "Maxroll", url: `https://www.google.com/search?q=site%3Amaxroll.gg%2Fpoe2+${encodeURIComponent(`${b.ascendancy || b.className} ${b.mainSkill}`)}` },
    { label: "Mobalytics", url: `https://www.google.com/search?q=site%3Amobalytics.gg%2Fpoe-2+${encodeURIComponent(`${b.ascendancy || b.className} ${b.mainSkill}`)}` },
    { label: "YouTube", url: `https://www.youtube.com/results?search_query=${q}` },
  ];
};

const meFromPobFile = (rel) => {
  const { xml, mtime } = readPobBuild(config, rel);
  return { ...parseBuildXml(xml), xml, code: "", source: { site: "Path of Building", file: rel, mtime }, updatedAt: new Date().toISOString() };
};

const meFromAccount = async (account, character) => {
  if (!account || !character) throw Object.assign(new Error("Faltou a conta ou o personagem."), { status: 400 });
  const { xml, info } = await fetchCharacter(account, character);
  const parsed = parseBuildXml(xml);
  if (!parsed.specs[0]?.nodes.length && !Object.keys(parsed.items).length) throw Object.assign(new Error(`O site respondeu, mas sem itens nem árvore pra ${character}. Me mande o print disso.`), { status: 502 });
  return { ...parsed, xml, code: "", source: { site: "pathofexile.com", account, character, league: info.league ?? "", fetchedAt: new Date().toISOString() }, updatedAt: new Date().toISOString() };
};

// personagem pelo link do poe.ninja: dá pra reler quando quiser (o ninja atualiza o perfil sozinho)
async function meFromNinja(link) {
  const n = await ninjaCharacter(link);
  const parsed = await loadBuild(n.code, fetchText);
  return { ...parsed, source: { site: "poe.ninja", link: n.link.url, ninja: n.link, character: n.link.name, league: n.league, fetchedAt: new Date().toISOString(), ninjaUpdatedAt: n.updatedAt }, updatedAt: new Date().toISOString() };
}

// personagem importado antes da 1.0.4 não guardou o nome das runas: relê do código que já está salvo
const withRuneNames = (me) => {
  if (!me?.code || me.runeNames) return me;
  try {
    const again = parseBuildXml(decodeCode(me.code));
    for (const [id, it] of Object.entries(me.items ?? {})) if (again.items[id]?.name === it.name && again.items[id].runeNames) it.runeNames = again.items[id].runeNames;
  } catch {}
  me.runeNames = 1;
  writeFileSync(ME_FILE, JSON.stringify(me));
  return me;
};
const freshMe = () => {
  const me = withRuneNames(readJson(ME_FILE));
  if (!me?.source?.file) return me;
  const mt = pobFileMtime(config, me.source.file);
  if (!mt || mt <= (me.source.mtime ?? 0)) return me;
  try {
    const next = { ...meFromPobFile(me.source.file), refreshedAt: new Date().toISOString() };
    writeFileSync(ME_FILE, JSON.stringify(next));
    return next;
  } catch {
    return me;
  }
};

const knownHashes = () => new Set(listBuilds().flatMap((b) => b.fileHashes ?? []));

const discoverLinks = (asc, skill) => {
  const q = encodeURIComponent([asc, skill].filter(Boolean).join(" "));
  return [
    { label: "poe.ninja · builds", url: `https://poe.ninja/poe2/builds${asc ? `?class=${encodeURIComponent(asc)}` : ""}`, how: "Abra um personagem → exportar pro Build Planner (.build)." },
    { label: "Maxroll · guias", url: "https://maxroll.gg/poe2/build-guides", how: "No guia: botão de exportar pro jogo (.build) ou link do PoB." },
    { label: "Mobalytics · builds", url: "https://mobalytics.gg/poe-2/builds", how: "Cole o link do guia aqui, ou exporte o .build." },
    { label: "YouTube", url: `https://www.youtube.com/results?search_query=${encodeURIComponent("poe2 build guide ")}${q}`, how: "Procure o link do PoB/.build na descrição do vídeo." },
  ];
};

const meSummary = (me) => ({ refreshedAt: me.refreshedAt, level: me.level, className: me.className, ascendancy: me.ascendancy, mainSkill: me.mainSkill, source: me.source, updatedAt: me.updatedAt, nodes: me.specs[me.activeSpec]?.nodes ?? [], skills: (me.skillSets[me.activeSkillSet]?.groups ?? []).map((g) => g.gems.map((x) => ({ name: x.name, level: x.level, quality: x.quality, support: x.support, enabled: x.enabled }))) });

// ---------- extras do guia (Mobalytics): níveis de gema, sets, ícones, joias, árvores por ato ----------
const normTitle = (t) => String(t ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const guideLinkOf = (b) => b.source?.link || b.guideUrl || "";
const extraVariant = (b) => {
  const vs = b.guideExtra?.variants;
  if (!vs?.length) return null;
  const want = normTitle(b.planner?.[0]?.data?.name ?? b.plannerTitle ?? b.title);
  const byTitle = vs.find((v) => normTitle(v.title) === want) ?? vs.find((v) => want && (want.includes(normTitle(v.title)) || normTitle(v.title).includes(want)));
  if (byTitle) return byTitle;
  const fin = new Set(b.specs?.[b.activeSpec]?.nodes ?? []);
  return [...vs].sort((x, y) => y.tree.filter((n) => fin.has(n)).length - x.tree.filter((n) => fin.has(n)).length)[0];
};
const extraIcons = (b) => {
  const out = {};
  const main = extraVariant(b);
  for (const v of [main, ...(b.guideExtra?.variants ?? [])].filter(Boolean)) for (const it of Object.values(v.items)) if (it.icon) out[it.name] ??= it.icon;
  return out;
};
const extraPending = new Map();
async function ensureExtras(b) {
  const link = guideLinkOf(b);
  if (!/^https?:\/\/(www\.)?mobalytics\.gg\/poe-2\/(?:profile\/[^/]+\/)?builds\//.test(link)) return b;
  const ex = b.guideExtra;
  if (ex?.v === 5 && !ex.error) {
    const main = guideMainSkill(b);
    if (main && main !== b.mainSkill) {
      b.mainSkill = main;
      const cur = readJson(buildFile(b.id));
      if (cur) writeFileSync(buildFile(b.id), JSON.stringify({ ...cur, mainSkill: main }));
    }
    return b;
  }
  if (ex?.error && Date.now() - Date.parse(ex.fetchedAt ?? 0) < 60 * 60 * 1000) return b;
  if (!extraPending.has(b.id)) {
    extraPending.set(b.id, mobalyticsExtras(link).catch((e) => ({ v: 1, link, fetchedAt: new Date().toISOString(), error: String(e.message ?? e).slice(0, 200), variants: [] })).finally(() => setTimeout(() => extraPending.delete(b.id), 1000)));
  }
  const got = await Promise.race([extraPending.get(b.id), new Promise((r) => setTimeout(() => r(null), 12000))]);
  if (!got) return b;
  // sem internet agora: melhor o que já estava salvo do que nada
  if (got.error && ex?.variants?.length) return b;
  const cur = readJson(buildFile(b.id)) ?? b;
  cur.guideExtra = got;
  const main = guideMainSkill(cur);
  if (main && main !== cur.mainSkill) {
    cur.mainSkill = main;
    b.mainSkill = main;
  }
  writeFileSync(buildFile(b.id), JSON.stringify(cur));
  b.guideExtra = got;
  return addThird(b);
}
// Skill principal com o guia em mãos: entre as de dano com mais suportes, a de maior nível no guia.
function guideMainSkill(b) {
  const v = extraVariant(b);
  if (!v) return null;
  const lv = new Map(v.gems.map((g) => [g.name.toLowerCase(), g.level ?? 0]));
  const groups = (b.skillSets?.at(-1)?.groups ?? []).filter((g) => g.gems[0] && !g.gems[0].support && !(g.gems[0].tags ?? []).some((t) => t === "persistent" || t === "buff") && ["Attack", "Spell", "Minion", "Totem", "Trap", "Warcry", "Channelling", "Shapeshift", "Mark"].includes(g.gems[0].type));
  if (!groups.length) return null;
  const sups = (g) => g.gems.filter((x) => x.support).length;
  const best = Math.max(...groups.map(sups));
  const top = groups.filter((g) => sups(g) === best).sort((a, c) => (lv.get(c.gems[0].name.toLowerCase()) ?? 0) - (lv.get(a.gems[0].name.toLowerCase()) ?? 0));
  return top[0].gems[0].name;
}

// nível e set de arma de cada gema vindos do guia (o .build não traz)
const withGuideGems = (b) => {
  const v = extraVariant(b);
  if (!v) return b.skillSets;
  const by = new Map(v.gems.map((g) => [g.name.toLowerCase(), g]));
  return (b.skillSets ?? []).map((ss) => ({ ...ss, groups: ss.groups.map((g) => ({ ...g, gems: g.gems.map((x) => {
    const e = !x.support && by.get(String(x.name).toLowerCase());
    return e ? { ...x, guideLevel: e.level, guideSet: e.set } : x;
  }) })) }));
};

// Runas do guia: o .build não diz o que vai nos encaixes; o Mobalytics diz (por slug) e o PoB2 dá o efeito.
const MOBA_SLOT = { mainHand: "Weapon 1", offHand: "Weapon 2", mainHand2: "Weapon 1 Swap", offHand2: "Weapon 2 Swap", mainHand3: "Weapon 1 Set 3", offHand3: "Weapon 2 Set 3", helmet: "Helmet", body: "Body Armour", gloves: "Gloves", boots: "Boots" };
const noVariant = (n) => String(n ?? "").replace(/\s*\([^)]*\)\s*$/, "").toLowerCase();
function guideRunesFor(b, it) {
  if (!it || (it.runes?.length && !it.guideRunes)) return null;
  const v = extraVariant(b);
  if (!v) return null;
  const hit = Object.entries(v.items).find(([k, x]) => MOBA_SLOT[k] && x.runes?.length && noVariant(x.name) === noVariant(it.name));
  if (!hit) return null;
  return hit[1].runes.map((slug) => runeInfo(slug, hit[0], it.itemType ?? ""));
}
const withRunes = (b, it) => {
  const gr = guideRunesFor(b, it);
  if (!gr) return it;
  return { ...it, guideRunes: gr, runes: gr.flatMap((r) => [...r.mods.map((m) => m), ...r.bonded.map((m) => `Bonded: ${m}`)]), sockets: Math.max(it.sockets ?? 0, gr.length) };
};

// Runas do seu item: reconhecidas pelo texto dos efeitos (o nome da runa não vem no item).
const withMyRunes = (it, slot) => {
  const found = it && !it.guideRunes ? identifyRunes(it, slot) : null;
  return found ? { ...it, socketed: found } : it;
};

const gearWithArt = (b) => {
  const icons = b?.guideExtra ? extraIcons(b) : {};
  return Object.fromEntries(Object.entries(gearOf(b)).map(([slot, it0]) => [slot, withMyRunes(withRunes(b, it0), slot)]).map(([slot, it]) => [slot, { ...it, art: itemArt(it, icons[it.name] ?? icons[String(it.name ?? "").replace(/\s*\([^)]*\)\s*$/, "")] ?? null) }]));
};

const seasonView = () => {
  const season = readJson(SEASON_FILE, {}) ?? {};
  const b = season.buildId ? loadSaved(season.buildId) : null;
  const me = freshMe();
  const out = { stage: season.stage ?? null, stages: b ? stageList(b) : [], buildId: b ? b.id : null, build: null, me: me ? { ...meSummary(me), stats: me.stats, gear: gearWithArt(me), ...kitOf(me) } : null, plan: null };
  if (b) out.build = { ...summary(b), mainSkillTags: b.mainSkillTags, mainSkillType: b.mainSkillType, stats: b.stats, gear: gearWithArt(b), ...kitOf(b), nodes: b.specs[b.activeSpec]?.nodes ?? [] };
  if (b && me) {
    const cmp = compareWithMe(b, me);
    // mesmas imagens e runas do boneco (as runas do guia não vêm no item cru da build)
    const mineGear = out.me.gear, buildGear = out.build.gear;
    out.plan = { needs: needsOf(b, me).list, compare: { ...cmp, slots: cmp.slots.map((s) => ({ ...s, mine: s.mine ? mineGear[s.mineSlot ?? s.slot] ?? s.mine : null, target: buildGear[s.slot] ?? s.target })) } };
  }
  return out;
};

const fullBuild = (b) => {
  const gemCards = buildGemCards(b);
  const exportStages = plannerStages(b).map((s) => s.title);
  const od = outdatedOf(b);
  if (od) od.missingGems = [...new Set(Object.values(gemCards).filter((c) => !c.found).map((c) => c.name))];
  return { ...fullBuildBase(b, gemCards), outdated: od, exportStages, planner: undefined };
};

const fullBuildBase = (b, gemCards) => ({ ...b, items: withArt(b.guideExtra ? Object.fromEntries(Object.entries(b.items ?? {}).map(([id, it]) => [id, withRunes(b, it)])) : b.items, b.guideExtra ? extraIcons(b) : {}), skillSets: withGuideGems(b), guideVariant: extraVariant(b)?.id ?? null, kits: b.itemSets.map((_, i) => ({ ...kitOf(b, i, i), squire: squireOf(b, i) })), gemCards, stagesView: stagesFromBuild(b), levelPlan: levelPlan(b), buyOrder: buyOrder(b).map((x) => ({ slot: x.slot, score: x.score, reasons: x.reasons, name: x.item.name, base: x.item.base, rarity: x.item.rarity, levelReq: x.item.levelReq })), guides: guideLinks(b) });

const send = (res, status, data, type = "application/json; charset=utf-8") => {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
};

const body = (req) => new Promise((resolve, reject) => {
  let s = "";
  req.on("data", (c) => {
    s += c;
    if (s.length > 5e6) reject(new Error("corpo grande demais"));
  });
  req.on("end", () => {
    try {
      resolve(s ? JSON.parse(s) : {});
    } catch (e) {
      reject(e);
    }
  });
});

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf", ".ico": "image/x-icon", ".mp4": "video/mp4", ".webm": "video/webm" };

const serveStatic = (res, base, rel) => {
  const file = normalize(join(base, rel));
  if (!file.startsWith(base.endsWith(sep) ? base : base + sep) || !existsSync(file) || statSync(file).isDirectory()) return false;
  res.writeHead(200, { "content-type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-cache" });
  res.end(readFileSync(file));
  return true;
};

const wallpapers = () => {
  const dir = WALLPAPERS;
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /\.(jpe?g|png|webp|mp4|webm)$/i.test(f)).map((f) => `/wallpapers/${encodeURIComponent(f)}`);
};

const currencyIcons = () => {
  const dir = join(PUBLIC, "art", "currency");
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4)) : [];
};

const rawBody = (req, max = 60e6) => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  req.on("data", (c) => {
    size += c.length;
    if (size > max) {
      reject(Object.assign(new Error("Arquivo grande demais (máx. 60 MB)."), { status: 413 }));
      req.destroy();
    } else chunks.push(c);
  });
  req.on("end", () => resolve(Buffer.concat(chunks)));
  req.on("error", reject);
});

const wallpaperName = (name) => {
  const base = String(name ?? "").split(/[\\/]/).pop().replace(/[^\w.\- ()]/g, "_").slice(0, 80);
  if (!/\.(jpe?g|png|webp|mp4|webm)$/i.test(base)) throw Object.assign(new Error("Use imagem .jpg/.png/.webp ou vídeo .mp4/.webm."), { status: 400 });
  return base;
};

const findItem = (b, itemId) => b.items[String(itemId)] ?? null;

// Builds de .build salvos antes da correção de passivas soltas: relê do planner uma vez.
// builds do PoB salvas antes de ler os sets de arma: relê só a árvore do código guardado
const addWeaponSets = (b) => {
  if (!b?.code || !b.specs?.length || b.specs.every((s) => s.ws?.[3])) return b;
  try {
    const raw = parseBuildXml(decodeCode(b.code));
    const fresh = raw.specs;
    b.itemSets = b.itemSets.map((s, i) => (raw.itemSets[i]?.bodyRunes ? { ...s, bodyRunes: raw.itemSets[i].bodyRunes } : s));
    b.specs = b.specs.map((s, i) => ({ ...s, ws: fresh[i]?.ws ?? { 1: [], 2: [], 3: [] } }));
    writeFileSync(buildFile(b.id), JSON.stringify(b));
  } catch {}
  return b;
};

// O .build do Mobalytics deixa de fora o conjunto III, as runas no corpo e as moedas: completa com o que o site mostra.
const variantOfStage = (b, i) => {
  if (i === b.activeItemSet) return extraVariant(b);
  const name = normTitle(b.planner?.[i]?.data?.name ?? b.itemSets[i]?.title);
  return name && b.planner?.length > 1 ? (b.guideExtra?.variants ?? []).find((v) => normTitle(v.title) && name.startsWith(normTitle(v.title))) ?? null : null;
};
const addThird = (b) => {
  if (b?.format !== "build" || !b.guideExtra?.variants?.length) return b;
  b.itemSets.forEach((set, i) => {
    const v = variantOfStage(b, i);
    if (!v) return;
    for (const [k, slot] of [["mainHand3", "Weapon 1 Set 3"], ["offHand3", "Weapon 2 Set 3"]]) {
      if (!v.items[k] || set.slots[slot]) continue;
      const it = siteItem(v.items[k], slot);
      if (it) { const id = `s3-${i}-${k}`; b.items[id] = it; set.slots[slot] = id; }
    }
    (v.coins ?? []).slice(0, 2).forEach((c, n) => {
      const slot = `Prospero's Coin ${n + 1}`, id = `coin-${i}-${n}`;
      if (!set.slots[slot]) { b.items[id] = coinItem(c); set.slots[slot] = id; }
    });
    if (v.chakras && !set.bodyRunes) set.bodyRunes = v.chakras.map((slug, n) => slug && { slot: BODY_RUNES[n], name: runeInfo(slug, "Helmet", "").name }).filter(Boolean);
    const spec = b.specs[Math.min(i, b.specs.length - 1)];
    if (spec && v.ws?.[3]?.length && !spec.ws?.[3]?.length) spec.ws = { 1: [], 2: [], ...(spec.ws ?? {}), 3: v.ws[3] };
  });
  return b;
};
// o que muda no boneco: 3 conjuntos, 3º anel, runas no corpo, Escudeiro
const kitOf = (b, setIdx = b.activeItemSet, specIdx = b.activeSpec) => {
  const set = b.itemSets?.[setIdx] ?? {};
  const bodyRunes = (set.bodyRunes ?? []).map((r) => ({ slot: r.slot, ...runeByName(r.name, r.slot.split(" Rune")[0]) }));
  return { rules: rulesOf(b, Math.min(specIdx, (b.specs?.length ?? 1) - 1)), bodyRunes };
};
const squireOf = (b, i) => {
  const v = b.guideExtra ? variantOfStage(b, i) : null;
  if (!v?.squire) return null;
  return Object.fromEntries(Object.entries(v.squire).map(([slot, x]) => { const it = siteItem(x, slot); return [slot, it && { ...it, art: itemArt(it, x.icon ?? null) }]; }).filter(([, it]) => it));
};

const loadSaved = (id) => addThird(addWeaponSets(loadSavedRaw(id)));
const loadSavedRaw = (id) => {
  const b = readJson(buildFile(id));
  if (!b || b.format !== "build" || !b.planner?.length || b.parseVersion === PARSE_VERSION) return b;
  try {
    const r = parseBuildFiles(b.planner.map((p) => ({ name: `${p.file || p.data?.name || "etapa"}.build`, text: JSON.stringify(p.data) })));
    const keep = (k, n) => Math.min(Math.max(0, b[k] ?? r[k]), n - 1);
    const up = { ...b, ...r, id: b.id, title: b.title, addedAt: b.addedAt, guideUrl: b.guideUrl, source: b.source ?? r.source, tags: b.tags, activeSpec: keep("activeSpec", r.specs.length), activeItemSet: keep("activeItemSet", r.itemSets.length), activeSkillSet: keep("activeSkillSet", r.skillSets.length) };
    up.tags = inferTags(up);
    writeFileSync(buildFile(id), JSON.stringify(up));
    return up;
  } catch {
    return b;
  }
};

const routes = [
  ["GET", /^\/api\/meta$/, async () => {
    const g = game();
    const out = { classes: g.tree.classes, art: g.art, treeVersion: g.tree.version, leagues: [], currentLeague: null, usage: null, errors: {}, wallpapers: wallpapers(), currencyIcons: currencyIcons(), hasSession: !!config.poesessid, app: !!vault };
    await Promise.all([
      leagues().then((l) => {
        out.leagues = l;
        out.currentLeague = pickCurrentLeague(l);
      }).catch((e) => (out.errors.leagues = e.message)),
      usage().then((u) => (out.usage = u)).catch((e) => (out.errors.usage = e.message)),
    ]);
    if (!out.leagues.length && out.usage?.length) {
      out.leagues = out.usage.map((u) => ({ id: u.league, text: u.league }));
      out.currentLeague = pickCurrentLeague(out.leagues);
    }
    return out;
  }],
  ["GET", /^\/api\/currency$/, async (req, m, url) => currency(url.searchParams.get("league") || "Standard")],
  ["GET", /^\/api\/builds$/, async () => listBuilds().map(summary).sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""))],
  ["POST", /^\/api\/builds$/, async (req) => {
    const { input, title, files: sent, localFiles } = await body(req);
    let b;
    let key;
    const picked = Array.isArray(localFiles) && localFiles.length ? localFiles.map(readLocalBuildFile) : sent;
    const files = Array.isArray(picked) ? picked.flatMap((f) => (f?.zip ? buildEntriesOfZip(Buffer.from(String(f.zip), "base64")) : [f])) : picked;
    const url = String(input ?? "").trim();
    if (Array.isArray(files) && files.length) {
      b = parseBuildFiles(files);
      key = files.filter((f) => !isPlaceholderText(f.text)).map((f) => String(f.text ?? "").replace(/^\uFEFF/, "")).join("\n");
    } else if (/^https?:\/\//i.test(url) && !identifyLink(url)?.raw) {
      const r = await importFromPage(url, USER_DATA);
      if (r.files) {
        b = { ...parseBuildFiles(r.files), source: { site: new URL(url).hostname.replace(/^www\./, ""), link: url } };
        key = r.files.map((f) => f.text).join("\n");
      } else {
        b = await loadBuild(r.code ?? r.link, fetchText);
        b.source = { site: new URL(url).hostname.replace(/^www\./, ""), link: url };
        key = b.code || url;
      }
    } else {
      if (!input?.trim()) throw Object.assign(new Error("Cole um link ou código do PoB, ou escolha arquivos .build."), { status: 400 });
      if (looksLikeBuildFile(input)) {
        b = parseBuildFiles([{ name: "colado", text: input }]);
        key = input;
      } else {
        b = await loadBuild(input, fetchText);
        key = b.code || input;
      }
    }
    const id = createHash("sha1").update(key).digest("hex").slice(0, 10);
    const existing = readJson(buildFile(id));
    const build = { id, title: title?.trim() || existing?.title || b.plannerTitle || `${b.ascendancy || b.className} — ${b.mainSkill || "build"}`, addedAt: existing?.addedAt ?? new Date().toISOString(), guideUrl: existing?.guideUrl ?? "", ...b };
    build.tags = inferTags(build);
    mkdirSync(BUILDS, { recursive: true });
    writeFileSync(buildFile(id), JSON.stringify(build));
    return summary(build);
  }],
  ["GET", /^\/api\/builds\/([\w-]+)$/, async (req, m) => {
    const b = loadSaved(m[1]);
    if (!b) throw Object.assign(new Error("Build não encontrada"), { status: 404 });
    await ensureExtras(b);
    b.tags = inferTags(b);
    return fullBuild(b);
  }],
  ["PATCH", /^\/api\/builds\/([\w-]+)$/, async (req, m) => {
    const b = loadSaved(m[1]);
    if (!b) throw Object.assign(new Error("Build não encontrada"), { status: 404 });
    const p = await body(req);
    if (typeof p.title === "string" && p.title.trim()) b.title = p.title.trim();
    if (typeof p.guideUrl === "string") b.guideUrl = p.guideUrl.trim();
    if (typeof p.myNotes === "string") b.myNotes = p.myNotes;
    writeFileSync(buildFile(m[1]), JSON.stringify(b));
    return summary(b);
  }],
  ["DELETE", /^\/api\/builds\/([\w-]+)$/, async (req, m) => {
    if (existsSync(buildFile(m[1]))) unlinkSync(buildFile(m[1]));
    if ((readJson(SEASON_FILE, {}) ?? {}).buildId === m[1]) writeFileSync(SEASON_FILE, JSON.stringify({ buildId: null }));
    return { ok: true };
  }],
  // favorito clicado no navegador com o aplicativo aberto: manda pra janela dele
  ["POST", /^\/api\/app\/open$/, async (req) => {
    const { hash } = await body(req);
    if (!vault || !/^#(me|add)=/.test(String(hash))) return { ok: false };
    vault.postMessage({ type: "open", hash: String(hash) });
    return { ok: true };
  }],
  ["GET", /^\/api\/me$/, async () => {
    const me = freshMe();
    return me ? meSummary(me) : null;
  }],
  ["POST", /^\/api\/me$/, async (req) => {
    let { input, pobFile, from } = await body(req);
    // favorito novo com a aba do Codex ainda na versão antiga: o "&from=" vem grudado no código
    if (typeof input === "string" && input.includes("&from=")) {
      const [code, f] = input.split("&from=");
      input = code;
      from ||= decodeURIComponent(f);
    }
    if (!pobFile && !input?.trim()) throw Object.assign(new Error("Escolha o personagem salvo no Path of Building ou cole o código."), { status: 400 });
    const nl = !pobFile && ninjaCharLink(input);
    const fromNinja = !pobFile && !nl && ninjaCharLink(from);
    let me;
    if (pobFile) me = meFromPobFile(pobFile);
    else if (nl) {
      me = await meFromNinja(nl).catch((e) => {
        if (!/403|cloudflare/i.test(e.message)) throw e;
        // o ninja bloqueia o servidor: guarda o link no personagem atual; os dados novos vêm pelo favorito
        const cur = readJson(ME_FILE);
        if (!cur) throw Object.assign(new Error("O poe.ninja não deixa o Codex ler sozinho. Abra a página do seu personagem no poe.ninja e clique no favorito “É o meu personagem” (Ajustes → Mandar pro Codex)."), { status: 409 });
        return { ...cur, source: { site: "poe.ninja", link: nl.url, ninja: nl, character: nl.name, fetchedAt: cur.source?.fetchedAt ?? cur.updatedAt, linkOnly: true } };
      });
    } else {
      me = { ...(await loadBuild(input, fetchText)), updatedAt: new Date().toISOString() };
      // veio pelo favorito na página do poe.ninja: guarda de onde, pra dar pra atualizar
      if (fromNinja) me.source = { site: "poe.ninja", link: fromNinja.url, ninja: fromNinja, character: fromNinja.name, fetchedAt: new Date().toISOString() };
    }
    writeFileSync(ME_FILE, JSON.stringify(me));
    return meSummary(me);
  }],
  ["GET", /^\/api\/me\/account$/, async () => {
    if (!config.poesessid) return { hasSession: false, account: config.account ?? "" };
    let account = config.account ?? "";
    if (!account) account = (await myAccountName().catch(() => null)) ?? "";
    return { hasSession: true, account };
  }],
  ["POST", /^\/api\/me\/account\/characters$/, async (req) => {
    const p = await body(req);
    if (!config.poesessid) throw Object.assign(new Error("Cole seu POESESSID em Ajustes → Trade e dados primeiro."), { status: 401 });
    const account = String(p.account ?? "").trim();
    if (!account) throw Object.assign(new Error("Digite o nome da sua conta (com o #1234 do fim)."), { status: 400 });
    const list = await listCharacters(account);
    if (account !== config.account) {
      config.account = account;
      const file = readConfigFile();
      file.account = account;
      writeFileSync(CONFIG_FILE, JSON.stringify(file, null, 2));
    }
    return { account, characters: list };
  }],
  ["POST", /^\/api\/me\/account\/import$/, async (req) => {
    const p = await body(req);
    if (!config.poesessid) throw Object.assign(new Error("Cole seu POESESSID em Ajustes → Trade e dados primeiro."), { status: 401 });
    const me = await meFromAccount(String(p.account ?? config.account ?? ""), String(p.character ?? ""));
    writeFileSync(ME_FILE, JSON.stringify(me));
    return meSummary(me);
  }],
  ["POST", /^\/api\/me\/refresh$/, async () => {
    const me = readJson(ME_FILE);
    if (me?.source?.ninja) {
      const next = { ...(await meFromNinja(me.source.ninja)), refreshedAt: new Date().toISOString() };
      writeFileSync(ME_FILE, JSON.stringify(next));
      return meSummary(next);
    }
    if (!me?.source?.account) return me ? meSummary(me) : null;
    const next = { ...(await meFromAccount(me.source.account, me.source.character)), refreshedAt: new Date().toISOString() };
    writeFileSync(ME_FILE, JSON.stringify(next));
    return meSummary(next);
  }],
  ["DELETE", /^\/api\/me$/, async () => {
    if (existsSync(ME_FILE)) unlinkSync(ME_FILE);
    return { ok: true };
  }],
  ["GET", /^\/api\/builds\/([\w-]+)\/compare$/, async (req, m) => {
    const b = loadSaved(m[1]);
    const me = freshMe();
    if (!b) throw Object.assign(new Error("Build não encontrada"), { status: 404 });
    if (!me) return null;
    return compareWithMe(b, me);
  }],
  ["POST", /^\/api\/trade\/similar$/, async (req) => {
    const p = await body(req);
    const b = loadSaved(p.buildId ?? "");
    const item = p.item ?? (b ? findItem(b, p.itemId) : null);
    if (!item) throw Object.assign(new Error("Item não encontrado"), { status: 404 });
    return similarSearch(p.league, item, p.opts ?? {});
  }],
  ["GET", /^\/api\/history$/, async () => history(freshMe())],
  ["GET", /^\/api\/versions$/, async () => versions()],
  ["GET", /^\/api\/filter$/, async () => listFilters()],
  ["POST", /^\/api\/filter(\/save)?$/, async (req, m) => {
    const p = await body(req);
    const season = readJson(SEASON_FILE, {}) ?? {};
    const o = { build: season.buildId ? loadSaved(season.buildId) : null, me: freshMe(), eco: await economy(p.league || "Standard").catch(() => null), min: Math.max(0.1, Number(p.min) || 5), bases: p.bases !== false, family: p.family !== false, way: Math.min(16, Math.max(0, Number(p.way) || 0)) };
    if (m[1]) return writeFilter(o, { base: String(p.base ?? "") });
    const r = makeFilter(o);
    return { info: r.info, text: r.text };
  }],
  // item copiado no jogo: preço de moeda, ou quanto a peça muda o personagem
  ["POST", /^\/api\/item\/check$/, async (req) => {
    const p = await body(req);
    const season = readJson(SEASON_FILE, {}) ?? {};
    const eco = await economy(p.league || "Standard").catch(() => null);
    return checkItem(String(p.text ?? "").slice(0, 8000), { me: freshMe(), build: season.buildId ? loadSaved(season.buildId) : null, eco, stage: season.stage ?? null });
  }],
  // por quanto parecidos estão à venda
  ["POST", /^\/api\/item\/price$/, async (req) => {
    const p = await body(req);
    const eco = await economy(p.league || "Standard").catch(() => null);
    return priceCheck({ text: String(p.text ?? "").slice(0, 8000), league: p.league || "Standard", on: Array.isArray(p.on) ? p.on.map(String) : null, range: p.range, ranges: p.ranges, eco });
  }],
  ["POST", /^\/api\/trade\/plan$/, async (req) => {
    const p = await body(req);
    const b = loadSaved(p.buildId ?? "");
    const item = p.item ?? (b ? findItem(b, p.itemId) : null);
    if (!item) throw Object.assign(new Error("Item não encontrado"), { status: 404 });
    return buildPlan(item);
  }],
  ["POST", /^\/api\/trade\/budget$/, async (req) => {
    const p = await body(req);
    const b = loadSaved(p.buildId ?? "");
    const item = p.item ?? (b ? findItem(b, p.itemId) : null);
    if (!item) throw Object.assign(new Error("Item não encontrado"), { status: 404 });
    const plan = await buildPlan(item);
    // só aceita da tela o que é escolha do usuário (modo, mínimo, importância); ids e alvos vêm do servidor
    const edits = new Map((p.rows ?? []).map((r) => [r.key, r]));
    for (const r of plan.rows) {
      const e = edits.get(r.key);
      if (!e) continue;
      if (["need", "score", "off"].includes(e.mode)) r.mode = e.mode;
      if (e.min !== undefined && e.min !== null && e.min !== "" && Number.isFinite(Number(e.min))) r.min = Number(e.min);
      if (Number.isFinite(Number(e.imp))) r.imp = Math.max(0, Math.min(3, Number(e.imp)));
    }
    // a tela já tem a cotação; só busca no poe.ninja se não veio (e sem travar a busca por isso)
    const rates = p.rates?.divine ? p.rates : await Promise.race([currency(p.league || "Standard").catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]);
    const o = p.opts ?? {};
    const meNow = freshMe();
    const myItem = meNow && p.slot ? ((g) => g[alignSets(gearOf(b ?? meNow), g)[p.slot] ?? p.slot])(gearOf(meNow)) : null;
    const mineL = asListing(myItem);
    const mine = mineL ? { name: myItem.name, base: myItem.base, ...scoreListing(mineL, plan.rows) } : null;
    const res = await runPlan(p.league, plan, { status: o.status || "online", baseMode: o.baseMode === "exact" ? "exact" : "category", maxLevel: Number(o.maxLevel) || undefined, maxPriceEx: Number(o.maxPriceEx) || undefined, minScorePct: Number(o.minScorePct) || 0, corrupted: o.corrupted === "no" ? "no" : "any", sort: o.sort, count: o.count }, rates);
    for (const l of res.listings ?? []) delete l.pob;
    return { plan, mine, ...res };
  }],
  ["POST", /^\/api\/trade\/travel$/, async (req) => {
    const p = await body(req);
    if (!config.poesessid) throw Object.assign(new Error("Pra ir pro hideout o Codex precisa da sua sessão do site: Ajustes → Trade e dados → POESESSID."), { status: 401, needSession: true });
    if (!p.token) throw Object.assign(new Error("Essa oferta não tem viagem pro hideout."), { status: 400 });
    await travel(String(p.token), { league: p.league ?? "", queryId: p.queryId ?? "" });
    return { ok: true };
  }],
  ["PUT", /^\/api\/config\/session$/, async (req) => {
    const p = await body(req);
    const v = String(p.poesessid ?? "").trim();
    if (v && !/^[a-f0-9]{32}$/i.test(v)) throw Object.assign(new Error("Isso não parece um POESESSID (são 32 letras e números)."), { status: 400 });
    config.poesessid = v;
    const file = readConfigFile();
    file.poesessid = vault ? "" : v;
    vault?.postMessage({ type: "session", value: v });
    writeFileSync(CONFIG_FILE, JSON.stringify(file, null, 2));
    setConfig(config);
    // confere se é sessão logada: o site cria POESESSID até pra quem não entrou na conta
    let loggedIn = null;
    if (v) {
      try {
        const r = await fetch("https://www.pathofexile.com/my-account", { headers: { cookie: `POESESSID=${v}`, "user-agent": "poe2-builds-local/0.1 (ferramenta pessoal)", accept: "text/html" }, redirect: "manual", signal: AbortSignal.timeout(12000) });
        loggedIn = r.status === 200 ? true : r.status === 401 || (r.status >= 300 && r.status < 400) ? false : null;
      } catch {}
    }
    return { hasSession: !!v, loggedIn };
  }],
  ["GET", /^\/api\/season$/, async () => seasonView()],
  ["PUT", /^\/api\/season$/, async (req) => {
    const p = await body(req);
    const cur = readJson(SEASON_FILE, {}) ?? {};
    if ("stage" in p && !("buildId" in p)) {
      writeFileSync(SEASON_FILE, JSON.stringify({ ...cur, stage: Number.isInteger(p.stage) ? p.stage : null }));
      return seasonView();
    }
    const { buildId } = p;
    if (buildId && !existsSync(buildFile(buildId))) throw Object.assign(new Error("Build não encontrada"), { status: 404 });
    writeFileSync(SEASON_FILE, JSON.stringify({ buildId: buildId || null, stage: null }));
    return seasonView();
  }],
  ["GET", /^\/api\/doctor$/, async () => {
    const season = readJson(SEASON_FILE, {}) ?? {};
    const b = season.buildId ? loadSaved(season.buildId) : null;
    const me = freshMe();
    if (!b) throw Object.assign(new Error("Escolha a build que você está seguindo."), { status: 400 });
    if (!me) throw Object.assign(new Error("Importe seu personagem primeiro."), { status: 400 });
    return diagnose({ build: b, me, stageOverride: season.stage ?? null });
  }],
  ["GET", /^\/api\/engine$/, async () => engineStatus()],
  ["POST", /^\/api\/engine\/install$/, async () => {
    installEngine().catch(() => {});
    return engineStatus();
  }],
  ["POST", /^\/api\/engine\/test$/, async () => testEngine()],
  ["GET", /^\/api\/local\/pob$/, async () => scanPobBuilds(config)],
  ["GET", /^\/api\/local\/build-files$/, async () => ({ downloads: downloadsDir(), planner: plannerFolder(), groups: scanBuildFiles(knownHashes()) })],
  ["GET", /^\/api\/discover$/, async (req, m, url) => discoverLinks(url.searchParams.get("asc") ?? "", url.searchParams.get("skill") ?? "")],
  ["POST", /^\/api\/season\/hunt$/, async (req) => {
    const p = await body(req);
    const season = readJson(SEASON_FILE, {}) ?? {};
    const b = season.buildId ? loadSaved(season.buildId) : null;
    const me = freshMe();
    if (!b) throw Object.assign(new Error("Escolha a build que você está seguindo."), { status: 400 });
    if (!me) throw Object.assign(new Error("Importe seu personagem primeiro."), { status: 400 });
    const rates = p.rates?.divine ? p.rates : await Promise.race([currency(p.league || "Standard").catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]);
    return huntSlot({ league: p.league, build: b, me, slot: p.slot, budget: Number(p.budget) || 0, status: p.status || "online", rates, weights: p.weights ?? null });
  }],
  ["POST", /^\/api\/season\/hunt\/plan$/, async (req) => {
    const p = await body(req);
    const me = freshMe();
    if (!me) throw Object.assign(new Error("Importe seu personagem primeiro."), { status: 400 });
    return planHunt({ me, slots: p.slots ?? [], budget: Number(p.budget) || 0, weights: p.weights ?? null });
  }],
  // resistência que cada peça que você usa hoje dá (a nova peça substitui essa, não soma)
  ["GET", /^\/api\/tools\/my-res$/, async () => {
    const me = freshMe();
    if (!me) return { slots: {} };
    const g = gearOf(me);
    const MAP = { helmet: "Helmet", body: "Body Armour", gloves: "Gloves", boots: "Boots", belt: "Belt", amulet: "Amulet", ring1: "Ring 1", ring2: "Ring 2", shield: "Weapon 2", focus: "Weapon 2" };
    const slots = {};
    for (const [k, slot] of Object.entries(MAP)) {
      // escudo/foco: só se a segunda mão for mesmo escudo ou foco (adaga na mão secundária não conta)
      const it = (k === "shield" || k === "focus") && !new RegExp(k === "shield" ? "shield|buckler" : "focus", "i").test(`${g[slot]?.itemType ?? ""} ${g[slot]?.base ?? ""}`) ? null : g[slot];
      const sum = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
      if (it) for (const m of [...(it.implicits ?? []), ...(it.explicits ?? []), ...(it.runes ?? [])]) {
        const t = typeof m === "string" ? m : m?.text ?? "";
        if (/^Bonded:/i.test(t)) continue;
        const r = resistBreakdown(t);
        for (const e of Object.keys(sum)) sum[e] += r[e];
      }
      slots[k] = { name: it?.name ?? "", res: sum };
    }
    return { slots };
  }],
  ["POST", /^\/api\/tools\/resist-slot$/, async (req) => {
    const p = await body(req);
    const rates = p.rates?.divine ? p.rates : await Promise.race([currency(p.league || "Standard").catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]);
    // item da build nesse slot → afixos essenciais (se você segue uma build)
    const season = readJson(SEASON_FILE, {}) ?? {};
    const b = season.buildId ? loadSaved(season.buildId) : null;
    const SLOT_OF = { helmet: ["Helmet"], body: ["Body Armour"], gloves: ["Gloves"], boots: ["Boots"], belt: ["Belt"], amulet: ["Amulet"], ring: ["Ring 1", "Ring 2"], shield: ["Weapon 2"], focus: ["Weapon 2"] };
    const gear = b ? gearOf(b) : {};
    const target = (SLOT_OF[p.slot] ?? []).map((s) => gear[s]).find((it) => it && it.rarity !== "UNIQUE") ?? null;
    // o que você já usa nesse slot: a peça nova não pode ser pior que ela nos afixos da build
    const me = freshMe();
    const myGear = me ? gearOf(me) : {};
    const current = (SLOT_OF[p.slot] ?? []).map((s) => myGear[s]).filter(Boolean);
    // "Igual à peça da build": o tipo de defesa (Força/Destreza/Inteligência) vem da base do item do guia nesse slot
    const buildPiece = (SLOT_OF[p.slot] ?? []).map((s) => gear[s]).find(Boolean) ?? null;
    // peça da build é única sem base conhecida → usa o tipo da peça que você já veste nesse slot
    if (!p.type || p.type === "auto") p.type = defTypeOf(buildPiece?.base) ?? current.map((it) => defTypeOf(it.base)).find(Boolean) ?? "any";
    return kitSlotSearch({ current, charLevel: me?.level ?? 0, league: p.league, slot: p.slot, type: p.type, deficits: p.deficits ?? {}, share: Number(p.share) || 10, maxPriceEx: Number(p.maxPriceEx) || 0, maxLevel: Number(p.maxLevel) || 0, status: p.status || "online", rates, target, useEssentials: p.essentials !== false });
  }],
  ["POST", /^\/api\/builds\/([\w-]+)\/to-game$/, async (req, m) => {
    const b = loadSaved(m[1]);
    if (!b) throw Object.assign(new Error("Build não encontrada"), { status: 404 });
    const p = await body(req);
    return writeToGame(b, p.stage);
  }],
  ["GET", /^\/api\/builds\/([\w-]+)\/build-file$/, async (req, m, url) => {
    const b = loadSaved(m[1]);
    if (!b) throw Object.assign(new Error("Build não encontrada"), { status: 404 });
    const stages = plannerStages(b);
    const st = stages[Number(url.searchParams.get("stage") ?? stages.length - 1)] ?? stages.at(-1);
    return { __download: { name: `${safeFileName(st.title)}.build`, body: JSON.stringify(st.data, null, 2) } };
  }],
  ["GET", /^\/api\/planner-folder$/, async () => ({ folder: plannerFolder() })],
  ["GET", /^\/api\/economy$/, async (req, m, url) => economy(url.searchParams.get("league") || "Standard")],
  ["GET", /^\/api\/scan\/icons$/, async (req, m, url) => {
    const eco = await economy(url.searchParams.get("league") || "Standard");
    return { live: !!eco.live, updated: eco.updated, icons: scanIcons(eco), rates: { exalted: 1, divine: eco.items?.["Divine Orb"]?.ex ?? null, chaos: eco.items?.["Chaos Orb"]?.ex ?? null } };
  }],
  ["GET", /^\/api\/scan\/icon\/([0-9a-f]{20})$/, async (req, m) => ({ __image: await scanIcon(m[1]).catch(() => null) })],
  ["GET", /^\/api\/farm$/, async () => farm.list()],
  ["POST", /^\/api\/farm$/, async (req) => farm.save(await body(req))],
  ["DELETE", /^\/api\/farm\/([\w-]+)$/, async (req, m) => farm.remove(m[1])],
  ["GET", /^\/api\/crafts$/, async () => crafts.list()],
  ["POST", /^\/api\/crafts$/, async (req) => crafts.save(await body(req))],
  ["DELETE", /^\/api\/crafts\/([\w-]+)$/, async (req, m) => crafts.remove(m[1])],
  ["POST", /^\/api\/craft\/market$/, async (req) => {
    const p = await body(req);
    const eco = await economy(p.league || "Standard");
    return marketPrice(p, eco);
  }],
  ["GET", /^\/api\/status$/, async () => ({ rate: rateStatus() })],


  ["PUT", /^\/api\/wallpapers$/, async (req, m, url) => {
    const name = wallpaperName(url.searchParams.get("name"));
    const buf = await rawBody(req);
    if (!buf.length) throw Object.assign(new Error("Arquivo vazio."), { status: 400 });
    const dir = WALLPAPERS;
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), buf);
    return { url: `/wallpapers/${encodeURIComponent(name)}`, wallpapers: wallpapers() };
  }],
  ["DELETE", /^\/api\/wallpapers$/, async (req, m, url) => {
    const f = join(WALLPAPERS, wallpaperName(url.searchParams.get("name")));
    if (existsSync(f)) unlinkSync(f);
    return { wallpapers: wallpapers() };
  }],
];

// Forja (gerador de builds) montada em /forja/: pasta ao lado (config.forjaDir muda o caminho).
const FORJA_DIR = resolve(ROOT, config.forjaDir || "../poe2-forge");
let forja = null;
const loadForja = () => {
  if (!forja) forja = existsSync(join(FORJA_DIR, "server.mjs")) ? import(pathToFileURL(join(FORJA_DIR, "server.mjs")).href).catch((e) => (console.error("Forja não carregou:", e.message), null)) : Promise.resolve(null);
  return forja;
};

const server = createServer(async (req, res) => {
  // Só este computador e só as páginas do próprio Codex: outro site aberto no navegador não consegue mandar comando pra cá.
  const host = String(req.headers.host ?? "");
  const origin = req.headers.origin;
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host) || (origin && origin !== `http://${host}`)) return send(res, 403, { error: "origem não permitida" });
  const url = new URL(req.url, `http://${host}`);
  if (url.pathname === "/forja") {
    res.writeHead(301, { location: "/forja/" + url.search });
    return res.end();
  }
  if (url.pathname.startsWith("/forja/")) {
    const mod = await loadForja();
    if (!mod?.forjaHandler) return send(res, 404, { error: `Forja não encontrada em ${FORJA_DIR}` });
    req.url = req.url.slice("/forja".length);
    return mod.forjaHandler(req, res, { port: PORT });
  }
  try {
    for (const [method, re, fn] of routes) {
      const m = re.exec(url.pathname);
      if (m && req.method === method) {
        const out = await fn(req, m, url);
        if (out?.__download) {
          res.writeHead(200, { "content-type": "application/octet-stream", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(out.__download.name)}`, "cache-control": "no-store" });
          return res.end(out.__download.body);
        }
        if (out && "__image" in out) {
          if (!out.__image) return send(res, 404, { error: "ícone indisponível" });
          res.writeHead(200, { "content-type": out.__image[0] === 0x89 ? "image/png" : "image/webp", "cache-control": "max-age=604800" });
          return res.end(out.__image);
        }
        return send(res, 200, out);
      }
    }
    if (url.pathname.startsWith("/api/")) return send(res, 404, { error: "rota não existe" });
    if (url.pathname === "/craft/icons.json") return serveStatic(res, join(DATA, "craft"), "icons.json") || send(res, 200, {});
    if (url.pathname === "/juice/genesis.json") return serveStatic(res, join(DATA, "juice"), "genesis.json") || send(res, 404, { error: "dados da Genesis Tree ausentes" });
    if (url.pathname === "/juice/game.json") return serveStatic(res, join(DATA, "juice"), "game.json") || send(res, 404, { error: "dados do atlas ausentes" });
    if (url.pathname === "/craft/game.json") return serveStatic(res, join(DATA, "craft"), "game.json") || send(res, 404, { error: "dados de craft ausentes" });
    if (INSTALLED && url.pathname.startsWith("/wallpapers/")) return serveStatic(res, WALLPAPERS, decodeURIComponent(url.pathname.slice("/wallpapers/".length))) || send(res, 404, { error: "não encontrado" });
    if (url.pathname === "/game/tree.json") return serveStatic(res, join(DATA, "game"), "tree.json") || send(res, 404, { error: "rode npm run update-data" });
    const rel = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    if (serveStatic(res, PUBLIC, rel)) return;
    serveStatic(res, PUBLIC, "/index.html") || send(res, 404, "não encontrado", "text/plain");
  } catch (e) {
    const status = e.status >= 400 && e.status < 600 ? e.status : e.status === 0 ? 502 : 500;
    if (!res.headersSent) send(res, status, { error: e.message ?? String(e), ...(e.retryIn ? { retryIn: e.retryIn } : {}) });
  }
});

process.on("uncaughtException", (e) => console.error("erro:", e));
process.on("unhandledRejection", (e) => console.error("erro:", e));

server.on("error", (e) => {
  console.error("erro:", e.message);
  vault?.postMessage({ type: "failed", code: e.code, message: e.message });
  if (e.code === "EADDRINUSE") process.exit(1);
});
server.listen(PORT, "127.0.0.1", () => {
  console.log(`PoE2 Builds em http://localhost:${PORT}`);
  vault?.postMessage({ type: "ready", port: PORT });
});
