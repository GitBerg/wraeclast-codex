// Atualização pequena: compara cada arquivo instalado com a lista da versão nova e baixa só os diferentes.
// A versão nova é montada inteira em "<pasta>-novo", conferida, e a troca é a mesma do instalador completo.
// Qualquer dúvida no caminho é erro: quem chamou usa o instalador completo.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, link, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { gunzipSync } from "node:zlib";

const sha = (b) => createHash("sha256").update(b).digest("hex");
const shaFile = (f) => new Promise((ok, no) => { const h = createHash("sha256"); createReadStream(f).on("data", (d) => h.update(d)).on("error", no).on("end", () => ok(h.digest("hex"))); });
export const readyFile = (root, version) => join(`${root}-novo`, `pronto-${version}.txt`);

async function get(fetcher, url, o = {}, want = 200) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetcher(url, o);
      if (r.status !== want) throw new Error(`o GitHub respondeu ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((ok) => setTimeout(ok, 1000 * (i + 1)));
    }
  }
}
const checked = async (fetcher, a) => { const b = await get(fetcher, a.url); if (sha(b) !== a.sha) throw new Error(`${a.name} chegou diferente do publicado`); return b; };
/** Junta pedaços vizinhos: poucos pedidos, sem baixar buracos grandes. */
export function ranges(list, gap = 131072, max = 8 << 20) {
  const out = [];
  for (const x of [...list].sort((a, b) => a.at - b.at)) {
    const l = out.at(-1);
    if (l && x.at - l.to <= gap && x.at + x.len - l.from <= max) { l.to = x.at + x.len; l.items.push(x); } else out.push({ from: x.at, to: x.at + x.len, items: [x] });
  }
  return out;
}
const inside = (root, f) => { const p = resolve(root, f); if (!p.startsWith(resolve(root) + sep)) throw new Error("caminho estranho na lista"); return p; };

/** root: pasta do programa. small: { list, data, swap } da Release. Devolve o caminho do trocador. */
export async function smallUpdate({ root, dir, small, version, full, fetcher, step = () => {} }) {
  const fresh = `${root}-novo`, info = JSON.parse(gunzipSync(await checked(fetcher, small.list)));
  if (info.version !== version || !info.files?.length) throw new Error("lista de outra versão");
  const have = [], need = [];
  for (const [f, want, size, at, len] of info.files) {
    const mine = inside(root, f), s = await stat(mine).catch(() => null);
    if (s?.isFile() && s.size === size && (await shaFile(mine).catch(() => "")) === want) { have.push(f); continue; }
    if (at === undefined) throw new Error(`${f} mudou e só vem no instalador completo`);
    need.push({ f, want, at, len });
  }
  const uniq = [...new Map(need.map((x) => [x.at, x])).values()], parts = ranges(uniq);
  const total = parts.reduce((t, p) => t + p.to - p.from, 0) + small.swap.size;
  if (total > full * 0.6) throw new Error("mudou quase tudo");
  let got = 0;
  step(got, total);
  await rm(fresh, { recursive: true, force: true });
  const put = async (f, b) => { const p = inside(fresh, f); await mkdir(dirname(p), { recursive: true }); await writeFile(p, b); };
  for (const p of parts) {
    const b = await get(fetcher, small.data.url, { headers: { range: `bytes=${p.from}-${p.to - 1}` } }, 206);
    if (b.length !== p.to - p.from) throw new Error("pedaço incompleto");
    for (const x of p.items) {
      const raw = gunzipSync(b.subarray(x.at - p.from, x.at - p.from + x.len));
      for (const n of need.filter((y) => y.at === x.at)) { if (sha(raw) !== n.want) throw new Error(`${n.f} chegou diferente`); await put(n.f, raw); }
    }
    step((got += b.length), total);
  }
  // o que não mudou: outro nome pro mesmo arquivo (instantâneo e sem ocupar disco); se o disco não deixar, copia
  for (const f of have) {
    const to = inside(fresh, f);
    await mkdir(dirname(to), { recursive: true });
    await link(join(root, f), to).catch(() => copyFile(join(root, f), to));
  }
  const swap = await checked(fetcher, small.swap), file = join(dir, small.swap.name);
  await writeFile(file, swap);
  step(total, total);
  for (const [f, , size] of info.files) if ((await stat(join(fresh, f))).size !== size) throw new Error(`${f} ficou incompleto`);
  await writeFile(readyFile(root, version), version);
  return file;
}
