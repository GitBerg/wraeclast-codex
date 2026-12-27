import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { makePack } from "../pacote.mjs";
import { ranges, readyFile, smallUpdate } from "../pequena.mjs";
import { setupUpdate } from "../update.mjs";

const sha = (b) => createHash("sha256").update(b).digest("hex");
const put = (root, files) => { for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); } return root; };
const OLD = { "Wraeclast Codex.exe": "electron", "LEIA-ME.txt": "um", "resources/app/main.mjs": "main 1", "resources/poe2-builds/a.js": "a", "resources/poe2-builds/b.js": "b", "resources/velho.txt": "sai" };
const NEW = { ...OLD, "LEIA-ME.txt": "dois", "resources/app/main.mjs": "main 2", "resources/poe2-builds/nova/c.js": "c", "resources/poe2-builds/copia.js": "c" };
delete NEW["resources/velho.txt"];
async function world({ next = NEW, bad = null, noRange = false } = {}) {
  const top = mkdtempSync(join(tmpdir(), "peq-")), root = put(join(top, "Codex"), OLD), built = put(join(top, "novo"), next), out = join(top, "saida"), dir = join(top, "dados");
  mkdirSync(out); mkdirSync(dir);
  const p = makePack(built, "1.2.0", out), swap = join(out, "Wraeclast-Codex-Trocador-1.2.0.exe"), full = join(out, "Wraeclast-Codex-Setup-1.2.0.exe");
  writeFileSync(swap, "trocador"); writeFileSync(full, Buffer.alloc(50000, 5));
  const files = new Map([p.list, p.data, swap, full].map((f) => [basename(f), readFileSync(f)])), asked = [];
  const s = createServer((q, r) => {
    const n = decodeURIComponent(q.url.split("/").pop()), b = files.get(n);
    if (!b) return r.end(JSON.stringify({ tag_name: "v1.2.0", body: "", assets: [...files].map(([name, x]) => ({ name, size: x.length, digest: `sha256:${sha(x)}`, browser_download_url: `http://127.0.0.1:${s.address().port}/${name}` })) }));
    asked.push(n);
    const body = bad === n ? Buffer.alloc(b.length, 1) : b, m = /bytes=(\d+)-(\d+)/.exec(q.headers.range ?? "");
    if (m && !noRange) { r.statusCode = 206; return r.end(body.subarray(+m[1], +m[2] + 1)); }
    r.end(body);
  });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
  const log = [], u = setupUpdate({ repo: "a/b", have: "1.1.0", api: `http://127.0.0.1:${s.address().port}`, dir, fetcher: fetch, log: (t) => log.push(t), prepare: async () => {},
    small: (found, step) => smallUpdate({ root, dir, small: found.small, version: found.version, full: found.size, fetcher: fetch, step }), staged: (v) => existsSync(readyFile(root, v)) });
  return { root, u, asked, log, close: () => s.close() };
}
test("baixa só o que mudou e monta a versão nova inteira ao lado", async () => {
  const w = await world();
  await w.u.check();
  const r = await w.u.download();
  assert.equal(r.state, "ready", w.log.join());
  assert.ok(r.new.size < 5000);
  assert.ok(!w.asked.some((n) => /Setup/.test(n)));
  for (const [f, t] of Object.entries(NEW)) assert.equal(readFileSync(join(`${w.root}-novo`, f), "utf8"), t);
  assert.equal(existsSync(join(`${w.root}-novo`, "resources/velho.txt")), false);
  assert.equal(readFileSync(join(w.root, "resources/app/main.mjs"), "utf8"), "main 1"); // a atual não é tocada
  assert.match(await w.u.pending(), /Trocador/);
  w.close();
});
test("Electron mudou, pedaço estragado ou servidor sem pedaços: vai a completa", async () => {
  for (const o of [{ next: { ...NEW, "Wraeclast Codex.exe": "electron novo" } }, { bad: "Wraeclast-Codex-arquivos-1.2.0.bin" }, { bad: "Wraeclast-Codex-Trocador-1.2.0.exe" }]) {
    const w = await world(o);
    await w.u.check();
    assert.equal((await w.u.download()).state, "ready");
    assert.match(w.u.file(), /Setup/);
    assert.equal(existsSync(readyFile(w.root, "1.2.0")), false);
    w.close();
  }
});
test("servidor que ignora o pedaço não engana", { timeout: 20000 }, async () => {
  const w = await world({ noRange: true });
  await w.u.check();
  await w.u.download();
  assert.match(w.u.file(), /Setup/);
  w.close();
});
test("caminho fora da pasta é recusado", async () => {
  const list = gzipSync(JSON.stringify({ version: "9", files: [["../fora.txt", "0", 1, 0, 1]] }));
  await assert.rejects(smallUpdate({ root: join(tmpdir(), "x"), dir: tmpdir(), version: "9", full: 1e9, fetcher: async () => new Response(list), small: { list: { sha: sha(list), url: "x", name: "l" }, swap: { size: 1 } } }), /caminho estranho/);
});
test("pedaços vizinhos viram um pedido só", () => {
  assert.deepEqual(ranges([{ at: 200, len: 50 }, { at: 0, len: 100 }, { at: 900000, len: 10 }]).map((r) => [r.from, r.to]), [[0, 250], [900000, 900010]]);
});
