import { spawn } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { ROOT } from "./gamedata.mjs";

// O motor vem com o programa. Atualizado, mora na pasta de dados (CODEX_ENGINE_HOME), pra não se perder quando o aplicativo troca de versão.
const OWN = process.env.CODEX_ENGINE || join(ROOT, "engine");
const MORE = process.env.CODEX_ENGINE ? null : process.env.CODEX_ENGINE_HOME || null;
const verOf = (d) => { try { return readFileSync(join(d, "pob2", ".version"), "utf8").trim(); } catch { return null; } };
const nums = (v) => String(v ?? "").replace(/^v/i, "").split(".").map((x) => parseInt(x, 10) || 0);
export const newerEngine = (a, b) => { const [x, y] = [nums(a), nums(b)]; for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };
const pickDir = () => (MORE && existsSync(join(MORE, "luajit")) && verOf(MORE) && newerEngine(verOf(MORE), verOf(OWN)) ? MORE : OWN);
export let ENGINE_DIR, EXE, SRC;
const place = () => {
  ENGINE_DIR = pickDir();
  EXE = process.env.CODEX_LUAJIT || join(ENGINE_DIR, "luajit", process.platform === "win32" ? "luajit.exe" : "luajit");
  SRC = join(ENGINE_DIR, "pob2", "src");
};
place();
const SCRIPT = join(ROOT, "lib", "engine.lua");
const IDLE_MS = 15 * 60 * 1000;

let proc = null;
let ready = null;
let seq = 0;
const pending = new Map();
let idleTimer = null;
let lastError = null;
let queue = Promise.resolve();
let installing = null;
let lastInstall = null; // como terminou a última: { ok, from, to, error, at }

export function engineStatus() {
  const verFile = join(ENGINE_DIR, "pob2", ".version");
  const installed = existsSync(EXE) && existsSync(join(SRC, "HeadlessWrapper.lua"));
  return { installed, running: !!proc, version: existsSync(verFile) ? readFileSync(verFile, "utf8").trim() : null, error: lastError, installing: installing ? installing.log.slice(-6) : null, job: installing?.job ?? null, last: lastInstall };
}

const stop = () => {
  if (proc) proc.kill();
  proc = null;
  ready = null;
};

const touch = () => {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(stop, IDLE_MS);
  idleTimer.unref?.();
};

const start = () => {
  if (ready) return ready;
  if (!engineStatus().installed) return Promise.reject(Object.assign(new Error("Motor de cálculo não instalado."), { status: 409, code: "engine-missing" }));
  ready = new Promise((resolve, reject) => {
    const env = { ...process.env, LUA_PATH: "../runtime/lua/?.lua;../runtime/lua/?/init.lua;./?.lua", LUA_CPATH: "../runtime/?.dll;../runtime/?.so" };
    delete env.CI;
    const p = spawn(EXE, [SCRIPT], { cwd: SRC, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    proc = p;
    let stderr = "";
    const timer = setTimeout(() => reject(new Error("Motor demorou demais para iniciar.")), 90000);
    p.stderr.on("data", (d) => (stderr = (stderr + d).slice(-4000)));
    createInterface({ input: p.stdout }).on("line", (line) => {
      if (!line.startsWith("@@CODEX ")) return;
      let msg;
      try {
        msg = JSON.parse(line.slice(8));
      } catch {
        return;
      }
      if (msg.ready) {
        clearTimeout(timer);
        lastError = null;
        resolve();
        return;
      }
      const cb = pending.get(msg.id);
      if (!cb) return;
      pending.delete(msg.id);
      if (msg.error) cb.reject(Object.assign(new Error(`Motor: ${String(msg.error).split("\n")[0]}`), { detail: msg.error }));
      else cb.resolve(msg);
    });
    p.on("exit", (code) => {
      clearTimeout(timer);
      if (proc === p) {
        proc = null;
        ready = null;
      }
      const err = new Error(`Motor encerrou (código ${code}). ${stderr.trim().split("\n").slice(-3).join(" ")}`.trim());
      lastError = err.message;
      reject(err);
      for (const [, cb] of pending) cb.reject(err);
      pending.clear();
    });
    p.on("error", (e) => {
      clearTimeout(timer);
      lastError = e.message;
      reject(e);
    });
  });
  ready.catch(() => {});
  return ready;
};

const call = (cmd, payload, timeout = 120000) => {
  const run = async () => {
    await start();
    touch();
    const id = ++seq;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        pending.delete(id);
        reject(new Error("Motor não respondeu a tempo."));
        stop();
      }, timeout);
      pending.set(id, { resolve: (v) => (clearTimeout(t), resolve(v)), reject: (e) => (clearTimeout(t), reject(e)) });
      proc.stdin.write(JSON.stringify({ ...payload, cmd, id }) + "\n");
    });
  };
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
};

