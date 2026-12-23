import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { ROOT } from "./gamedata.mjs";

export const ENGINE_DIR = process.env.CODEX_ENGINE || join(ROOT, "engine");
const EXE = process.env.CODEX_LUAJIT || join(ENGINE_DIR, "luajit", process.platform === "win32" ? "luajit.exe" : "luajit");
const SRC = join(ENGINE_DIR, "pob2", "src");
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

export function engineStatus() {
  const verFile = join(ENGINE_DIR, "pob2", ".version");
  const installed = existsSync(EXE) && existsSync(join(SRC, "HeadlessWrapper.lua"));
  return { installed, running: !!proc, version: existsSync(verFile) ? readFileSync(verFile, "utf8").trim() : null, error: lastError, installing: installing ? installing.log.slice(-6) : null };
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
export function installEngine() {
  if (installing) return installing.promise;
  const log = [];
  const p = spawn(process.execPath, [join(ROOT, "scripts", "setup-engine.mjs")], { cwd: ROOT, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, windowsHide: true });
  const onData = (d) => {
    for (const l of String(d).split(/\r|\n/)) if (l.trim()) { log.push(l.trim()); if (/^Trocando o motor/.test(l.trim())) stop(); }
    if (log.length > 200) log.splice(0, log.length - 200);
  };
  p.stdout.on("data", onData);
  p.stderr.on("data", onData);
  installing = {
    log,
    promise: new Promise((resolve, reject) => {
      p.on("exit", (code) => {
        installing = null;
        stop();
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
