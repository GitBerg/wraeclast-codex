// Tela do Templo: gerador de plantas, tabuleiro editável e o modo “montar no jogo”.
import { ROOMS, KEYS, GOALS, evaluate, toGrid, problems, buildOrder, upText, linksWith, idxOf, keyOf, neighbours, START } from "./temple.js";

let api = null; // { S, esc, n1, save, paint, ctx }
export const initTemple = (x) => (api = x);
const T = () => {
  const t = api.S.temple;
  t.gen ??= { goal: "moeda", budget: 30, manual: 1, atziri: true, keep: true };
  t.mode ??= "edit";
  t.turn ??= true;
  return t;
};
const roman = (n) => ["", "I", "II", "III", "IV"][n];
const MEDALS = [["Quipolatl", "Sobe 1 tier de uma sala (não acumula)."], ["Uromoti", "Coloca a sala escrita nele."], ["Juatalotli", "Segura uma sala no próximo colapso."], ["Hayoxi", "Sorteia de novo uma sala restrita."], ["Estazunti", "Mais uma carta de sala restrita depois do Architect."], ["Puhuarte", "Sorteia de novo as cartas de sala comuns."], ["Zantipi", "Soma um mod de waystone ao templo."]];
const SIZES = [[14, "Pequeno"], [22, "Médio"], [30, "Grande"], [42, "Enorme"], [56, "Completo"]];
const state = () => {
  const t = T();
  const { g, man, plus } = toGrid(t.cells);
  return { g, ev: evaluate(g, { man, plus, bonus: t.bonus }), bad: problems(g) };
};
// casas que dá pra colocar agora: encostadas no que já está feito e com ligação
const placeable = (cells) => {
  const out = new Set();
  for (const [k, c] of Object.entries(cells)) {
    if (c.ok || c.r === "architect") continue;
    const i = idxOf(k);
    if (i === START || neighbours(i).some((j) => { const n = cells[keyOf(j)]; return n?.ok && linksWith(n.r, c.r); })) out.add(k);
  }
  return out;
};

export function boardHtml({ over = false } = {}) {
  const t = T();
  const { ev } = state();
  const build = over || t.mode === "build";
  const order = build ? new Map(buildOrder(t.cells).map((k, i) => [k, i + 1])) : null;
  const can = build ? placeable(t.cells) : null;
  const cell = (x, y) => {
    const k = `${x},${y}`;
    const i = y * 9 + x;
    const c = t.cells[k];
    const at = `grid-area:${y + 2}/${x + 1}`; // a linha 1 é da Atziri e a 11 da entrada
    if (!c) return `<button class="tc" style="${at}" data-jc="cell" data-v="${k}" aria-label="Casa vazia, coluna ${x + 1}, linha ${y + 1}"${build ? " disabled" : ""}><span></span></button>`;
    const R = ROOMS[c.r];
    const tip = `${R.n}${R.e ? ` · T${ev.tier[i]}: +${api.n1(ev.val[i] || R.e[ev.tier[i]])}% de ${R.e[0]}` : ""}${ev.linked[i] ? "" : " · solta: não conta"}${R.pow ? ` · energia de ${ev.power[i]} Generator${ev.power[i] === 1 ? "" : "s"}` : ""}`;
    return `<button class="tc full ${c.r} ${ev.linked[i] ? "" : "loose"} ${build ? (c.ok ? "done" : can.has(k) ? "can" : "wait") : ""} ${c.r === "path" && ev.power[i] ? "lit" : ""}" style="${at};--c:${R.c}" data-jc="${over ? "tpDone" : "cell"}" data-v="${k}" title="${api.esc(tip)}" ${build ? `aria-pressed="${!!c.ok}"` : ""}><span><b>${R.s}</b>${c.r === "path" || c.r === "architect" || c.r === "treasure" ? "" : `<small>${roman(ev.tier[i])}</small>`}${build && !c.ok && order.has(k) ? `<i>${order.get(k)}</i>` : ""}${build && c.ok ? "<i>✓</i>" : ""}</span></button>`;
  };
  return `<div class="tp-wrap ${t.turn ? "turn" : ""}"><div class="tboard"><div class="tc out queen ${ev.reach ? "ok" : ""}" title="Câmara da Atziri"><span>Atziri</span></div>${Array.from({ length: 9 }, (_, y) => Array.from({ length: 9 }, (_, x) => cell(x, y)).join("")).join("")}<div class="tc out gate" title="Entrada do templo"><span>Entrada</span></div></div></div>`;
}
const sums = (total, n = 9) => Object.entries(total).sort((a, b) => b[1] - a[1]).slice(0, n);

