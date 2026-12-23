// Versão nova do aplicativo: olha as Releases do repositório configurado em package.json ("codexRepo": "dono/nome").
// Sem repositório, não procura nada. O instalador só abre se a pessoa mandar e se o arquivo conferir com o GitHub.
import { createHash } from "node:crypto";
import { createWriteStream, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const num = (v) => String(v ?? "").replace(/^v/i, "").split(".").map((x) => parseInt(x, 10) || 0);
export const newer = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };
export function readRelease(r, have, repo) {
  if (!r || r.draft || r.prerelease || !newer(r.tag_name, have)) return null;
  const a = (r.assets ?? []).find((x) => /^Wraeclast-Codex-Setup-[\d.]+\.exe$/i.test(x.name));
  const sha = /^sha256:([0-9a-f]{64})$/i.exec(a?.digest ?? "")?.[1]?.toLowerCase();
  if (!a || !sha) return null;
  return { version: String(r.tag_name).replace(/^v/i, ""), notes: String(r.body ?? "").slice(0, 1500), name: a.name, size: a.size, sha, url: a.browser_download_url, page: `https://github.com/${repo}/releases` };
}
export function setupUpdate({ repo, have, api = "https://api.github.com", dir, fetcher, log }) {
  let found = null, st = { state: "idle" }, file = null;
  const on = /^[\w.-]+\/[\w.-]+$/.test(repo ?? "");
  return {
    state: () => ({ on, have, new: found && { version: found.version, notes: found.notes, size: found.size }, ...st }),
    async check() {
      if (!on) return this.state();
      try {
        const r = await fetcher(`${api}/repos/${repo}/releases/latest`, { headers: { accept: "application/vnd.github+json" } });
        found = r.ok ? readRelease(await r.json(), have, repo) : null;
        st = { state: "idle", checked: Date.now(), error: r.ok || r.status === 404 ? null : `o GitHub respondeu ${r.status}` };
      } catch (e) { log(`atualização: ${e.message}`); st = { state: "idle", error: "sem conexão com o GitHub" }; }
      return this.state();
    },
    async download(step) {
      if (!found || st.state === "down") return this.state();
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
        file = to;
        st = { state: "ready" };
      } catch (e) { log(`atualização: ${e.message}`); file = null; st = { state: "idle", error: `Não deu pra baixar: ${e.message}.` }; }
      step?.(this.state());
      return this.state();
    },
    file: () => file,
  };
}
