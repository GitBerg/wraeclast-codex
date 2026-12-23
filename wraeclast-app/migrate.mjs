// Traz builds, personagem e ajustes de um Codex que rodava pela pasta do projeto. Só copia; nada na pasta antiga muda.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const jsons = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")) : []);
// aceita a pasta poe2-builds, a data dela ou a pasta de cima
const codexDir = (dir) => [dir, join(dir, "poe2-builds"), join(dir, "..")].find((d) => existsSync(join(d, "data", "config.json")) || jsons(join(d, "data", "builds")).length);

export function findOldData({ local, downloads, documents }) {
  const tries = [local && join(local, "Programs", "Wraeclast Codex", "poe2-builds"), join(downloads, "app poe", "poe2-builds"), join(downloads, "poe2-builds"), join(documents, "app poe", "poe2-builds"), join(documents, "poe2-builds")].filter(Boolean);
  for (const dir of tries) {
    const builds = jsons(join(dir, "data", "builds")).length;
    if (builds || existsSync(join(dir, "data", "me.json"))) return { dir, builds };
  }
  return null;
}

export function bringData(from, { home, forja }) {
  const dir = codexDir(from);
  if (!dir) return null;
  const src = join(dir, "data");
  const dst = join(home, "data");
  const out = { builds: 0, forja: 0, me: false, session: "" };
  mkdirSync(join(dst, "builds"), { recursive: true });
  // o que já existe no aplicativo não é substituído
  const copy = (a, b) => {
    if (!existsSync(a) || existsSync(b)) return false;
    cpSync(a, b, { recursive: true });
    return true;
  };
  for (const f of jsons(join(src, "builds"))) if (copy(join(src, "builds", f), join(dst, "builds", f))) out.builds++;
  out.me = copy(join(src, "me.json"), join(dst, "me.json"));
  for (const f of ["season.json", "farm.json", "crafts.json"]) copy(join(src, f), join(dst, f));
  const walls = join(dir, "public", "wallpapers");
  if (existsSync(walls)) {
    mkdirSync(join(home, "wallpapers"), { recursive: true });
    for (const f of readdirSync(walls)) if (/\.(jpe?g|png|webp|avif|gif)$/i.test(f)) copy(join(walls, f), join(home, "wallpapers", basename(f)));
  }
  const fb = join(dir, "..", "poe2-forge", "data", "builds");
  mkdirSync(join(forja, "builds"), { recursive: true });
  for (const f of jsons(fb)) if (f.startsWith("gerada-") && copy(join(fb, f), join(forja, "builds", f))) out.forja++;
  try {
    const cfg = JSON.parse(readFileSync(join(src, "config.json"), "utf8").replace(/^\uFEFF/, ""));
    out.session = /^[a-f0-9]{32}$/i.test(cfg.poesessid ?? "") ? cfg.poesessid : "";
    // a sessão vai pro cofre; porta e pasta da Forja são do aplicativo
    const { poesessid, port, forjaDir, ...rest } = cfg;
    const file = join(dst, "config.json");
    const cur = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    writeFileSync(file, JSON.stringify({ ...rest, ...cur, poesessid: "" }, null, 2));
  } catch {}
  return out;
}
