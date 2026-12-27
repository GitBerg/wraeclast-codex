// Ficha do item: o que ele tem, o que buscar, quanto gastar. Daqui sai o craft de um item que a pessoa só tem um.
// O mesmo HTML serve no overlay (só clique, sem digitar) e na tela Craft.
import { accepted, condsOf, decide, flipSide, goals, readSheet, spaces } from "./craft-own.js";
import { CLASS_PT } from "./craft-text.js";

let x = null; // { S, gd(), eng(), esc, money, pct, icon, prices, divine, ask, api, save, repaint, start, marketMod, stopWorker }
export const initSheet = (o) => (x = o);
const F = () => x.S.sheet;
const SIDE = { prefix: ["prefixo", "prefixos", "P"], suffix: ["sufixo", "sufixos", "S"] };
const CHIPS = [5, 10, 20, 40, 80];
const short = (n) => x.esc(String(n).replace(/\n/g, " / "));
const budgetEx = () => (x.S.ownBudget ??= 10) * (x.divine() ?? 1);

export function openSheet(text, wants = []) {
  const s = readSheet(x.gd(), text); // começa pensando em vender; a build é um clique
  x.S.sheet = { ...s, text, wants, aim: "sell", at: Date.now(), res: null, busy: null, err: null, bold: false };
  x.save();
  return x.S.sheet;
}
/** O que a build pede naquele espaço chega depois: a conferência do item roda enquanto a ficha já está aberta. */
export function sheetWants(text, wants) { const f = F(); if (f?.text === text && wants.length && !f.wants?.length) { f.wants = wants; x.save(); x.repaint(); } }
function setAim(v) {
  const f = F(), old = f.rows, s = readSheet(x.gd(), f.text, { wants: v === "use" ? f.wants : [] });
  Object.assign(f, s, { aim: v });
  // o lado que a pessoa corrigiu continua valendo
  old.forEach((r, k) => { if (f.rows[k] && f.rows[k].side !== r.side && f.rows[k].twin) flipSide(x.gd(), f, r.i); });
  changed();
}
const changed = () => { const f = F(); f.res = null; f.err = null; x.save(); };
const rowHtml = (r) => r.hidden
  ? `<div class="sh-r"><span class="mr-s">${SIDE[r.side][2]}</span><span class="sh-t">${x.esc(r.text)}</span><small></small><em>revele antes</em></div>`
  : `<button type="button" class="sh-r ${r.keep ? "keep" : ""}" data-cf="shkeep" data-v="${r.i}" aria-pressed="${r.keep}" ${r.fr ? "disabled" : ""} title="Clique pra trocar entre guardar e pode sair"><span class="mr-s">${SIDE[r.side][2]}</span><span class="sh-t">${x.esc(r.text)}</span><small>${r.tier ? `T${r.tier}` : ""}</small><em>${r.fr ? "travado" : r.keep ? "guardar" : "pode sair"}</em></button>`;
const twinHtml = (r) => r.twin ? `<div class="sh-tw"><span>“${x.esc(r.text)}” existe como prefixo e como sufixo. Contei como <b>${SIDE[r.side][0]}</b>.</span><button type="button" class="btn small" data-cf="shflip" data-v="${r.i}">É ${SIDE[r.twin.side][0]}</button></div>` : "";
const pickHtml = (e, k) => `<div class="sh-p ${e.on ? "on" : ""}"><button type="button" data-cf="shpick" data-v="${k}" aria-pressed="${e.on}"><i>${e.on ? "✓" : ""}</i><span>${short(e.norm)}${e.build ? "<small> da sua build</small>" : ""}</span></button><button type="button" class="t" data-cf="shtier" data-v="${k}" ${e.on ? "" : "disabled"} title="Pior tier que serve. Clique pra mudar.">T${e.minTier}${e.minTier > e.best ? "+" : ""}</button></div>`;

