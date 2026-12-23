import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { CACHE_DIR } from "./paths.mjs";

const UA = "poe2-builds-local/0.1 (ferramenta pessoal)";
const memory = new Map();
const lanes = new Map();
const history = new Map();
const rules = new Map();
const blockedUntil = new Map();

let config = {};
export function setConfig(c) {
  config = c ?? {};
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const laneOf = (url) => {
  const u = new URL(url);
  if (u.hostname.endsWith("pathofexile.com")) {
    if (u.pathname.includes("/search/")) return "ggg-search";
    if (u.pathname.includes("/fetch/")) return "ggg-fetch";
    if (u.pathname.includes("/whisper")) return "ggg-whisper";
    return "ggg-data";
  }
  return u.hostname;
};

const parseRules = (h) => {
  const names = (h.get("x-rate-limit-rules") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const n of names) {
    const def = h.get(`x-rate-limit-${n}`);
    if (!def) continue;
    for (const part of def.split(",")) {
      const [max, period] = part.split(":").map(Number);
      if (max && period) out.push({ max, period });
    }
  }
  return out;
};

// Espera no máximo isso pelo limite do trade; mais que isso, avisa em vez de travar a tela.
const MAX_WAIT = 20000;
const limited = (ms) => {
  const s = Math.ceil(ms / 1000);
  const t = s >= 90 ? `${Math.round(s / 60)} min` : `${s} s`;
  return Object.assign(new HttpError(429, `O trade limitou as buscas por agora (muitas seguidas). Tente de novo em ${t}.`), { retryIn: s, rateLimited: true });
};

const waitTurn = async (lane, maxWait = MAX_WAIT) => {
  for (;;) {
    const now = Date.now();
    const until = blockedUntil.get(lane) ?? 0;
    if (until > now) {
      if (until - now > maxWait) throw limited(until - now);
      await sleep(until - now);
      continue;
    }
    const hist = history.get(lane) ?? [];
    // o trade é rígido (3 a cada 5 s até ele dizer as regras); os outros sites aguentam um pouco mais
    const rs = rules.get(lane) ?? [lane.startsWith("ggg") ? { max: 3, period: 5 } : { max: 16, period: 5 }];
    let wait = 0;
    for (const r of rs) {
      const windowStart = now - r.period * 1000;
      const inWindow = hist.filter((t) => t > windowStart);
      const limit = Math.max(1, r.max - 1);
      if (inWindow.length >= limit) wait = Math.max(wait, inWindow[inWindow.length - limit] + r.period * 1000 - now + 50);
    }
    if (wait <= 0) {
      hist.push(now);
      const maxPeriod = Math.max(...rs.map((r) => r.period)) * 1000;
      history.set(lane, hist.filter((t) => t > now - maxPeriod));
      return;
    }
    if (wait > maxWait) throw limited(wait);
    await sleep(wait);
  }
};

const runInLane = (lane, fn) => {
  const prev = lanes.get(lane) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  lanes.set(lane, next);
  return next;
};

export class HttpError extends Error {
  constructor(status, message, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

const cacheFile = (key) => join(CACHE_DIR, createHash("sha1").update(key).digest("hex") + ".json");

export async function request(url, { method = "GET", body, ttl = 0, type = "json", headers = {} } = {}) {
  const key = method + " " + url + (body ? " " + JSON.stringify(body) : "");
  if (ttl > 0) {
    const m = memory.get(key);
    if (m && m.exp > Date.now()) return m.data;
    const f = cacheFile(key);
    if (existsSync(f)) {
      try {
        const d = JSON.parse(readFileSync(f, "utf8"));
        if (d.exp > Date.now()) {
          memory.set(key, d);
          return d.data;
        }
      } catch {}
    }
  }
  const lane = laneOf(url);
  const isGgg = lane.startsWith("ggg");
  const data = await runInLane(lane, async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      await waitTurn(lane);
      const h = { "user-agent": UA, accept: type === "json" ? "application/json" : "*/*", ...headers };
      if (body) h["content-type"] = "application/json";
      if (isGgg && config.poesessid) h.cookie = `POESESSID=${config.poesessid}`;
      let res;
      try {
        res = await fetch(url, { method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(25000) });
      } catch (e) {
        throw new HttpError(0, `Sem conexão com ${new URL(url).hostname} (${e.cause?.code ?? e.message}). Rede bloqueando o site?`);
      }
      const rs = parseRules(res.headers);
      if (rs.length) rules.set(lane, rs);
      if (res.status === 429) {
        const retry = Number(res.headers.get("retry-after") ?? 10);
        blockedUntil.set(lane, Date.now() + retry * 1000 + 250);
        if (retry * 1000 > MAX_WAIT) throw limited(retry * 1000);
        continue;
      }
      const text = await res.text();
      if (!res.ok) {
        let msg = text.slice(0, 300);
        try {
          const j = JSON.parse(text);
          msg = j.error?.message ?? j.message ?? msg;
        } catch {}
        if (/cloudflare|cf-ray|just a moment/i.test(text)) msg = "Bloqueado pelo Cloudflare do site.";
        throw new HttpError(res.status, `${new URL(url).hostname} respondeu ${res.status}: ${msg}`, text);
      }
      return type === "json" ? JSON.parse(text) : text;
    }
    throw new HttpError(429, "Limite de requisições do site atingido; tente de novo em instantes.");
  });
  if (ttl > 0) {
    const entry = { exp: Date.now() + ttl, data };
    memory.set(key, entry);
    try {
      mkdirSync(CACHE_DIR, { recursive: true });
      writeFileSync(cacheFile(key), JSON.stringify(entry));
    } catch {}
  }
  return data;
}

export function rateStatus() {
  const out = {};
  for (const [lane, until] of blockedUntil) if (until > Date.now()) out[lane] = Math.ceil((until - Date.now()) / 1000);
  return out;
}
