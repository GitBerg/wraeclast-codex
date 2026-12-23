import { generate } from "./temple.js";
self.onmessage = ({ data: m }) => {
  const out = [];
  const each = m.ms / m.seeds.length;
  m.seeds.forEach((seed, n) => out.push(generate(m.opts, { seed, ms: each, onStep: (f) => (Math.random() < 0.02 ? self.postMessage({ id: m.id, progress: (n + f) / m.seeds.length }) : 0) })));
  self.postMessage({ id: m.id, done: out.sort((a, b) => b.score - a.score) });
};
