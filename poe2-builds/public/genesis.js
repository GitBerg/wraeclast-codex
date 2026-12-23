// Genesis Tree (Breach): a árvore do client, com pontos por ramo, planos prontos e o que cada Wombgift dá.
let api = null; // { S, esc, n1, pic, priceOf, money, priceNote, ctx }
let D = null;
let adj = {};
const starts = {}; // útero e raiz de cada ramo: já vêm de graça
export const initGenesis = (x) => (api = x);
export async function loadGenesis(given) {
  if (D) return;
  if (given) D = given;
  else {
    const r = await fetch("/juice/genesis.json");
    if (!r.ok) throw new Error("Não achei os dados da Genesis Tree (data/juice/genesis.json).");
    D = await r.json();
  }
  for (const [a, b] of D.edges) { (adj[a] ??= []).push(b); (adj[b] ??= []).push(a); }
  for (const [id, n] of Object.entries(D.nodes)) if (["R", "W"].includes(n.k)) (starts[n.b] ??= []).push(Number(id));
}
const free = (id) => ["R", "W"].includes(D.nodes[id].k);
export const BRANCH = {
  currency: { n: "Moeda", gift: "Lavish Wombgift", c: "#e3b341", cap: 15, d: "Catalisadores, orbs e Breach Splinters." },
  amulet: { n: "Amuletos", gift: "Ornate Wombgift", c: "#5fc6d8", cap: 15, d: "Amuletos com bases que só nascem aqui: Lament, Portent, Absent e Corona." },
  ring: { n: "Anéis", gift: "Signet Wombgift", c: "#e06a55", cap: 10, d: "Breach Rings, seis bases exclusivas, e mods de magia e lacaio." },
  belt: { n: "Cintos", gift: "Banded Wombgift", c: "#86c95e", cap: 10, d: "Cintos Stalking, Sinew, Invoking e Forking, e mods de magia e lacaio." },
  stone: { n: "Breachstone", gift: "Revelatory Wombgift", c: "#d8d2c4", cap: 0, d: "Junta 300 Breach Splinters, vira Revelatory Wombgift e nasce Breachstone. Não tem pontos." },
};
// Planos: alvos na ordem, depois o que mais ajuda com o ponto que sobrar. Escolhas segundo a ConquestCapped (1.0).
export const PLANS = {
  currency: [
    { id: "cat", n: "Só catalisadores", d: "O plano mais recomendado: todo nascimento vira catalisador, e o que sobra duplica.", t: ["Complete Refinement", "Enhanced Creation"], f: ["Additional Duplicate Catalyst Chance", "Additional Different Catalyst Chance", "Jewel Catalyst Chance", "Additional Item Chance"], tip: "Venda por tipo no trade de moedas: catalisador sai todo dia." },
    { id: "splinter", n: "Splinters e Breachlord Sac", d: "Mais Breach Splinters pra fechar 300 e uma chance pequena de Breachlord Sac.", t: ["Scavenge the Remains", "Reappropriated Offspring"], f: ["Additional Breach Splinters", "Additional Item Chance"], tip: "O Sac é loteria: 0,3% por nascimento." },
    { id: "divine", n: "Divine e Annulment", d: "Pra quem gosta de aposta. O guia considera mais fraco que catalisador.", t: ["Become Hollow", "Nurture Divinity"], f: ["Increased Divine Orb Chance", "Increased Orb of Annulment Chance", "Additional Item Chance"], tip: "Rende melhor com muitos Wombgifts: poucas tentativas quase sempre dão nada." },
  ],
  amulet: [
    { id: "base", n: "Bases exclusivas", d: "Lament, Portent e Absent, com mais chance de Absent.", t: ["Forms Beyond Understanding", "Increased Absent Amulet Chance", "Increased Portent Amulet Chance"], f: ["Increased Lament Amulet Chance", "Reduced Hiveblood Consumed", "Additional Item Chance", "Bloodless"], tip: "Use Ornate Wombgift de nível 79 ou mais: é o que libera os melhores mods de nível de skill." },
    { id: "craft", n: "Amuleto pra craftar", d: "Nasce com um prefixo livre e sufixos no número máximo: base pronta pra você terminar.", t: ["Premonition Fulfilled", "Lament No More"], f: ["Suffix Modifier Level", "Suffix Modifier Values", "Traits Foretold", "Additional Item Chance"], tip: "Leve pra aba Craft: cole o item e veja a rota mais barata pro prefixo que falta." },
  ],
  ring: [
    { id: "breach", n: "Breach Rings", d: "Mais chance de Breach Ring e de sair Refined, que aceita mais qualidade.", t: ["Otherworldly Clutch", "Refined Grip"], f: ["Modifier Values", "Modifier Level", "Additional Item Chance"], tip: "Breach Ring aceita 40% de qualidade; Refined, 45%." },
    { id: "caster", n: "Anel de magia", d: "Sempre com mods de magia que só existem aqui, até dois por anel.", t: ["First Working", "Natural Weaving", "Overtaken by Power"], f: ["Caster Modifier Values", "Caster Modifier Level", "Additional Item Chance"], tip: "Signet Wombgift de nível 79 a 82 libera os tiers altos." },
    { id: "minion", n: "Anel de lacaio", d: "Sempre com mods de lacaio, até dois por anel.", t: ["Hand in the Grave", "Corpse's Clutch", "Buried Alive"], f: ["Minion Modifier Values", "Minion Modifier Level", "Additional Item Chance"], tip: "Signet Wombgift de nível 79 ou mais." },
  ],
  belt: [
    { id: "minion", n: "Cinto de lacaio", d: "Sempre com dois mods de lacaio, e números melhores.", t: ["Stench of Carrion", "Necrosis", "Wrapped in Dread"], f: ["Minion Modifier Values", "Minion Modifier Level", "Additional Item Chance"], tip: "Banded Wombgift de nível 65 já serve, e gasta bem menos Hiveblood." },
    { id: "caster", n: "Cinto de magia", d: "Sempre com dois mods de magia.", t: ["Imperfect Sacrifice", "Sorcerer's Scar", "Branded With Hexes"], f: ["Caster Modifier Values", "Caster Modifier Level", "Additional Item Chance"], tip: "" },
    { id: "base", n: "Bases exclusivas", d: "Forking, Sinew e Stalking no mesmo ramo.", t: ["Surprise Spark", "Muscular Amalgamation", "Twisted Pursuit"], f: ["Unexpected Finesse", "Modifier Values", "Additional Item Chance"], tip: "" },
  ],
};
const G = () => (api.S.genesis ??= { b: "currency", pts: { currency: [], amulet: [], ring: [], belt: [] }, cap: { currency: 15, amulet: 15, ring: 10, belt: 10 }, sel: null, plan: {} });
const taken = (b) => new Set(G().pts[b] ?? []);
// nós que faltam pra chegar em `id` pelo caminho mais curto a partir do que já está pego
// (o ramo de Moeda tem uma volta, então não existe um caminho único)
const pathTo = (id, have = new Set()) => {
  id = Number(id);
  if (have.has(id) || free(id)) return [];
  const from = new Map([...(starts[D.nodes[id].b] ?? []), ...have].map((x) => [x, null]));
  const q = [...from.keys()];
  for (const c of q) {
    if (c === id) { const out = []; for (let x = c; from.get(x) != null; x = from.get(x)) out.push(x); return out.reverse(); }
    for (const x of adj[c] ?? []) if (!from.has(x)) { from.set(x, c); q.push(x); }
  }
  return [];
};
// tirar um nó solta tudo que só se ligava por ele
const without = (b, have, id) => {
  const ok = new Set(starts[b]);
  for (const c of ok) for (const x of adj[c] ?? []) if (x !== id && have.has(x)) ok.add(x);
  return [...have].filter((x) => ok.has(x));
};

