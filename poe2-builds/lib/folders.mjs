import { existsSync, readdirSync, statSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep, basename } from "node:path";
import { homedir } from "node:os";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { buildEntriesOfZip } from "./zip.mjs";

const shell = (cmd) => {
  try {
    return execFileSync("powershell.exe", ["-NoProfile", "-Command", cmd], { encoding: "utf8", timeout: 8000, windowsHide: true }).trim();
  } catch {
    return "";
  }
};

let docs = null;
export function docsDir() {
  if (docs === null) docs = (process.platform === "win32" ? shell("[Environment]::GetFolderPath('MyDocuments')") : "") || join(homedir(), "Documents");
  return docs;
}

let downloads = null;
export function downloadsDir() {
  if (process.env.CODEX_DOWNLOADS_DIR) return process.env.CODEX_DOWNLOADS_DIR;
  if (downloads === null) downloads = (process.platform === "win32" ? shell("(New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path") : "") || join(homedir(), "Downloads");
  return downloads;
}

export function plannerDir() {
  return process.env.CODEX_PLANNER_DIR || join(docsDir(), "My Games", "Path of Exile 2", "BuildPlanner");
}

export function pobBuildsDir(config = {}) {
  if (process.env.CODEX_POB_DIR) return process.env.CODEX_POB_DIR;
  if (config.pobBuildsDir) return config.pobBuildsDir;
  const user = join(docsDir(), "Path of Building (PoE2)");
  const settings = join(user, "Settings.xml");
  if (existsSync(settings)) {
    const m = /buildPath="([^"]+)"/.exec(readFileSync(settings, "utf8"));
    if (m && existsSync(m[1])) return m[1];
  }
  return join(user, "Builds");
}

const walk = (dir, ext, depth = 3, out = []) => {
  if (!dir || !existsSync(dir)) return out;
  let list = [];
  try {
    list = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of list) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (depth > 0 && !e.name.startsWith(".")) walk(p, ext, depth - 1, out);
    } else if (e.name.toLowerCase().endsWith(ext)) out.push(p);
  }
  return out;
};

export const inside = (root, rel) => {
  const base = resolve(root);
  const p = resolve(base, rel);
  return p === base || p.startsWith(base + sep) ? p : null;
};

const attr = (tag, name) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? "";

const pobCache = new Map();
export function scanPobBuilds(config) {
  const root = pobBuildsDir(config);
  const out = [];
  for (const f of walk(root, ".xml")) {
    let st;
    try {
      st = statSync(f);
    } catch {
      continue;
    }
    if (st.size > 8e6) continue;
    const key = `${f}|${st.mtimeMs}`;
    let info = pobCache.get(key);
    if (!info) {
      const head = readFileSync(f, "utf8").slice(0, 400000);
      const tag = /<Build\b[^>]*>/.exec(head)?.[0];
      if (!tag || !/<PathOfBuilding2?\b/.test(head)) continue;
      const stat = (n) => Number(new RegExp(`<PlayerStat stat="${n}" value="([^"]+)"`).exec(head)?.[1] ?? NaN);
      const set = /<SkillSet\b[^>]*>([\s\S]*?)<\/SkillSet>/.exec(head)?.[1] ?? head;
      const blocks = [...set.matchAll(/<Skill\b[^>]*>[\s\S]*?<\/Skill>/g)].map((m) => m[0]);
      const main = blocks[(Number(attr(tag, "mainSocketGroup")) || 1) - 1] ?? blocks[0] ?? "";
      const skill = /<Gem\b[^>]*nameSpec="([^"]+)"/.exec(main)?.[1] ?? "";
      info = { level: Number(attr(tag, "level")) || 1, className: attr(tag, "className"), ascendancy: attr(tag, "ascendClassName").replace(/^None$/, ""), skill, life: stat("Life"), es: stat("EnergyShield"), dps: stat("CombinedDPS") || stat("TotalDPS") };
      pobCache.set(key, info);
    }
    out.push({ file: relative(root, f), name: basename(f).replace(/\.xml$/i, ""), mtime: st.mtimeMs, ...info });
  }
  out.sort((a, b) => b.mtime - a.mtime);
  return { folder: root, exists: existsSync(root), builds: out };
}

export function readPobBuild(config, rel) {
  const root = pobBuildsDir(config);
  const p = inside(root, rel);
  if (!p || !existsSync(p)) throw Object.assign(new Error("Arquivo do Path of Building não encontrado."), { status: 404 });
  return { xml: readFileSync(p, "utf8"), mtime: statSync(p).mtimeMs, path: p };
}

export function pobFileMtime(config, rel) {
  const p = inside(pobBuildsDir(config), rel);
  try {
    return p ? statSync(p).mtimeMs : 0;
  } catch {
    return 0;
  }
}

const stageTail = /\s*[-–—:|]?\s*\(?(act\s*\d+|ato\s*\d+|interlude|campaign|campanha|leveling|early(?: endgame)?|mid(?: endgame)?|late(?: endgame)?|endgame|chase|final|bis|t\d+|lv\.?\s*\d+.*|level\s*\d+.*)\)?\s*$/i;

