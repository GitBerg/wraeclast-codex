// Templo de Atziri: regras do tabuleiro, conta dos bônus e gerador de plantas. Sem tela: serve à página, ao worker e aos testes.
// Salas, tiers e quem sobe quem: poe2db (dados do client 1.0). Ligação e alcance da energia: ExileDB (client 1.0.0.5.2) e poe2wiki.
export const ROOMS = {
  path: { n: "Caminho", c: "#6d6252", s: "·", d: "Não dá bônus, mas liga todas as casas em volta e leva a energia do Generator." },
  garrison: { n: "Garrison", c: "#b5523a", s: "Ga", e: ["pacotes de monstros", 8, 12, 16, 20], up: { commander: 1, armoury: 1 }, d: "Mais monstros pra matar." },
  commander: { n: "Commander", c: "#cf6a3a", s: "Co", e: ["força dos raros", 10, 25, 35, 40], up: { garrison: 3, transcendent: 3 }, d: "O tier é o número de Garrisons (ou Transcendent) ao lado, até 3." },
  armoury: { n: "Armoury", c: "#b98848", s: "Ar", e: ["força dos humanoides", 10, 25, 35, 40], up: { smithy: 1, alchemy: 1 }, d: "Sobe a Garrison e a Legion ao lado." },
  smithy: { n: "Smithy", c: "#d0a03c", s: "Sm", e: ["raridade dos baús", 15, 30, 45, 50], up: { golem: 1 }, pow: 1, d: "Bancadas de qualidade. No T3, passa de 20% de qualidade." },
  generator: { n: "Generator", c: "#5fa8c9", s: "Ge", e: ["força dos construtos", 10, 25, 35, 40], up: { thaumaturge: 1, sacrificial: 1 }, d: "Só entra encostado num caminho. Dá energia às salas ao longo dele: 3 caminhos no T1, 4 no T2, 5 no T3." },
  golem: { n: "Golem Works", c: "#5c8f9e", s: "Go", e: ["efeito das salas de construto", 8, 15, 22, 25], up: {}, pow: 2, boost: ["generator", "synthflesh", "surgeon", "transcendent", "alchemy"], d: "Aumenta Generator, Synthflesh, Surgeon, Transcendent e Alchemy do templo inteiro." },
  thaumaturge: { n: "Thaumaturge", c: "#8a6bd0", s: "Th", e: ["efeito das salas de sangue", 8, 15, 22, 25], up: {}, like: "sacrificial", boost: ["corruption", "treasure", "sacrificial"], d: "Aumenta Corruption, Treasure e Sacrificial do templo inteiro." },
  alchemy: { n: "Alchemy Lab", c: "#6faa5a", s: "Al", e: ["raridade de item", 10, 25, 35, 40], up: { thaumaturge: 2 }, d: "Raridade no templo inteiro. No T3, mexe em Soul Core e dá mais ouro." },
  corruption: { n: "Corruption Chamber", c: "#a8324a", s: "Cr", e: ["chance de mods nos raros", 10, 25, 35, 40], up: { thaumaturge: 1, sacrificial: 1 }, d: "Altar que corrompe. No T3, corrompe de novo um item já corrompido (pode destruir)." },
  sacrificial: { n: "Sacrificial Chamber", c: "#8c2230", s: "Sa", e: ["baús raros", 15, 30, 45, 50], up: {}, manual: true, d: "Tem um único garantido. Sobe quando você sacrifica outra sala." },
  surgeon: { n: "Flesh Surgeon", c: "#c07a8c", s: "Fl", e: ["força dos únicos", 10, 20, 30, 35], up: {}, like: "synthflesh", d: "No T3, troca um membro seu." },
  synthflesh: { n: "Synthflesh Lab", c: "#a7a06a", s: "Sy", e: ["experiência", 10, 20, 30, 35], up: { surgeon: 1 }, pow: 1, d: "Transforma Garrison e Legion vizinhas em Transcendent Barracks." },
  spymaster: { n: "Spymaster", c: "#6f7fae", s: "Sp", e: ["efeito das salas militares", 8, 15, 22, 25], up: {}, manual: true, boost: ["garrison", "commander", "armoury", "smithy", "legion"], d: "Aumenta as salas militares do templo inteiro. Sobe quando você mata outros Spymasters. Transforma Garrison vizinha em Legion Barracks." },
  legion: { n: "Legion Barracks", c: "#9a4a5e", s: "Le", e: ["raros a mais", 25, 25, 35, 40], up: { armoury: 1, spymaster: 1 }, base: 2, d: "Nasce de uma Garrison ao lado de um Spymaster, já no T2." },
  transcendent: { n: "Transcendent Barracks", c: "#4f9a86", s: "Tr", e: ["mágicos a mais", 25, 25, 35, 40], up: { synthflesh: 1 }, pow: 1, base: 2, d: "Nasce de uma Garrison ao lado de um Synthflesh, já no T2." },
  treasure: { n: "Treasure Vault", c: "#e0c25a", s: "Tv", e: ["raridade de item", 25, 25, 25, 25], up: {}, d: "Os baús dependem das salas em volta. Cai do templo quando você abre o cofre." },
  architect: { n: "Architect", c: "#e8e0c8", s: "★", d: "Marque onde ele apareceu no seu templo: a posição é sorteada. O gerador leva um caminho até ele." },
};
export const KEYS = Object.keys(ROOMS);
const IX = Object.fromEntries(KEYS.map((k, i) => [k, i + 1])); // 0 = casa vazia
const NK = KEYS.length + 1;
export const upText = (r) => {
  const R = ROOMS[r];
  const out = Object.entries(R.up ?? {}).map(([k, n]) => (n > 1 ? `até ${n} ${ROOMS[k].n}` : ROOMS[k].n));
  if (R.pow) out.push(R.pow > 1 ? `energia de ${R.pow} Generators` : "energia de 1 Generator");
  if (R.like) out.push(`mesmo tier da ${ROOMS[R.like].n} ao lado`);
  return out;
};
// quem se liga a quem sem caminho no meio: só salas em que uma sobe ou transforma a outra
const CONV = [["garrison", "synthflesh"], ["garrison", "spymaster"], ["legion", "synthflesh"]];
export const linksWith = (a, b) => a === "path" || b === "path" || !!(ROOMS[a].up?.[b] || ROOMS[b].up?.[a] || ROOMS[a].like === b || ROOMS[b].like === a) || CONV.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const LINK = new Uint8Array(NK * NK);
for (const a of KEYS) for (const b of KEYS) LINK[IX[a] * NK + IX[b]] = linksWith(a, b) ? 1 : 0;