function editHtml() {
  const f = F(), sp = spaces(f), g = goals(f);
  const vac = ["prefix", "suffix"].map((k) => `${sp[k].free} ${SIDE[k][sp[k].free === 1 ? 0 : 1]}`).join(" e ");
  const list = (side) => { const l = f.extra.map((e, k) => [e, k]).filter(([e]) => e.side === side); const room = sp[side].free + sp[side].swap; return l.length ? `<div><h5>${side === "prefix" ? "Prefixos" : "Sufixos"} <small>${room ? `cabem ${room}` : "sem espaço"}</small></h5>${l.map(([e, k]) => pickHtml(e, k)).join("")}</div>` : ""; };
  const has = x.divine();
  return `<h4>O que ele já tem</h4><div class="sh-l">${f.rows.map(rowHtml).join("") || '<p class="ov-tip">Sem mods ainda.</p>'}</div>${f.rows.map(twinHtml).join("")}${f.rows.some((r) => r.twin) ? '<p class="ov-tip">Pra não errar: no jogo, use <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>C</kbd> no lugar do Ctrl+C. Ele copia o tipo de cada mod.</p>' : ""}
    ${f.lost?.length ? `<div class="warn-box">Não reconheci: ${f.lost.map(x.esc).join("; ")}. Conte este espaço como ocupado.</div>` : ""}
    <p class="sh-free">Espaço vazio: <b>${vac}</b></p>
    <h4>O que serve no lugar</h4>${f.wants?.length ? `<div class="seg sh-s two" role="group" aria-label="Pra que é o item"><button type="button" class="${f.aim === "use" ? "" : "on"}" aria-pressed="${f.aim !== "use"}" data-cf="shaim" data-v="sell">Pra vender</button><button type="button" class="${f.aim === "use" ? "on" : ""}" aria-pressed="${f.aim === "use"}" data-cf="shaim" data-v="use">Pra minha build</button></div>` : ""}<p class="ov-tip">Deixe marcado tudo que você aceitaria. Quanto mais opções, maior a chance.</p><div class="sh-c">${list("prefix")}${list("suffix")}</div>
    <h4>Quanto dá pra gastar</h4><div class="sh-b"><button type="button" class="btn icon" data-cf="shbud" data-v="-" aria-label="Menos">−</button><b>${x.S.ownBudget ?? 10}<small> div</small></b><button type="button" class="btn icon" data-cf="shbud" data-v="+" aria-label="Mais">+</button><div class="seg">${CHIPS.map((n) => `<button type="button" class="${(x.S.ownBudget ?? 10) === n ? "on" : ""}" data-cf="shbud" data-v="${n}">${n}</button>`).join("")}</div></div>
    ${f.own ? "" : `<button type="button" class="sh-o ${f.redo ? "on" : ""}" data-cf="shredo" aria-pressed="${!!f.redo}"><i>${f.redo ? "✓" : ""}</i><span>Se der errado, posso pegar outra base igual</span></button>`}
    ${f.err ? `<div class="warn-box">${x.esc(f.err)}</div>` : ""}
    ${f.busy ? `<div class="pot-p"><div><i style="width:${f.busy.pct}%"></i></div><small>${x.esc(f.busy.stage)}</small></div>` : `<button type="button" class="btn gold wide-btn" data-cf="shcalc" ${g.length && has ? "" : "disabled"}>Ver o que dá pra fazer</button>${g.length ? (has ? "" : '<p class="ov-tip">Sem preços agora: preciso deles pra calcular.</p>') : '<p class="ov-tip">Não há espaço pra melhorar. Marque um mod como “pode sair”.</p>'}`}`;
}
// chance em palavras que uma pessoa usa
const big = (c) => (c > 0.99 ? "&gt;99%" : x.pct(c)); // simulação não garante 100%
const odds = (c) => (c >= 0.85 ? "quase certo" : c >= 0.6 ? "boa chance" : c >= 0.35 ? "meio a meio" : c >= 0.12 ? "difícil" : "muito difícil");
const pickRoute = (g) => { const f = F(); return g.routes.find((r) => !!r.params.safe === !f.bold) ?? g.routes[0]; };
function goalHtml(g, i) {
  const f = F();
  if (!g.routes.length) return `<div class="sh-g off"><div class="sh-gh"><div><b>${g.name}</b><small>Não achei caminho dentro do orçamento.</small></div></div></div>`;
  const r = pickRoute(g), v = g.value, gain = v == null ? null : r.chance * v - r.avg - (f.now ?? 0) * r.chance;
  return `<div class="sh-g ${r.chance >= 0.35 ? "good" : r.chance < 0.12 ? "low" : ""}"><div class="sh-gh"><div><b>${g.name}</b><small>${g.note}${r.params.safe || !f.own ? "" : `. Risco de perder um mod bom: ${x.pct(r.lose)}`}</small></div><div class="sh-n"><b>${big(r.chance)}</b><small>${odds(r.chance)}</small></div></div>
    <dl><div><dt>Gasta em média</dt><dd>${x.money(r.avg, { small: true })}</dd></div><div><dt>Pronto, pedem</dt><dd>${g.vbusy ? '<span class="spinner"></span>' : v == null ? '<span class="muted">sem oferta</span>' : x.money(v, { small: true })}</dd></div><div><dt>Na média, você</dt><dd class="${gain == null ? "" : gain >= 0 ? "ok-txt" : "bad-txt"}">${gain == null ? "—" : `${gain >= 0 ? "ganha" : "perde"} ${x.money(Math.abs(gain), { small: true })}`}</dd></div></dl>
    <button type="button" class="btn small ${r.chance >= 0.12 ? "gold" : ""} wide-btn" data-cf="shgo" data-v="${i}">Começar</button></div>`;
}
function goalsHtml() {
  const f = F(), both = f.own && f.res.some((g) => g.routes.some((r) => r.params.safe) && g.routes.some((r) => !r.params.safe));
  return `<div class="sh-top"><span>Com <b>${x.S.ownBudget} div</b>${f.now != null ? `. Hoje pedem ${x.money(f.now, { small: true })} por um parecido` : ""}</span><button type="button" class="linkish" data-cf="shedit">Mudar</button></div>
    ${both ? `<div class="seg sh-s" role="group" aria-label="Postura"><button type="button" class="${f.bold ? "" : "on"}" aria-pressed="${!f.bold}" data-cf="shbold" data-v="0">Sem arriscar os mods bons</button><button type="button" class="${f.bold ? "on" : ""}" aria-pressed="${!!f.bold}" data-cf="shbold" data-v="1">Aceitar risco</button></div>` : ""}
    ${f.res.map(goalHtml).join("")}<p class="ov-tip">A porcentagem é a chance de terminar <b>antes</b> de o dinheiro acabar, em centenas de simulações. O valor pronto é o que pedem no trade por um parecido: pedir não é vender.</p>`;
}
export function sheetHtml() {
  const f = F();
  const live = x.S.live && !x.S.live.done && !x.S.live.stopped;
  const back = `<button type="button" class="linkish sh-x" data-cf="shclose">${live ? "Voltar pro craft em andamento" : "Fechar ficha"}</button>`;
  if (f.error) return `<div class="warn-box">${x.esc(f.error)}</div>${back}`;
  const b = x.gd().bases[f.item.base];
  return `<div class="sh"><div class="sh-h"><h3 class="r-${f.item.rarity}">${x.esc(f.item.name ?? f.base)}</h3><p class="ov-sub">${f.item.name ? `${x.esc(f.base)} · ` : ""}${CLASS_PT[b.c] ?? b.c} · nível ${f.item.ilvl}</p></div>${live && f.res ? '<p class="ov-tip">Começar este encerra o craft que está em andamento.</p>' : ""}${f.res ? goalsHtml() : editHtml()}${back}</div>`;
}

