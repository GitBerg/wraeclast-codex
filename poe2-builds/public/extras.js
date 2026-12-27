// Começo guiado, evolução do personagem, filtro de loot e avisos de versão.
import { inCampaign } from "./phase.js";
import { later } from "./repaint.js";
import { job } from "./jobs.js";
import { openNews } from "./news.js";
let c = null;
export const initExtras = (x) => (c = x);
const esc = (s) => c.esc(s);
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const big = (n) => (n == null ? "—" : n >= 1e6 ? `${(n / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} mi` : Math.round(n).toLocaleString("pt-BR"));

// ---------- começo guiado ----------
export function startHtml({ b, me, builds, row }) {
  const now = !me ? 1 : !b ? 2 : 3;
  const step = (n, done, title, body) => `<li class="gs ${done ? "done" : n === now ? "now" : ""}"><span class="gs-n">${done ? "✓" : n}</span><div><h3>${title}</h3>${body}</div></li>`;
  const list = builds.slice(0, 3);
  return `<ol class="gstart panel">
    ${step(1, !!me, "Seu personagem", me ? `<p>${esc(me.ascendancy || me.className)}, nível ${me.level}, ${esc(me.mainSkill)}</p>` : `<p>${c.desk?.ninja ? "Abra o seu personagem no poe.ninja aqui mesmo. O Codex lê itens, árvore e gemas, e depois se atualiza com um clique." : "Cole o link do seu personagem no poe.ninja ou o código do Path of Building."}</p><div class="row"><button class="btn gold" data-action="me">${c.desk?.ninja ? "Achar meu personagem" : "Importar personagem"}</button></div><small>O perfil da sua conta precisa estar público no site do jogo.</small>`)}
    ${step(2, !!b, "A build que você quer seguir", b ? `<p>${esc(b.title)}</p>` : `<p>Cole o link de um guia (Mobalytics, Maxroll, pobb.in) ou escolha uma do catálogo. É com ela que o Codex compara o seu personagem.</p>${now === 2 && list.length ? `<div class="build-list">${list.map((x) => row(x, true)).join("")}</div>` : ""}<div class="row"><button class="btn ${now === 2 ? "gold" : "ghost"}" data-action="add">Adicionar pelo link</button>${builds.length > 3 ? '<button class="btn ghost" data-action="pick-build">Ver todas</button>' : ""}<a class="btn ghost" href="/forja">Forjar uma do zero</a></div>`)}
    ${step(3, false, "O que fazer agora", inCampaign() ? "<p>O Codex mostra as gemas do seu nível, o que trocar no próximo e o que procurar nas peças.</p>" : "<p>O Codex testa tudo no Path of Building e mostra os três passos que mais melhoram você: o que trocar, o que comprar e quanto custa.</p>")}
  </ol><section class="gtabs panel"><h3>Pra que serve cada aba</h3><dl>${[["Temporada", "Comece por aqui. Seu personagem contra a build: o que falta e o que comprar."], ["Catálogo", "Todas as builds que você guardou, com itens, gemas e árvore."], ["Craft", "Quer fazer um item? Escolhe os mods e segue qual orb usar."], ["Mapas", "O que rodar no fim do jogo, templo, Genesis Tree e lucro do farm."], ["Ferramentas", "Fechar resistências, busca dos vendedores e filtro de loot."], ["Forja", "Monta uma build do zero, se você ainda não tem uma."]].filter(([t]) => !inCampaign() || !["Craft", "Mapas"].includes(t)).map(([a, d]) => `<div><dt>${a}</dt><dd>${d}</dd></div>`).join("")}</dl></section>`;
}
export function tourHtml() {
  if (get("codexTour", null) === "done") return "";
  const over = !!c.desk?.overlay;
  const card = (t, d, b) => `<div class="tour-c"><b>${t}</b><p>${d}</p>${b}</div>`;
  return `<section class="tour panel"><div class="tour-h"><h3>Tudo pronto. Por onde começar?</h3><button class="btn small ghost" data-x="tour">Entendi, esconder</button></div><div class="tour-g">
    ${card("1. Siga o diagnóstico", "Logo abaixo está o que mais melhora você, em ordem. Comece pelo primeiro.", '<button class="btn small gold" data-x="goto" data-v="doctor">Ver meus passos</button>')}
    ${over ? card("2. Use dentro do jogo", "Passe o mouse num item e aperte Ctrl+C. Aparece se ele melhora você e quanto vale.", '<button class="btn small" data-x="overlay">Ver o overlay</button>') : card("2. Compare slot por slot", "Clique numa peça do boneco pra ver o que falta nela.", '<button class="btn small" data-x="goto" data-v="slots">Ver o boneco</button>')}
    ${card("3. Cace upgrades", "Diga quanto dinheiro você tem. O Codex acha a melhor compra que cabe nele.", '<button class="btn small" data-x="goto" data-v="hunt">Ir pro caçador</button>')}
    ${card("4. Ligue o filtro de loot", "O chão passa a destacar as bases da sua build e a moeda que vale a pena.", '<button class="btn small" data-x="filter">Criar meu filtro</button>')}
  </div></section>`;
}