export const N = 9;
export const START = 8 * N + 4; // casa encostada na entrada (a Foyer fica fora do tabuleiro)
export const END = 4; // casa encostada na câmara da Atziri
export const keyOf = (i) => `${i % N},${(i / N) | 0}`;
export const idxOf = (k) => { const [x, y] = k.split(",").map(Number); return y * N + x; };
const NB = Array.from({ length: N * N }, (_, i) => { const x = i % N, y = (i / N) | 0; return [x < 8 ? i + 1 : -1, x > 0 ? i - 1 : -1, y < 8 ? i + 9 : -1, y > 0 ? i - 9 : -1].filter((n) => n >= 0); });
export const neighbours = (i) => NB[i];

const E = KEYS.map((k) => ROOMS[k].e ?? null);
const CAT = [...new Set(E.filter(Boolean).map((e) => e[0]))];
const ID = Object.fromEntries(KEYS.map((k) => [k, IX[k]]));
const cnt = (g, i, r) => { let n = 0; for (const j of NB[i]) if (g[j] === r) n++; return n; };
const seen = new Uint8Array(N * N), stack = new Int16Array(400), dist = new Int8Array(N * N), power = new Uint8Array(N * N);

// g: tipo de cada casa; man: tier escolhido na mão (Spymaster, Sacrificial) ou 0; plus: 1 se tem medalhão de tier
export function evaluate(g, { man = null, plus = null, bonus = {}, manual = 1 } = {}) {
  const cap = bonus.t4 ? 4 : 3;
  const tier = new Uint8Array(N * N);
  const up = (i, r, max) => { const n = cnt(g, i, r); return n > max ? max : n; };
  const fin = (i, t) => { t += plus?.[i] ? 1 : 0; tier[i] = t > cap ? cap : t; };
  const pass = (...rs) => { for (let i = 0; i < 81; i++) if (rs.includes(g[i])) yield_(i, g[i]); };
  const like = (i, r) => { let t = 1; for (const j of NB[i]) if (g[j] === r && tier[j] > t) t = tier[j]; return t; };
  const yield_ = (i, r) => {
    switch (r) {
      case ID.path: case ID.architect: case ID.treasure: tier[i] = 1; break;
      case ID.spymaster: case ID.sacrificial: fin(i, man?.[i] || manual); break;
      case ID.thaumaturge: fin(i, like(i, ID.sacrificial)); break;
      case ID.surgeon: fin(i, like(i, ID.synthflesh)); break;
      case ID.generator: fin(i, 1 + up(i, ID.thaumaturge, 1) + up(i, ID.sacrificial, 1)); break;
      case ID.golem: fin(i, 1 + Math.min(2, power[i])); break;
      case ID.synthflesh: fin(i, 1 + up(i, ID.surgeon, 1) + Math.min(1, power[i])); break;
      case ID.smithy: fin(i, 1 + up(i, ID.golem, 1) + Math.min(1, power[i])); break;
      case ID.transcendent: fin(i, 1 + up(i, ID.synthflesh, 1) + Math.min(1, power[i])); if (tier[i] < 2) tier[i] = 2; break;
      case ID.legion: fin(i, 1 + up(i, ID.armoury, 1) + up(i, ID.spymaster, 1)); if (tier[i] < 2) tier[i] = 2; break;
      case ID.garrison: fin(i, 1 + up(i, ID.commander, 1) + up(i, ID.armoury, 1)); break;
      case ID.commander: fin(i, Math.min(3, Math.max(1, cnt(g, i, ID.garrison) + cnt(g, i, ID.transcendent)))); break;
      case ID.armoury: fin(i, 1 + up(i, ID.smithy, 1) + up(i, ID.alchemy, 1)); break;
      case ID.alchemy: fin(i, 1 + up(i, ID.thaumaturge, 2)); break;
      case ID.corruption: fin(i, 1 + up(i, ID.thaumaturge, 1) + up(i, ID.sacrificial, 1)); break;
    }
  };
  power.fill(0);
  pass(ID.spymaster, ID.sacrificial, ID.path, ID.architect, ID.treasure);
  pass(ID.thaumaturge);
  pass(ID.generator);
  // energia: do Generator pelos caminhos ligados, 2 + tier casas de caminho; o caminho com energia alimenta as vizinhas
  const fed = [];
  for (let i = 0; i < 81; i++) if (g[i] === ID.generator) {
    dist.fill(-1);
    let h = 0, t = 0;
    for (const j of NB[i]) if (g[j] === ID.path) { dist[j] = 1; stack[t++] = j; }
    const range = 2 + tier[i];
    while (h < t) { const c = stack[h++]; if (dist[c] < range) for (const j of NB[c]) if (g[j] === ID.path && dist[j] < 0) { dist[j] = dist[c] + 1; stack[t++] = j; } }
    const got = new Set();
    for (let k = 0; k < t; k++) for (const j of NB[stack[k]]) if (j !== i) got.add(j);
    for (const j of got) power[j]++;
    fed.push(Array.from(stack.subarray(0, t)));
  }
  pass(ID.golem, ID.synthflesh);
  pass(ID.surgeon, ID.smithy, ID.transcendent, ID.garrison, ID.commander, ID.armoury, ID.alchemy, ID.corruption, ID.legion);
  // ligadas à entrada
  seen.fill(0);
  let top = 0;
  if (g[START]) { stack[top++] = START; seen[START] = 1; }
  while (top) { const c = stack[--top]; for (const j of NB[c]) if (g[j] && !seen[j] && LINK[g[c] * NK + g[j]]) { seen[j] = 1; stack[top++] = j; } }
  const boost = new Float64Array(NK);
  let kinds = 0, kindBits = 0;
  for (let i = 0; i < 81; i++) if (g[i] && seen[i]) {
    const k = g[i] - 1, R = ROOMS[KEYS[k]];
    if (g[i] !== ID.path && !(kindBits & (1 << k))) { kindBits |= 1 << k; kinds++; }
    if (R.boost) for (const b of R.boost) boost[IX[b]] += R.e[tier[i]];
  }
  const total = {};
  const val = new Float64Array(N * N);
  for (let i = 0; i < 81; i++) if (g[i] && seen[i]) {
    const R = ROOMS[KEYS[g[i] - 1]];
    if (!R.e || R.boost) continue;
    let mult = 1 + boost[g[i]] / 100 + (bonus.relays ? 0.1 : 0) + (bonus.types ? kinds / 100 : 0);
    if (bonus.arteries) { let n = 0; for (const j of NB[i]) if (g[j] && g[j] !== ID.path) n++; if (n === 4) mult += 0.15; }
    val[i] = R.e[tier[i]] * mult;
    total[R.e[0]] = (total[R.e[0]] ?? 0) + val[i];
  }
  return { tier, linked: seen.slice(), power: power.slice(), fed, val, total, kinds, reach: !!(g[END] && seen[END]) };
}