async function calc() {
  const f = F();
  if (f.busy) return;
  const list = goals(f), budget = budgetEx(), own = f.own || !f.redo;
  f.err = null;
  f.busy = { pct: 2, stage: "Lendo o item" };
  x.repaint();
  const out = [];
  try {
    for (const [k, g] of list.entries()) {
      const conds = condsOf(f, g.want);
      const { results } = await x.ask({ type: "own", req: { item: f.item, conds, prices: x.prices(), budget, own } }, (p) => { f.busy = { pct: Math.round(((k + p.done / p.total) / list.length) * 100), stage: `${g.name}: ${p.stage.toLowerCase()}` }; });
      if (F() !== f) return;
      out.push({ ...g, conds, routes: results, value: null, vbusy: true });
    }
    f.res = out;
  } catch (e) { if (!e.cancelled) f.err = e.message; }
  f.busy = null;
  x.save();
  x.repaint();
  if (f.res) values(f);
}
// quanto pedem no trade: primeiro pelo item como está, depois por cada meta pronta
async function values(f) {
  const keep = f.rows.filter((r) => r.keep).map((r) => x.keptMod(f.item, r));
  const look = async (groups) => { const r = await x.api("/api/craft/market", { method: "POST", body: { league: x.S.league(), base: f.base, mods: keep, groups } }); return r.fair ?? r.value ?? null; };
  if (keep.length) f.now = await look([]).catch(() => null);
  for (const g of f.res ?? []) {
    // começou o craft antes de o preço chegar: ele ainda interessa pra decidir quando parar
    const l = f.went === g ? x.S.live : null;
    if (f.went ? !l : F() !== f || !f.res) continue;
    const groups = ["prefix", "suffix"].filter((k) => g.want[k]).map((k) => ({ min: g.want[k], mods: accepted(f, k).map((e) => x.marketMod(e, f.item.base)) }));
    g.value = await look(groups).catch(() => null);
    g.vbusy = false;
    if (f.went === g && x.S.live === l && l) Object.assign(l, { value: g.value, now: f.now ?? null });
    x.repaint();
  }
  x.save();
}
export const SHEET_ACT = {
  shkeep: (v) => { const r = F().rows[Number(v)]; if (!r.fr && r.known) r.keep = !r.keep; changed(); },
  shflip: (v) => { flipSide(x.gd(), F(), Number(v)); changed(); },
  shaim: (v) => setAim(v),
  shpick: (v) => { const e = F().extra[Number(v)]; e.on = !e.on; changed(); },
  shtier: (v) => { const e = F().extra[Number(v)]; e.minTier = e.minTier >= Math.min(e.n, Math.max(e.best + 1, Math.ceil(e.n / 2))) ? e.best : e.minTier + 1; changed(); },
  shbud: (v) => { const n = x.S.ownBudget ?? 10; x.S.ownBudget = v === "+" ? Math.min(999, n + (n < 10 ? 1 : 5)) : v === "-" ? Math.max(1, n - (n <= 10 ? 1 : 5)) : Number(v); changed(); },
  shredo: () => { F().redo = !F().redo; changed(); },
  shbold: (v) => { F().bold = v === "1"; },
  shedit: () => { F().res = null; },
  shclose: () => { x.stopWorker(); x.S.sheet = null; x.save(); },
  shcalc: () => { calc(); return false; },
  shgo: (v) => { const f = F(), g = f.res[Number(v)], r = pickRoute(g); f.went = g; x.start({ f, g, routes: g.routes.filter((q) => !!q.params.safe === !!r.params.safe).map((q) => q.params), chance: r.chance }); },
};

