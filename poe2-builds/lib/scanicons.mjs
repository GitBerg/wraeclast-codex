// Ícones de tudo que tem preço no poe.ninja, pra reconhecer os itens na foto da tela.
// Os que vêm com o Codex saem do disco. Os outros são baixados do poe.ninja uma vez só e ficam guardados.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CACHE_DIR, DATA, ROOT } from "./paths.mjs";

const ART = join(ROOT, "public", "art", "craft");
const KEEP = join(CACHE_DIR, "ninja-icons");
const OK = /^https:\/\/assets\.poe\.ninja\/[\w\-./%]+\.(webp|png)$/;
let local = null, urls = new Map();
const arts = () => (local ??= { byName: JSON.parse(readFileSync(join(DATA, "craft", "icons.json"), "utf8")), files: new Map(readdirSync(ART).map((f) => [f.toLowerCase(), f])) });

/** [{src, items: [{name, ex}]}], do mais barato pro mais caro. Itens com o mesmo desenho ficam juntos. */
export function scanIcons(eco) {
  const { byName, files } = arts(), by = new Map();
  for (const [name, it] of Object.entries(eco?.items ?? {})) {
    if (!(it.ex > 0)) continue;
    const base = String(it.img ?? "").split("/").at(-1).toLowerCase();
    const f = files.get(base) ?? files.get(String(byName[name] ?? "").toLowerCase());
    let src = f ? `/art/craft/${f}` : null;
    if (!src && OK.test(it.img ?? "")) { const id = createHash("sha1").update(it.img).digest("hex").slice(0, 20); urls.set(id, it.img); src = `/api/scan/icon/${id}`; }
    if (!src) continue;
    if (!by.has(src)) by.set(src, []);
    by.get(src).push({ name, ex: it.ex });
  }
  return [...by].map(([src, items]) => ({ src, items: items.sort((a, b) => a.ex - b.ex) }));
}

export async function scanIcon(id) {
  const file = join(KEEP, `${id}.img`);
  if (existsSync(file)) return readFileSync(file);
  const url = urls.get(id);
  if (!url) return null;
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: "error" });
  if (!r.ok || !/^image\//.test(r.headers.get("content-type") ?? "")) return null;
  const b = Buffer.from(await r.arrayBuffer());
  if (!b.length || b.length > 400000) return null;
  mkdirSync(KEEP, { recursive: true });
  writeFileSync(file, b);
  return b;
}
