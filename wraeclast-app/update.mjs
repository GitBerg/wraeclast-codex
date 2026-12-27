// Versão nova do aplicativo: olha as Releases do repositório configurado em package.json ("codexRepo": "dono/nome").
// Sem repositório, não procura nada. O arquivo só é usado se conferir com o GitHub.
// Baixou: a versão nova já fica pronta ao lado da atual, com o aplicativo aberto. Reiniciar só troca uma pela outra.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const num = (v) => String(v ?? "").replace(/^v/i, "").split(".").map((x) => parseInt(x, 10) || 0);
export const newer = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };
export function readRelease(r, have, repo) {
  if (!r || r.draft || r.prerelease || !newer(r.tag_name, have)) return null;
  const a = (r.assets ?? []).find((x) => /^Wraeclast-Codex-Setup-[\d.]+\.exe$/i.test(x.name));
  const sha = /^sha256:([0-9a-f]{64})$/i.exec(a?.digest ?? "")?.[1]?.toLowerCase();
  if (!a || !sha) return null;
  // peças da atualização pequena; faltou uma, vai o instalador completo
  const piece = (re) => { const x = (r.assets ?? []).find((y) => re.test(y.name)), d = /^sha256:([0-9a-f]{64})$/i.exec(x?.digest ?? "")?.[1]?.toLowerCase(); return x && d ? { name: x.name, size: x.size, sha: d, url: x.browser_download_url } : null; };
  const small = { list: piece(/^Wraeclast-Codex-arquivos-[\d.]+\.json\.gz$/i), data: piece(/^Wraeclast-Codex-arquivos-[\d.]+\.bin$/i), swap: piece(/^Wraeclast-Codex-Trocador-[\d.]+\.exe$/i) };
  return { small: small.list && small.data && small.swap ? small : null, version: String(r.tag_name).replace(/^v/i, ""), notes: String(r.body ?? "").slice(0, 1500), name: a.name, size: a.size, sha, url: a.browser_download_url, page: `https://github.com/${repo}/releases` };
}
const shaOf = (f) => new Promise((ok, no) => { const h = createHash("sha256"); createReadStream(f).on("data", (d) => h.update(d)).on("error", no).on("end", () => ok(h.digest("hex"))); });
export function setupUpdate({ repo, have, api = "https://api.github.com", dir, fetcher, log, prepare = async () => {}, small = null, staged = () => true }) {
  let found = null, st = { state: "idle" }, file = null;
  const NOTE = join(dir, "pendente.json");
  const note = () => { try { return JSON.parse(readFileSync(NOTE, "utf8")); } catch { return null; } };
  // o trocador sozinho não serve: a versão nova precisa estar montada ao lado
  const usable = (n) => !!n?.file && existsSync(n.file) && (!n.small || staged(n.version));
  const on = /^[\w.-]+\/[\w.-]+$/.test(repo ?? "");
  return {
    state: () => ({ on, have, new: found && { version: found.version, notes: found.notes, size: st.size ?? found.size, small: !!(small && found.small) }, ...st }),
    async check() {
      if (!on || ["down", "prep", "ready"].includes(st.state)) return this.state();
      try {
        const r = await fetcher(`${api}/repos/${repo}/releases/latest`, { headers: { accept: "application/vnd.github+json" } });
        found = r.ok ? readRelease(await r.json(), have, repo) : null;
        st = { state: "idle", checked: Date.now(), error: r.ok || r.status === 404 ? null : `o GitHub respondeu ${r.status}` };
        // já baixada numa sessão passada: não baixa de novo
        const n = note();
        if (found && n?.version === found.version && n.sha === (n.small ? found.small?.swap.sha : found.sha) && usable(n) && (await shaOf(n.file).catch(() => "")) === n.sha) { file = n.file; st = { state: "ready" }; }
      } catch (e) { log(`atualização: ${e.message}`); st = { state: "idle", error: "sem conexão com o GitHub" }; }
      return this.state();
    },
    async download(step) {
      if (!found || ["down", "prep", "ready"].includes(st.state)) return this.state();
      if (small && found.small) {
        st = { state: "down", got: 0, size: found.small.list.size };
        step?.(this.state());
        try {
          mkdirSync(dir, { recursive: true });
          const to = await small(found, (got, size) => { st = { state: "down", got, size }; step?.(this.state()); });
          file = to;
          writeFileSync(NOTE, JSON.stringify({ version: found.version, file: to, sha: found.small.swap.sha, small: true, tries: 0 }));
          log(`atualização pequena: ${Math.round(st.size / 1024)} KB`);
          st = { state: "ready", size: st.size };
          step?.(this.state());
          return this.state();
        } catch (e) { log(`atualização pequena não deu, vai a completa: ${e.message}`); }
      }
      st = { state: "down", got: 0 };
      try {
        mkdirSync(dir, { recursive: true });
        const to = join(dir, found.name), h = createHash("sha256"), out = createWriteStream(to);
        const failed = new Promise((_, no) => out.once("error", no));
        failed.catch(() => {});
        const r = await fetcher(found.url);
        if (!r.ok) throw new Error(`o GitHub respondeu ${r.status}`);
        for await (const c of r.body) {
          h.update(c);
          st.got += c.length;
          if (!out.write(c)) await Promise.race([new Promise((ok) => out.once("drain", ok)), failed]);
          step?.(this.state());
        }
        await Promise.race([new Promise((ok) => out.end(ok)), failed]);
        if (h.digest("hex") !== found.sha) { rmSync(to, { force: true }); throw new Error("o arquivo chegou diferente do publicado"); }
        st = { state: "prep", got: found.size };
        step?.(this.state());
        // não deu pra deixar pronta? Reiniciar ainda funciona, só demora mais
        await prepare(to).catch((e) => log(`preparar: ${e.message}`));
        file = to;
        writeFileSync(NOTE, JSON.stringify({ version: found.version, file: to, sha: found.sha, tries: 0 }));
        st = { state: "ready" };
      } catch (e) { log(`atualização: ${e.message}`); file = null; st = { state: "idle", error: `Não deu pra baixar: ${e.message}.` }; }
      step?.(this.state());
      return this.state();
    },
    file: () => file,
    /** Versão que ficou pronta numa sessão passada. Uma tentativa só ao abrir: se falhar, o Codex abre normal. */
    async pending() {
      const n = note();
      if (!n?.file || !newer(n.version, have)) { if (n) this.clean(); return null; }
      if (n.tries > 0 || !usable(n)) return null;
      if ((await shaOf(n.file).catch(() => "")) !== n.sha) { this.clean(); return null; }
      writeFileSync(NOTE, JSON.stringify({ ...n, tries: 1 }));
      return n.file;
    },
    clean() { try { for (const f of readdirSync(dir)) rmSync(join(dir, f), { force: true }); } catch {} },
  };
}