// o que o jogo não deixa (ou transforma): usado nos avisos da tela e como proibição no gerador
export function problems(g) {
  const out = [];
  for (let i = 0; i < 81; i++) {
    const r = g[i];
    if (!r) continue;
    const R = ROOMS[KEYS[r - 1]];
    if (r === ID.garrison) {
      if (cnt(g, i, ID.synthflesh)) out.push([i, "Garrison encostada no Synthflesh vira Transcendent Barracks."]);
      if (cnt(g, i, ID.spymaster)) out.push([i, "Garrison encostada no Spymaster vira Legion Barracks."]);
    }
    if (r === ID.legion && cnt(g, i, ID.synthflesh)) out.push([i, "Legion encostada no Synthflesh vira Transcendent Barracks."]);
    if (r === ID.legion && !cnt(g, i, ID.spymaster)) out.push([i, "Legion Barracks nasce ao lado de um Spymaster."]);
    if (r === ID.transcendent && !cnt(g, i, ID.synthflesh)) out.push([i, "Transcendent Barracks nasce ao lado de um Synthflesh Lab."]);
    if (r === ID.generator && !cnt(g, i, ID.path)) out.push([i, "Generator só entra encostado num caminho."]);
    for (const [k, n] of Object.entries(R.up ?? {})) if (cnt(g, i, IX[k]) > n) out.push([i, `Mais de ${n} ${ROOMS[k].n} encostada na mesma ${R.n} não soma.`]);
  }
  return out;
}