const hashOf = (s) => createHash("sha1").update(s).digest("hex");
const cache = new Map();
const remember = (k, v) => {
  cache.set(k, v);
  if (cache.size > 80) cache.delete(cache.keys().next().value);
  return v;
};
const cached = async (k, fn) => (cache.has(k) ? cache.get(k) : remember(k, await fn()));

export async function calcXml(xml, opts = {}) {
  const hash = hashOf(xml);
  return cached(`load:${hash}:${opts.all ? 1 : 0}`, () => call("load", { xml, hash, all: !!opts.all }));
}

export async function swapItems(xml, slot, items) {
  const hash = hashOf(xml);
  return cached(`swap:${hash}:${slot}:${hashOf(items.join("\u0000"))}`, () => call("swap", { xml, hash, slot, items }));
}

export async function trySlots(xml, items, slots) {
  const hash = hashOf(xml);
  return cached(`slots:${hash}:${hashOf(JSON.stringify([items, slots]))}`, () => call("swap", { xml, hash, items, slots }));
}

// itens trocados juntos, na ordem: devolve os números depois de cada troca
export async function swapSet(xml, items, slots) {
  const hash = hashOf(xml);
  return cached(`set:${hash}:${hashOf(JSON.stringify([items, slots]))}`, () => call("set", { xml, hash, items, slots }));
}

export async function addNodes(xml, ids) {
  const hash = hashOf(xml);
  return cached(`nodes:${hash}:${ids.join(",")}`, () => call("nodes", { xml, hash, ids }));
}
// motor novo com defeito: volta a valer o que veio com o programa
const backToOwn = () => { if (MORE) rmSync(join(MORE, "pob2", ".version"), { force: true }); };
/** Liga o motor e faz uma chamada: prova que a versão instalada funciona neste PC. */
export async function testEngine() {
  const r = await call("ping", {}, 60000).catch(() => null);
  if (!r?.pong) {
    stop();
    if (ENGINE_DIR === MORE) { backToOwn(); place(); }
    throw new Error(`A versão nova não funcionou neste PC. Voltei pra ${engineStatus().version ?? "anterior"}.`);
  }
  return { ok: true, version: engineStatus().version };
}
/** Traduz a saída do instalador em etapa e porcentagem. */
export function readStep(job, l) {
  let m;
  if ((m = /^Baixando Path of Building 2 (\S+)/.exec(l))) Object.assign(job, { stage: "down", tag: m[1] });
  else if ((m = /^(\d+)\/(\d+) arquivos/.exec(l))) Object.assign(job, { stage: "down", done: Number(m[1]), total: Number(m[2]) });
  else if (/^Trocando o motor/.test(l)) job.stage = "swap";
  else if (/pronto\.$|já instalado\.$/.test(l) && /^Path of Building/.test(l)) job.stage = "check";
  return job;
}
export function installEngine() {
  if (installing) return installing.promise;
  const log = [], from = verOf(ENGINE_DIR), to = MORE ?? OWN, had = verOf(MORE ?? "");
  const job = { stage: "look", from, tag: null, done: 0, total: 0 };
  lastInstall = null;
  if (MORE && !existsSync(join(MORE, "luajit")) && existsSync(join(OWN, "luajit"))) cpSync(join(OWN, "luajit"), join(MORE, "luajit"), { recursive: true });
  const p = spawn(process.execPath, [process.env.CODEX_SETUP_ENGINE || join(ROOT, "scripts", "setup-engine.mjs")], { cwd: ROOT, env: { ...process.env, CODEX_ENGINE: to, CODEX_ENGINE_HAVE: from ?? "", ELECTRON_RUN_AS_NODE: "1" }, windowsHide: true });
  const onData = (d) => {
    for (const l of String(d).split(/\r|\n/)) if (l.trim()) { log.push(l.trim()); if (/^Trocando o motor/.test(l.trim())) stop(); readStep(job, l.trim()); }
    if (log.length > 200) log.splice(0, log.length - 200);
  };
  p.stdout.on("data", onData);
  p.stderr.on("data", onData);
  installing = {
    log,
    job,
    promise: new Promise((resolve, reject) => {
      p.on("error", (e) => { log.push(`Falhou: ${e.message}`); p.emit("exit", 1); });
      p.on("exit", (code) => {
        if (!installing) return;
        installing = null;
        stop();
        if (code !== 0 && verOf(MORE ?? "") !== had) backToOwn(); // parou depois de trocar os arquivos
        place();
        const now = verOf(ENGINE_DIR);
        lastInstall = { ok: code === 0, from, to: now, same: from === now, error: code === 0 ? null : (log.findLast((l) => /^Falhou:/.test(l)) ?? log.at(-1) ?? `código ${code}`).replace(/^Falhou:\s*/, ""), at: Date.now() };
        cache.clear(); // contas feitas com o motor antigo
        if (code === 0) resolve({ ok: true, log: log.slice(-6) });
        else reject(new Error(log.slice(-3).join(" ") || `instalação falhou (${code})`));
      });
    }),
  };
  installing.promise.catch(() => {});
  return installing.promise;
}

export function stopEngine() {
  stop();
}