// ---------- continuar ou parar ----------
const WHY = {
  over: (d) => ["O orçamento acabou.", "Daqui pra frente é dinheiro que você não tinha separado."],
  dead: () => ["Não há mais caminho com o que sobrou.", "Nenhuma rota chega na meta dentro do orçamento."],
  loss: (d) => [`Continuar dá prejuízo: na média, ${d.money}.`, "O que falta gastar é mais do que o item deve valer a mais."],
  slim: (d) => [`Só ${d.pct} de chance com o que sobra.`, "A maior parte das vezes o dinheiro acaba antes."],
  lost: () => ["Você perdeu um mod bom.", "O item já não é o mesmo de quando você decidiu craftar."],
  near: () => ["Já foi mais de 75% do orçamento.", "Bom momento pra pensar se ainda vale."],
  worse: (d) => [`A chance caiu pra ${d.pct}.`, "O item está pior do que no começo."],
};
/** O que a pessoa precisa decidir agora; null quando é só seguir. */
export function gate(l) {
  const o = l.outlook;
  if (!l.own || l.done || l.stopped || !o || o.busy || o.error) return null;
  const d = decide({ spent: l.spent, budget: l.budget, chance: o.chance, avg: o.avg, now: l.now, done: l.value, lost: l.lostMods ?? [], start: l.chance0 });
  if (!d.stop) return null;
  // já disse que continua por este motivo: só pergunta de novo depois de gastar mais um tanto
  if (l.ack?.why === d.why && l.spent < l.ack.spent + l.budget * 0.12 && !["over", "dead"].includes(d.why)) return null;
  return d;
}
export function gateHtml(d) {
  const o = x.S.live.outlook, [t, p] = WHY[d.why]({ pct: x.pct(o.chance), money: x.money(Math.abs(d.gain ?? 0), { small: true }) });
  const go = !["over", "dead"].includes(d.why);
  return `<div class="gate ${d.tone}"><h4>Parar ou continuar?</h4><b>${t}</b><p>${p}</p><div class="gate-b"><button type="button" class="btn ${d.tone === "bad" ? "gold" : ""}" data-cf="ownstop">Parar aqui</button>${go ? `<button type="button" class="btn ${d.tone === "bad" ? "ghost" : "gold"}" data-cf="ownkeep" data-v="${d.why}">Continuar</button>` : `<button type="button" class="btn ghost" data-cf="ownmore" data-v="10">Separar mais 10 div</button>`}</div></div>`;
}