function genHtml() {
  const t = T();
  const G = t.gen;
  const has = Object.keys(t.cells).length;
  const cur = t.options?.length ? t.options : null;
  return `<section class="stage panel tp-gen"><div class="tp-gen-h"><div><div class="section-title">Gerador de templo</div><p>Escolha o que você quer tirar do templo. O Codex testa milhares de plantas com as regras da 1.0 e mostra as três melhores, com a ordem de montar.</p></div></div>
    <div class="goals-g" role="radiogroup" aria-label="Objetivo">${Object.entries(GOALS).map(([k, g]) => `<button type="button" role="radio" aria-checked="${G.goal === k}" class="goal-c ${G.goal === k ? "on" : ""}" data-jc="tpGoal" data-v="${k}"><b>${g.n}</b><span>${g.d}</span></button>`).join("")}</div>
    <div class="tp-opts"><div class="field"><span>Tamanho</span><div class="seg">${SIZES.map(([n, l]) => `<button type="button" class="${G.budget === n ? "on" : ""}" aria-pressed="${G.budget === n}" data-jc="tpSize" data-v="${n}" title="${n} casas">${l}</button>`).join("")}</div></div>
      <div class="field"><span>Tier das suas Spymaster e Sacrificial</span><div class="seg">${[1, 2, 3].map((n) => `<button type="button" class="${G.manual === n ? "on" : ""}" aria-pressed="${G.manual === n}" data-jc="tpManual" data-v="${n}">${roman(n)}</button>`).join("")}</div></div>
      <label class="check-line"><input type="checkbox" data-jct="atziri" ${G.atziri ? "checked" : ""}> Chegar na Atziri</label>
      <label class="check-line ${has ? "" : "off"}" title="Marque no tabuleiro o que o seu templo já tem, inclusive o Architect. O gerador constrói em volta."><input type="checkbox" data-jct="keep" ${G.keep ? "checked" : ""} ${has ? "" : "disabled"}> Manter o que já está no tabuleiro</label>
      <button class="btn gold" data-jc="tpGen" ${t.busy ? "disabled" : ""}>${t.busy ? '<span class="spinner"></span> Procurando…' : cur ? "Gerar de novo" : "Gerar templo"}</button></div>
    ${t.busy ? `<div class="tp-bar"><i id="tp-prog" style="width:${Math.round((t.prog ?? 0) * 100)}%"></i></div>` : ""}
    ${cur && !t.busy ? `<div class="tp-vars">${cur.map((o, i) => `<button type="button" class="tp-var ${t.pick === i ? "on" : ""}" data-jc="tpPick" data-v="${i}" aria-pressed="${t.pick === i}"><b>Planta ${"ABC"[i]}</b><span>${sums(o.total, 3).map(([k, v]) => `+${api.n1(v, 0)}% ${api.esc(k)}`).join("<br>")}</span><small>${o.n} casas · ${o.rooms} salas</small></button>`).join("")}</div>` : ""}</section>`;
}