const groupKey = (d, file) => {
  const name = String(d.name || basename(file, ".build"));
  const base = name.replace(stageTail, "").trim() || name;
  return `${d.ascendancy ?? ""}|${(d.link || "").trim() || base.toLowerCase()}`;
};

// Nome da build a partir dos nomes das etapas ("Lvl 1-23 - X", "Endgame - X" → "X").
// Trabalha por caractere (não por unidade UTF-16) pra não partir emoji ao meio.
export function commonTitle(names) {
  const list = names.map((n) => String(n ?? "").trim()).filter(Boolean);
  if (!list.length) return "";
  if (list.length === 1) return list[0];
  const tails = list.every((n) => /\s[-–—|]\s/.test(n)) ? list.map((n) => n.split(/\s[-–—|]\s/).slice(1).join(" - ")) : list;
  const chars = tails.map((n) => Array.from(n));
  let len = chars[0].length;
  for (const c of chars.slice(1)) {
    let i = 0;
    while (i < len && i < c.length && c[i] === chars[0][i]) i++;
    len = i;
  }
  const p = chars[0].slice(0, len).join("").replace(/[\s\-–—:(|/]+$/, "").trim();
  return p.length >= 4 ? p : list[0];
}

const hasStages = (d) => (d.passives?.length ?? 0) + (d.skills?.length ?? 0) + (d.inventory_slots?.length ?? 0) > 0;

export const fileHash = (text) => createHash("sha1").update(text).digest("hex").slice(0, 16);

export function scanBuildFiles(knownHashes = new Set()) {
  const roots = [
    { id: "downloads", label: "Downloads", dir: downloadsDir(), depth: 1 },
    { id: "planner", label: "Build Planner do jogo", dir: plannerDir(), depth: 1 },
  ];
  const groups = new Map();
  const seen = new Set();
  const add = (r, ref, name, text, mtime, zipName = "") => {
    let d;
    try {
      d = JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch {
      return;
    }
    if (!d || typeof d !== "object" || !hasStages(d)) return;
    const hash = fileHash(text.replace(/^\uFEFF/, ""));
    if (seen.has(`${r.id}|${hash}`)) return;
    seen.add(`${r.id}|${hash}`);
    const key = `${r.id}|${groupKey(d, name)}`;
    const g = groups.get(key) ?? { key, root: r.id, rootLabel: r.label, ascendancy: d.ascendancy ?? "", author: d.author ?? "", link: d.link ?? "", zip: zipName, names: [], files: [], mtime: 0, imported: 0 };
    g.files.push({ path: ref, name, title: d.name || basename(name, ".build"), hash });
    g.names.push(d.name || basename(name, ".build"));
    g.mtime = Math.max(g.mtime, mtime);
    if (knownHashes.has(hash)) g.imported++;
    groups.set(key, g);
  };
  for (const r of roots) {
    for (const f of walk(r.dir, ".build", r.depth)) {
      try {
        const st = statSync(f);
        if (st.size > 3e6) continue;
        add(r, `${r.id}:${relative(r.dir, f)}`, basename(f), readFileSync(f, "utf8"), st.mtimeMs);
      } catch {
        continue;
      }
    }
    if (r.id !== "downloads") continue;
    for (const z of walk(r.dir, ".zip", 0)) {
      try {
        const st = statSync(z);
        if (st.size > 2e6) continue;
        for (const e of buildEntriesOfZip(readFileSync(z))) add(r, `${r.id}:${relative(r.dir, z)}!${e.name}`, e.name, e.text, st.mtimeMs, basename(z));
      } catch {
        continue;
      }
    }
  }
  return [...groups.values()].map((g) => ({ ...g, title: commonTitle(g.names), count: g.files.length })).sort((a, b) => b.mtime - a.mtime);
}

export function readLocalBuildFile(ref) {
  const [rootId, ...rest] = String(ref).split(":");
  const rel = rest.join(":");
  const dir = rootId === "downloads" ? downloadsDir() : rootId === "planner" ? plannerDir() : null;
  const zipAt = rel.toLowerCase().indexOf(".zip!");
  const bang = zipAt > 0 ? zipAt + 4 : -1;
  if (bang > 0) {
    const z = dir ? inside(dir, rel.slice(0, bang)) : null;
    const entry = rel.slice(bang + 1);
    const hit = z && existsSync(z) ? buildEntriesOfZip(readFileSync(z)).find((e) => e.name === entry) : null;
    if (!hit) throw Object.assign(new Error(`Arquivo não encontrado: ${rel}`), { status: 404 });
    return hit;
  }
  const p = dir ? inside(dir, rel) : null;
  if (!p || !p.toLowerCase().endsWith(".build") || !existsSync(p)) throw Object.assign(new Error(`Arquivo não encontrado: ${rel}`), { status: 404 });
  return { name: basename(p), text: readFileSync(p, "utf8").replace(/^\uFEFF/, "") };
}