export const GOALS = {
  moeda: { n: "Moeda e raridade", d: "Raridade alta e raros com muitos mods. É o plano mais seguro pra lucrar.", w: { "raridade de item": 10, "chance de mods nos raros": 6, "força dos raros": 4, "pacotes de monstros": 4, "raros a mais": 4, "mágicos a mais": 2, "raridade dos baús": 1, "baús raros": 1 }, key: ["alchemy", "corruption"] },
  raros: { n: "Raros em massa", d: "Muitos raros, fortes e com mais mods. Peça bem defendida: é o plano mais perigoso.", w: { "raros a mais": 9, "força dos raros": 8, "chance de mods nos raros": 7, "pacotes de monstros": 5, "raridade de item": 4 }, key: ["legion", "commander", "corruption"] },
  baus: { n: "Baús e únicos", d: "Baús raros com raridade alta, e as Sacrificial, que têm um único garantido.", w: { "baús raros": 10, "raridade dos baús": 10, "raridade de item": 3, "chance de mods nos raros": 1 }, key: ["sacrificial", "smithy"] },
  xp: { n: "Experiência", d: "Synthflesh no máximo e o templo cheio de monstros mágicos.", w: { "experiência": 11, "mágicos a mais": 6, "pacotes de monstros": 7, "raros a mais": 3 }, key: ["synthflesh", "transcendent"] },
  boss: { n: "Chefes", d: "Únicos mais fortes rendem mais: bom pra quem mata o Architect e a Atziri rápido.", w: { "força dos únicos": 12, "raridade de item": 7, "experiência": 2, "chance de mods nos raros": 2 }, key: ["surgeon", "alchemy"] },
  tudo: { n: "Equilibrado", d: "Um pouco de cada sala. Rende mais com o nó Xipocado's Machinations.", w: Object.fromEntries(CAT.filter((c) => !/^efeito/.test(c)).map((c) => [c, 4])), key: [] },
};