function legend(st) {
  const t = T();
  const tool = ROOMS[t.tool];
  return `<section class="stage panel tp-pal"><div class="section-title">Salas</div><div class="pal">${Object.entries(ROOMS).map(([k, R]) => `<button class="pal-b ${t.tool === k ? "on" : ""}" style="--c:${R.c}" data-jc="tool" data-v="${k}" aria-pressed="${t.tool === k}"><i>${R.s}</i>${api.esc(R.n)}</button>`).join("")}<button class="pal-b ${t.tool === "erase" ? "on" : ""}" style="--c:#7a2a1f" data-jc="tool" data-v="erase"><i>✕</i>Apagar</button></div>
      <div class="pal-d">${t.tool === "erase" ? "<b>Apagar</b><p>Clique numa casa pra esvaziar.</p>" : `<b>${api.esc(tool.n)}</b><p>${api.esc(tool.d)}</p>${upText(t.tool).length ? `<p class="muted small">Sobe com: ${api.esc(upText(t.tool).join(", "))}.</p>` : ""}${tool.e && t.tool !== "treasure" ? `<p class="muted small">T1 ${tool.e[1]}% · T2 ${tool.e[2]}% · T3 ${tool.e[3]}% · T4 ${tool.e[4]}% de ${api.esc(tool.e[0])}</p>` : ""}`}</div></section>`;
}
// o que falta, sala por sala: no jogo as cartas são sorteadas, então importa saber quais aceitar
function buildList({ compact = false } = {}) {
  const t = T();
  const can = placeable(t.cells);
  const by = {};
  let done = 0, all = 0;
  for (const [k, c] of Object.entries(t.cells)) {
    if (c.r === "architect") continue;
    all++;
    if (c.ok) { done++; continue; }
    const b = (by[c.r] ??= { left: 0, now: 0 });
    b.left++;
    if (can.has(k)) b.now++;
  }
  const list = Object.entries(by).sort((a, b) => b[1].now - a[1].now || b[1].left - a[1].left);
  if (compact) {
    const now = list.filter(([, b]) => b.now), later = list.filter(([, b]) => !b.now);
    return `<div class="tp-done"><b>${done} de ${all}</b> casas prontas<div class="tp-bar"><i style="width:${all ? (done / all) * 100 : 0}%"></i></div></div>${list.length ? `<ul class="tp-need">${now.map(([r, b]) => `<li class="now"><i style="--c:${ROOMS[r].c}">${ROOMS[r].s}</i><span>${api.esc(ROOMS[r].n)}</span><small>cabe agora: ${b.now}</small><b>${b.left}</b></li>`).join("")}</ul>${later.length ? `<p class="ov-sub">Mais pra frente: ${later.map(([r, b]) => `${b.left} ${api.esc(ROOMS[r].n)}`).join(", ")}.</p>` : ""}` : '<p class="ok-txt">Templo pronto. Boa sorte lá dentro!</p>'}`;
  }
  return `<div class="tp-done"><b>${done} de ${all}</b> casas prontas<div class="tp-bar"><i style="width:${all ? (done / all) * 100 : 0}%"></i></div></div>
    ${list.length ? `<ul class="tp-need">${list.map(([r, b]) => `<li class="${b.now ? "now" : ""}"><i style="--c:${ROOMS[r].c}">${ROOMS[r].s}</i><span>${api.esc(ROOMS[r].n)}</span><small>${b.now ? `cabe agora: ${b.now}` : "ainda não encosta"}</small><b>${b.left}</b></li>`).join("")}</ul>` : '<p class="ok-txt">Templo pronto. Boa sorte lá dentro!</p>'}
    <p class="muted small">As cartas que o jogo oferece são sorteadas. Aceite qualquer uma que apareça em “cabe agora” e clique na casa correspondente quando colocar. Sem carta boa, um caminho a mais raramente atrapalha.</p>`;
}
export const templeOverlay = () => (Object.keys(T().cells).length ? `${boardHtml({ over: true })}${buildList({ compact: true })}` : '<p class="ov-empty">Nenhum templo planejado. Gere um no Codex, em Mapas → Templo.</p>');

