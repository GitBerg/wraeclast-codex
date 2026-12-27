// Só na montagem: gera o que a atualização pequena usa.
//   Wraeclast-Codex-arquivos-X.json.gz  todos os arquivos do programa, com o sha256 de cada um e onde ele está no pacote
//   Wraeclast-Codex-arquivos-X.bin   os arquivos que mudam entre versões, comprimidos um a um: dá pra baixar só alguns
// O Electron fica fora do pacote: quando ele muda, a atualização usa o instalador completo.
import { createHash } from "node:crypto";
import { closeSync, openSync, readFileSync, readdirSync, statSync, writeFileSync, writeSync } from "node:fs";
import { join, sep } from "node:path";
import { gzipSync } from "node:zlib";

const PACKED = /^(resources\/|LEIA-ME\.txt$)/;
export function makePack(dir, version, out) {
  const names = readdirSync(dir, { recursive: true }).map((f) => String(f).split(sep).join("/")).filter((f) => statSync(join(dir, f)).isFile()).sort();
  const base = join(out, `Wraeclast-Codex-arquivos-${version}`), fd = openSync(`${base}.bin`, "w"), at = new Map(), files = [];
  let pos = 0;
  for (const f of names) {
    const raw = readFileSync(join(dir, f)), sha = createHash("sha256").update(raw).digest("hex");
    if (PACKED.test(f) && !at.has(sha)) {
      const z = gzipSync(raw, { level: 9 });
      writeSync(fd, z);
      at.set(sha, [pos, z.length]);
      pos += z.length;
    }
    files.push([f, sha, raw.length, ...(at.get(sha) ?? [])]);
  }
  closeSync(fd);
  writeFileSync(`${base}.json.gz`, gzipSync(JSON.stringify({ version, files }), { level: 9 }));
  return { bytes: pos, files: files.length, list: `${base}.json.gz`, data: `${base}.bin` };
}
