import { CraftEngine, GameData, analyseTarget, newItem } from "./vendor/crafted-exile/engine.js";
import { ownSteps, tryPlan } from "./craft-own.js";
import { searchSteps, outlook, confirm } from "./craft-search.js";

let raw = null;
const engines = new Map();
// um motor por hipótese de peso (mods que ninguém mediu): 500 no cálculo, 250 e 1000 pra faixa
const engine = async (unknown = 500) => {
  raw ??= await fetch("/craft/game.json").then((r) => r.json());
  if (!engines.has(unknown)) engines.set(unknown, new CraftEngine(new GameData(raw, unknown)));
  return engines.get(unknown);
};

async function rangeOf(req, params) {
  const out = [];
  for (const w of [1000, 250]) {
    const e = await engine(w);
    const infos = analyseTarget(e.gd, req.base, req.ilvl, req.target).infos;
    out.push(confirm(e, req.start ?? newItem(e.gd, req.base, req.ilvl), infos, params, req.prices, 200, 900).costPerSuccessEx);
  }
  return out.sort((a, b) => a - b);
}

self.onmessage = async ({ data: m }) => {
  try {
    const e = await engine();
    if (m.type === "search") {
      const g = searchSteps(e, m.req);
      let last = 0;
      for (;;) {
        const n = g.next();
        if (n.done) {
          const results = n.value.results;
          if (m.range) {
            self.postMessage({ id: m.id, progress: { done: n.total ?? 1, total: 1, stage: "Medindo a faixa: mod sem chance conhecida" } });
            for (const r of results) r.range = await rangeOf(m.req, r.params);
          }
          self.postMessage({ id: m.id, done: true, results });
          break;
        }
        if (Date.now() - last > 120) {
          last = Date.now();
          self.postMessage({ id: m.id, progress: { done: n.value.done, total: n.value.total, stage: n.value.stage } });
        }
      }
    } else if (m.type === "own") {
      const g = ownSteps(e, m.req);
      let last = 0;
      for (;;) {
        const n = g.next();
        if (n.done) { self.postMessage({ id: m.id, done: true, results: n.value }); break; }
        if (Date.now() - last > 120) { last = Date.now(); self.postMessage({ id: m.id, progress: n.value }); }
      }
    } else if (m.type === "own-outlook") {
      const infos = analyseTarget(e.gd, m.item.base, m.item.ilvl, { conds: m.conds }).infos;
      const list = m.params.map((p, i) => ({ i, ...tryPlan(e, m.item, infos, p, { prices: m.prices, budget: m.budget, runs: 500, seed: 99, value: m.value, now: m.now, ms: 600 }) }));
      self.postMessage({ id: m.id, done: true, list });
    } else if (m.type === "outlook") {
      const infos = analyseTarget(e.gd, m.item.base, m.item.ilvl, m.target).infos;
      const list = m.params.map((p, i) => ({ i, ...outlook(e, m.item, infos, p, m.prices, { budget: m.budget, runs: m.runs ?? 300 }) }));
      self.postMessage({ id: m.id, done: true, list });
    }
  } catch (err) {
    self.postMessage({ id: m.id, error: String(err?.message ?? err) });
  }
};
