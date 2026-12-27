import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newer, setupUpdate } from "../update.mjs";

const EXE = Buffer.alloc(300000, 7);
const serve = (over = {}) => new Promise((ok) => {
  const s = createServer((q, r) => {
    const base = `http://127.0.0.1:${s.address().port}`;
    if (q.url.endsWith(".exe")) return r.end(over.bytes ?? EXE);
    r.end(JSON.stringify({ tag_name: "v1.2.0", body: "novidades", assets: [{ name: "Wraeclast-Codex-Setup-1.2.0.exe", size: EXE.length, digest: `sha256:${createHash("sha256").update(EXE).digest("hex")}`, browser_download_url: `${base}/a.exe` }], ...over.rel }));
  }).listen(0, "127.0.0.1", () => ok(s));
});
const make = (s, o = {}) => setupUpdate({ repo: "a/b", have: "1.1.0", api: `http://127.0.0.1:${s.address().port}`, dir: mkdtempSync(join(tmpdir(), "upd-")), fetcher: fetch, log: () => {}, ...o });
test("compara versões", () => assert.deepEqual([newer("v1.10.0", "1.9.9"), newer("1.1.0", "1.1.0"), newer("1.0.4", "1.1.0")], [true, false, false]));
test("acha, baixa e confere a versão nova", async () => {
  const s = await serve(), u = make(s);
  assert.equal((await u.check()).new.version, "1.2.0");
  assert.equal((await u.download()).state, "ready");
  assert.deepEqual(readFileSync(u.file()), EXE);
  s.close();
});
test("arquivo trocado não abre", async () => {
  const s = await serve({ bytes: Buffer.alloc(300000, 8) }), u = make(s);
  await u.check();
  const r = await u.download();
  assert.match(r.error, /diferente/);
  assert.equal(u.file(), null);
  s.close();
});
test("sem repositório, sem arquivo conferível ou versão igual: nada", async () => {
  const s = await serve();
  assert.equal((await make(s, { repo: "" }).check()).on, false);
  assert.equal((await make(s, { have: "1.2.0" }).check()).new, null);
  s.close();
  const t = await serve({ rel: { assets: [{ name: "Wraeclast-Codex-Setup-1.2.0.exe", browser_download_url: "x" }] } });
  assert.equal((await make(t).check()).new, null);
  t.close();
});
test("prepara antes de avisar que está pronta, e na próxima abertura troca uma vez só", async () => {
  const dir = mkdtempSync(join(tmpdir(), "upd-")), s = await serve(), seen = [];
  const u = make(s, { dir, prepare: async (f) => { seen.push(existsSync(f)); } });
  await u.check();
  const st = [];
  await u.download((x) => st.push(x.state));
  assert.deepEqual(seen, [true]);
  assert.ok(st.includes("down") && st.indexOf("prep") < st.indexOf("ready"), st.join());
  const next = make(s, { dir });
  assert.equal(await next.pending(), u.file());
  assert.equal(await next.pending(), null); // tentou e não trocou: abre normal
  assert.equal((await next.check()).state, "ready"); // e não baixa de novo
  const after = make(s, { dir, have: "1.2.0" });
  assert.equal(await after.pending(), null);
  assert.equal(existsSync(u.file()), false); // já é a nova: limpa
  s.close();
});
test("preparar falhou: ainda dá pra reiniciar", async () => {
  const s = await serve(), u = make(s, { prepare: async () => { throw new Error("disco cheio"); } });
  await u.check();
  assert.equal((await u.download()).state, "ready");
  s.close();
});