const PLACE = KEYS.filter((k) => !["architect"].includes(k)).map((k) => IX[k]);
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// opts: goal, budget (casas), bonus, manual (tier de Spymaster/Sacrificial), atziri (leva o caminho até ela), fixed: casas que já existem
export function generate(opts, { seed = 1, ms = 2500, now = () => performance.now(), onStep = null } = {}) {
  const { goal = "moeda", budget = 30, bonus = {}, manual = 1, atziri = true, fixed = {} } = opts;
  const W = GOALS[goal].w;
  const rnd = mulberry(seed);
  const g = new Uint8Array(81);
  const lock = new Uint8Array(81);
  const man = new Uint8Array(81), plus = new Uint8Array(81);
  const arch = [];
  for (const [k, c] of Object.entries(fixed)) { const i = idxOf(k); if (!IX[c.r]) continue; g[i] = IX[c.r]; lock[i] = 1; man[i] = c.t ?? 0; plus[i] = c.plus ? 1 : 0; if (c.r === "architect") arch.push(i); }
  const kept = lock.reduce((a, b) => a + b, 0);
  const total = Math.min(81, budget + kept);
  const score = () => {
    let n = 0;
    const count = new Uint8Array(NK);
    for (let i = 0; i < 81; i++) if (g[i]) { n++; count[g[i]]++; }
    const ev = evaluate(g, { man, plus, bonus, manual });
    let s = 0;
    for (const c in ev.total) if (W[c]) s += W[c] * Math.log1p(ev.total[c] / 60);
    let bad = 0;
    for (const [i] of problems(g)) bad += lock[i] ? 0 : 1;
    let loose = 0;
    for (let i = 0; i < 81; i++) if (g[i] && !ev.linked[i]) loose++;
    // guias relatam retorno menor a partir da quarta sala igual: o plano evita empilhar
    let pile = 0;
    for (const k of KEYS) if (!["path", "architect"].includes(k) && count[IX[k]] > 4) pile += count[IX[k]] - 4;
    s -= bad * 6 + loose * 1.6 + pile * 1.2 + Math.max(0, count[ID.treasure] - 1) * 8 + (n > total ? (n - total) * 5 : 0);
    if (atziri && !ev.reach) s -= 12;
    for (const a of arch) if (!ev.linked[a]) s -= 12;
    if (!g[START]) s -= 20;
    return s;
  };
  // começo: caminho reto da entrada até a Atziri (ou até o meio)
  const mid = [4, 13, 22, 31, 40, 49, 58, 67, 76];
  for (const i of mid) if (!lock[i] && (atziri || i > 36)) g[i] = ID.path;
  let cur = score(), best = cur, bestG = g.slice();
  const t0 = now();
  let it = 0, temp = 3;
  while (true) {
    if ((it & 255) === 0) { const f = (now() - t0) / ms; if (f >= 1) break; temp = 3 * (1 - f) ** 2 + 0.03; onStep?.(f); if (rnd() < 0.02 && cur < best - 3) { g.set(bestG); cur = best; } }
    it++;
    const i = (rnd() * 81) | 0;
    if (lock[i]) continue;
    const m = rnd();
    let j = -1;
    const oi = g[i];
    let oj = 0;
    if (m < 0.22 && oi) { j = rnd() < 0.7 ? NB[i][(rnd() * NB[i].length) | 0] : (rnd() * 81) | 0; if (lock[j] || j === i) continue; oj = g[j]; g[i] = oj; g[j] = oi; }
    else {
      const near = NB[i].some((x) => g[x]);
      if (!near && !oi && i !== START) continue;
      const v = m < 0.36 ? 0 : m < 0.55 ? ID.path : PLACE[(rnd() * PLACE.length) | 0];
      if (v === oi) continue;
      g[i] = v;
    }
    const s = score();
    if (s >= cur || rnd() < Math.exp((s - cur) / temp)) { cur = s; if (s > best) { best = s; bestG = g.slice(); } }
    else { g[i] = oi; if (j >= 0) g[j] = oj; }
  }
  // acabamento: tira o que não soma nada
  g.set(bestG);
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < 81; i++) if (g[i] && !lock[i]) { const o = g[i]; g[i] = 0; const s = score(); if (s >= best - 1e-6) { best = s; again = true; } else g[i] = o; }
  }
  const cells = {};
  for (let i = 0; i < 81; i++) if (g[i]) cells[keyOf(i)] = lock[i] ? { ...fixed[keyOf(i)] } : { r: KEYS[g[i] - 1], ...(ROOMS[KEYS[g[i] - 1]].manual && manual > 1 ? { t: manual } : {}) };
  return { cells, score: best, tries: it };
}

