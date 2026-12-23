import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const config = JSON.parse((await readFile(join(root, "config.json"), "utf8")).replace(/^\uFEFF/, ""));
const buildsDir = resolve(root, config.buildsDir || "data/builds");
const gameDir = [config.codexDir && join(resolve(root, config.codexDir), "data", "game"), join(root, "data", "game")].filter(Boolean).find((d) => existsSync(join(d, "tree.json")));

if (!gameDir) {
  console.error("Dados do jogo não encontrados: configure codexDir no config.json ou use data/game");
  process.exit(1);
}

const readJson = async (f) => JSON.parse(await readFile(f, "utf8"));
const tree = await readJson(join(gameDir, "tree.json"));
const gems = await readJson(join(gameDir, "gems.json"));
const bases = existsSync(join(gameDir, "bases.json")) ? await readJson(join(gameDir, "bases.json")) : {};

const treeNames = new Set();
const ascNames = new Map();
for (const n of Object.values(tree.nodes)) {
  if (!n.n) continue;
  if (n.asc) {
    if (!ascNames.has(n.asc)) ascNames.set(n.asc, new Set());
    ascNames.get(n.asc).add(n.n);
  } else treeNames.add(n.n);
}
const classNames = new Set(tree.classes.flatMap((c) => [c.name]));
const gemNames = new Set(Object.keys(gems));

let problems = 0;
const files = (await readdir(buildsDir)).filter((f) => f.endsWith(".json"));
for (const f of files) {
  const b = await readJson(join(buildsDir, f));
  const issues = [];
  const checkGem = (name, where) => name && !gemNames.has(name) && issues.push(`gema "${name}" (${where})`);
  const checkNode = (name, where) => name && name !== "Ramificação escolhida" && !treeNames.has(name) && issues.push(`passiva "${name}" (${where})`);

  if (!classNames.has(b.class?.name)) issues.push(`classe "${b.class?.name}"`);
  const asc = ascNames.get(b.class?.ascendancy);
  if (!asc) issues.push(`ascendência "${b.class?.ascendancy}"`);
  for (const n of b.ascendancy?.nodes || []) if (asc && !asc.has(n.name)) issues.push(`nó de ascendência "${n.name}"`);
  for (const kind of ["clear", "boss"]) {
    const s = b.skills?.[kind];
    checkGem(s?.name, `skill ${kind}`);
    for (const sup of s?.supports || []) checkGem(sup.name, `suporte de ${kind}`);
  }
  for (const u of b.skills?.utility || []) checkGem(u.name, "utilitária");
  for (const n of b.tree?.core || []) checkNode(n, "núcleo");
  for (const br of b.branches || []) for (const n of br.nodes || []) checkNode(n, `ramificação ${br.id}`);
  for (const lv of b.leveling || []) {
    const where = `leveling ${lv.range?.join("-")}`;
    for (const s of lv.skills || []) checkGem(s, where);
    for (const s of lv.supports || []) checkGem(s, where);
    for (const n of lv.nodes || []) checkNode(n, where);
  }
  for (const it of b.items || []) if (it.base && !bases[it.base]) issues.push(`base "${it.base}" (${it.slot})`);

  problems += issues.length;
  console.log(issues.length ? `✗ ${f}\n  - ${issues.join("\n  - ")}` : `✓ ${f}`);
}
process.exit(problems ? 1 : 0);