// ---------- evolução ----------
let H = null, busy = false;
const line = (pts, label) => {
  if (pts.length < 2) return "";
  const w = 460, h = 96, lo = Math.min(...pts), hi = Math.max(...pts), k = hi - lo || 1;
  const xy = pts.map((v, i) => [8 + (i / (pts.length - 1)) * (w - 16), h - 14 - ((v - lo) / k) * (h - 30)]);
  const last = pts.at(-1), first = pts[0];
  const d = first ? ((last - first) / first) * 100 : 0;
  return `<div class="ev-c"><div class="ev-ch"><span>${label}</span><b>${big(last)}</b><em class="${d >= 0 ? "ok-txt" : "bad-txt"}">${d >= 0 ? "+" : "−"}${Math.abs(d).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% desde o começo</em></div><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}: de ${big(first)} a ${big(last)}"><polyline points="${xy.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}"/>${xy.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === xy.length - 1 ? 5 : 3.2}"><title>${big(pts[i])}</title></circle>`).join("")}</svg></div>`;
};
const diff = (a, b) => { if (!a || b == null) return ""; const d = ((b - a) / a) * 100; return Math.abs(d) < 0.5 ? '<small class="muted">igual</small>' : `<small class="${d > 0 ? "ok-txt" : "bad-txt"}">${d > 0 ? "+" : "−"}${Math.abs(d).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</small>`; };
export function historyHtml() {
  if (!H) { if (!busy) { busy = true; c.api("/api/history").then((r) => (H = r)).catch(() => (H = { list: [] })).finally(() => { busy = false; const el = document.getElementById("evolution"); if (el) el.innerHTML = historyHtml(); }); } return '<div class="empty slim"><span class="spinner"></span> calculando…</div>'; }
  const l = H.list ?? [];
  if (l.length < 2) return `<div class="stage panel ev-one"><p>${l.length ? `Guardei como você está hoje: nível ${l[0].level}, ${big(l[0].dps)} de dano e ${big(l[0].ehp)} de vida efetiva. ` : ""}Cada vez que você atualizar o personagem, aparece aqui o que mudou e se aquela compra valeu.</p></div>`;
  const engines = new Set(l.map((x) => x.engine).filter(Boolean));
  const same = l.filter((x) => x.skill === l.at(-1).skill && x.engine === l.at(-1).engine);
  return `<div class="stage panel"><div class="ev-g">${line(same.map((x) => x.dps ?? 0), "Dano")}${line(same.map((x) => x.ehp ?? 0), "Vida efetiva")}</div>
    <div class="tbl-wrap"><table class="fm-tbl ev-t"><thead><tr><th style="width:120px">Quando</th><th class="num" style="width:70px">Nível</th><th class="num" style="width:150px">Dano</th><th class="num" style="width:150px">Vida efetiva</th><th>O que mudou</th></tr></thead><tbody>${l.map((x, i) => [x, l[i - 1]]).reverse().slice(0, 12).map(([x, p]) => `<tr><td>${new Date(x.at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td><td class="num">${x.level}</td><td class="num">${big(x.dps)} ${p && p.skill === x.skill && p.engine === x.engine ? diff(p.dps, x.dps) : ""}</td><td class="num">${big(x.ehp)} ${p && p.engine === x.engine ? diff(p.ehp, x.ehp) : ""}</td><td>${!p ? '<span class="muted">primeiro registro</span>' : [x.level !== p.level ? `nível ${p.level} → ${x.level}` : "", x.skill !== p.skill ? `skill principal: ${esc(x.skill)}` : "", ...x.changed.slice(0, 4).map((g) => `${esc(c.slotPt(g.slot))}: ${esc(g.to ?? "vazio")}`), x.changed.length > 4 ? `mais ${x.changed.length - 4} peça${x.changed.length > 5 ? "s" : ""}` : ""].filter(Boolean).join(" · ") || "árvore ou gemas"}</td></tr>`).join("")}</tbody></table></div>
    ${engines.size > 1 ? '<p class="muted small">O motor de cálculo foi atualizado no meio do caminho. Só comparo números feitos com a mesma versão.</p>' : ""}</div>`;
}
export const historyStale = () => { H = null; };

// ---------- filtro de loot ----------
const F = { opts: null, files: null, info: null, busy: false, saved: null, err: null };
const opts = () => (F.opts ??= { min: 5, bases: true, family: null, way: 0, base: "", ...get("codexFilter", {}) });
const seg = (k, list, v) => `<div class="seg">${list.map(([x, l]) => `<button type="button" class="${String(v) === String(x) ? "on" : ""}" aria-pressed="${String(v) === String(x)}" data-fl="${k}" data-v="${x}">${l}</button>`).join("")}</div>`;
async function filterLoad() {
  F.busy = true;
  F.err = null;
  try {
    const o = opts();
    o.family ??= (c.state.season?.me?.level ?? 90) < 65;
    F.files ??= await c.api("/api/filter");
    if (o.base && !F.files.files.some((f) => f.name === o.base)) o.base = "";
    if (!o.base && !F.picked) { o.base = F.files.files.find((f) => !f.mine)?.name ?? ""; F.picked = true; }
    F.info = (await c.api("/api/filter", { method: "POST", body: { ...o, league: c.state.league } })).info;
  } catch (e) { F.err = e.message; }
  F.busy = false;
  if (c.state.view === "tools" && c.state.toolTab === "filter") c.render();
}
export function filterHtml(tabs) {
  const o = opts();
  if (!F.info && !F.busy && !F.err) filterLoad();
  const b = c.state.season?.build;
  const others = (F.files?.files ?? []).filter((f) => !f.mine);
  const div = c.state.economy?.items?.["Divine Orb"]?.ex;
  return `<section class="hero tools-hero"><div class="hero-text"><div class="eyebrow">Ferramentas · dentro do jogo</div><h2>Filtro de loot</h2><p>Destaca no chão o que serve pra sua build e a moeda que vale a pena, com os preços de hoje. Entra por cima do filtro que você já usa e não esconde nada.</p></div></section>${tabs}
    <div class="fl-grid"><section class="stage panel"><div class="section-title">O que destacar</div>
      <div class="field"><span>Moeda a partir de</span>${seg("min", [[1, "1 ex"], [5, "5 ex"], [10, "10 ex"], [20, "20 ex"], [50, "50 ex"]], o.min)}</div>
      <div class="field"><span>Waystones</span>${seg("way", [[0, "Não mexer"], [11, "Tier 11+"], [14, "Tier 14+"], [15, "Tier 15+"]], o.way)}</div>
      <label class="check-line"><input type="checkbox" data-flc="bases" ${o.bases ? "checked" : ""} ${b ? "" : "disabled"}> Bases iguais às da minha build</label>
      <label class="check-line"><input type="checkbox" data-flc="family" ${o.family ? "checked" : ""} ${b ? "" : "disabled"}> Raros do mesmo tipo de peça que falta melhorar</label><p class="muted small">Bom na campanha. Em mapas aparece muita coisa.</p>
      ${b ? "" : '<div class="note-box">Escolha a build que você segue em Temporada pra destacar os itens dela.</div>'}
      <div class="field"><span>Filtro que você usa hoje</span><select id="fl-base">${`<option value="">Nenhum: só os destaques</option>`}${others.map((f) => `<option value="${esc(f.name)}" ${f.name === o.base ? "selected" : ""}>${esc(f.name.replace(/\.filter$/i, ""))}</option>`).join("")}</select></div>
      ${F.files && !F.files.exists ? '<div class="warn-box">Não achei a pasta do Path of Exile 2 em Documentos. Abra o jogo uma vez neste PC.</div>' : F.files && !others.length ? '<p class="muted small">Não achei nenhum filtro na pasta do jogo. Os do FilterBlade que você só segue pelo site não ficam no PC: baixe o arquivo por lá pra juntar os dois.</p>' : ""}
      <button class="btn gold big fl-go" data-fl="save" ${F.busy || !F.files?.exists ? "disabled" : ""}>${F.busy === "save" ? '<span class="spinner"></span> gravando…' : F.saved ? "Gravar de novo com os preços de agora" : "Criar o filtro"}</button>
      ${F.err ? `<div class="warn-box">${esc(F.err)}</div>` : ""}
      ${F.saved ? `<div class="fl-ok"><b>Pronto: “${esc(F.saved.name.replace(/\.filter$/, ""))}”</b><ol><li>No jogo, abra <b>Options → Game</b> e ache a parte do filtro de itens.</li><li>Escolha esse nome na lista. Se já estava usando, clique no botão de recarregar ao lado.</li></ol></div>` : ""}</section>
    <section class="stage panel"><div class="section-title">Como fica no chão</div>${F.info ? F.info.map((r) => `<div class="fl-r"><div class="fl-lab s-${r.style}">${esc(r.k === "way" ? `Waystone (Tier ${o.way})` : r.k === "family" ? "Item raro" : r.k === "unique" ? /\((.+)\)$/.exec(r.items[0])?.[1] ?? "" : r.items[0] ?? "")}</div><div><b>${esc(r.title[0].toUpperCase() + r.title.slice(1))}</b><small>${r.k === "money" ? `${r.items.length} itens: ${esc(r.items.slice(0, 5).join(", "))}${r.items.length > 5 ? "…" : ""}` : esc([...new Set(r.items)].join(", "))}</small></div></div>`).join("") || '<div class="empty slim">Nada pra destacar com essas opções.</div>' : F.err ? "" : '<div class="empty slim"><span class="spinner"></span> montando…</div>'}
      <p class="muted small">Os preços mudam: grave de novo quando quiser atualizar.${div ? ` Hoje 1 Divine = ${Math.round(div)} ex.` : ""}</p></section></div>`;
}

// ---------- versões ----------
let V = null;
export async function checkVersions() {
  V ??= await c.api("/api/versions").catch(() => null);
  return V;
}
export const versionsStale = () => { V = null; };
export const engineNote = () => (V?.engine?.old && get("codexEngineSkip", "") !== V.engine.latest ? `<div class="note-box ver-note"><span><b>Saiu uma versão nova do motor de cálculo</b> (${esc(V.engine.have)} → ${esc(V.engine.latest)}). Costuma trazer correções de cálculo e itens novos.</span><button class="btn small gold" data-x="engine">Atualizar</button><button class="btn small ghost" data-x="engine-skip">Agora não</button></div>` : "");

// ---------- versão nova do aplicativo ----------
// Baixa e se prepara por trás. A pessoa só vê o convite pra reiniciar, e o Codex volta sozinho já na versão nova.
let U = null, upJob = null, asked = false;
const mb = (n) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${n < 10485760 ? (n / 1048576).toFixed(1).replace(".", ",") : Math.round(n / 1048576)} MB`);
const pctOf = () => (U.new?.size ? Math.min(100, (U.got / U.new.size) * 100) : null);
const UP_STEPS = ["Baixar", "Preparar", "Reiniciar"];
export function appUpdateHtml() {
  if (!U?.on) return "";
  const auto = `<label class="check-line"><input type="checkbox" data-app-pref="autoUpdate" ${U.auto === false ? "" : "checked"}> Baixar versões novas sozinho</label><p class="muted small">Fica pronta sem atrapalhar. Você reinicia quando quiser, ou ela entra na próxima vez que abrir o Codex.</p>`;
  if (!U.new) return `<div class="row up-row"><span class="grow ${U.error ? "bad-txt" : "ok-txt"} small">${U.error ? esc(U.error) : "✓ Você está na versão mais nova."}</span><button class="btn small ghost" data-x="up-check">Procurar versão nova</button><button class="btn small ghost" data-x="news">O que mudou</button></div>${auto}`;
  const p = pctOf();
  const now = U.state === "down" ? `<div class="job-bar"><i style="width:${p ?? 5}%"></i></div><p class="muted small">Baixando: ${mb(U.got)} de ${mb(U.new.size)}</p>` : U.state === "prep" ? '<div class="job-bar wait"><i style="width:35%"></i></div><p class="muted small">Baixada e conferida. Preparando a troca…</p>' : U.state === "ready" ? '<div class="row"><button class="btn gold" data-x="up-run">Reiniciar e atualizar</button></div>' : `<div class="row"><button class="btn gold" data-x="up-get">Atualizar agora (${mb(U.new.size)})</button></div>`;
  return `<div class="note-box"><b>Versão ${esc(U.new.version)} ${U.state === "ready" ? "pronta pra usar" : "disponível"}</b>${U.error ? `<p class="bad-txt small">${esc(U.error)}</p>` : ""}${now}</div>${auto}`;
}
function paintUpdate(x) {
  U = { ...U, ...x };
  const pane = document.getElementById("app-update");
  if (pane) pane.innerHTML = appUpdateHtml();
  if (!U.new) return;
  const skip = get("codexAppSkip", "") === U.new.version;
  if (U.state === "ready") {
    if (skip && !asked) return;
    upJob?.close();
    upJob = job("app", { title: "" });
    return upJob.ask(`Codex ${U.new.version} pronto`, "Reiniciar leva alguns segundos e nada se perde. Se preferir, ele entra sozinho na próxima vez que você abrir.", { actions: [{ label: "Reiniciar agora", run: runUpdate }, { label: "Depois", run: () => put("codexAppSkip", U.new.version) }] });
  }
  if (!asked && !U.error && U.auto !== false) return; // baixando por conta própria: sem incomodar
  if (U.state === "idle") {
    if (skip && !asked) return;
    upJob?.close();
    upJob = job("app", { title: "" });
    if (U.error) return asked ? upJob.fail("Não deu pra atualizar", esc(U.error), { actions: [{ label: "Tentar de novo", run: getUpdate }] }) : upJob.close();
    return upJob.ask(`Saiu o Codex ${U.new.version}`, `Você está na ${esc(U.have)}. ${U.new.small ? "Baixa só o que mudou" : `São ${mb(U.new.size)}`}.`, { actions: [{ label: "Atualizar", run: getUpdate }, { label: "Agora não", run: () => put("codexAppSkip", U.new.version) }] });
  }
  if (upJob?.state !== "run") { upJob?.close(); upJob = job("app", { title: `Atualizando pro Codex ${U.new.version}`, steps: UP_STEPS }); }
  if (U.state === "down") upJob.step(0, { pct: pctOf(), text: `${mb(U.got)} de ${mb(U.new.size)}` });
  else upJob.step(1, { text: "Conferida. Preparando a troca…" });
}
function getUpdate() { asked = true; c.desk.update.get(); }
async function runUpdate() {
  document.body.insertAdjacentHTML("beforeend", `<div class="up-bye" role="alert"><div><span class="spinner"></span><h2>Atualizando pro Codex ${esc(U.new.version)}</h2><p>O Codex vai fechar e abrir sozinho em alguns segundos.</p></div></div>`);
  await new Promise((r) => setTimeout(r, 700)); // dá tempo de ler
  const ok = await c.desk.update.run().catch(() => false);
  if (ok) return;
  document.querySelector(".up-bye")?.remove();
  upJob = job("app", { title: "" });
  upJob.fail("Não deu pra trocar a versão", "Feche o Codex e abra de novo: ele tenta outra vez.");
}

