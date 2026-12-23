import { createServer } from "node:http";
import { readFile, readdir, stat, mkdir, writeFile, unlink } from "node:fs/promises";
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { join, resolve, extname, normalize, sep, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { prepareGame, artCrop, forgeOptions, skillCandidates, generateBuild, gemInfo, gemColor, refreshBuild, ENGINE_REV } from "./lib/engine.mjs";
import { createCodex } from "./lib/codex.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const config = JSON.parse((await readFile(join(root, "config.json"), "utf8")).replace(/^\uFEFF/, ""));
const port = Number(process.env.PORT || config.port || 4990);
const publicDir = join(root, "public");
// dados que o app grava (builds e imagens baixadas): no programa instalado ficam na pasta do usuário
const userData = process.env.FORJA_DATA || join(root, "data");
const buildsDir = process.env.FORJA_DATA ? join(userData, "builds") : resolve(root, config.buildsDir || "data/builds");
const codexDir = config.codexDir ? resolve(root, config.codexDir) : null;
let mounted = false;
const codex = createCodex(codexDir, { shared: () => mounted });
function codexBase() {
  if (mounted && mountedPort) return `http://127.0.0.1:${mountedPort}`;
  try {
    const c = JSON.parse(readFileSync(join(codexDir, "data", "config.json"), "utf8").replace(/^\uFEFF/, ""));
    return `http://127.0.0.1:${c.port || 4980}`;
  } catch {
    return "http://127.0.0.1:4980";
  }
}
let mountedPort = null;

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": types[".json"], "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

async function readJson(file) {
  return JSON.parse((await readFile(file, "utf8")).replace(/^﻿/, ""));
}

async function listBuilds() {
  if (!existsSync(buildsDir)) return [];
  const files = (await readdir(buildsDir)).filter((f) => f.endsWith(".json")).sort();
  const out = [];
  for (const f of files) {
    try {
      const b = await readJson(join(buildsDir, f));
      out.push({ id: b.id || f.replace(/\.json$/, ""), title: b.title, subtitle: b.subtitle, class: b.class, palette: b.palette, source: b.source || "exemplo" });
    } catch (err) {
      console.warn(`build inválida ${f}: ${err.message}`);
    }
  }
  return out;
}

function gameFile(name) {
  const candidates = [codexDir && join(codexDir, "data", "game", name), join(root, "data", "game", name)].filter(Boolean);
  return candidates.find((c) => existsSync(c)) || null;
}

function artFile(sub, name) {
  const candidates = [codexDir && join(codexDir, "public", "art", sub, name), join(root, "data", "art", sub, name)].filter(Boolean);
  return candidates.find((c) => existsSync(c)) || null;
}

function treeFile() {
  return gameFile("tree.json");
}

let gameIndex = null;
let gameRaw = null;
let forgeGame = null;

async function loadRaw() {
  if (gameRaw) return gameRaw;
  const load = async (name) => {
    const file = gameFile(name);
    return file ? readJson(file) : null;
  };
  const [gemData, gemsMeta, tree, itemArt, bases, tradeStats, uniques, art] = await Promise.all(["gem-data.json", "gems.json", "tree.json", "item-art.json", "bases.json", "trade-stats.json", "uniques.json", "art.json"].map(load));
  const craftFile = codexDir && join(codexDir, "data", "craft", "game.json");
  const craft = craftFile && existsSync(craftFile) ? await readJson(craftFile) : null;
  const cutDir = [codexDir && join(codexDir, "public", "art", "cut"), join(root, "data", "art", "cut")].find((d) => d && existsSync(d));
  // só vale o retrato que tem o tamanho grande e o pequeno
  const files = new Set(cutDir ? await readdir(cutDir) : []);
  const cuts = [...files].filter((f) => files.has(f.replace(/\.webp$/, "-s.webp"))).map((f) => f.replace(/\.webp$/, ""));
  gameRaw = { gemData, gemsMeta, tree, itemArt, bases, tradeStats, uniques, art, craft, cuts };
  return gameRaw;
}

async function loadForge() {
  if (!forgeGame) forgeGame = prepareGame(await loadRaw());
  return forgeGame;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 64 * 1024) throw new Error("corpo grande demais");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function loadGameIndex() {
  if (gameIndex) return gameIndex;
  const { gemData, gemsMeta, tree, itemArt } = await loadRaw();
  const gems = new Map();
  for (const [name, g] of Object.entries(gemData?.gems || {})) gems.set(name.toLowerCase(), { name, c: gemColor(g, gemsMeta?.[name]?.tags || g.tg || []), k: g.k || null, i: g.i || null });
  const passives = new Map();
  for (const n of Object.values(tree?.nodes || {})) {
    if (!n.n || n.i === undefined || passives.has(n.n)) continue;
    const ic = tree.icons?.[n.i];
    if (ic) passives.set(n.n, { k: n.asc ? "asc" : n.k, ic });
  }
  const sheet = tree?.sheets?.skills ? { url: "art/tree/skills.webp", w: tree.sheets.skills.w, h: tree.sheets.skills.h } : null;
  gameIndex = { gems, passives, sheet, bases: itemArt?.bases || {} };
  return gameIndex;
}

function findGem(index, name) {
  const s = String(name || "").trim().toLowerCase();
  return index.gems.get(s) || index.gems.get(s.replace(/ support$/, "")) || index.gems.get(s.replace(/ (i|ii|iii|iv)$/, "")) || null;
}

async function buildArt(b) {
  const index = await loadGameIndex();
  const gemNames = new Set();
  const addGem = (x) => x && gemNames.add(typeof x === "string" ? x : x.name);
  for (const key of ["clear", "boss"]) {
    addGem(b.skills?.[key]);
    (b.skills?.[key]?.supports || []).forEach(addGem);
  }
  (b.skills?.utility || []).forEach(addGem);
  (b.skills?.combo || []).forEach(addGem);
  for (const g of b.skills?.spirit?.gems || []) {
    addGem(g);
    (g.supports || []).forEach(addGem);
  }
  for (const l of b.leveling || []) {
    (l.skills || []).forEach(addGem);
    (l.supports || []).forEach(addGem);
    Object.values(l.skillSupports || {}).flat().forEach(addGem);
  }
  const passiveNames = new Set([...(b.tree?.core || []), ...(b.tree?.weaponSet || []), ...(b.branches || []).flatMap((x) => x.nodes || []), ...(b.leveling || []).flatMap((l) => l.nodes || []), ...(b.ascendancy?.nodes || []).map((n) => n.name)]);
  const forge = await loadForge();
  const gems = {};
  for (const name of gemNames) {
    const info = gemInfo(forge, name);
    if (info) gems[name] = { ...info, video: videos()[info.name] || null };
    else {
      const g = findGem(index, name);
      if (g) gems[name] = { c: g.c, k: g.k, i: g.i };
    }
  }
  const passives = {};
  for (const name of passiveNames) {
    const p = index.passives.get(name);
    if (p) passives[name] = p;
  }
  const bases = {};
  for (const item of b.items || []) {
    const a = item.base && index.bases[item.base];
    if (a) bases[item.base] = a;
  }
  const ascName = b.ascendancy?.name || b.class?.ascendancy;
  const forgeG = await loadForge().catch(() => null);
  return { gems, passives, bases, sheet: index.sheet, ascArt: forgeG && ascName ? artCrop(forgeG, "asc", ascName) : null, ascTree: ascTree(gameRaw.tree, b.ascendancy?.name || b.class?.ascendancy, (b.ascendancy?.nodes || []).map((n) => n.name)) };
}

function ascTree(tree, ascName, picked) {
  if (!tree || !ascName) return null;
  const nodes = new Map();
  for (const [key, n] of Object.entries(tree.nodes || {})) if (n.asc === ascName) nodes.set(Number(key), { id: Number(key), name: n.n, k: n.k, x: n.x, y: n.y, ic: n.i !== undefined ? tree.icons?.[n.i] || null : null, adj: [] });
  if (!nodes.size) return null;
  const edges = [];
  for (const [key, n] of Object.entries(tree.nodes || {})) {
    const a = nodes.get(Number(key));
    if (!a) continue;
    for (const e of n.e || []) {
      const b = nodes.get(Number(Array.isArray(e) ? e[0] : e));
      if (!b || a.adj.includes(b.id)) continue;
      a.adj.push(b.id);
      b.adj.push(a.id);
      edges.push([a.id, b.id]);
    }
  }
  const start = [...nodes.values()].find((n) => n.k === "as") || [...nodes.values()].sort((a, b) => b.adj.length - a.adj.length)[0];
  const lit = new Set([start.id]);
  const order = [];
  for (const name of picked) {
    const target = [...nodes.values()].find((n) => n.name === name);
    if (!target) continue;
    const prev = new Map();
    const queue = [...lit];
    for (const id of lit) prev.set(id, null);
    let found = lit.has(target.id);
    for (let i = 0; i < queue.length && !found; i++) {
      for (const nb of nodes.get(queue[i]).adj) {
        if (prev.has(nb)) continue;
        prev.set(nb, queue[i]);
        if (nb === target.id) {
          found = true;
          break;
        }
        queue.push(nb);
      }
    }
    let cur = target.id;
    while (cur != null && !lit.has(cur)) {
      lit.add(cur);
      cur = prev.get(cur);
    }
    order.push(target.id);
  }
  return { nodes: [...nodes.values()].map(({ adj, ...n }) => ({ ...n, lit: lit.has(n.id), pick: order.indexOf(n.id) + 1 || 0 })), edges, start: start.id };
}

let videoCache = null;
function videos() {
  if (videoCache) return videoCache;
  const file = join(userData, "videos.json");
  try {
    videoCache = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  } catch {
    videoCache = {};
  }
  return videoCache;
}

const imgDir = join(userData, "cache", "img");
const imgFailed = new Map();

async function serveImage(res, assetPath) {
  if (!/^Art\/[A-Za-z0-9_\/-]+$/.test(assetPath)) return sendJson(res, 400, { error: "caminho inválido" });
  const file = join(imgDir, `${assetPath}.webp`);
  if (existsSync(file)) return serveFile(res, file, "public, max-age=604800");
  const failedAt = imgFailed.get(assetPath);
  if (failedAt && Date.now() - failedAt < 10 * 60 * 1000) return sendJson(res, 404, { error: "imagem indisponível" });
  try {
    const r = await fetch(`https://cdn.poe2db.tw/image/${assetPath}.webp`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, buf);
    res.writeHead(200, { "Content-Type": types[".webp"], "Content-Length": buf.length, "Cache-Control": "public, max-age=604800" });
    return res.end(buf);
  } catch {
    imgFailed.set(assetPath, Date.now());
    return sendJson(res, 404, { error: "imagem indisponível" });
  }
}

async function serveFile(res, file, cache = "no-cache") {
  const info = await stat(file);
  res.writeHead(200, { "Content-Type": types[extname(file).toLowerCase()] || "application/octet-stream", "Content-Length": info.size, "Cache-Control": cache });
  createReadStream(file).pipe(res);
}


// --- PoB2 / trade (via Codex) ---
let forgeStep = null;
let league = null;

function applyCalc(b, calc) {
  for (const br of b.branches || []) {
    const r = calc.branches[br.id];
    if (!r) continue;
    br.dps = r.dpsPct;
    br.ehp = r.ehpPct;
    br.calc = { boss: r.boss, clear: r.clear, ehp: r.ehp, life: r.life, es: r.es, maxHit: r.maxHit };
  }
  b.calc = { engine: "PoB2", version: calc.version, level: calc.level, at: calc.at, warnings: calc.warnings };
  return b;
}

async function calcBuild(b) {
  const game = await loadForge();
  return applyCalc(b, await codex.calc(b, game, gameRaw.tree));
}

async function currentLeague() {
  if (league && league.exp > Date.now()) return league.id;
  const id = config.league || (await codex.league());
  league = { id, exp: Date.now() + 3600 * 1000 };
  return id;
}

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const path = decodeURIComponent(url.pathname);

  if (path === "/api/builds") return sendJson(res, 200, await listBuilds());

  const subMatch = path.match(/^\/api\/builds\/([a-z0-9-]+)\/(calc|pob|price)$/);
  if (subMatch) {
    const file = join(buildsDir, `${subMatch[1]}.json`);
    if (!existsSync(file)) return sendJson(res, 404, { error: "build não encontrada" });
    const b = await readJson(file);
    const game = await loadForge();
    try {
      if (subMatch[2] === "calc") {
        await calcBuild(b);
        if (b.source === "gerada") await writeFile(file, JSON.stringify(b, null, 2));
        return sendJson(res, 200, { branches: b.branches, calc: b.calc });
      }
      if (subMatch[2] === "pob") {
        const branch = url.searchParams.get("branch") || "mista";
        return sendJson(res, 200, { code: await codex.pobCode(b, game, gameRaw.tree, branch), branch });
      }
      const slot = url.searchParams.get("slot");
      const item = (b.items || []).find((i) => i.slot === slot);
      if (!item) return sendJson(res, 404, { error: "slot sem item" });
      const lg = await currentLeague();
      return sendJson(res, 200, { league: lg, ...(await codex.price(item, lg, url.searchParams.get("branch") || "mista")) });
    } catch (err) {
      return sendJson(res, err.status || 502, { error: err.message, code: err.code || null });
    }
  }

  // Manda a build pro Codex (catálogo) e marca como a build seguida na Temporada.
  const followMatch = path.match(/^\/api\/builds\/([a-z0-9-]+)\/follow$/);
  if (followMatch && req.method === "POST") {
    const file = join(buildsDir, `${followMatch[1]}.json`);
    if (!existsSync(file)) return sendJson(res, 404, { error: "build não encontrada" });
    const b = await readJson(file);
    const body = await readBody(req).catch(() => ({}));
    const branch = String(body.branch || "mista");
    try {
      const code = await codex.pobCode(b, await loadForge(), gameRaw.tree, branch);
      const base = codexBase();
      const call = async (method, p, payload) => {
        const r = await fetch(`${base}${p}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(60000) });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || `Codex respondeu ${r.status}`);
        return data;
      };
      const branchLabel = (b.branches || []).find((x) => x.id === branch)?.label || branch;
      const added = await call("POST", "/api/builds", { input: code, title: `${b.title} · Forja (${branchLabel})` });
      await call("PUT", "/api/season", { buildId: added.id });
      b.codex = { id: added.id, branch, at: new Date().toISOString() };
      if (b.source === "gerada") await writeFile(file, JSON.stringify(b, null, 2));
      return sendJson(res, 200, { ok: true, codexId: added.id, codexUrl: mounted ? "/" : base.replace("127.0.0.1", "localhost") + "/" });
    } catch (err) {
      const offline = /fetch failed|ECONNREFUSED|timeout/i.test(err.message);
      return sendJson(res, 502, { error: offline ? "O Codex não está aberto. Abra o iniciar.cmd do Codex e tente de novo." : err.message });
    }
  }

  if (path === "/api/env") return sendJson(res, 200, { mounted, codexUrl: mounted ? "/" : codexBase().replace("127.0.0.1", "localhost") + "/" });

  if (path === "/api/engine") return sendJson(res, 200, await codex.status().catch((e) => ({ codex: false, engine: false, error: e.message })));
  if (path === "/api/forge/status") return sendJson(res, 200, { step: forgeStep });

  const buildMatch = path.match(/^\/api\/builds\/([a-z0-9-]+)$/);
  if (buildMatch) {
    const file = join(buildsDir, `${buildMatch[1]}.json`);
    if (!existsSync(file)) return sendJson(res, 404, { error: "build não encontrada" });
    const b = await readJson(file);
    if (req.method === "DELETE" || req.method === "PATCH") {
      if (b.source !== "gerada") return sendJson(res, 403, { error: "só builds geradas podem ser alteradas" });
      if (req.method === "DELETE") {
        await unlink(file);
        return sendJson(res, 200, { ok: true });
      }
      const body = await readBody(req);
      const title = String(body.title || "").trim().slice(0, 80);
      if (!title) return sendJson(res, 400, { error: "título vazio" });
      b.title = title;
      await writeFile(file, JSON.stringify(b, null, 2));
      return sendJson(res, 200, { ok: true });
    }
    // Build gerada por uma versão antiga do motor: refaz suportes/leveling e salva (o site refaz o cálculo).
    if (refreshBuild(await loadForge(), b)) await writeFile(file, JSON.stringify(b, null, 2));
    b.art = await buildArt(b);
    return sendJson(res, 200, b);
  }

  if (path === "/api/forge/options") return sendJson(res, 200, forgeOptions(await loadForge()));

  if (path === "/api/forge/skills") {
    const p = url.searchParams;
    const list = skillCandidates(await loadForge(), { class: p.get("class"), weapon: p.get("weapon"), tags: (p.get("tags") || "").split(",").filter(Boolean), q: p.get("q") || "" });
    return sendJson(res, 200, list.map((s) => ({ ...s, video: videos()[s.name] || null })));
  }

  if (path === "/api/forge" && req.method === "POST") {
    const input = await readBody(req);
    let build;
    const game = await loadForge();
    try {
      build = generateBuild(game, input);
    } catch (err) {
      return sendJson(res, 422, { error: err.message });
    }
    // Com o motor do Codex: skill de boss e ramificações escolhidas pelo número do PoB2, e DPS/EHP reais.
    try {
      const st = await codex.status();
      if (st.engine) {
        forgeStep = "Abrindo o PoB2";
        build = (await codex.forge(game, gameRaw.tree, input, (step) => (forgeStep = step))).build;
        forgeStep = "Calculando as variantes";
        await calcBuild(build);
      }
    } catch (err) {
      console.warn(`PoB2 não ajustou a build: ${err.message}`);
      build.warnings = [...(build.warnings || []), `O PoB2 não conseguiu calcular agora (${err.message.split("\n")[0]}). Números ficam pendentes.`];
    } finally {
      forgeStep = null;
    }
    await mkdir(buildsDir, { recursive: true });
    await writeFile(join(buildsDir, `${build.id}.json`), JSON.stringify(build, null, 2));
    return sendJson(res, 200, { id: build.id });
  }

  if (path.startsWith("/api/img/")) return serveImage(res, path.slice("/api/img/".length).replace(/\.webp$/, ""));

  if (path.startsWith("/art/tree/")) {
    const name = path.slice("/art/tree/".length);
    const file = /^[a-z0-9-]+\.webp$/i.test(name) && artFile("tree", name);
    if (file) return serveFile(res, file, "public, max-age=86400");
    return sendJson(res, 404, { error: "arte não encontrada" });
  }

  if (path.startsWith("/art/class/")) {
    const name = path.slice("/art/class/".length);
    const cut = /^cut\/([a-z0-9-]+\.webp)$/.exec(name);
    const file = cut ? artFile("cut", cut[1]) : /^background-[a-z]+\.webp$/i.test(name) && artFile("", name);
    if (file) return serveFile(res, file, "public, max-age=86400");
    return sendJson(res, 404, { error: "arte não encontrada" });
  }

  if (path.startsWith("/voices/")) {
    const name = path.slice("/voices/".length);
    const file = join(root, "data", "voices", name);
    if (/^[a-z0-9 -]+\.(mp3|ogg|wav)$/i.test(name) && existsSync(file)) return serveFile(res, file, "public, max-age=86400");
    return sendJson(res, 404, { error: "fala não encontrada" });
  }

  if (path === "/api/voices") {
    const dir = join(root, "data", "voices");
    return sendJson(res, 200, existsSync(dir) ? (await readdir(dir)).filter((f) => /\.(mp3|ogg|wav)$/i.test(f)) : []);
  }

  if (path === "/api/game/tree") {
    const file = treeFile();
    if (!file) return sendJson(res, 404, { error: "tree.json não encontrado (configure codexDir)" });
    return serveFile(res, file);
  }

  if (path.startsWith("/api/")) return sendJson(res, 404, { error: "rota desconhecida" });

  const rel = normalize(path === "/" ? "index.html" : path.slice(1));
  const file = join(publicDir, rel);
  if (!file.startsWith(publicDir + sep)) return sendJson(res, 403, { error: "proibido" });
  if (!existsSync(file) || (await stat(file)).isDirectory()) {
    if (extname(rel)) return sendJson(res, 404, { error: "arquivo não encontrado" });
    return serveFile(res, join(publicDir, "index.html"));
  }
  return serveFile(res, file);
}

// Usado pelo Codex: ele repassa tudo que vem em /forja/ pra cá (já sem o prefixo).
export async function forjaHandler(req, res, { port } = {}) {
  mounted = true;
  mountedPort = port || null;
  try {
    await handle(req, res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { error: err.message });
    else res.end();
  }
}

const runDirect = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (runDirect) createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { error: err.message });
    else res.end();
  });
}).listen(port, () => {
  const tree = treeFile();
  console.log(`Forja em http://localhost:${port}`);
  console.log(`builds: ${buildsDir}`);
  console.log(tree ? `árvore: ${tree}` : "árvore: não encontrada, usando constelação procedural");
  codex.status().then((st) => console.log(st.engine ? `PoB2: ${st.version} (via Codex)` : st.codex ? "PoB2: não instalado no Codex (Diagnóstico → Instalar); DPS/EHP ficam pendentes" : "PoB2: pasta do Codex não encontrada"), () => {});
});
