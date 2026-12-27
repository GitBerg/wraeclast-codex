import { writeFileSync, mkdirSync, existsSync, readFileSync, rmSync, renameSync, cpSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = process.env.CODEX_ENGINE || join(ROOT, "engine");
const REPO = "PathOfBuildingCommunity/PathOfBuilding-PoE2";
const LUAJIT = { url: "https://github.com/DevelopersCommunity/cmake-luajit/releases/download/v2.1.19907/LuaJIT-2.1.19907-win64.msi", sha256: "d083a5ed83d7597a2fb900769b42bd1a2ecade3a84258471c3c3f7e12c3a7024" };
const force = process.argv.includes("--force");
const tagArg = process.argv.find((a) => a.startsWith("--tag="))?.slice(6);

const UA = { "user-agent": "poe2-builds-local" };

const get = async (url, type = "text") => {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, { headers: process.env.GITHUB_TOKEN && url.startsWith("https://api.github.com/") ? { ...UA, authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : UA, signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw Object.assign(new Error(`${r.status} ${url}`), { final: r.status === 404 });
      return type === "buffer" ? Buffer.from(await r.arrayBuffer()) : r.text();
    } catch (e) {
      // o GitHub às vezes recusa por alguns segundos no meio de 1300 arquivos: espera cada vez mais, até uns 60 s
      if (e.final || attempt >= 6) throw e;
      await new Promise((res) => setTimeout(res, Math.min(20000, 1000 * 2 ** attempt)));
    }
  }
};

const setupLuaJit = async () => {
  const dir = join(ENGINE, "luajit");
  if (!force && existsSync(join(dir, "luajit.exe"))) return console.log("LuaJIT já instalado.");
  if (process.platform !== "win32") throw new Error("Instalação automática do LuaJIT só no Windows. Em outro sistema, instale luajit e aponte CODEX_LUAJIT para o executável.");
  console.log("Baixando LuaJIT...");
  const msi = await get(LUAJIT.url, "buffer");
  const hash = createHash("sha256").update(msi).digest("hex");
  if (hash !== LUAJIT.sha256) throw new Error(`Hash do LuaJIT não confere (${hash}).`);
  const tmp = join(tmpdir(), `codex-luajit-${Date.now()}`);
  mkdirSync(tmp, { recursive: true });
  writeFileSync(join(tmp, "luajit.msi"), msi);
  execFileSync("msiexec.exe", ["/a", join(tmp, "luajit.msi"), "/qn", `TARGETDIR=${join(tmp, "x")}`], { stdio: "inherit" });
  const bin = join(tmp, "x", "LuaJIT", "bin");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const f of ["luajit.exe", "lua51.dll"]) cpSync(join(bin, f), join(dir, f));
  cpSync(join(bin, "lua"), join(dir, "lua"), { recursive: true });
  rmSync(tmp, { recursive: true, force: true });
  console.log("LuaJIT pronto.");
};

const latestTag = async () => {
  if (tagArg) return tagArg;
  const rel = JSON.parse(await get(`https://api.github.com/repos/${REPO}/releases/latest`));
  return rel.tag_name;
};

const wanted = (p) => {
  if (p.startsWith("runtime/lua/")) return true;
  if (p === "runtime/lua-utf8.dll" || p === "runtime/lua51.dll") return true;
  if (!p.startsWith("src/")) return false;
  if (p.startsWith("src/Export/")) return false;
  return p.endsWith(".lua");
};

const pool = async (items, n, fn) => {
  let i = 0;
  let done = 0;
  const workers = Array.from({ length: n }, async () => {
    while (i < items.length) {
      const it = items[i++];
      await fn(it);
      done++;
      if (done % 15 === 0 || done === items.length) process.stdout.write(`\r  ${done}/${items.length} arquivos`);
    }
  });
  await Promise.all(workers);
  process.stdout.write("\n");
};

const setupPob = async () => {
  const dir = join(ENGINE, "pob2");
  const tag = await latestTag();
  const verFile = join(dir, ".version");
  if (!force && (process.env.CODEX_ENGINE_HAVE === tag || (existsSync(verFile) && readFileSync(verFile, "utf8").trim() === tag))) return console.log(`Path of Building 2 ${tag} já instalado.`);
  console.log(`Baixando Path of Building 2 ${tag} (só o motor de cálculo, sem imagens)...`);
  const tree = JSON.parse(await get(`https://api.github.com/repos/${REPO}/git/trees/${tag}?recursive=1`));
  if (tree.truncated) throw new Error("Lista de arquivos do GitHub veio truncada.");
  const files = tree.tree.filter((e) => e.type === "blob" && wanted(e.path));
  const stage = join(ENGINE, `pob2-${Date.now()}`);
  await pool(files, 12, async (f) => {
    const out = join(stage, f.path);
    mkdirSync(dirname(out), { recursive: true });
    const buf = await get(`https://raw.githubusercontent.com/${REPO}/${tag}/${f.path}`, "buffer");
    if (buf.length !== f.size) throw new Error(`Tamanho errado em ${f.path}`);
    writeFileSync(out, buf);
  });
  writeFileSync(join(stage, ".version"), tag);
  // o Codex fecha o motor quando lê esta linha: com ele aberto o Windows não deixa trocar os arquivos
  console.log("Trocando o motor antigo pelo novo...");
  await new Promise((r) => setTimeout(r, 1500));
  const old = `${dir}-antigo-${Date.now()}`;
  if (existsSync(dir)) renameSync(dir, old);
  try {
    renameSync(stage, dir);
  } catch (e) {
    if (existsSync(old)) renameSync(old, dir); // não ficou pela metade: volta o que funcionava
    throw e;
  }
  rmSync(old, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  console.log(`Path of Building 2 ${tag} pronto.`);
};

const linkRuntime = () => {
  const dll = join(ENGINE, "pob2", "runtime", "lua51.dll");
  const exe = join(ENGINE, "luajit", "luajit.exe");
  if (!existsSync(dll) || !existsSync(exe)) return;
  const sym = /luaJIT_version_2_1_\d+/.exec(readFileSync(dll).toString("latin1"))?.[0];
  if (!sym) throw new Error("Versão do LuaJIT do Path of Building não encontrada.");
  const buf = readFileSync(exe);
  const s = buf.toString("latin1");
  const m = /luaJIT_version_2_1_\d+/.exec(s);
  if (!m) throw new Error("luajit.exe inesperado.");
  if (m[0] !== sym) {
    if (m[0].length !== sym.length) throw new Error("Versões do LuaJIT incompatíveis.");
    buf.write(sym, m.index, "latin1");
    writeFileSync(exe, buf);
  }
  cpSync(dll, join(ENGINE, "luajit", "lua51.dll"));
};

const main = async () => {
  mkdirSync(ENGINE, { recursive: true });
  await setupLuaJit();
  await setupPob();
  linkRuntime();
  const size = (p) => (existsSync(p) ? statSync(p).size : 0);
  console.log(`Motor instalado em ${ENGINE} (luajit ${size(join(ENGINE, "luajit", "luajit.exe")) ? "ok" : "faltando"}).`);
};

main().catch((e) => {
  console.error("Falhou:", e.message);
  process.exit(1);
});
