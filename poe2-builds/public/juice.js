// Tela Mapas: estratégias de farm, árvore do Atlas, conferência de waystone/tablet, planejador do Templo e diário de farm.
import { later, keepFocus } from "./repaint.js";
import { STRATS, REWARD_PT, DANGER, WAY_PT, CHECKED } from "./juice-data.js";
import { initTemple, templeHtml, templeCheck, templeOverlay, TEMPLE_ACT } from "./temple-ui.js";
import { initGenesis, loadGenesis, genesisHtml, genesisPick, genesisOverlay, nodeInfoG, GENESIS_ACT } from "./genesis.js";
import { money, priceNote } from "./craft.js";
import { initStart, startHtml, metaHtml, metaBox, tierHtml } from "./start.js";

const KEY = "codexJuice";
let ctx = null;
let G = null;
let loading = null;
const S = { tab: "start", strat: "expedicao", active: null, tree: null, sel: null, paste: "", rules: {}, temple: { cells: {}, tool: "garrison", bonus: { arteries: false, relays: false, types: false, t4: false } }, session: null, farm: null, form: null, dropQ: "" };
const esc = (s) => ctx.esc(s);
const eco = () => ctx.state.economy;
const priceOf = (n) => eco()?.items?.[n]?.ex ?? null;
const n1 = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString("pt-BR");
const save = () => {
  try {
    const { tab, strat, active, rules, session, genesis, marks, stage, metaSort, unit } = S;
    const { options, busy, prog, ...temple } = S.temple; // as plantas geradas não precisam ir pro disco
    localStorage.setItem(KEY, JSON.stringify({ tab, strat, active, rules, temple, session, genesis, marks, stage, metaSort, unit }));
  } catch {}
};
const pic = (name, cls = "") => {
  const u = eco()?.items?.[name]?.img;
  const local = ICONS[name];
  const src = local ? `/art/craft/${local}` : u || "";
  return src ? `<img class="ci ${cls}" src="${esc(src)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : `<span class="ci ci-none ${cls}">◆</span>`;
};
let ICONS = {};
const strat = (id = S.strat) => STRATS.find((s) => s.id === id) ?? STRATS[0];
const stripN = (id) => id.replace(/\d+$/, "");

async function ensure() {
  loading ??= Promise.all([fetch("/juice/game.json").then((r) => { if (!r.ok) throw new Error("Não achei os dados do atlas (data/juice/game.json)."); return r.json(); }), fetch("/craft/icons.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}))]).then(([g, ic]) => {
    G = g;
    ICONS = ic;
    G.adj = {};
    for (const [a, b] of G.edges) if (G.nodes[a] && G.nodes[b]) {
      (G.adj[a] ??= []).push(b);
      (G.adj[b] ??= []).push(a);
    }
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || "null");
      if (d) Object.assign(S, d, { temple: { ...S.temple, ...(d.temple ?? {}) } });
      // plano da versão antiga: a casa da entrada era fixa e agora faz parte do tabuleiro
      if (d?.temple && !d.temple.v && Object.keys(S.temple.cells).length && !S.temple.cells["4,8"]) S.temple.cells["4,8"] = { r: "path" };
      S.temple.v = 2;
    } catch {}
  }).catch((e) => {
    loading = null;
    throw e;
  });
  await loading;
  await loadGenesis();
  if (!ctx.state.economy) await ctx.loadEconomy();
}

// ---------- árvore ----------
// caminho mais curto até cada nó escolhido, na ordem recomendada: diz quantos pontos custa chegar lá
function routeTo(s) {
  const nodes = Object.entries(G.nodes).filter(([, n]) => n.t === s.tree);
  const root = nodes.find(([, n]) => n.k === "R")?.[0];
  if (!root) return null;
  const taken = new Set([root]);
  const at = {};
  for (const [name] of s.nodes) {
    const goal = nodes.find(([, n]) => n.n === name)?.[0];
    if (!goal || taken.has(goal)) {
      if (goal) at[goal] = taken.size - 1;
      continue;
    }
    const prev = new Map([...taken].map((t) => [String(t), null]));
    const q = [...taken].map(String);
    while (q.length && !prev.has(goal)) {
      const c = q.shift();
      for (const x of (G.adj[c] ?? []).map(String)) if (!prev.has(x) && G.nodes[x]?.t === s.tree) {
        prev.set(x, c);
        q.push(x);
      }
    }
    if (!prev.has(goal)) continue;
    for (let c = goal; c && !taken.has(c); c = prev.get(c)) taken.add(c);
    at[goal] = taken.size - 1;
  }
  return { taken, at, points: taken.size - 1, total: nodes.length - 1 };
}
const TREE_PT = { Core: "Núcleo", Expedition: "Expedition", Delirium: "Delirium", Abyss: "Abyss", Incursion: "Templo", Breach: "Breach", Ritual: "Ritual" };
function treeSvg(tree, s, big = false) {
  const list = Object.entries(G.nodes).filter(([, n]) => n.t === tree);
  const xs = list.map(([, n]) => n.x);
  const ys = list.map(([, n]) => n.y);
  const pad = 130;
  const box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2];
  const r = s && s.tree === tree ? routeTo(s) : null;
  const order = new Map((s?.tree === tree ? s.nodes : []).map(([n], i) => [n, i + 1]));
  const skip = new Set((s?.tree === tree ? s.skip : []).map(([n]) => n));
  const rad = { K: 62, N: 50, S: 30, R: 44 };
  const has = (id) => r?.taken.has(id);
  return `<svg class="atlas ${big ? "big" : ""}" viewBox="${box.join(" ")}" data-box="${box.join(" ")}" role="img" aria-label="Árvore ${TREE_PT[tree]}">
    <g class="at-e">${G.edges.filter(([a, b]) => G.nodes[a]?.t === tree && G.nodes[b]?.t === tree).map(([a, b]) => `<line x1="${G.nodes[a].x}" y1="${G.nodes[a].y}" x2="${G.nodes[b].x}" y2="${G.nodes[b].y}" class="${has(String(a)) && has(String(b)) ? "on" : ""}"/>`).join("")}</g>
    ${list.map(([id, n]) => {
      const o = order.get(n.n);
      const cr = rad[n.k];
      return `<g class="at-n k-${n.k} ${o ? "pick" : has(id) ? "path" : ""} ${skip.has(n.n) ? "skip" : ""} ${S.sel === id ? "sel" : ""}" data-node-id="${id}" ${big && n.k !== "R" ? 'tabindex="0"' : ""} transform="translate(${n.x} ${n.y})"><circle r="${cr}"/>${n.i && n.k !== "S" ? `<clipPath id="c${big ? "b" : "s"}${id}"><circle r="${cr - 6}"/></clipPath><image href="https://cdn.poe2db.tw/image/${esc(n.i)}.webp" x="${-cr}" y="${-cr}" width="${cr * 2}" height="${cr * 2}" clip-path="url(#c${big ? "b" : "s"}${id})" onerror="this.remove()"/>` : ""}${o ? `<g class="at-num" transform="translate(${cr * 0.75} ${-cr * 0.75})"><circle r="32"/><text dy="13">${o}</text></g>` : ""}</g>`;
    }).join("")}</svg>`;
}
const nodeInfo = (id, s) => {
  const n = G.nodes[id];
  if (!n) return "";
  const why = s?.nodes.find(([x]) => x === n.n)?.[1] ?? s?.skip.find(([x]) => x === n.n)?.[1];
  return `<b>${esc(n.n)}</b><small>${{ K: "escolha (abre opções no jogo)", N: "notável", S: "ponto pequeno", R: "início" }[n.k]}</small>${why ? `<p>${esc(why)}</p>` : ""}${n.s.length ? `<div class="en">${n.s.map(esc).join("<br>")}</div>` : ""}`;
};

// ---------- telas ----------
const TABS = [["start", "Começo"], ["meta", "Meta"], ["strat", "Estratégias"], ["tree", "Árvore do Atlas"], ["check", "Conferir mapa"], ["temple", "Templo"], ["genesis", "Genesis Tree"], ["farm", "Meu farm"]];
const tabsHtml = () => `<div class="tabs tool-tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${S.tab === k}" class="tab ${S.tab === k ? "active" : ""}" data-jc="tab" data-v="${k}">${l}${k === "farm" && S.session ? '<i class="dot-live" title="Sessão aberta"></i>' : ""}</button>`).join("")}</div>`;
const measured = (id) => {
  const l = (S.farm ?? []).filter((x) => x.strategy === id);
  return l.length ? summarize(l) : null;
};
function stratHtml() {
  const s = strat();
  const r = s.tree ? routeTo(s) : null;
  const m = measured(s.id);
  const drops = s.drops.map((d) => ({ d, ex: priceOf(d), ch: eco()?.items?.[d]?.change })).sort((a, b) => (b.ex ?? 0) - (a.ex ?? 0));
  const top = Math.max(...drops.map((x) => x.ex ?? 0), 1);
  const wants = s.way?.want ?? [];
  return `${tabsHtml()}<div class="st-grid"><nav class="st-list" aria-label="Estratégias">${[...STRATS].sort((a, b) => a.meta.tier.replace("S", "0").localeCompare(b.meta.tier.replace("S", "0"))).map((x) => {
    const mm = measured(x.id);
    return `<button class="st-card ${x.id === s.id ? "on" : ""}" data-jc="strat" data-v="${x.id}" aria-current="${x.id === s.id}">${pic(x.icon)}<span><b>${esc(x.name)}</b><small>${tierHtml(x.meta.tier)} Investimento ${x.invest}${S.active === x.id ? ' · <em>em uso</em>' : ""}${mm?.perHour != null ? ` · seu: ${n1(mm.perHour)} ex/h` : ""}</small></span></button>`;
  }).join("")}</nav>
  <article class="st-main">
    <header class="stage panel st-head"><div class="st-title">${pic(s.icon, "xl")}<div><h2>${esc(s.name)}</h2><p>${esc(s.pitch)}</p></div></div>
      <dl class="st-facts"><div><dt>Investimento</dt><dd>${esc(s.invest)}</dd></div><div><dt>Build</dt><dd>${esc(s.build)}</dd></div><div><dt>Quando</dt><dd>${esc(s.when)}</dd></div>${r ? `<div><dt>Pontos no atlas</dt><dd>${r.points} de ${r.total}</dd></div>` : ""}</dl>
      <div class="row"><button class="btn ${S.active === s.id ? "ghost" : "gold"}" data-jc="use">${S.active === s.id ? "✓ Em uso" : "Usar esta estratégia"}</button><button class="btn ghost" data-jc="session" data-v="${s.id}">Começar a medir o farm</button>${s.tree === "Breach" ? '<button class="btn ghost" data-jc="tab" data-v="genesis">Planejar a Genesis Tree</button>' : s.tree === "Incursion" ? '<button class="btn ghost" data-jc="tab" data-v="temple">Gerar um templo</button>' : ""}</div></header>
    ${metaBox(s)}
    <section class="stage panel"><div class="section-title">Por que dá dinheiro</div><p class="lead">${esc(s.pays)}</p>
      <div class="drops">${drops.map((x) => `<div class="dp">${pic(x.d)}<span>${esc(x.d)}</span><i class="d-bar"><u style="width:${x.ex ? Math.max(2, (Math.log10(1 + x.ex) / Math.log10(1 + top)) * 100) : 0}%"></u></i><b>${money(x.ex, { small: true })}</b><small class="${x.ch > 0 ? "ok-txt" : x.ch < 0 ? "bad-txt" : ""}" title="Variação em 7 dias">${x.ch ? `${x.ch > 0 ? "▲" : "▼"} ${Math.abs(x.ch) > 999 ? ">999" : Math.abs(x.ch)}%` : ""}</small></div>`).join("")}</div>
      <p class="muted small">Preço de mercado de cada item; não é a chance de cair, que o jogo não publica. ${priceNote()}</p></section>
    <section class="stage panel"><div class="section-title">Passo a passo</div><ol class="how">${s.steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></section>
    ${s.nodes.length ? `<section class="stage panel"><div class="sec-h"><div class="section-title">Árvore do Atlas</div><button class="btn small ghost" data-jc="gotree" data-v="${s.tree}">Ver em tela cheia</button></div><div class="tree-2"><div class="tree-box">${treeSvg(s.tree, s)}</div><ol class="node-ol">${s.nodes.map(([n, w]) => { const id = Object.entries(G.nodes).find(([, x]) => x.n === n && x.t === s.tree)[0]; return `<li data-node-ref="${id}"><div><b>${esc(n)}</b><p>${esc(w)}</p></div><small>${r.at[id] ?? "?"} pts</small></li>`; }).join("")}${s.skip.map(([n, w]) => `<li class="skip"><div><b>${esc(n)}</b><p>${esc(w)}</p></div><small>cuidado</small></li>`).join("")}</ol></div><p class="muted small">“pts” é quantos pontos você já terá gasto ao chegar no nó, seguindo a ordem pelo caminho mais curto.</p></section>` : ""}
    ${s.way || s.tablets.length ? `<section class="stage panel"><div class="section-title">Tablets e waystone</div><div class="tw"><div><h4>Tablets</h4><p>${esc(s.tabletNote)}</p>${s.tablets.map(([id, w]) => { const t = G.tablets.find((x) => x.id === id); return `<div class="tab-mod w${w}"><i title="${{ 3: "prioridade", 2: "bom", 1: "se vier" }[w]}">${{ 3: "prioridade", 2: "bom", 1: "se vier" }[w]}</i><span>${esc(t.t)}</span></div>`; }).join("")}</div>
      ${s.way ? `<div><h4>Waystone</h4><p><b>${esc(s.way.tier)}.</b> ${esc(s.way.note)}</p>${wants.map((w) => `<div class="tab-mod w3"><i>procure</i><span>${esc(REWARD_PT[w])}</span></div>`).join("")}${(s.way.des ?? []).map((d) => `<div class="tab-mod w2"><i>desecrado</i><span>${esc(WAY_PT[d])}</span></div>`).join("")}<div class="slots3"><b>Quantos tablets cabem?</b><span>0 a 2 mods na waystone: 1</span><span>3 a 5 mods: 2</span><span>6 ou mais: 3</span></div></div>` : ""}</div></section>` : ""}
    ${(s.more ?? []).map((b) => `<section class="stage panel"><div class="section-title">${esc(b.t)}</div><dl class="more">${b.rows.map(([a, d]) => `<div><dt>${esc(a)}</dt><dd>${esc(d)}</dd></div>`).join("")}</dl></section>`).join("")}
    <section class="stage panel"><div class="section-title">Erros que custam caro</div><ul class="errs">${s.errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>
    ${m ? `<section class="stage panel"><div class="section-title">O que você já mediu</div>${statRow(m)}</section>` : ""}
    <div class="srcs"><b>Fontes</b> conferidas em ${CHECKED}: efeitos dos nós e mods no client ${esc(G.version)}; estratégia em ${s.src.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join(" · ")}. É opinião de quem joga, não garantia de lucro: meça na aba Meu farm.</div>
  </article></div>`;
}

function treeHtml() {
  const s = strat(S.active ?? S.strat);
  const tree = S.tree ?? s.tree ?? "Core";
  const use = s.tree === tree ? s : null;
  const r = use ? routeTo(use) : null;
  return `${tabsHtml()}<div class="tree-top"><div class="seg">${Object.entries(TREE_PT).map(([k, l]) => `<button class="${k === tree ? "on" : ""}" data-jc="tree" data-v="${k}">${l}</button>`).join("")}</div><div class="tree-leg">${use ? `<span><i class="l-pick"></i>Escolhidos em “${esc(use.name.split(":")[0])}”, na ordem</span><span><i class="l-path"></i>Caminho: ${r.points} pontos</span>` : `<span>Escolha a árvore da sua estratégia pra ver o caminho.</span>`}</div></div>
    <div class="tree-full panel"><div class="tree-pan" id="jc-pan">${treeSvg(tree, use, true)}</div><aside class="tree-side" id="jc-node">${S.sel && G.nodes[S.sel]?.t === tree ? nodeInfo(S.sel, use) : '<p class="muted">Clique num nó pra ver o que ele faz. Role pra dar zoom, arraste pra mover.</p>'}</aside><div class="tree-zoom"><button class="btn icon" data-jc="zoom" data-v="0.75" aria-label="Aproximar">+</button><button class="btn icon" data-jc="zoom" data-v="1.33" aria-label="Afastar">−</button><button class="btn icon" data-jc="zoom" data-v="0" aria-label="Ver tudo">⤢</button></div></div>`;
}

// ---------- conferir ----------
const RULE = [["ok", "rodo"], ["care", "cuidado"], ["no", "não rodo"]];
const ruleOf = (w) => S.rules[stripN(w.id)] ?? ((DANGER[stripN(w.id)] ?? 1) >= 3 ? "care" : "ok");
// números viram "#", pra casar o texto colado com o mod do client
// (e "an additional Shrine" casa com "2 additional Shrines")
const norm = (l) => l.toLowerCase().replace(/\ban additional\b/, "1 additional").replace(/\(-?\d+(?:\.\d+)?-+-?\d+(?:\.\d+)?\)|\d+(?:\.\d+)?/g, "#").replace(/[+-]#/g, "#").replace(/\s*\((?:implicit|desecrated|fractured|enchant)\)\s*$/, "").replace(/\b([a-z]{3,})s\b/g, "$1").trim();
export const useGame = (g) => (G = g);
export function readPaste(text) {
  const lines = text.replace(/\r/g, "").split("\n").map((l) => l.trim().replace(/(\d)\(-?[\d.]+-+-?[\d.]+\)/g, "$1")).filter((l) => l && !/^\{.*\}$/.test(l)); // com Alt vem a faixa do mod junto do número
  const isTablet = lines.some((l) => /Tablet$/i.test(l)) || lines.some((l) => /uses? remaining/i.test(l));
  const isWay = !isTablet && lines.some((l) => /Waystone/i.test(l));
  const have = new Set(lines.map(norm));
  if (isWay) return { kind: "way", hits: G.waystone.filter((w) => w.bad.length && have.has(norm(w.bad[0]))), tier: Number(/Waystone \(Tier (\d+)\)/i.exec(text)?.[1] ?? /Waystone Tier:\s*(\d+)/i.exec(text)?.[1]) || null, corrupted: lines.includes("Corrupted") };
  if (isTablet) return { kind: "tablet", hits: G.tablets.filter((t) => t.t.split("\n").every((l) => have.has(norm(l)))), said: Object.fromEntries(G.tablets.map((t) => [t.id, t.t.split("\n").map((l) => lines.find((x) => norm(x) === norm(l)) ?? l).join("\n")])), type: /(\w+) (?:Precursor )?Tablet/i.exec(text)?.[1] ?? "", uses: Number(/(\d+) uses? remaining/i.exec(text)?.[1]) || null };
  return null;
}
// menor sequência de palavras inteiras que só aparece nesse mod: é o que vai pra busca do baú
export function fragment(text, others) {
  const rest = others.map((o) => o.toLowerCase());
  // aceita uma linha ou várias do mesmo mod: qualquer uma delas identifica o item
  const runs = [text].flat().join("|").toLowerCase().split(/[^a-z' ]+/).map((p) => p.trim().split(/\s+/).filter(Boolean)).filter((p) => p.length);
  for (let n = 1; n <= 8; n++) {
    const ok = [];
    for (const w of runs) for (let i = 0; i + n <= w.length; i++) {
      const f = w.slice(i, i + n).join(" ");
      if (f.length >= 6 && !rest.some((o) => o.includes(f))) ok.push(f);
    }
    if (ok.length) return ok.sort((a, b) => a.length - b.length)[0];
  }
  return runs.map((w) => w.join(" ")).sort((a, b) => b.length - a.length)[0] ?? "";
}
function regexes() {
  const s = strat(S.active ?? S.strat);
  const ways = G.waystone.filter((w) => w.bad.length);
  const no = ways.filter((w) => ruleOf(w) === "no");
  const avoid = no.map((w) => fragment(w.bad, ways.filter((x) => x !== w).map((x) => x.bad.join(" ")).concat(["waystones found in area", "rarity of items found", "pack size", "magic and rare monsters", "monster modifiers", "effectiveness", "waystone tier", "item level", "revives available", "can be used in a map device, allowing you to enter a map. waystones can only be used once."])));
  const tw = s.tablets.filter(([, w]) => w >= 2).map(([id]) => G.tablets.find((t) => t.id === id));
  const want = tw.map((t) => fragment(t.t.split("\n")[0], G.tablets.filter((x) => x !== t).map((x) => x.t)));
  // mods que o texto não separa: tirar um tira o outro junto, e a tela avisa
  const clash = no.map((w, i) => [w, ways.filter((x) => x !== w && ruleOf(x) !== "no" && x.bad.join("|").toLowerCase().includes(avoid[i]))]).filter(([, l]) => l.length);
  return { clash, avoid: avoid.length ? `"!${avoid.join("|")}"` : "", want: want.length ? `"${want.join("|")}"` : "", s };
}
// Cada tablet vale pela mecânica dele, não pela estratégia que está em uso.
const MECH = { Breach: ["Breach", "breach"], Ritual: ["Ritual", "ritual"], Delirium: ["Delirium", "delirium"], Abyss: ["Abyss", "abyss"], Incursion: ["Vaal Beacons", "templo"], Expedition: ["Expedition", "expedicao"], Boss: ["chefe de mapa", null] };
export function judgeTablet(r, active) {
  const own = r.hits.find((h) => !h.for.includes("Todas"))?.for[0];
  const key = own ?? (MECH[r.type] ? r.type : { Overseer: "Boss", Temple: "Incursion" }[r.type]) ?? null;
  const [mech, id] = MECH[key] ?? [null, active.id];
  const st = STRATS.find((x) => x.id === id && x.tablets.length) ?? null, w = new Map(st?.tablets ?? []);
  const pts = r.hits.reduce((t, h) => t + (w.get(h.id) ?? 0), 0);
  // só mods gerais e nenhum deles pesa na estratégia: não é um tablet ruim, é um tablet neutro
  const use = !mech && !pts ? null : st;
  const name = mech ?? "esta estratégia";
  return {
    mech, w, pts, strat: use, other: !!mech && !!use && use.id !== active.id,
    lab: pts >= 5 ? ["ok", `Ótimo pra ${name}.`] : pts >= 3 ? ["ok", `Serve pra ${name}.`] : pts ? ["mid", `Ajuda pouco em ${name}.`] : ["bad", `Fraco pra ${name}.`],
    tag: (h) => ({ 3: "prioridade", 2: "bom", 1: "se vier" })[w.get(h.id)] ?? (h.for.includes("Todas") ? "geral" : h.for.includes(key) ? "sem nota" : "não ajuda"),
  };
}
function checkResult() {
  const s = strat(S.active ?? S.strat);
  if (!S.paste.trim()) return '<div class="empty slim">O resultado aparece aqui assim que você colar.</div>';
  const r = readPaste(S.paste);
  if (!r) return '<div class="warn-box">Não reconheci. Cole o texto inteiro de uma waystone ou de um tablet, com o jogo em inglês.</div>';
  if (r.kind === "tablet") {
    const j = judgeTablet(r, s), list = r.hits.map((h) => `<div class="tab-mod w${j.w.get(h.id) ?? 0}"><i>${j.tag(h)}</i><span>${esc(r.said[h.id] ?? h.t).replace(/\n/g, "<br>")}</span></div>`).join("");
    if (!r.hits.length) return '<div class="verdict mid"><b>Nenhum mod conhecido.</b> Se ele ainda não foi identificado, identifique antes.</div>';
    if (!j.strat) return `<div class="verdict mid"><b>${j.mech ? `É de ${j.mech}.` : "Só tem mods gerais."}</b> ${j.mech ? "Pra essa mecânica o Codex ainda não dá nota aos mods." : "Eles valem em qualquer mapa."}</div>${list}`;
    const k = r.hits.filter((h) => j.w.get(h.id)).length;
    return `<div class="verdict ${j.lab[0]}"><b>${j.lab[1]}</b> ${k} de ${r.hits.length} mods ${k === 1 ? "ajuda" : "ajudam"} em “${esc(j.strat.name)}”.</div>${j.other ? `<p class="muted small">Sua estratégia em uso é “${esc(s.name)}”. Este tablet é de ${j.mech}, então a nota é pra quem roda ${j.mech}.</p>` : ""}${list}`;
  }
  const no = r.hits.filter((h) => ruleOf(h) === "no");
  const care = r.hits.filter((h) => ruleOf(h) === "care");
  const sum = {};
  for (const h of r.hits) for (const [k, v] of Object.entries(h.good)) sum[k] = (sum[k] ?? 0) + v;
  const n = r.hits.length;
  const v = no.length ? ["bad", "Não rode.", `Tem ${no.length === 1 ? "um mod que você marcou" : `${no.length} mods que você marcou`} como “não rodo”.`] : care.length > 1 ? ["mid", "Dá, com cuidado.", `${care.length} mods perigosos juntos somam risco.`] : ["ok", "Pode rodar.", care.length ? "Um mod pede atenção." : "Nada que você tenha marcado como perigoso."];
  return `<div class="verdict ${v[0]}"><b>${v[1]}</b> ${v[2]}</div><div class="sum">${Object.entries(sum).sort((a, b) => (s.way?.want.includes(b[0]) ?? 0) - (s.way?.want.includes(a[0]) ?? 0)).map(([k, x]) => `<div class="${s.way?.want.includes(k) ? "want" : ""}"><b>+${x}%</b><span>${REWARD_PT[k]}</span></div>`).join("")}</div>
    <p class="muted small">${n} ${n === 1 ? "mod" : "mods"}: cabem <b>${n >= 6 ? 3 : n >= 3 ? 2 : 1}</b> ${n >= 3 ? "tablets" : "tablet"}.${n < 6 && !r.corrupted ? " Ela ainda aceita mods: Exalt dá mais recompensa e mais perigo." : ""} A soma usa só os números que o jogo escreve em cada mod.</p>
    ${r.hits.map((h) => `<div class="wm r-${ruleOf(h)}"><i>${RULE.find(([k]) => k === ruleOf(h))[1]}</i><div><b>${esc(WAY_PT[stripN(h.id)])}</b><small>${h.bad.map(esc).join(" / ")}</small></div></div>`).join("")}`;
}
function checkHtml() {
  const s = strat(S.active ?? S.strat);
  const rx = regexes();
  const list = G.waystone.slice().sort((a, b) => a.des - b.des || (DANGER[stripN(b.id)] ?? 1) - (DANGER[stripN(a.id)] ?? 1));
  const row = (w) => `<div class="rule"><div><b>${esc(WAY_PT[stripN(w.id)])}</b><small>${w.bad.map(esc).join(" / ")}</small></div><div class="seg mini" role="group" aria-label="${esc(WAY_PT[stripN(w.id)])}">${RULE.map(([k, l]) => `<button class="${ruleOf(w) === k ? `on ${k}` : ""}" aria-pressed="${ruleOf(w) === k}" data-jc="rule" data-id="${stripN(w.id)}" data-v="${k}">${l}</button>`).join("")}</div></div>`;
  return `${tabsHtml()}<div class="ck-grid"><div class="ck-l"><section class="stage panel"><div class="section-title">Cole a waystone ou o tablet</div><p class="muted small">No jogo, passe o mouse no item e aperte <kbd>Ctrl</kbd>+<kbd>C</kbd>. ${window.codexApp ? "O Codex lê sozinho." : "Aqui, <kbd>Ctrl</kbd>+<kbd>V</kbd>."}</p><textarea rows="7" data-jci="paste" placeholder="Item Class: Waystones…" spellcheck="false">${esc(S.paste)}</textarea><div id="jc-res">${checkResult()}</div></section>
    <section class="stage panel"><div class="section-title">Busca pronta pro baú</div><p class="muted small">Cole na busca do baú (Ctrl+F). O jogo acende só o que passa.</p>
      ${rx.avoid ? `<div class="rxb"><b>Waystones sem os mods que você não roda</b><code>${esc(rx.avoid)}</code><button class="btn small gold" data-jc="copy" data-v="${esc(rx.avoid)}">Copiar</button>${rx.avoid.length > 250 ? '<small class="bad-txt">Passou de 250 caracteres: o jogo corta. Tire um dos “não rodo”.</small>' : ""}${rx.clash.map(([w, l]) => `<small>Tirar “${esc(WAY_PT[stripN(w.id)])}” também esconde “${l.map((x) => esc(WAY_PT[stripN(x.id)])).join("”, “")}”: o texto do jogo é igual.</small>`).join("")}</div>` : '<div class="note-box">Marque ao lado algum mod como “não rodo” pra gerar a busca de waystones.</div>'}
      ${rx.want ? `<div class="rxb"><b>Tablets bons pra “${esc(s.name.split(":")[0])}”</b><code>${esc(rx.want)}</code><button class="btn small gold" data-jc="copy" data-v="${esc(rx.want)}">Copiar</button></div>` : ""}</section></div>
    <section class="stage panel"><div class="section-title">O que a sua build aguenta</div><p class="muted small">Marque uma vez; vale pra toda waystone que você colar. Reflita o que já te matou.</p><div class="rules-l">${list.filter((w) => !w.des).map(row).join("")}<div class="fam-sep">Mods de desecração (Preserved Vertebrae)</div>${list.filter((w) => w.des && DANGER[stripN(w.id)]).map(row).join("")}</div></section></div>`;
}

// ---------- meu farm ----------
export function summarize(list) {
  const t = list.reduce((a, x) => ({ maps: a.maps + x.maps, min: a.min + x.minutes, cost: a.cost + x.costEx, gain: a.gain + x.drops.reduce((s, d) => s + d.qty * d.ex, 0), timedNet: a.timedNet + (x.minutes ? x.drops.reduce((s, d) => s + d.qty * d.ex, 0) - x.costEx : 0) }), { maps: 0, min: 0, cost: 0, gain: 0, timedNet: 0 });
  const net = t.gain - t.cost;
  // por hora só com sessões cronometradas: misturar as sem tempo inflaria o número
  return { ...t, net, perMap: t.maps ? net / t.maps : 0, perHour: t.min ? t.timedNet / (t.min / 60) : null, n: list.length };
}
const signed = (v) => (v == null ? "—" : `${v < 0 ? "−" : ""}${money(Math.abs(v))}`);
const statRow = (m) => `<div class="stats4"><div><small>Lucro por hora</small><b class="${m.perHour < 0 ? "bad-txt" : ""}">${signed(m.perHour)}</b></div><div><small>Lucro por mapa</small><b class="${m.perMap < 0 ? "bad-txt" : ""}">${signed(m.perMap)}</b></div><div><small>Mapas medidos</small><b>${n1(m.maps, 0)}</b></div><div><small>Lucro total</small><b class="${m.net < 0 ? "bad-txt" : ""}">${signed(m.net)}</b></div></div>`;
const elapsed = () => (S.session ? Math.floor((Date.now() - S.session.start) / 1000) : 0);
const clock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const newForm = (o = {}) => ({ strategy: S.active ?? S.strat, maps: "", minutes: "", deaths: "", tier: S.lastTier ?? "", costEx: "", other: "", drops: [], note: "", ...o });
// gasto e outros ganhos podem ser digitados em Divine; no disco fica sempre em Exalted
const OTHER = "Outros itens";
const unitEx = () => (S.unit === "div" ? priceOf("Divine Orb") || 1 : 1);
const shown = (ex) => (ex === "" || ex == null ? "" : Math.round((Number(ex) / unitEx()) * 100) / 100);
function farmHtml() {
  const list = S.farm ?? [];
  const F = (S.form ??= newForm());
  const by = STRATS.map((s) => ({ s, m: measured(s.id) })).filter((x) => x.m).sort((a, b) => (b.m.perHour ?? -1e9) - (a.m.perHour ?? -1e9));
  const best = Math.max(...by.map((x) => x.m.perHour ?? 0), 1);
  const sum = F.drops.reduce((t, d) => t + d.qty * (d.ex ?? 0), 0) + (Number(F.other) || 0);
  const u = S.unit === "div" ? "div" : "ex";
  return `${tabsHtml()}<div class="view-head"><div class="vh-text"><div class="vh-kicker">Meu farm</div><h3 class="vh-title">Qual estratégia rende mais pra você?</h3><div class="vh-sub">Guia nenhum sabe a sua velocidade. Meça pelo menos 10 mapas de cada e compare com o relato de quem publicou.</div></div></div>
    ${S.session ? `<section class="stage panel sess"><div><small>Medindo ${esc(strat(S.session.strategy).name)}</small><b id="jc-clock">${clock(elapsed())}</b></div><div><small>Mapas</small><div class="count"><button class="btn icon" data-jc="map" data-v="-1" aria-label="Tirar um mapa">−</button><b>${S.session.maps}</b><button class="btn gold" data-jc="map" data-v="1">+1 mapa</button></div></div><div><small>Mortes</small><div class="count"><button class="btn icon" data-jc="death" data-v="-1" aria-label="Tirar uma morte">−</button><b>${S.session.deaths ?? 0}</b><button class="btn" data-jc="death" data-v="1">+1 morte</button></div></div><div class="row"><button class="btn gold" data-jc="stop">Terminar e lançar o que caiu</button><button class="btn ghost" data-jc="drop">Descartar</button></div></section>` : ""}
    <div class="fm-grid"><section class="stage panel"><div class="section-title">${F.id ? "Editar sessão" : "Lançar uma sessão"}</div>
      <label class="field">Estratégia<select data-jcf="strategy" style="width:100%">${STRATS.map((s) => `<option value="${s.id}" ${s.id === F.strategy ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
      <div class="tf tf4"><label class="field">Mapas<input type="number" min="0" value="${F.maps}" data-jcf="maps"></label><label class="field">Minutos<input type="number" min="0" value="${F.minutes}" data-jcf="minutes"></label><label class="field">Mortes<input type="number" min="0" value="${F.deaths}" data-jcf="deaths"></label><label class="field">Tier<input type="number" min="0" max="16" value="${F.tier}" data-jcf="tier"></label></div>
      <div class="tf3"><label class="field">Gasto total<input type="number" min="0" step="any" value="${shown(F.costEx)}" data-jcf="costEx"></label><label class="field" title="Tudo que você vendeu ou vai vender e não quer lançar um por um">Outros ganhos<input type="number" min="0" step="any" value="${shown(F.other)}" data-jcf="other"></label><div class="field"><span>Em</span><div class="seg" role="group" aria-label="Moeda dos valores">${[["ex", "Ex"], ["div", "Div"]].map(([k, l]) => `<button type="button" class="${u === k ? "on" : ""}" aria-pressed="${u === k}" data-jc="unit" data-v="${k}">${l}</button>`).join("")}</div></div></div>
      <div class="slot-h"><b>O que caiu</b><span>soma ${money(sum, { small: true })}</span></div>
      <div class="chips">${strat(F.strategy).drops.filter((d) => !F.drops.some((x) => x.name === d)).slice(0, 7).map((d) => `<button class="chip" data-jc="add" data-v="${esc(d)}">${pic(d)} ${esc(d)}</button>`).join("")}</div>
      <div class="dsearch"><input type="search" placeholder="Outro item da economia" value="${esc(S.dropQ)}" data-jci="dropQ" aria-label="Procurar item"><div id="jc-sug">${sugHtml()}</div></div>
      <div class="dlist">${F.drops.map((d, i) => `<div class="dl">${pic(d.name)}<span>${esc(d.name)}</span><input type="number" min="0" value="${d.qty}" data-jcq="${i}" style="width:86px" aria-label="Quantidade de ${esc(d.name)}"><b>${money(d.qty * (d.ex ?? 0), { small: true })}</b><button class="x" data-jc="rmdrop" data-v="${i}" aria-label="Tirar">✕</button></div>`).join("") || '<p class="muted small">Clique nos itens acima ou procure. O preço de hoje fica gravado junto.</p>'}</div>
      <div class="row"><button class="btn gold grow" data-jc="savefarm" ${F.maps > 0 ? "" : "disabled"}>${F.id ? "Salvar mudança" : "Guardar sessão"}</button>${F.id || F.drops.length ? '<button class="btn ghost" data-jc="reset">Limpar</button>' : ""}</div>${!S.session && !F.id ? `<button class="btn ghost wide-btn" style="margin-top:12px" data-jc="session" data-v="${F.strategy}">Ou começar agora, com cronômetro</button>` : ""}</section>
    <div><section class="stage panel"><div class="section-title">Comparação</div>${by.length ? `<div class="cmp">${by.map((x) => `<div class="cmp-r"><div class="cmp-n">${pic(x.s.icon)}<span><b>${esc(x.s.name)}</b><small>${n1(x.m.maps, 0)} mapas · ${signed(x.m.perMap)} por mapa${x.m.maps < 10 ? ' · <em>amostra pequena</em>' : ""}${x.s.meta.rate ? ` · relato: ${n1(x.s.meta.rate[0], 0)}${x.s.meta.rate[1] !== x.s.meta.rate[0] ? ` a ${n1(x.s.meta.rate[1], 0)}` : ""} div/h` : ""}</small></span></div><i><u class="${x.m.maps < 10 ? "weak" : ""}" style="width:${Math.max(0, ((x.m.perHour ?? 0) / best) * 100)}%"></u></i><b>${x.m.perHour == null ? '<span class="muted small">sem tempo</span>' : `${signed(x.m.perHour)}<small>/h</small>`}</b></div>`).join("")}</div>` : '<div class="empty slim">Sua primeira sessão aparece aqui.</div>'}</section>
      <section class="stage panel"><div class="section-title">Sessões</div>${list.length ? `<div class="tbl-wrap"><table class="fm-tbl"><thead><tr><th>Quando</th><th>Estratégia</th><th class="num">Mapas</th><th class="num">Tempo</th><th class="num">Lucro</th><th></th></tr></thead><tbody>${list.slice(0, 60).map((x) => { const m = summarize([x]); return `<tr><td>${new Date(x.date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</td><td>${esc(strat(x.strategy).name.split(":")[0])}</td><td class="num">${x.maps}</td><td class="num">${x.minutes ? `${n1(x.minutes, 0)} min` : "—"}</td><td class="num ${m.net < 0 ? "bad-txt" : ""}">${signed(m.net)}</td><td class="num"><button class="linkish" data-jc="edit" data-v="${x.id}">Editar</button> <button class="x" data-jc="del" data-v="${x.id}" aria-label="Apagar">✕</button></td></tr>`; }).join("")}</tbody></table></div>` : '<p class="muted small">Nada lançado ainda.</p>'}</section></div></div>`;
}
const sugHtml = () => {
  const q = S.dropQ.trim().toLowerCase();
  if (q.length < 2) return "";
  return Object.keys(eco()?.items ?? {}).filter((n) => n.toLowerCase().includes(q)).slice(0, 6).map((n) => `<button data-jc="add" data-v="${esc(n)}">${pic(n)}<span>${esc(n)}</span>${money(priceOf(n), { small: true })}</button>`).join("") || '<p class="muted small">A economia do poe.ninja não lista esse item.</p>';
};
const loadFarm = async () => {
  S.farm = await ctx.api("/api/farm").catch((e) => (ctx.alertBox(e.message), []));
};

// ---------- eventos ----------
const readForm = () => document.querySelectorAll("[data-jcf]").forEach((e) => {
  const k = e.dataset.jcf, v = e.value === "" ? "" : Math.max(0, Number(e.value) || 0);
  // o campo mostra arredondado: só regrava se a pessoa mexeu
  if (k === "costEx" || k === "other") { if (v !== shown(S.form[k])) S.form[k] = v === "" ? "" : v * unitEx(); } else S.form[k] = k === "strategy" ? e.value : v;
});
const ACT = {
  ...TEMPLE_ACT,
  ...GENESIS_ACT,
  tab: (v) => { S.tab = v; },
  strat: (v) => { S.strat = v; paint(); if (scrollY > 200) scrollTo({ top: 0 }); return false; },
  use: () => { S.active = S.active === S.strat ? null : S.strat; S.tree = null; },
  gotree: (v) => { S.tree = v; S.active = S.strat; S.tab = "tree"; scrollTo({ top: 0 }); },
  tree: (v) => { S.tree = v; S.sel = null; },
  zoom: (v) => { zoomBy(Number(v)); return false; },
  rule: (v, d) => { S.rules[d.id] = v; },
  copy: async (v) => { await (window.codexApp?.copy ? window.codexApp.copy(v) : navigator.clipboard.writeText(v)); ctx.alertBox("Copiado. Cole na busca do baú.", "info", 2500); return false; },
  session: async (v) => { if (S.session && S.tab === "start") { S.tab = "farm"; return; } if (S.session && !(await ctx.askConfirm("Já existe uma sessão aberta. Começar outra descarta a atual.", { okText: "Começar outra" }))) return false; S.session = { strategy: v, start: Date.now(), maps: 0, deaths: 0 }; S.tab = "farm"; scrollTo({ top: 0 }); },
  death: (v) => { S.session.deaths = Math.max(0, (S.session.deaths ?? 0) + Number(v)); },
  unit: (v) => { readForm(); S.unit = v; },
  stage: (v) => { S.stage = v; },
  mark: (v) => { (S.marks ??= {})[v] = !S.marks[v]; },
  metasort: (v) => { S.metaSort = v; },
  openstrat: (v) => { S.strat = v; S.tab = "strat"; scrollTo({ top: 0 }); },
  goto: (v) => { ctx.go(JSON.parse(v)); return false; },
  map: (v) => { S.session.maps = Math.max(0, S.session.maps + Number(v)); },
  stop: () => { S.form = newForm({ strategy: S.session.strategy, maps: S.session.maps, deaths: S.session.deaths ?? 0, minutes: Math.max(1, Math.round(elapsed() / 60)) }); S.session = null; },
  drop: async () => { if (!(await ctx.askConfirm("Descartar esta sessão sem guardar?", { okText: "Descartar", danger: true }))) return false; S.session = null; },
  add: (v) => { readForm(); const e = S.form.drops.find((d) => d.name === v); if (e) e.qty++; else S.form.drops.push({ name: v, qty: 1, ex: priceOf(v) ?? 0 }); S.dropQ = ""; },
  rmdrop: (v) => { readForm(); S.form.drops.splice(Number(v), 1); },
  savefarm: async () => { readForm(); await ctx.api("/api/farm", { method: "POST", body: { ...S.form, drops: [...S.form.drops, ...(S.form.other > 0 ? [{ name: OTHER, qty: 1, ex: S.form.other }] : [])], league: ctx.state.league } }); S.lastTier = S.form.tier; S.form = newForm({ strategy: S.form.strategy }); await loadFarm(); ctx.alertBox("Sessão guardada.", "info", 2500); },
  reset: () => { S.form = newForm(); },
  edit: (v) => { const f = structuredClone(S.farm.find((x) => x.id === v)); S.form = newForm({ ...f, deaths: f.deaths ?? "", tier: f.tier ?? "", other: f.drops.find((d) => d.name === OTHER)?.ex ?? "", drops: f.drops.filter((d) => d.name !== OTHER) }); scrollTo({ top: 0 }); },
  del: async (v) => { if (!(await ctx.askConfirm("Apagar esta sessão?", { okText: "Apagar", danger: true }))) return false; await ctx.api(`/api/farm/${v}`, { method: "DELETE" }); await loadFarm(); },
};
function zoomBy(f, cx = 0.5, cy = 0.5) {
  const svg = document.querySelector("#jc-pan svg");
  if (!svg) return;
  const o = svg.dataset.box.split(" ").map(Number);
  if (!f) { svg.classList.remove("near"); return svg.setAttribute("viewBox", o.join(" ")); }
  const b = svg.getAttribute("viewBox").split(" ").map(Number);
  const w = Math.min(o[2] * 1.2, Math.max(o[2] / 8, b[2] * f));
  const k = w / b[2];
  svg.setAttribute("viewBox", [b[0] + b[2] * (1 - k) * cx, b[1] + b[3] * (1 - k) * cy, w, b[3] * k].join(" "));
  svg.classList.toggle("near", w < o[2] * 0.7); // de perto cabem todos os nomes
  svg.style.setProperty("--z", w / o[2]);
}
const pick = (id) => {
  if (S.tab === "genesis") {
    // redesenhar não pode mexer no zoom de quem está olhando
    const view = document.querySelector("#jc-pan svg").getAttribute("viewBox");
    const near = document.querySelector("#jc-pan svg").classList.contains("near");
    const z = document.querySelector("#jc-pan svg").style.getPropertyValue("--z");
    genesisPick(id);
    save();
    paint();
    document.querySelector("#jc-pan svg").setAttribute("viewBox", view);
    document.querySelector("#jc-pan svg").classList.toggle("near", near);
    document.querySelector("#jc-pan svg").style.setProperty("--z", z || 1);
    return;
  }
  S.sel = id;
  document.querySelectorAll("#jc-pan .at-n.sel").forEach((x) => x.classList.remove("sel"));
  document.querySelector(`#jc-pan [data-node-id="${id}"]`)?.classList.add("sel");
  const s = strat(S.active ?? S.strat);
  document.getElementById("jc-node").innerHTML = nodeInfo(id, s.tree === G.nodes[id].t ? s : null);
};
export function initJuice(c) {
  ctx = c;
  initTemple({ S, esc, n1, save, paint, ctx });
  initStart({ S, esc, n1, save, paint, ctx, summarize, pic, priceOf, money, measured, tabsHtml });
  initGenesis({ S, esc, n1, pic, priceOf, money, priceNote, ctx });
  document.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-jc]");
    if (!t || t.disabled) return;
    try {
      if ((await ACT[t.dataset.jc]?.(t.dataset.v, t.dataset)) !== false) paint();
      save();
    } catch (err) {
      ctx.alertBox(err.message);
    }
  });
  document.addEventListener("input", (e) => {
    const k = e.target.dataset?.jci;
    if (k === "paste") { S.paste = e.target.value; document.getElementById("jc-res").innerHTML = checkResult(); }
    if (k === "dropQ") { S.dropQ = e.target.value; document.getElementById("jc-sug").innerHTML = sugHtml(); }
  });
  document.addEventListener("change", (e) => {
    const d = e.target.dataset ?? {};
    if (d.jct) { templeCheck(d.jct, e.target.checked); save(); later(paint); }
    if (d.jcb) { S.temple.bonus[d.jcb] = e.target.checked; save(); later(paint); }
    if (d.jcf && S.form) { readForm(); later(paint); }
    if (d.jcq !== undefined) { readForm(); S.form.drops[Number(d.jcq)].qty = Math.max(0, Number(e.target.value) || 0); later(paint); }
  });
  // colar em qualquer lugar da aba já confere
  document.addEventListener("paste", (e) => {
    if (ctx.state.view !== "juice" || S.tab !== "check" || /TEXTAREA|INPUT/.test(e.target.tagName)) return;
    const text = e.clipboardData?.getData("text") ?? "";
    if (/Item Class:/i.test(text)) { S.paste = text; paint(); }
  });
  const tip = () => document.getElementById("tooltip");
  document.addEventListener("mousemove", (e) => {
    const g = e.target.closest?.(".atlas [data-node-id], #jc-pan .gt [data-node-id]");
    const t = tip();
    if (!g || drag) { if (t.dataset.jc) { t.classList.add("hidden"); delete t.dataset.jc; } return; }
    if (t.dataset.jc !== g.dataset.nodeId) { t.dataset.jc = g.dataset.nodeId; t.innerHTML = `<div class="jt">${S.tab === "genesis" ? nodeInfoG(g.dataset.nodeId) : nodeInfo(g.dataset.nodeId, strat(S.tab === "tree" ? S.active ?? S.strat : S.strat))}</div>`; t.classList.remove("hidden"); }
    t.style.left = `${Math.min(e.clientX + 16, innerWidth - t.offsetWidth - 8)}px`;
    t.style.top = `${Math.min(e.clientY + 16, innerHeight - t.offsetHeight - 8)}px`;
  });
  let drag = null;
  document.addEventListener("pointerdown", (e) => {
    const pan = e.target.closest?.("#jc-pan");
    if (!pan || e.button) return;
    const svg = pan.querySelector("svg");
    drag = { x: e.clientX, y: e.clientY, b: svg.getAttribute("viewBox").split(" ").map(Number), svg, id: e.target.closest("[data-node-id]")?.dataset.nodeId, moved: false };
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const r = drag.svg.getBoundingClientRect();
    const k = Math.max(drag.b[2] / r.width, drag.b[3] / r.height);
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) drag.svg.setAttribute("viewBox", [drag.b[0] - dx * k, drag.b[1] - dy * k, drag.b[2], drag.b[3]].join(" "));
  });
  document.addEventListener("pointerup", () => { if (drag && !drag.moved && drag.id) pick(drag.id); drag = null; });
  document.addEventListener("keydown", (e) => { const g = e.target.closest?.("#jc-pan [data-node-id]"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(g.dataset.nodeId); } });
  document.addEventListener("wheel", (e) => {
    const pan = e.target.closest?.("#jc-pan");
    if (!pan) return;
    e.preventDefault();
    const r = pan.getBoundingClientRect();
    zoomBy(e.deltaY > 0 ? 1.15 : 0.87, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }, { passive: false });
  // passar o mouse na lista acende o nó no desenho
  document.addEventListener("mouseover", (e) => {
    const li = e.target.closest?.("[data-node-ref]");
    document.querySelectorAll(".at-n.hot").forEach((x) => x.classList.remove("hot"));
    if (li) document.querySelector(`.tree-box [data-node-id="${li.dataset.nodeRef}"]`)?.classList.add("hot");
  });
  setInterval(() => { const c2 = document.getElementById("jc-clock"); if (c2) c2.textContent = clock(elapsed()); }, 1000);
}
export const juiceChecking = () => ctx.state.view === "juice" && S.tab === "check";
export function juicePaste(text) {
  if (!readPaste(text)) return false;
  S.paste = text;
  paint();
  return true;
}
function paint() {
  if (ctx.state.view !== "juice") return;
  const c = document.getElementById("content");
  const keep = [...c.querySelectorAll(".rules-l,.st-list")].map((x) => [x.scrollTop, x.scrollLeft]);
  keepFocus(c, ["jci", "jcf", "jcq", "jcb"], () => (c.innerHTML = `<div class="juice craft">${{ start: startHtml, meta: metaHtml, strat: stratHtml, tree: treeHtml, check: checkHtml, temple: () => templeHtml(tabsHtml()), genesis: () => genesisHtml(tabsHtml()), farm: farmHtml }[S.tab]()}</div>`));
  c.querySelectorAll(".rules-l,.st-list").forEach((x, i) => keep[i] && ([x.scrollTop, x.scrollLeft] = keep[i]));
}
// ---------- overlay do aplicativo: as mesmas ações e o mesmo estado, noutra janela ----------
export const juiceReady = async () => { await ensure(); if (!S.farm) await loadFarm(); };
export async function juiceAct(d) {
  if ((await ACT[d.jc]?.(d.v, d)) !== false) paint();
  save();
}
export function juiceCheckText(text) {
  const r = readPaste(text);
  if (!r) return null;
  S.paste = text;
  paint();
  return `<h3>${r.kind === "way" ? `Waystone${r.tier ? ` tier ${r.tier}` : ""}` : `Tablet${((m) => (m ? ` de ${m}` : ""))(judgeTablet(r, strat(S.active ?? S.strat)).mech)}`}</h3>${checkResult()}`;
}
const searchOverlay = () => {
  const rx = regexes();
  const box = (t, v) => `<div class="rxb"><b>${esc(t)}</b><code>${esc(v)}</code><button class="btn small gold" data-jc="copy" data-v="${esc(v)}">Copiar</button></div>`;
  return `<p class="ov-sub">Copie e cole na busca do baú ou da loja.</p>${rx.avoid ? box("Waystones sem o que você não roda", rx.avoid) : '<p class="ov-empty">Marque os mods que você não roda em Mapas → Conferir mapa.</p>'}${rx.want ? box(`Tablets bons pra “${rx.s.name.split(":")[0]}”`, rx.want) : ""}`;
};
const farmOverlay = () => {
  if (!S.session) { const s = strat(S.active ?? S.strat); return `<p class="ov-sub">Nenhuma medição aberta.</p><button class="btn gold wide-btn" data-jc="session" data-v="${s.id}">Começar: ${esc(s.name.split(":")[0])}</button>`; }
  const m = measured(S.session.strategy);
  const t = elapsed();
  return `<p class="ov-sub">${esc(strat(S.session.strategy).name)}</p><div class="ov-clock">${clock(t)}</div><div class="ov-maps"><button class="btn icon" data-jc="map" data-v="-1" aria-label="Tirar um mapa">−</button><div><b>${S.session.maps}</b><small>${S.session.maps === 1 ? "mapa" : "mapas"}${S.session.maps ? ` · ${clock(Math.round(t / S.session.maps)).replace(/^0:/, "")} cada` : ""}</small></div><button class="btn gold" data-jc="map" data-v="1">+1</button></div><div class="ov-maps ov-deaths"><button class="btn icon" data-jc="death" data-v="-1" aria-label="Tirar uma morte">−</button><div><b>${S.session.deaths ?? 0}</b><small>${S.session.deaths === 1 ? "morte" : "mortes"}</small></div><button class="btn" data-jc="death" data-v="1">+1</button></div>${m?.perHour != null ? `<p class="ov-sub">Sua média até hoje: ${signed(m.perHour)} por hora.</p>` : ""}<button class="btn ghost wide-btn" data-ov="stop">Terminar e lançar o que caiu</button>`;
};
export const juiceOverlay = { temple: templeOverlay, genesis: genesisOverlay, search: searchOverlay, farm: farmOverlay };
export const farmPlusOne = () => { if (!S.session) return null; S.session.maps++; save(); if (S.tab === "farm") paint(); return S.session.maps; };
export const juiceGo = (tab, id) => { S.tab = tab; if (id) S.strat = id; save(); };

export async function renderJuice() {
  if (!G || !ctx.state.economy || !S.farm) {
    if (!G) document.getElementById("content").innerHTML = '<div class="empty panel"><span class="spinner"></span> carregando o atlas…</div>';
    try {
      await ensure();
      await loadFarm();
    } catch (e) {
      document.getElementById("content").innerHTML = `<div class="empty panel">${esc(e.message)}</div>`;
      return;
    }
  }
  paint();
}
