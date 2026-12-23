// Prepara data/craft/game.json a partir do pacote do CraftedExile (RePoE + poe2db).
// Uso: node scripts/update-craft.mjs [caminho-do-game.json]   (sem caminho: baixa o mais novo do GitHub)
// Cada mod do pool vira [mod, peso, origem]: 0 = medido, 1 = medido só em outra classe de item, 2 = ninguém mediu.
// No poe2db, peso 0/1 quer dizer "sem estimativa": nunca pode ser lido como "raríssimo".
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fixEssences } from "./fix-essences.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "craft", "game.json");
const URL_SRC = "https://raw.githubusercontent.com/XtremeBOSSNL/crafted-exile/main/public/data/game.json";
const src = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : await fetch(URL_SRC).then((r) => {
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`);
  return r.json();
});
if (!src.mods?.length || !src.pages || !src.bases?.length) throw new Error("Pacote com formato inesperado; nada foi gravado.");
if (src.pages.Rings?.pool?.[0]?.length > 2) throw new Error("Esse arquivo já foi preparado.");
const known = new Map();
for (const p of Object.values(src.pages)) if (!p.est) for (const [i, w] of p.pool) if (w > 1) (known.get(i) ?? known.set(i, []).get(i)).push(w);
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const n = [0, 0, 0];
for (const p of Object.values(src.pages)) p.pool = p.pool.map(([i, w]) => {
  const e = !p.est && w > 1 ? [i, w, 0] : known.has(i) ? [i, median(known.get(i)), 1] : [i, 0, 2];
  n[e[2]]++;
  return e;
});
const ess = fixEssences(src);
if (ess.lost.length) console.warn("Essências de defesa sem mod equivalente:", ess.lost.join("; "));
if (process.argv[3]) src.version = process.argv[3];
writeFileSync(OUT, JSON.stringify(src));
console.log(`Client ${src.version}: ${n[0]} pesos medidos, ${n[1]} emprestados de outra classe, ${n[2]} sem medida.`);