export function bindExtras() {
  c.desk?.update?.onState(paintUpdate);
  Promise.all([c.desk?.update?.state(), c.desk?.info?.()]).then(([x, i]) => { if (x) paintUpdate({ ...x, auto: i.prefs.autoUpdate }); });
  document.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-x],[data-fl]");
    if (!t || t.disabled) return;
    const x = t.dataset.x, o = opts();
    if (x === "tour") { put("codexTour", "done"); t.closest(".tour").remove(); }
    else if (x === "goto") document.getElementById(t.dataset.v)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    else if (x === "overlay") c.desk.overlay.show("item");
    else if (x === "filter") { c.state.view = "tools"; c.state.toolTab = "filter"; c.render(); scrollTo({ top: 0 }); }
    else if (x === "engine") c.openSettings("engine");
    else if (x === "engine-skip") { put("codexEngineSkip", V.engine.latest); t.closest(".ver-note").remove(); }
    else if (x === "up-get") getUpdate();
    else if (x === "up-run") runUpdate();
    else if (x === "news") openNews();
    else if (x === "up-check") { t.disabled = true; paintUpdate(await c.desk.update.check()); }
    else if (t.dataset.fl === "save") {
      F.busy = "save"; c.render();
      try { F.saved = await c.api("/api/filter/save", { method: "POST", body: { ...o, league: c.state.league } }); F.info = F.saved.info; F.err = null; } catch (err) { F.err = err.message; F.saved = null; }
      F.busy = false; c.render();
    } else if (t.dataset.fl) { o[t.dataset.fl] = Number(t.dataset.v); put("codexFilter", o); F.saved = null; filterLoad(); c.render(); }
  });
  document.addEventListener("change", (e) => {
    const o = opts();
    if (e.target.dataset?.flc) o[e.target.dataset.flc] = e.target.checked;
    else if (e.target.id === "fl-base") o.base = e.target.value;
    else return;
    put("codexFilter", o); F.saved = null; filterLoad(); later(() => c.render());
  });
}