export const cut = (b, have, id) => without(b, new Set(have), id);
export function solvePlan(b, plan, cap) {
  const ids = Object.entries(D.nodes).filter(([, n]) => n.b === b).map(([id, n]) => ({ id: Number(id), n }));
  const got = new Set();
  const tryAdd = (id) => { const need = pathTo(id, got); if (!need.length || got.size + need.length > cap) return false; need.forEach((x) => got.add(x)); return true; };
  const missed = [];
  for (const name of plan.t) {
    const c = ids.filter((x) => x.n.n === name).sort((p, q) => pathTo(p.id, got).length - pathTo(q.id, got).length)[0];
    if (c && !tryAdd(c.id)) missed.push(name);
  }
  // o que sobra vai pro ponto útil mais barato de alcançar
  for (let more = true; more && got.size < cap;) {
    more = false;
    for (const name of plan.f) {
      const c = ids.filter((x) => x.n.n === name && !got.has(x.id)).map((x) => ({ id: x.id, cost: pathTo(x.id, got).length })).filter((x) => x.cost <= Math.min(2, cap - got.size)).sort((p, q) => p.cost - q.cost)[0];
      if (c && tryAdd(c.id)) { more = true; break; }
    }
  }
  return { nodes: [...got], missed };
}

const boxOf = (b) => {
  const l = Object.values(D.nodes).filter((n) => b === "all" || n.b === b);
  const xs = l.map((n) => n.x), ys = l.map((n) => n.y), p = 330;
  return [Math.min(...xs) - p, Math.min(...ys) - p, Math.max(...xs) - Math.min(...xs) + p * 2, Math.max(...ys) - Math.min(...ys) + p * 2];
};
export const nodeInfoG = (id) => {
  const n = D.nodes[id];
  if (!n) return "";
  const on = taken(n.b).has(Number(id));
  const cost = free(id) ? 0 : pathTo(id, taken(n.b)).length;
  return `<b>${api.esc(free(id) ? `${BRANCH[n.b].n}: ${n.k === "W" ? "onde o Wombgift entra" : "começo do ramo"}` : n.n)}</b><small>${free(id) ? api.esc(BRANCH[n.b].gift) : `${n.k === "N" ? "Notável" : "Ponto pequeno"} · ${on ? "no plano" : `custa ${cost} ${cost === 1 ? "ponto" : "pontos"}`}`}</small>${n.pt.map((t) => `<p>${api.esc(t)}</p>`).join("")}${n.en.length ? `<div class="en">${n.en.map(api.esc).join("<br>")}</div>` : ""}`;
};
function svg(b) {
  const all = b === "all";
  const box = boxOf(b);
  const has = (id) => taken(D.nodes[id].b).has(Number(id)) || free(id);
  const g = G();
  const size = { W: 105, R: 70, N: 66, S: 38 };
  return `<svg class="gt" viewBox="${box.join(" ")}" data-box="${box.join(" ")}" style="--fs:${Math.round((all ? box[3] : Math.max(box[3], box[2] * 0.55)) * 0.024)}px" role="img" aria-label="Genesis Tree">${D.edges.map(([a, c]) => { const A = D.nodes[a], C = D.nodes[c]; if (!all && A.b !== b) return ""; const on = has(a) && has(c); return `<line x1="${A.x}" y1="${A.y}" x2="${C.x}" y2="${C.y}" class="${on ? "on" : ""}" style="--c:${BRANCH[A.b].c}"/>`; }).join("")}
    ${Object.entries(D.nodes).filter(([, n]) => all || n.b === b).map(([id, n]) => `<g class="gn k-${n.k} ${!free(id) && has(id) ? "on" : ""} ${g.sel === id ? "sel" : ""}" style="--c:${BRANCH[n.b].c}" data-node-id="${id}" ${free(id) ? "" : 'tabindex="0" role="button"'} aria-label="${api.esc(n.n)}" transform="translate(${n.x} ${n.y})"><circle r="${size[n.k]}"/>${n.k === "N" && !all ? `<text y="${size.N}" dy="1.05em">${api.esc(n.n)}</text>` : ""}${n.k === "W" ? `<text class="w" ${n.b === "amulet" || n.b === "currency" ? `y="105" dy="1.05em"` : `y="-125"`}>${BRANCH[n.b].n}</text>` : ""}</g>`).join("")}</svg>`;
}
// soma os efeitos iguais dos nós escolhidos
function effects(b) {
  const m = new Map();
  for (const id of taken(b)) for (const t of D.nodes[id].pt) {
    if (t.startsWith("O mesmo vale")) continue; // já dito na linha de cima
    const k = t.replace(/\d+(?:,\d+)?%/, "#%");
    const v = /(\d+(?:,\d+)?)%/.exec(t);
    const e = m.get(k) ?? { n: 0, v: 0, t };
    e.n++;
    if (v) e.v += Number(v[1].replace(",", "."));
    m.set(k, e);
  }
  return [...m].map(([k, e]) => ({ k, t: k.includes("#%") ? k.replace("#%", `${api.n1(e.v)}%`) : e.t, n: e.n }));
}
export const GROUPS = [["Forgo the Flesh", ["Flesh", "Neural", "Adaptive", "Carapace"]], ["Ignorant to Power", ["Skittering", "Reaver", "Sibilant", "Necrotic"]], ["Rejection of One", ["Xoph's", "Tul's", "Esh's", "Uul-Netol's", "Chayula's"]]];
function catalysts() {
  const row = GROUPS.map(([node, l]) => { const p = l.map((n) => ({ n: `${n} Catalyst`, ex: api.priceOf(`${n} Catalyst`), ref: api.priceOf(`Refined ${n} Catalyst`) })); const known = p.filter((x) => x.ex != null); return { node, p, avg: known.length ? known.reduce((a, x) => a + x.ex, 0) / known.length : null }; });
  const ok = row.filter((r) => r.avg != null).sort((a, b) => a.avg - b.avg);
  return `<section class="stage panel"><div class="section-title">Catalisadores hoje</div>${row.map((r) => `<div class="gt-cat"><div class="gt-cat-h"><b>${api.esc(r.node)}</b><span>tira este grupo do sorteio · média ${api.money(r.avg, { small: true })}</span></div>${r.p.map((x) => `<div class="dp3">${api.pic(x.n)}<span>${api.esc(x.n)}</span><b>${api.money(x.ex, { small: true })}</b><small title="Versão pra joias">${x.ref != null ? `joia ${api.money(x.ref, { small: true })}` : ""}</small></div>`).join("")}</div>`).join("")}
    ${ok.length ? `<p class="gt-tip">O grupo mais barato hoje é o de <b>${api.esc(ok[0].node)}</b>. Pegar esse nó tira ele do sorteio e sobra mais chance pros caros.</p>` : ""}<p class="muted small">O jogo não publica a chance de cada catalisador. ${api.priceNote()}</p></section>`;
}
export function genesisHtml(tabs) {
  const g = G();
  const b = g.b;
  const B = BRANCH[b];
  const all = b === "all";
  const used = all ? 0 : taken(b).size;
  const plans = PLANS[b] ?? [];
  const eff = all || b === "stone" ? [] : effects(b);
  const plan = plans.find((p) => p.id === g.plan[b]);
  return `${tabs}<div class="gt-top"><div class="seg" role="group" aria-label="Ramo">${[["all", "Árvore toda"], ...Object.entries(BRANCH).map(([k, x]) => [k, x.n])].map(([k, l]) => `<button type="button" class="${b === k ? "on" : ""}" aria-pressed="${b === k}" data-jc="gtB" data-v="${k}">${l}</button>`).join("")}</div>
    ${all || b === "stone" ? "" : `<div class="gt-pts"><span>Pontos</span><button class="btn icon" data-jc="gtCap" data-v="-1" aria-label="Um ponto a menos">−</button><b class="${used > g.cap[b] ? "bad-txt" : ""}">${used} de ${g.cap[b]}</b><button class="btn icon" data-jc="gtCap" data-v="1" aria-label="Um ponto a mais" ${g.cap[b] >= B.cap ? "disabled" : ""}>+</button><button class="btn small ghost" data-jc="gtClear" ${used ? "" : "disabled"}>Limpar</button></div>`}</div>
    ${plans.length ? `<div class="gt-plans">${plans.map((p) => `<button type="button" class="goal-c ${g.plan[b] === p.id ? "on" : ""}" aria-pressed="${g.plan[b] === p.id}" data-jc="gtPlan" data-v="${p.id}"><b>${api.esc(p.n)}</b><span>${api.esc(p.d)}</span></button>`).join("")}</div>` : ""}
    <div class="gt-grid"><div class="tree-full panel gt-full"><div class="tree-pan" id="jc-pan">${svg(b)}</div><aside class="tree-side" id="jc-node">${g.sel && D.nodes[g.sel] && (all || D.nodes[g.sel].b === b) ? nodeInfoG(g.sel) : `<p class="muted">Clique num nó pra pegar com o caminho até ele. Clique de novo pra tirar. Passe o mouse pra ver o que faz.</p>`}</aside><div class="tree-zoom"><button class="btn icon" data-jc="zoom" data-v="0.75" aria-label="Aproximar">+</button><button class="btn icon" data-jc="zoom" data-v="1.33" aria-label="Afastar">−</button><button class="btn icon" data-jc="zoom" data-v="0" aria-label="Ver tudo">⤢</button></div></div></div>
    <div class="gt-low">${all ? `<section class="stage panel"><div class="section-title">O que cada Wombgift dá</div><div class="gt-gifts">${Object.entries(BRANCH).map(([k, x]) => `<button type="button" class="gt-gift" data-jc="gtB" data-v="${k}" style="--c:${x.c}">${api.pic(x.gift, "xl")}<span><b>${api.esc(x.gift)}</b><small>${api.esc(x.d)}</small></span></button>`).join("")}</div></section>` : `<section class="stage panel"><div class="section-title">${api.esc(B.gift)}</div><p>${api.esc(B.d)}</p>${eff.length ? `<ul class="gt-eff">${eff.map((e) => `<li>${api.esc(e.t)}</li>`).join("")}</ul>` : b === "stone" ? "" : '<p class="muted">Escolha um plano ou clique nos nós pra ver a soma dos efeitos.</p>'}${plan?.tip ? `<p class="gt-tip">${api.esc(plan.tip)}</p>` : ""}</section>`}
      ${b === "currency" ? catalysts() : ""}
      <section class="stage panel"><div class="section-title">Como funciona</div><ul class="gt-how"><li>Coloque o Wombgift no ramo dele e gaste Hiveblood. Nasce um item do tipo do ramo, com o nível do Wombgift.</li><li>Cada nascimento libera de 3 a 5 nós, numa ordem fixa. Umas 10 vezes abrem o ramo inteiro, e pra liberar serve Wombgift de nível baixo, que é barato.</li><li>Redistribuir pontos é de graça: troque o plano conforme o preço do dia.</li><li>Pontos vêm da história da Breach, dos chefes dela e do atlas: Diverse Control dá 2 em cada ramo, Growing Wealth 5 em Moeda e Exquisite Design 5 em Amuletos.</li><li>O Hiveblood para em 100.000. O que passar disso se perde.</li></ul></section></div>
    <div class="srcs"><b>Fontes</b> desenho, nós e valores no client ${api.esc(D.version)}; textos: <a href="https://poe2db.tw/us/The_Genesis_Tree" target="_blank" rel="noopener">poe2db</a>; pontos, níveis e planos: <a href="https://conquestcapped.com/guides/path-of-exile-2/genesis-tree/" target="_blank" rel="noopener">ConquestCapped (1.0)</a>.</div>`;
}
export function genesisPick(id) {
  const g = G();
  const n = D.nodes[id];
  g.sel = String(id);
  if (free(id)) return false;
  const have = taken(n.b);
  const i = Number(id);
  if (have.has(i)) { g.pts[n.b] = without(n.b, have, i); g.plan[n.b] = null; return true; }
  else {
    const need = pathTo(i, have);
    if (have.size + need.length > g.cap[n.b]) { api.ctx.alertBox(`Faltam pontos: esse nó pede ${need.length} e você tem ${Math.max(0, g.cap[n.b] - have.size)}. Tire algum ou aumente os pontos lá em cima.`, "info", 4500); return false; }
    need.forEach((x) => have.add(x));
  }
  g.pts[n.b] = [...have];
  g.plan[n.b] = null;
  return true;
}
export const GENESIS_ACT = {
  gtB: (v) => { G().b = v; G().sel = null; },
  gtCap: (v) => { const g = G(); g.cap[g.b] = Math.max(0, Math.min(BRANCH[g.b].cap, g.cap[g.b] + Number(v))); const p = PLANS[g.b]?.find((x) => x.id === g.plan[g.b]); if (p) g.pts[g.b] = solvePlan(g.b, p, g.cap[g.b]).nodes; },
  gtClear: () => { const g = G(); g.pts[g.b] = []; g.plan[g.b] = null; },
  gtPlan: (v) => { const g = G(); const p = PLANS[g.b].find((x) => x.id === v); const r = solvePlan(g.b, p, g.cap[g.b]); g.pts[g.b] = r.nodes; g.plan[g.b] = v; if (r.missed.length) api.ctx.alertBox(`Com ${g.cap[g.b]} pontos não dá pra chegar em ${r.missed.join(" e ")}.`, "info", 5000); },
};
export function genesisOverlay() {
  if (!D) return '<p class="ov-empty">Abra Mapas → Genesis Tree no Codex uma vez pra carregar a árvore.</p>';
  const g = G();
  const b = g.b === "all" || g.b === "stone" ? "currency" : g.b;
  return `<div class="seg ov-seg">${["currency", "amulet", "ring", "belt"].map((k) => `<button class="${b === k ? "on" : ""}" data-jc="gtB" data-v="${k}">${BRANCH[k].n}</button>`).join("")}</div>${taken(b).size ? `<div class="ov-tree">${svg(b)}</div><ul class="gt-eff">${effects(b).map((e) => `<li>${api.esc(e.t)}</li>`).join("")}</ul>` : `<p class="ov-empty">Nenhum ponto planejado em ${BRANCH[b].n}.</p>`}`;
}
