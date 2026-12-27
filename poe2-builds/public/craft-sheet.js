// Ficha do item: o que ele tem, o que buscar, quanto gastar. Daqui sai o craft de um item que a pessoa só tem um.
// O mesmo HTML serve no overlay (só clique, sem digitar) e na tela Craft.
import { accepted, condsOf, decide, flipSide, gainOf, goals, mixValue, modKey, readSheet, spaces, verdict, worthwhile } from "./craft-own.js";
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
const changed = () => { const f = F(); f.res = null; f.price = null; f.err = null; x.save(); };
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
const cash = (v) => x.money(v, { small: true });
// chance, gasto e lucro da rota escolhida em cada meta
const view = (g) => { const r = pickRoute(g), value = g.want.prefix + g.want.suffix === 1 ? mixValue(r.got, F().price ?? {}) ?? g.value : g.value; return { g, r, chance: r.chance, avg: r.avg, value, gain: gainOf(r, value, F().now) }; };
function goalHtml(g, i, v) {
  const f = F();
  if (!g.routes.length) return `<div class="sh-g off"><div class="sh-gh"><div><b>${g.name}</b><small>Não achei caminho dentro do orçamento.</small></div></div></div>`;
  const q = view(g), { r, gain } = q, star = v.best?.g === g && ["yes", "bet"].includes(v.kind);
  const only = g.only ? ` Só aceita ${g.only.map((e) => short(plainName(e.norm))).join(" ou ")}.` : "";
  return `<div class="sh-g ${gain == null ? "" : gain <= 0 ? "low" : r.chance >= 0.12 ? "good" : ""}"><div class="sh-gh"><div><b>${g.name}</b><small>${g.note}.${only}${r.params.safe || !f.own ? "" : ` Risco de perder um mod bom: ${x.pct(r.lose)}.`}</small></div><div class="sh-n"><b>${big(r.chance)}</b><small>${odds(r.chance)}</small></div></div>
    <dl><div><dt>Gasta em média</dt><dd>${cash(r.avg)}</dd></div><div><dt>Pronto, pedem</dt><dd>${q.value == null ? '<span class="muted">sem preço</span>' : cash(q.value)}</dd></div><div><dt>Na média, você</dt><dd class="${gain == null ? "" : gain > 0 ? "ok-txt" : "bad-txt"}">${gain == null ? "não dá pra saber" : `${gain > 0 ? "ganha" : "perde"} ${cash(Math.abs(gain))}`}</dd></div></dl>
    <button type="button" class="btn small ${star ? "gold" : "ghost"} wide-btn" data-cf="shgo" data-v="${i}">${gain != null && gain <= 0 ? "Craftar mesmo assim" : "Começar"}</button></div>`;
}
const plainName = (n) => String(n).replace(/^[+#%\s]+(increased |to )?/, "");
function verdictHtml(v) {
  const f = F(), use = f.aim === "use", b = v.best;
  if (v.kind === "none") return '<div class="sh-v mid"><b>Nenhuma meta cabe no seu orçamento.</b><p>Aumente o valor ou aceite tiers piores.</p></div>';
  if (v.kind === "maybe") return '<div class="sh-v mid"><b>Não dá pra dizer se compensa.</b><p>O trade não tem um parecido à venda ou não respondeu. Confira o preço de um pronto antes de gastar.</p></div>';
  if (v.kind === "no") return `<div class="sh-v bad"><b>${use ? "Compre pronto: craftar sai mais caro." : "Não compensa craftar este item."}</b><p>Você gastaria ${cash(b.avg)} em média, com ${x.pct(b.chance)} de chance, num item que pronto pedem ${cash(b.value)}. Pra empatar, ele teria que vender por ${cash(v.need)}.</p>${use || f.now == null ? "" : `<p>Do jeito que está, pedem uns ${cash(f.now)}.</p>`}</div>`;
  return `<div class="sh-v ${v.kind === "bet" ? "mid" : "ok"}"><b>${v.kind === "bet" ? "É aposta: raramente dá certo, mas paga bem." : "Pode compensar."}</b><p>${b.g.name}: na média você ganha ${cash(b.gain)}. Os preços são de anúncio, e pedir não é vender.</p></div>`;
}
// o que cada mod acrescenta ao preço: é isto que diz se o item tem futuro
function addsHtml() {
  const f = F(), l = f.extra.filter((e) => f.price?.[modKey(e)] != null).sort((a, b) => f.price[modKey(b)] - f.price[modKey(a)]);
  return l.length ? `<div class="sh-a"><h5>Quanto pedem por ele com mais um mod</h5>${l.map((e) => `<div><span>${short(plainName(e.norm))} <small>T${e.minTier}${e.minTier > e.best ? "+" : ""}</small></span><b>${cash(f.price[modKey(e)])}</b></div>`).join("")}</div>` : "";
}
function goalsHtml() {
  const f = F(), both = f.own && f.res.some((g) => g.routes.some((r) => r.params.safe) && g.routes.some((r) => !r.params.safe));
  const v = verdict(f.res.filter((g) => g.routes.length).map(view), f.now);
  return `<div class="sh-top"><span>Com <b>${x.S.ownBudget} div</b></span><button type="button" class="linkish" data-cf="shedit">Mudar</button></div>
    ${verdictHtml(v)}${addsHtml()}
    ${both ? `<div class="seg sh-s" role="group" aria-label="Postura"><button type="button" class="${f.bold ? "" : "on"}" aria-pressed="${!f.bold}" data-cf="shbold" data-v="0">Sem arriscar os mods bons</button><button type="button" class="${f.bold ? "on" : ""}" aria-pressed="${!!f.bold}" data-cf="shbold" data-v="1">Aceitar risco</button></div>` : ""}
    ${f.res.map((g, i) => goalHtml(g, i, v)).join("")}<p class="ov-tip">A porcentagem é a chance de terminar <b>antes</b> de o dinheiro acabar, em centenas de simulações.</p>`;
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
  const step = (pct, stage) => { f.busy = { pct, stage }; x.repaint(); };
  f.err = null;
  f.price = {};
  const out = [];
  try {
    // 1. preços primeiro: eles dizem quais mods valem a moeda gasta
    const keep = f.rows.filter((r) => r.keep).map((r) => x.keptMod(f.item, r));
    const look = async (groups) => { const r = await x.api("/api/craft/market", { method: "POST", body: { league: x.S.league(), base: f.base, mods: keep, groups } }).catch(() => null); return r?.fair ?? r?.value ?? null; };
    const wide = list.reduce((a, g) => ({ prefix: Math.max(a.prefix, g.want.prefix), suffix: Math.max(a.suffix, g.want.suffix) }), { prefix: 0, suffix: 0 });
    const first = list[0], mods = ["prefix", "suffix"].filter((k) => wide[k]).flatMap((k) => accepted(f, k)).sort((a, b) => !!first.want[b.side] - !!first.want[a.side]).slice(0, 6);
    step(3, "Vendo preços no trade");
    f.now = keep.length ? await look([]) : null;
    for (const [k, e] of mods.entries()) {
      if (F() !== f) return;
      step(5 + Math.round((k / mods.length) * 30), "Vendo preços no trade");
      f.price[modKey(e)] = await look([{ min: 1, mods: [x.marketMod(e, f.item.base)] }]);
    }
    // 2. chance e gasto de cada meta
    for (const [k, g] of list.entries()) {
      const tries = [null], one = g.want.prefix + g.want.suffix === 1;
      // se um mod vale bem mais que os outros, testa também buscar só ele
      const all = ["prefix", "suffix"].filter((q) => g.want[q]).flatMap((q) => accepted(f, q)), rich = worthwhile(all, f.price);
      if (one && rich.length < all.length) tries.push(rich);
      let pick = null;
      for (const only of tries) {
        const sheet = only ? { ...f, extra: f.extra.filter((e) => only.includes(e)) } : f, conds = condsOf(sheet, g.want);
        const { results } = await x.ask({ type: "own", req: { item: f.item, conds, prices: x.prices(), budget, own } }, (p) => { f.busy = { pct: 35 + Math.round(((k + p.done / p.total) / list.length) * 60), stage: `${g.name}: ${p.stage.toLowerCase()}` }; });
        if (F() !== f) return;
        const cand = { ...g, conds, only, routes: results, value: null };
        cand.gain = results.length ? gainOf(results[0], mixValue(results[0].got, f.price), f.now) : null;
        if (!pick || (results.length && (!pick.routes.length || (cand.gain ?? -Infinity) > (pick.gain ?? -Infinity)))) pick = cand;
      }
      if (!one && pick.routes.length) {
        step(35 + Math.round(((k + 0.95) / list.length) * 60), "Vendo preços no trade");
        pick.value = await look(["prefix", "suffix"].filter((q) => g.want[q]).map((q) => ({ min: g.want[q], mods: accepted(f, q).map((e) => x.marketMod(e, f.item.base)) })));
        if (F() !== f) return;
      }
      out.push(pick);
    }
    f.res = out;
  } catch (e) { if (!e.cancelled) f.err = e.message; }
  f.busy = null;
  x.save();
  x.repaint();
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
  shgo: (v) => { const f = F(), q = view(f.res[Number(v)]), g = { ...q.g, value: q.value }, r = q.r; x.start({ f, g, routes: g.routes.filter((q) => !!q.params.safe === !!r.params.safe).map((q) => q.params), chance: r.chance }); },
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