export function toGrid(cells) {
  const g = new Uint8Array(81), man = new Uint8Array(81), plus = new Uint8Array(81);
  for (const [k, c] of Object.entries(cells)) if (IX[c.r]) { const i = idxOf(k); g[i] = IX[c.r]; man[i] = c.t ?? 0; plus[i] = c.plus ? 1 : 0; }
  return { g, man, plus };
}
// Ordem de montagem: sempre encostado no que já existe, primeiro o tronco (o que sustenta mais casas), pontas por último.
export function buildOrder(cells) {
  const { g } = toGrid(cells);
  const par = new Int16Array(81).fill(-1), q = [], vis = new Uint8Array(81);
  if (!g[START]) return [];
  q.push(START); vis[START] = 1;
  for (let h = 0; h < q.length; h++) for (const j of NB[q[h]].slice().sort((a, b) => (g[b] === ID.path) - (g[a] === ID.path))) if (g[j] && !vis[j] && LINK[g[q[h]] * NK + g[j]]) { vis[j] = 1; par[j] = q[h]; q.push(j); }
  const size = new Uint8Array(81).fill(1);
  for (const i of [...q].reverse()) if (par[i] >= 0) size[par[i]] += size[i];
  const kids = q.map(() => []);
  const at = new Map(q.map((i, n) => [i, n]));
  for (const i of q) if (par[i] >= 0) kids[at.get(par[i])].push(i);
  const out = [], open = [START];
  while (open.length) { open.sort((a, b) => size[b] - size[a] || (g[b] === ID.path) - (g[a] === ID.path)); const i = open.shift(); out.push(keyOf(i)); open.push(...kids[at.get(i)]); }
  return out.filter((k) => cells[k].r !== "architect");
}