export function templeHtml(tabs) {
  const t = T();
  const st = state();
  const n = Object.keys(t.cells).length;
  const warn = [];
  const loose = Object.entries(t.cells).filter(([k]) => !st.ev.linked[idxOf(k)]).length;
  if (loose) warn.push(`${loose} ${loose === 1 ? "casa solta não conta" : "casas soltas não contam"}. Sala só se liga a caminho ou a sala que ela melhora.`);
  for (const w of new Set(st.bad.map(([, x]) => x))) warn.push(w);
  const build = t.mode === "build";
  return `${tabs}${genHtml()}
    <div class="tp-grid"><div>${build ? `<section class="stage panel"><div class="section-title">Montando no jogo</div>${buildList()}</section>` : legend(st)}</div>
    <section class="stage panel tp-board"><div class="sec-h"><div class="seg"><button type="button" class="${build ? "" : "on"}" aria-pressed="${!build}" data-jc="tpMode" data-v="edit">Editar</button><button type="button" class="${build ? "on" : ""}" aria-pressed="${build}" data-jc="tpMode" data-v="build" ${n ? "" : "disabled"}>Montar no jogo</button></div><div class="row"><button class="btn small ghost" data-jc="tpTurn">${t.turn ? "Ver reto" : "Ver como no jogo"}</button><button class="btn small ghost" data-jc="${build ? "tpReset" : "clear"}" ${n ? "" : "disabled"}>${build ? "Desmarcar tudo" : "Limpar"}</button></div></div>${boardHtml()}
      <p class="muted small">${build ? "Os números são a ordem sugerida: primeiro o tronco, por último as pontas, que são as primeiras a cair quando o templo desmorona. Casas acesas dá pra colocar agora." : `Escolha uma sala e clique nas casas. Clicar de novo com a mesma sala ${ROOMS[t.tool]?.manual ? "sobe o tier e depois tira" : "tira"}. Caminho azulado está com energia.`}</p></section>
    <aside class="tp-side"><section class="stage panel"><div class="section-title">Bônus do templo</div>${sums(st.ev.total).length ? `<div class="sum col">${sums(st.ev.total).map(([k, v]) => `<div><b>+${api.n1(v, 0)}%</b><span>${api.esc(k)}</span></div>`).join("")}</div>` : '<p class="muted small">Coloque salas ligadas à entrada pra ver a soma, ou gere um templo.</p>'}<p class="muted small">${n} ${n === 1 ? "casa" : "casas"} · ${st.ev.kinds} tipos de sala</p></section>
      ${warn.length ? `<section class="stage panel"><div class="section-title">Atenção</div>${warn.slice(0, 6).map((w) => `<div class="warn-box">${api.esc(w)}</div>`).join("")}</section>` : ""}
      <section class="stage panel"><div class="section-title">Seus nós do atlas</div>${[["t4", "Transcendent Progress", "libera o tier 4"], ["arteries", "Efficient Arteries", "+15% nas salas com 4 salas vizinhas"], ["relays", "Power Relays", "+10% em tudo"], ["types", "Xipocado's Machinations", "+1% por tipo de sala"]].map(([k, l, d]) => `<label class="tg"><input type="checkbox" data-jcb="${k}" ${t.bonus[k] ? "checked" : ""}><span><b>${l}</b><small>${d}</small></span></label>`).join("")}<p class="muted small">O gerador também usa o que estiver marcado aqui.</p></section></aside></div>
    <div class="divider"><span>Medalhões</span></div><div class="lc-grid">${MEDALS.map(([m, d]) => `<div class="lc one"><div><b>${m}'s Medallion</b><p>${api.esc(d)}</p></div></div>`).join("")}</div>
    <div class="srcs"><b>Fontes</b> salas, tiers e quem sobe quem: <a href="https://poe2db.tw/us/Atziris_Temple" target="_blank" rel="noopener">poe2db (client 1.0)</a>; ligação das salas e alcance da energia: <a href="https://exiledb.com/tools/temple/planner" target="_blank" rel="noopener">ExileDB</a> e <a href="https://www.poe2wiki.net/wiki/Atziri's_Temple" target="_blank" rel="noopener">poe2wiki</a>. O gerador busca o maior bônus pro objetivo; quanto isso rende em moeda depende da sua build e do mercado. No jogo o caminho vem com direção fixa, então às vezes é preciso adaptar uma curva.</div>`;
}

let worker = null, seq = 0;
function summary(cells) {
  const { g, man, plus } = toGrid(cells);
  const ev = evaluate(g, { man, plus, bonus: T().bonus });
  return { cells, total: ev.total, n: Object.keys(cells).length, rooms: Object.values(cells).filter((c) => c.r !== "path" && c.r !== "architect").length };
}
export const TEMPLE_ACT = {
  tpGoal: (v) => { T().gen.goal = v; },
  tpSize: (v) => { T().gen.budget = Number(v); },
  tpManual: (v) => { T().gen.manual = Number(v); },
  tpMode: (v) => { T().mode = v; },
  tpTurn: () => { T().turn = !T().turn; },
  tpReset: () => { for (const c of Object.values(T().cells)) delete c.ok; },
  tpPick: (v) => { const t = T(); t.pick = Number(v); t.cells = structuredClone(t.options[t.pick].cells); t.mode = "edit"; },
  tpGen: async () => {
    const t = T();
    const own = Object.keys(t.cells).length;
    // plano gerado e não mexido pode ser trocado; o que a pessoa montou, só com aviso
    const generated = t.options?.[t.pick] && JSON.stringify(t.options[t.pick].cells) === JSON.stringify(t.cells);
    const keep = t.gen.keep && own && !generated;
    if (own && !keep && !generated && !(await api.ctx.askConfirm("O templo gerado substitui o que está no tabuleiro.", { okText: "Gerar" }))) return false;
    const fixed = keep ? Object.fromEntries(Object.entries(t.cells).map(([k, c]) => [k, c])) : generated ? (t.base ?? {}) : {};
    t.base = structuredClone(fixed);
    t.busy = true;
    t.prog = 0;
    api.paint();
    const id = ++seq;
    worker ??= new Worker("/temple-worker.js", { type: "module" });
    const seeds = Array.from({ length: 6 }, () => (Math.random() * 1e9) | 0);
    try {
      const res = await new Promise((ok, no) => {
        worker.onmessage = ({ data }) => { if (data.id !== id) return; if (data.done) return ok(data.done); t.prog = data.progress; const b = document.getElementById("tp-prog"); if (b) b.style.width = `${Math.round(data.progress * 100)}%`; };
        worker.onerror = (e) => { worker = null; no(new Error(e.message || "O gerador parou.")); };
        worker.postMessage({ id, seeds, ms: 9000, opts: { goal: t.gen.goal, budget: t.gen.budget, manual: t.gen.manual, atziri: t.gen.atziri, bonus: { ...t.bonus }, fixed } });
      });
      const seen = new Set();
      t.options = res.filter((r) => { const k = JSON.stringify(r.cells); return seen.has(k) ? false : seen.add(k); }).slice(0, 3).map((r) => summary(r.cells));
      t.pick = 0;
      t.cells = structuredClone(t.options[0].cells);
      t.mode = "edit";
    } finally {
      t.busy = false;
    }
  },
  tool: (v) => { T().tool = v; },
  tpDone: (k) => { const c = T().cells[k]; if (c && c.r !== "architect") c.ok ? delete c.ok : (c.ok = true); },
  cell: (k) => {
    const t = T();
    const c = t.cells;
    if (t.mode === "build") return TEMPLE_ACT.tpDone(k);
    if (t.tool === "erase") delete c[k];
    else if (c[k]?.r === t.tool) {
      if (ROOMS[t.tool].manual && (c[k].t ?? 1) < 3) c[k].t = (c[k].t ?? 1) + 1;
      else delete c[k];
    } else {
      if (t.tool === "architect") for (const x of Object.keys(c)) if (c[x].r === "architect") delete c[x];
      c[k] = { r: t.tool };
    }
  },
  clear: async () => { if (!(await api.ctx.askConfirm("Tirar todas as salas do plano?", { okText: "Limpar" }))) return false; const t = T(); t.cells = {}; t.options = null; t.base = null; t.mode = "edit"; },
};
export const templeCheck = (k, on) => { T().gen[k] = on; };
