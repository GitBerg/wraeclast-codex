import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./paths.mjs";

export { ROOT };
const DIR = join(ROOT, "data", "game");
let cache = null;

export function game() {
  if (cache) return cache;
  const load = (f) => (existsSync(join(DIR, f)) ? JSON.parse(readFileSync(join(DIR, f), "utf8")) : null);
  const tree = load("tree.json");
  if (!tree) throw new Error("Dados do jogo ausentes: rode `npm run update-data`.");
  const ascToClass = {};
  for (const c of tree.classes) for (const a of c.ascendancies) ascToClass[a.name] = c.name;
  cache = { tree, bases: load("bases.json") ?? {}, gems: load("gems.json") ?? {}, art: load("art.json") ?? { sprites: {}, classes: {}, asc: {} }, ascToClass };
  return cache;
}

export function resetGame() {
  cache = null;
}
