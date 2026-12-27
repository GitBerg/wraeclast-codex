import { SLOT_PT as SLOT, ROMAN } from "./slots.js";
// Overlay do aplicativo, lado da janela principal: monta o conteúdo, recebe os cliques e trata o item copiado no jogo.
import { setCraftKey, craftTake, craftOpening, craftWants, craftReady, craftOverlay, craftAct, craftPotential, craftFromItem, craftBusy, pasteItem, money } from "./craft.js";
import { fits } from "./craft-potential.js";
import { campaignData, gemsHtml, levelOf, nextHtml, setLevel, span, stepHtml } from "./campaign.js";
import { inCampaign, marketOpen, overlayKinds, setMarket } from "./phase.js";
import { bounds, RANGES } from "./range.js";
import { juiceReady, juiceOverlay, juiceAct, juiceCheckText, farmPlusOne, juiceGo } from "./juice.js";

const LABEL = { last: ["Abrir e recolher o overlay", "Reabre o último que você usou. É o mesmo que clicar na barrinha."], item: ["Conferir item", "O que você copiar com Ctrl+C: melhora ou piora seu personagem, preço de moeda, risco da waystone, e quanto vende um parecido."], craft: ["Craft passo a passo", "Qual orb usar agora, com o item lido do Ctrl+C."], temple: ["Templo", "A planta que você gerou, pra marcar cada sala que colocar."], genesis: ["Genesis Tree", "Os nós do seu plano, por ramo."], search: ["Baú", "Triagem: junta vários itens e diz o que usar, vender ou jogar fora. Também tem as buscas prontas."], build: ["Minha build", "Na campanha, o que trocar no seu nível. Depois, gemas e peças mais longe da build."], farm: ["Meu farm", "Cronômetro e mapas da sessão."], prices: ["Preços na tela", "Com o baú ou o inventário aberto: mostra embaixo de cada moeda, runa, essência e fragmento quanto vale. Aperte de novo pra esconder."], take: ["Craftar este item", "Com o mouse no item: Ctrl+C e, em seguida, este atalho. Abre a ficha dele com o que buscar, a chance e quanto gastar. Também tem o botão na conferência."], map: ["Somar 1 mapa", "Conta um mapa sem abrir nada."] };
let c = null, kind = null, sent = "", item = null, turn = 0, build = null, busy = false;
const esc = (s) => c.esc(s);
const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString("pt-BR");
const sign = (v, u = "") => `${v > 0 ? "+" : v < 0 ? "−" : ""}${n1(Math.abs(v))}${u}`;

// ---------- item ----------
function rowsOf(g) {
  const l = [["Dano", g.dps * 100, "%"], ["Vida efetiva", g.ehp * 100, "%"], ["Maior golpe", g.hit * 100, "%"], ["Resistências", g.res, "%"], ["Res. a caos", g.chaos, "%"], ["Vida", g.life, ""], ["Energy Shield", g.es, ""], ["Velocidade", g.move * 100, "%"]];
  return l.filter(([, v], i) => Math.abs(v) >= (i < 3 ? 0.5 : 1) || i < 2);
}
// dano que some = a skill não roda com essa peça
const verdictOf = (s, g) => (g && g.dps <= -0.97 ? ["bad", "Não serve"] : s > 3 ? ["ok", "Melhor"] : s < -3 ? ["bad", "Pior"] : ["mid", "Quase igual"]);
const CUR = { exalted: "ex", divine: "div", chaos: "chaos" };
const coin = (id) => c.cur?.(id, "sm") ?? esc(CUR[id] ?? id);
// valores altos em Divine, com o Exalted ao lado
const worth = (ex) => { const d = c.state.economy?.items?.["Divine Orb"]?.ex; const div = d && ex >= d; return `<span class="ov-amt">${div ? `${(Math.round((ex / d) * 10) / 10).toLocaleString("pt-BR")}${coin("divine")}` : `${n1(ex < 10 ? ex : Math.round(ex))}${coin("exalted")}`}</span>`; };
const ago = (t) => { const m = Math.max(0, (Date.now() - new Date(t)) / 60000); return m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };
const TRUST = { alta: "ok", média: "mid", baixa: "bad" };
// a peça que a build pede nesse lugar: as mais parecidas à venda, testadas no personagem
const wantSlot = () => item?.r?.worn ?? item?.r?.options?.[0]?.slot ?? item?.r?.guide?.rows[0]?.slot;
function wantBox() {
  const w = item.want;
  const slot = SLOT[wantSlot()];
  if (!w || w.busy) return `<p class="ov-sub"><span class="spinner"></span> procurando ${esc(slot?.toLowerCase() ?? "a peça")} como a da build…</p>`;
  if (w.error) return `<div class="warn-box">${esc(w.error)}</div><button class="btn small wide-btn" data-ov="want">Tentar de novo</button>`;
  const r = w.r;
  if (r.owned) return `<p class="ov-sub">Você já tem o <b>${esc(r.target.name)}</b> da build.</p>`;
  const l = [...(r.listings ?? [])].filter((x) => x.price).sort((a, b) => (r.unique ? 0 : b.pctTarget - a.pctTarget) || (a.priceEx ?? 1e9) - (b.priceEx ?? 1e9)).slice(0, 5);
  const head = `<p class="ov-sub">A build usa <b>${esc(r.target.name)}</b>${r.target.name === r.target.base ? "" : ` (${esc(r.target.base)})`}.${r.unique ? "" : " As ofertas mais perto dela:"}</p>`;
  if (!l.length) return `${head}<p class="ov-sub">Nada parecido à venda agora.</p>`;
  return `${head}<div class="ov-want">${l.map((x) => `<div><div class="t"><b>${n1(x.price.amount)}${coin(x.price.currency)}</b><span>${r.unique ? esc(x.base) : `${x.pctTarget}% da build`}</span></div><p>${x.eng ? `dano <em class="${x.eng.dps >= 0 ? "up" : "down"}">${sign(x.eng.dps * 100, "%")}</em> · vida efetiva <em class="${x.eng.ehp >= 0 ? "up" : "down"}">${sign(x.eng.ehp * 100, "%")}</em>${x.eng.need ? " · faltaria atributo" : ""}` : ""}</p><small>${(x.explicits ?? []).slice(0, 6).map(esc).join(" · ")}</small></div>`).join("")}</div><div class="ov-foot"><span>${(r.total ?? 0) >= 10000 ? "10 mil ou mais" : (r.total ?? 0).toLocaleString("pt-BR")} na busca</span>${r.url ? '<button class="linkish" data-ov="wanttrade">Abrir no trade ↗</button>' : ""}</div>`;
}
const priceBox = () => {
  if (!marketOpen()) return '<div class="ov-pc ov-closed"><h4>Quanto vale</h4><p class="ov-sub">O trade abre no Ato 4. Até lá, use o que for melhor pra você.</p><button class="btn small wide-btn" data-ov="market">Já cheguei no Ato 4</button></div>';
  if (!item.r?.guide || item.r.why === "unid") return valueBox();
  const t = item.tab ?? "value";
  return `<div class="seg ov-two"><button class="${t === "value" ? "on" : ""}" data-ov="tab" data-v="value">Quanto vale</button><button class="${t === "want" ? "on" : ""}" data-ov="tab" data-v="want">Achar o da build</button></div>${t === "want" ? wantBox() : valueBox()}`;
};
async function findWant() {
  const it = item;
  it.want = { busy: true };
  paint();
  try {
    it.want = { r: await c.api("/api/season/hunt", { method: "POST", body: { league: c.state.league, slot: wantSlot(), budget: 0, status: "securable" } }) };
  } catch (e) {
    it.want = { error: e.message };
  }
  paint();
}
// único fechado: quais podem sair dessa base, e quanto vale cada um já identificado
const maybeHtml = (p) => !p.maybe?.length ? "" : `<h4>${p.maybe.length === 1 ? "Só pode ser este" : "Pode ser um destes"}</h4><div class="ov-maybe">${p.maybe.map((n) => { const v = item.may?.[n]; return `<div><b class="r-unique">${esc(n)}</b>${v?.busy ? '<span class="spinner"></span>' : v?.est ? `<span>${worth(v.est.value)}</span>` : v ? `<small>${esc(v.error ?? "nenhum à venda")}</small>` : `<button type="button" class="linkish" data-ov="maybe" data-v="${esc(n)}">Ver preço</button>`}</div>`; }).join("")}</div>`;
async function readMaybe(n) {
  const it = item;
  if (!it?.r?.item || it.may?.[n]) return;
  (it.may ??= {})[n] = { busy: true };
  paint();
  try {
    const r = await c.api("/api/item/price", { method: "POST", body: { text: `Item Class: ${it.r.cls}\nRarity: Unique\n${n}\n${it.r.item.base}\n--------\nItem Level: ${it.r.item.ilvl || 1}`, league: c.state.league } });
    it.may[n] = { est: r.est };
  } catch (e) { it.may[n] = { error: e.message.slice(0, 60) }; }
  paint();
}
// O preço e o porquê dele, numa frase
const VS = { same: ["igual", ""], better: ["melhor", "ok"], worse: ["um pouco pior", "mid"], less: ["falta mod", "mid"] };
const since = (ms) => (ms < 3600000 ? `${Math.max(1, Math.round(ms / 60000))} min` : ms < 86400000 ? `${Math.round(ms / 3600000)} h` : `${Math.round(ms / 86400000)} d`);
export function estWhy(e, { unid = false, loose = null, money = worth } = {}) {
  const l = [];
  const kind = unid ? "igual, também fechado," : "igual ou melhor";
  if (loose) l.push(`Ninguém vende um com todos os mods. Os mais próximos têm ${loose.need} de ${loose.of}, então o seu pode valer mais.`);
  else if (e.value <= 2 && (e.stuck || e.near >= 3)) l.push(`Quase sem valor: há ${kind} por ${money(e.value)} e ninguém compra. Não compensa ocupar a aba de venda.`);
  else if (e.stuck) l.push(`Há um ${kind} por ${money(e.stuck.ex)} parado há ${since(e.stuck.age)}. Pedindo mais que isso, o seu também fica parado.`);
  else l.push(`É o ${kind} mais barato à venda agora. Quer vender rápido? Peça um pouco menos.`);
  if (e.fresh) l.push(`${e.fresh === 1 ? "Um mais barato acabou" : `${e.fresh} mais baratos acabaram`} de entrar e deve${e.fresh === 1 ? "" : "m"} sair logo: não entrou na conta.`);
  if (e.bait) l.push(`${e.bait === 1 ? "Um anúncio muito barato, que depende" : `${e.bait} anúncios muito baratos, que dependem`} do vendedor responder, ficou fora: costuma ser isca.`);
  if (e.top > e.value * 5) l.push(`Tem gente pedindo até ${money(e.top)}. Pedir não é vender, por isso não conta.`);
  return l;
}
const estHtml = (e, p) => `<div class="ov-est"><div class="ov-big">${worth(e.value)}</div><div><span>${e.high > e.value * 1.15 ? `sem pressa, até ${worth(e.high)}` : "peça por volta disso"}</span><small class="t-${TRUST[e.trust]}">confiança ${e.trust}</small></div></div>${estWhy(e, p).map((t, i) => `<p class="${i ? "ov-tip" : "ov-why"}">${t}</p>`).join("")}`;
function sellerHtml(x, i, p) {
  const t = x.vs?.tag, open = item.seller === i;
  const mods = x.vs?.list?.length ? x.vs.list : null;
  const cell = p.unid ? x.ilvl || "—" : t ? `<em class="${VS[t][1] ? `t-${VS[t][1]}` : ""}">${VS[t][0]}</em>` : "—";
  return `<button type="button" class="r ${open ? "open" : ""}" data-ov="seller" data-v="${i}" aria-expanded="${open}" title="Clique pra comparar os mods"><b>${n1(x.amount)}${coin(x.currency)}</b><span>${cell}</span><span>${x.instant ? '<i title="Compra instantânea">⚡</i>' : ""}${x.indexed ? `há ${ago(x.indexed)}` : "—"}</span></button>${open ? `<div class="ov-vs">${mods ? mods.map((m) => `<div><span>${esc(m.label.replace(/\n/g, " / "))}</span><b class="${m.his == null ? "t-bad" : m.his > m.mine ? "t-ok" : m.his < m.mine ? "t-mid" : ""}">${m.his == null ? "não tem" : `dele: ${n1(m.his)}`}</b></div>`).join("") : x.mods.map((m) => `<div><span>${esc(m)}</span></div>`).join("")}<small>Nível do item ${x.ilvl || "?"}</small></div>` : ""}`;
}
function valueBox() {
  const p = item.price;
  if (!p) return '<button class="btn small wide-btn" data-ov="price">Ver quanto custa um parecido</button>';
  const list = p.rows ?? [];
  const free = !p.busy;
  const row = (r) => `<div class="ov-f ${r.on ? "on" : ""}"><button type="button" class="f" data-ov="filter" data-v="${esc(r.key)}" aria-pressed="${r.on}" ${r.usable && !r.locked && free ? "" : "disabled"} title="${r.usable ? "Clique pra usar ou ignorar na busca" : "O trade não filtra por este mod"}"><i>${r.on ? "✓" : ""}</i><span>${esc(r.label.replace(/\n/g, " / "))}${/^DPS|^Armour$|^Evasion$|^Energy Shield$|^Usos/.test(r.label) ? `: ${n1(r.value)}` : ""}</span></button>${r.flex && r.on ? `<button type="button" class="b ${r.range === R.all ? "" : "own"}" data-ov="modrange" data-v="${esc(r.key)}" ${free ? "" : "disabled"} title="Faixa aceita só neste mod: ${r.range ? `±${r.range}%` : "só mínimo"}. Clique pra mudar.">${r.range ? `${n1(r.lo)} a ${n1(r.hi)}` : r.neg ? `até ${n1(r.lo)}` : `${n1(r.lo)}+`}</button>` : ""}</div>`;
  const rows = list.length ? `${p.unid || !list.some((r) => r.flex) ? "" : `<div class="ov-range"><span>Valor dos mods</span><div class="seg" role="group" aria-label="Valor dos mods na busca">${RANGES.map((x) => `<button type="button" class="${R.all === x ? "on" : ""}" aria-pressed="${R.all === x}" data-ov="range" data-v="${x}" ${free ? "" : "disabled"} title="${x ? `De ${x}% abaixo a ${x}% acima do seu` : "De 90% do seu valor pra cima"}">${x ? `±${x}%` : "90%+"}</button>`).join("")}</div></div>`}<div class="ov-filters">${list.map(row).join("")}</div>${p.dirty ? '<button class="btn small gold wide-btn" data-ov="price">Buscar com estes filtros</button>' : ""}` : "";
  const box = (h) => `<div class="ov-pc">${item.r?.guide ? "" : "<h4>Quanto vale</h4>"}${h}</div>`;
  if (p.busy) return box(`<p class="ov-sub"><span class="spinner"></span> procurando parecidos no trade…</p>${rows}`);
  if (p.error) return box(`<div class="warn-box">${esc(p.error)}</div>${rows}<button class="btn small wide-btn" data-ov="price">Tentar de novo</button>`);
  if (p.why) return box(`<p class="ov-sub">${{ unknown: "O Codex não conhece esta base.", nofilter: "Nenhum mod marcado que o trade consiga filtrar. Marque um abaixo." }[p.why]}</p>${rows}`);
  if (!p.listings.length) return box(`${maybeHtml(p)}<p class="ov-sub">Nenhum parecido à venda agora. ${p.unid ? "Desmarque o nível ou a base pra abrir a busca." : R.all ? "Aumente a faixa ou desmarque algum mod." : "Desmarque algum mod pra abrir a busca."}</p>${rows}`);
  const e = p.est;
  return box(`${e ? estHtml(e, p) : ""}
    ${p.unid ? `<p class="ov-tip">Preço de itens que também estão sem identificar.${p.skipped.includes("base") ? " Quase não há dessa base: entraram outras bases do mesmo tipo." : p.skipped.length ? " Poucos no seu nível: entraram de nível menor." : ""}</p>${maybeHtml(p)}` : ""}
    <div class="ov-list"><div class="h"><span>Pedem</span><span>${p.unid ? "Nível" : "Contra o seu"}</span><span>Anunciado</span></div>${p.listings.slice(0, 6).map((x, i) => sellerHtml(x, i, p)).join("")}</div>
    <div class="ov-foot"><span>${p.total >= 10000 ? "10 mil ou mais" : p.total.toLocaleString("pt-BR")} à venda, do mais barato pro mais caro</span><button class="linkish" data-ov="trade">Abrir no trade ↗</button></div>${rows}`);
}
// com mais de um set de armas, diz de qual set é a mão comparada
const placePt = (o, n) => o.where ?? handPt(o.slot, n);
const handPt = (s, n) => `${SLOT[s] ?? s}${n && /^Weapon [12]$/.test(s) ? `, set ${ROMAN[n]}` : ""}`;
// ---------- potencial de craft ----------
const short = (t) => t.replace(/^[+#%\s]+(increased |to )?/, "").replace(/\n/g, " / ");
const potWhy = (p) => { const l = p.good.map((g) => `${short(g.norm)} T${g.tier}`).join(" e "); return `${l}${p.good.some((g) => g.build) ? ", que a sua build pede" : p.good.length > 1 ? ", dois mods disputados" : ", mod disputado"}`; };
const wantsOf = (r) => [...new Set((r.guide?.rows ?? []).flatMap((x) => x.mods ?? []))];
// raro bom que a pessoa achou: leva pra ficha de craft
const canTake = (r) => !inCampaign() && r.kind === "gear" && ["RARE", "MAGIC", "NORMAL"].includes(r.item.rarity) && !r.unidentified && !/^(Corrupted|Mirrored|Sanctified)$/m.test(item.text) && !/^Item Class: (Jewels|.*Flasks|Charms|Waystones|Tablet)/.test(item.text);
const takeBtn = () => '<button type="button" class="pot" data-ov="take"><i>⚒</i><span><b>Craftar este item</b><small>O que buscar, a chance e quanto gastar</small></span><em>' + esc(craftKey) + '</em></button>';
let craftKey = "";
const readKeys = async () => { craftKey = (await c.desk.overlay.state()).keys?.take ?? ""; setCraftKey(craftKey); };
async function take(text) {
  if (!text || !/^Item Class: /.test(text)) { await c.desk.overlay.show("item"); return c.desk.overlay.toast("Passe o mouse no item, aperte Ctrl+C e depois o atalho."); }
  takenAt = Date.now();
  turn++; // a conferência que estava chegando não abre por cima
  const wants = item?.text === text && item.r ? wantsOf(item.r) : [];
  craftOpening();
  await c.desk.overlay.show("craft");
  await craftTake(text, wants);
  if (!wants.length) c.api("/api/item/check", { method: "POST", body: { text, league: c.state.league } }).then((r) => { craftWants(text, wantsOf(r)); paint(); }).catch(() => {});
}
let takenAt = 0;
function potBox() {
  const p = item.pot;
  if (!p) return item.r && canTake(item.r) ? takeBtn() : "";
  const u = (item.potUi ??= {});
  const top = `<button type="button" class="pot ${u.open ? "open" : ""}" data-ov="pot" aria-expanded="${!!u.open}"><i>⚒</i><span><b>Potencial de craft</b><small>${esc(potWhy(p))}</small></span><em>${u.open ? "Fechar" : "Craftar"}</em></button>`;
  if (!u.open) return top;
  const tier = (x) => (x.minTier === 1 ? "T1" : `T${x.minTier} ou melhor`);
  return `${top}<div class="pot-b"><h4>Ele já tem</h4>${p.good.map((g) => `<div class="pot-m has"><i>✓</i><span>${esc(g.text)}</span><small>T${g.tier}</small></div>`).join("")}
    <h4>Buscar também</h4>${p.extra.map((x, i) => `<button type="button" class="pot-m ${x.on ? "on" : ""}" aria-pressed="${x.on}" data-ov="potmod" data-v="${i}" ${u.busy || (!x.on && !fits(p, x)) ? "disabled" : ""}><i>${x.on ? "✓" : ""}</i><span>${esc(x.norm.replace(/\n/g, " / "))}</span><small>${x.build ? "da build · " : ""}${tier(x)}</small></button>`).join("")}
    ${u.err ? `<div class="warn-box">${esc(u.err)}</div>` : ""}${u.busy ? `<div class="pot-p"><div><i style="width:${u.pct}%"></i></div><small>${esc(u.stage)}</small></div>` : `${craftBusy() ? '<p class="ov-tip">Você já tem um craft em andamento. Começar este apaga o progresso dele.</p>' : ""}<button class="btn small gold wide-btn" data-ov="potgo" ${p.extra.some((x) => x.on) || p.good.length > 1 ? "" : "disabled"}>${craftBusy() ? "Trocar pelo craft deste item" : "Começar o craft com este item"}</button>`}</div>`;
}
async function potGo() {
  const it = item, u = it.potUi;
  if (u.busy) return;
  Object.assign(u, { busy: true, err: null, pct: 0, stage: "Preparando a simulação" });
  paint();
  try {
    await craftFromItem(it.pot, (p) => { u.pct = Math.min(100, Math.round((p.done / p.total) * 100)); u.stage = p.stage; });
    u.busy = false;
    if (item === it && kind === "item") await c.desk.overlay.show("craft");
    else c.desk.overlay.toast("Craft pronto na aba Craft.");
  } catch (e) { u.busy = false; u.err = e.message; }
  paint();
}
function itemHtml() {
  if (!item) return '<p class="ov-empty">Passe o mouse num item no jogo e aperte <kbd>Ctrl</kbd>+<kbd>C</kbd>. Serve pra equipamento, moeda, waystone e tablet.</p>';
  if (item.html) return `${item.html}${priceBox()}`;
  if (item.busy) return '<p class="ov-empty"><span class="spinner"></span> calculando…</p>';
  if (item.error) return `<div class="warn-box">${esc(item.error)}</div>`;
  const r = item.r;
  if (r.kind === "price") return `<div class="ov-price">${r.img ? `<img src="${esc(r.img)}" alt="" onerror="this.remove()">` : ""}<div><h3>${esc(r.name)}</h3><b>${money(r.ex)}</b> <small>${c.state.economy?.items?.["Divine Orb"]?.ex <= r.ex ? `${n1(r.ex)} ex ` : ""}cada${r.change ? ` · ${r.change > 0 ? "▲" : "▼"} ${Math.abs(r.change)}% em 7 dias` : ""}</small></div></div>${r.stack > 1 ? `<div class="ov-total"><span>${r.stack.toLocaleString("pt-BR")} na pilha</span><b>${money(r.ex * r.stack)}</b></div>` : ""}<p class="ov-tip">${r.live ? "Preço do poe.ninja." : `Sem conexão: preço guardado de ${new Date(r.updated).toLocaleDateString("pt-BR")}.`}</p>`;
  if (r.kind === "other") return `<h3>${esc(r.name)}</h3><p class="ov-sub">O Codex não tem preço nem comparação pra este item.</p>`;
  const head = `<h3 class="r-${esc(r.item.rarity.toLowerCase())}">${esc(r.name)}</h3><p class="ov-sub">${r.unidentified ? `Não identificado${r.unidTier ? `, Tier ${r.unidTier}` : ""}` : esc(r.item.base)}${r.item.ilvl ? ` · nível ${r.item.ilvl}` : ""}</p>${potBox()}`;
  const T_PT = { Dagger: "adaga", Wand: "varinha", Staff: "cajado", Warstaff: "quarterstaff", Sceptre: "cetro", Bow: "arco", Crossbow: "besta", Spear: "lança", "One Hand Mace": "maça de uma mão", "Two Hand Mace": "maça de duas mãos", "One Hand Sword": "espada de uma mão", "Two Hand Sword": "espada de duas mãos", Talisman: "talismã", Focus: "foco", Shield: "escudo", Quiver: "aljava", Trap: "armadilha" };
  const tpt = (t) => T_PT[t] ?? t;
  const why = { worn: null, weapon: `Não é pra sua build: ela usa ${(r.uses ?? []).map(tpt).join(" e ")}, e isto é ${tpt(r.type)}. Veja só quanto vale.`, smith: "Você é Smith of Kitava com Smith's Masterwork: só dá pra usar peitoral normal (branco). Veja só quanto vale.", otherset: r.other ? `Vai no seu set ${ROMAN[r.other.set]}, no lugar do ${esc(r.other.name)}. Seu dano principal sai do set ${ROMAN[r.set]}, então trocar esta peça não mexe nele.` : "", socket: "Seu personagem ainda não tem encaixe de joia aberto na árvore. Se você abriu um agora, atualize o personagem no Codex.", slot: "Charms e frascos ainda não têm comparação aqui.", unid: "Ainda não dá pra comparar com o seu: os mods só aparecem depois de identificar. Mas dá pra ver por quanto vendem um igual, fechado.", me: "Importe seu personagem no Codex pra comparar.", engine: "Instale o motor de cálculo em Ajustes pra comparar." }[r.why];
  const lvl = r.tooHigh ? `<div class="warn-box">Pede nível ${r.tooHigh}: você ainda não consegue usar.</div>` : "";
  const g = r.guide?.rows.slice().sort((a, b) => b.next - b.now - (a.next - a.now))[0];
  const guide = g ? (g.unique ? `<p class="ov-sub">A sua build usa <b>${esc(g.unique)}</b> aqui.</p>` : `<div class="ov-guide"><span>${r.why === "worn" ? "Ele tem" : "Este tem"} do que a build pede</span><b>${Math.round(g.next * 100)}%</b>${r.why === "worn" ? "" : `<small>o que você usa (${SLOT[g.slot]}) tem ${Math.round(g.now * 100)}%</small>`}</div>`) : "";
  if (r.why === "worn") return `${head}<div class="verdict ok"><b>Você já usa este item</b> (${esc(r.where ?? SLOT[r.worn] ?? r.worn)}).</div>${guide}${priceBox()}`;
  if (why) return `${head}${lvl}<p class="ov-sub">${why}</p>${r.why === "unid" ? "" : guide}${priceBox()}`;
  const o = r.options[0];
  if (!o) return `${head}<div class="warn-box">Não deu pra calcular: ${esc(r.error ?? "sem resposta do motor")}.</div>${guide}${priceBox()}`;
  const [cls, txt] = verdictOf(o.gain.score, o.gain);
  const need = Object.entries(o.gain.need ?? {}).map(([k, v]) => `${v} de ${{ str: "Força", dex: "Destreza", int: "Inteligência", spirit: "Spirit" }[k] ?? k}`);
  return `${head}<div class="verdict ${cls}"><b>${txt}</b>${txt === "Não serve" || !o.cur ? "" : " "}${txt === "Não serve" ? `: ${esc(r.skill ?? "sua skill")} para de funcionar com ele` : o.cur ? `${cls === "mid" ? "ao" : "que o"} seu ${esc(o.cur.name)} (${esc(placePt(o, r.set))})` : `: ${esc(placePt(o, r.set))} está vazio`}</div>${lvl}
    <div class="ov-rows two">${rowsOf(o.gain).map(([l, v, u]) => `<div><span>${l}</span><b class="${v > 0.05 ? "up" : v < -0.05 ? "down" : ""}">${sign(v, u)}</b></div>`).join("")}</div>
    ${need.length ? `<div class="warn-box">Trocando, faltam ${need.join(" e ")}.</div>` : ""}
    ${r.options.slice(1).map((x) => `<p class="ov-sub">No lugar do ${esc(x.cur?.name ?? "slot vazio")} (${esc(placePt(x, r.set))}): ${verdictOf(x.gain.score, x.gain)[1].toLowerCase()}, dano ${sign(x.gain.dps * 100, "%")}, vida efetiva ${sign(x.gain.ehp * 100, "%")}.</p>`).join("")}${guide}${priceBox()}`;
}
async function readItem(text) {
  const id = ++turn;
  item = { busy: true };
  paint();
  try {
    await juiceReady();
    const html = juiceCheckText(text);
    if (id !== turn) return;
    item = html ? { html, text } : { text, r: await c.api("/api/item/check", { method: "POST", body: { text, league: c.state.league } }) };
    if (!inCampaign() && item.r?.kind === "gear" && item.r.item.rarity === "MAGIC" && item.r.why !== "worn") {
      const it = item;
      craftPotential(text, wantsOf(it.r)).then((p) => { if (p) { it.pot = p; paint(); } }).catch(() => {});
    }
    const st = await c.desk.overlay.state();
    if (id === turn && st.autoPrice && marketOpen() && (html || item.r.kind === "gear")) readPrice();
  } catch (e) {
    if (id === turn) item = { error: e.message };
  }
  paint();
}
async function readPrice() {
  const it = item;
  if (!it?.text) return;
  const old = it.price;
  it.price = { busy: true, rows: old?.rows };
  paint();
  try {
    it.seller = null;
    it.price = await c.api("/api/item/price", { method: "POST", body: { text: it.text, league: c.state.league, range: R.all, ranges: (it.ranges ??= {}), on: it.flipped && old?.rows ? old.rows.filter((r) => r.on).map((r) => r.key) : null } });
  } catch (e) {
    it.price = { error: e.message, rows: old?.rows, dirty: old?.dirty };
  }
  paint();
}
function flipFilter(k) {
  const r = item?.price?.rows?.find((x) => x.key === k);
  if (!r || !r.usable || r.locked) return;
  r.on = !r.on;
  item.flipped = item.price.dirty = true;
}
// Faixa dos mods: a geral fica guardada; a de um mod só vale pro item que está aberto.
const R = { all: 0 };
try { const v = Number(localStorage.getItem("codexFaixa")); if (RANGES.includes(v)) R.all = v; } catch {}
function setRange(v) {
  if (!RANGES.includes(v) || item?.price?.busy) return;
  R.all = v;
  try { localStorage.setItem("codexFaixa", String(v)); } catch {}
  if (!item) return;
  item.ranges = {};
  readPrice();
}
function modRange(k) {
  const r = item?.price?.rows?.find((x) => x.key === k);
  if (!r?.flex) return;
  r.range = RANGES[(RANGES.indexOf(r.range) + 1) % RANGES.length];
  delete r.hi;
  Object.assign(r, bounds(r, r.range));
  (item.ranges ??= {})[k] = r.range;
  item.price.dirty = true;
}

// ---------- triagem do baú ----------
// Cada Ctrl+C entra na lista. O preço vai numa fila, no ritmo que o trade aceita.
const KEY = "codexTriagem";
const Q = { on: false, min: 10, list: [], ...(() => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } })() };
const keepQ = () => { try { localStorage.setItem(KEY, JSON.stringify({ on: Q.on, min: Q.min, list: Q.list.slice(0, 60) })); } catch {} };
let pumping = false, waitUntil = 0;
function verdict(x) {
  if (x.err) return ["mid", "Não deu", x.err];
  if (x.st !== "done") return ["wait", x.st === "price" ? "vendo o preço" : "na fila", ""];
  const v = x.value;
  if (x.up) return ["ok", "Usar", x.up];
  if (v != null && v >= Q.min) return x.trust === "baixa" ? ["mid", "Conferir", "preço incerto"] : ["gold", "Vender", ""];
  if (x.pot) return ["craft", "Craftar", x.pot];
  if (v == null && x.kind !== "price") return ["mid", "Conferir", "sem parecido à venda"];
  return ["bad", "Descartar", ""];
}
async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    for (let x; (x = Q.list.find((y) => y.st !== "done" && !y.err)); ) {
      const left = waitUntil - Date.now();
      if (left > 0) await new Promise((r) => setTimeout(r, left));
      try {
        if (x.st === "new") {
          await juiceReady();
          const map = /^Item Class: (Waystones|Tablet)/i.test(x.text);
          const r = map ? { kind: "map" } : await c.api("/api/item/check", { method: "POST", body: { text: x.text, league: c.state.league } });
          x.kind = r.kind;
          if (r.kind === "price") { x.value = r.ex * r.stack; x.qty = r.stack; x.st = "done"; }
          else if (r.kind === "other") Object.assign(x, { st: "done", value: null });
          else {
            const o = r.options?.[0];
            x.worn = r.why === "worn";
            x.up = o && o.gain.score > 3 && o.gain.dps > -0.97 && !o.gain.need && !r.tooHigh ? `${r.jewel ? "Joia" : SLOT[o.slot] ?? o.slot}: ${rowsOf(o.gain).filter(([, v]) => v >= 0.5).slice(0, 2).map(([l, v, u]) => `${l.toLowerCase()} ${sign(v, u)}`).join(", ") || "conjunto melhor"}` : null;
            if (r.item?.rarity === "MAGIC") x.pot = await craftPotential(x.text, wantsOf(r)).then((p) => p && potWhy(p)).catch(() => null);
            x.st = "price";
            x.unid = !!r.unidentified;
          }
          paint();
        } else {
          const p = await c.api("/api/item/price", { method: "POST", body: { text: x.text, league: c.state.league, range: R.all } });
          Object.assign(x, { st: "done", value: p.est?.value ?? null, trust: p.est?.trust ?? null });
        }
      } catch (e) {
        const m = /em (\d+) (s|min)/.exec(e.message);
        if (/limitou/.test(e.message) && m) waitUntil = Date.now() + Number(m[1]) * (m[2] === "min" ? 60000 : 1000) + 1500;
        else x.err = e.message.slice(0, 80);
      }
      keepQ();
      paint();
    }
  } finally { pumping = false; }
}
function addToTriage(text) {
  if (Q.list.some((x) => x.text === text)) return void c.desk.overlay.toast("Esse já está na lista.");
  const l = text.split(/\r?\n/).map((t) => t.trim());
  const cut = l.findIndex((t) => /^-{4,}$/.test(t));
  const names = l.slice(2, cut < 0 ? 4 : cut);
  Q.list.unshift({ id: Date.now(), text, name: names[0] ?? "Item", base: names[1] ?? "", rarity: (/^Rarity: (.+)$/.exec(l[1] ?? "")?.[1] ?? "").toLowerCase(), st: "new" });
  Q.list.length = Math.min(Q.list.length, 60);
  keepQ();
  c.desk.overlay.toast(`${names[0] ?? "Item"} entrou na lista (${Q.list.length}).`);
  paint();
  pump();
}
function chestHtml() {
  const done = Q.list.filter((x) => x.st === "done" && !x.err);
  const sell = done.filter((x) => verdict(x)[1] === "Vender");
  const wait = Q.list.filter((x) => x.st !== "done" && !x.err).length;
  const blocked = waitUntil > Date.now() ? Math.ceil((waitUntil - Date.now()) / 1000) : 0;
  return `<div class="tri-h"><button class="btn small ${Q.on ? "" : "gold"}" data-ov="tri">${Q.on ? "Parar triagem" : "Começar triagem"}</button><div class="tri-min"><span>vale vender de</span><div class="seg">${[1, 5, 10, 20, 50].map((v) => `<button class="${Q.min === v ? "on" : ""}" data-ov="trimin" data-v="${v}">${v}</button>`).join("")}</div><span>ex</span></div></div>
    ${Q.on ? '<p class="ov-sub tri-on"><i></i>Passe o mouse nos itens e aperte Ctrl+C em cada um. Pode ir rápido.</p>' : Q.list.length ? "" : '<p class="ov-empty">Junte vários itens com Ctrl+C e veja de uma vez o que usar, vender, craftar ou jogar fora.</p>'}
    ${Q.list.length ? `<div class="tri">${Q.list.map((x) => { const [cls, t, why] = verdict(x); return `<div class="tri-r"><button class="tri-n r-${esc(x.rarity)}" data-ov="triopen" data-v="${x.id}" title="Abrir na conferência">${esc(x.name)}<small>${esc(x.err ? "" : why || x.base || (x.qty > 1 ? `${x.qty} na pilha` : ""))}</small></button><b>${x.st === "done" && x.value != null ? worth(x.value) : ""}</b><span class="tri-v ${cls}">${x.st !== "done" && !x.err ? '<span class="spinner"></span>' : ""}${t}</span><button class="x" data-ov="trirm" data-v="${x.id}" aria-label="Tirar da lista">✕</button></div>`; }).join("")}</div>
    <div class="ov-foot"><span>${wait ? `${wait} na fila${blocked ? `, o trade pediu pra esperar ${blocked} s` : ""}` : sell.length ? `Pra vender: ${sell.length}, somando` : "Nada acima do valor"} ${!wait && sell.length ? worth(sell.reduce((t, x) => t + x.value, 0)) : ""}</span><button class="linkish" data-ov="triclear">Limpar lista</button></div>` : ""}
    <h4>Buscas prontas</h4>${juiceOverlay.search()}`;
}

// ---------- build ----------
async function loadBuild() {
  if (!c.state.season?.build) c.state.season = await c.api("/api/season");
  const s = c.state.season;
  if (!s.buildId) return void (build = null);
  if (build?.id !== s.buildId) build = await c.api(`/api/builds/${s.buildId}`);
}
// ---------- campanha ----------
const lvOf = () => levelOf(c.state.season);
const setLv = (n) => setLevel(c.state.season, n);
let forced = null; // a pessoa escolheu ver campanha ou fim de jogo
function campaignHtml() {
  const lv = lvOf(), d = campaignData(c.state.season, build, lv);
  return `${stepHtml("data-ov", lv)}${nextHtml(d, lv, esc) || '<p class="ov-sub">Suas gemas já são as do fim do guia.</p>'}
    <h4>Agora (${span(d.stage)})</h4>${gemsHtml(d, esc)}
    ${d.uniq.length ? `<h4>Únicos da build que você já pode usar</h4><p class="ov-sub">${d.uniq.map((x) => `${esc(x.item.name)} (nível ${x.item.levelReq})`).join(", ")}</p>` : ""}
    ${d.plan?.tips?.length ? `<h4>${esc(d.plan.title)}</h4><ul class="cp-tips">${d.plan.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}`;
}
function buildHtml() {
  const s = c.state.season;
  if (!s?.buildId || !build) return '<p class="ov-empty">Escolha a build que você segue em Temporada.</p>';
  const campaign = s.stages.length > 1 && build.skillSets.length > 1;
  const showCamp = campaign && (forced ?? (inCampaign() || (s.me ? lvOf() < 65 : false)));
  const pick = campaign ? `<div class="seg ov-two cp-seg"><button class="${showCamp ? "on" : ""}" data-ov="camp" data-v="1">Campanha</button><button class="${showCamp ? "" : "on"}" data-ov="camp" data-v="0">Build atual</button></div>` : "";
  if (showCamp) return `${pick}${campaignHtml()}`;
  const lv = s.me?.level ?? 100;
  const st = s.stage != null ? s.stages[s.stage] : s.stages.filter((x) => x.from <= lv && lv <= x.to).at(-1) ?? s.stages.filter((x) => x.from <= lv).at(-1) ?? s.stages[0];
  const multi = build.skillSets.length > 1;
  const set = build.skillSets[multi ? Math.min(st?.idx ?? 0, build.skillSets.length - 1) : build.activeSkillSet];
  const card = (g) => build.gemCards?.[`${g.name}|${g.level}|${g.quality}`];
  const pic = (g) => (card(g)?.icon ? `<img src="https://cdn.poe2db.tw/image/${esc(card(g).icon)}.webp" alt="" onerror="this.outerHTML='<i>◆</i>'">` : "<i>◆</i>");
  const groups = (set?.groups ?? []).map((g) => ({ a: g.gems.filter((x) => !x.support && x.enabled !== false), s: g.gems.filter((x) => x.support && x.enabled !== false) })).filter((g) => g.a.length);
  groups.sort((a, b) => b.a.some((x) => x.name === build.mainSkill) - a.a.some((x) => x.name === build.mainSkill));
  const far = (s.plan?.compare?.slots ?? []).filter((x) => x.coverage < 90 && SLOT[x.slot]).slice(0, 5);
  return `${pick}<p class="ov-sub">${esc(build.title)}${st && multi ? ` · nível ${st.from} a ${st.to}` : ""}</p><div class="ov-gems">${groups.map((g) => `<div class="ov-gem">${pic(g.a[0])}<div><b>${g.a.map((x) => esc(x.name)).join(" + ")}</b><p>${g.s.length ? g.s.map((x) => esc(x.name)).join(", ") : "sem suportes"}</p></div></div>`).join("")}</div>
    ${far.length ? `<h4>Peças mais longe da build</h4><div class="ov-rows">${far.map((x) => `<div><span>${SLOT[x.slot]}</span><b>${x.coverage}%</b></div>`).join("")}</div>` : ""}`;
}

// ---------- pintura e cliques ----------
const HTML = { item: itemHtml, craft: craftOverlay, build: buildHtml, ...juiceOverlay, search: chestHtml };
const READY = { craft: craftReady, build: loadBuild, item: async () => {} };
function paint(force = false) {
  if (!kind) return;
  let html;
  try { html = HTML[kind](); } catch (e) { html = `<div class="warn-box">${esc(e.message)}</div>`; }
  if (html === sent && !force) return;
  sent = html;
  c.desk.overlay.paint({ kind, html });
}
async function opened(k) {
  readKeys().catch(() => {});
  kind = k;
  sent = "";
  if (!k) return;
  c.desk.overlay.paint({ kind, html: '<p class="ov-empty"><span class="spinner"></span> carregando…</p>' });
  try {
    await (READY[k] ?? juiceReady)();
  } catch (e) {
    return void c.desk.overlay.paint({ kind: k, html: `<div class="warn-box">${esc(e.message)}</div>` });
  }
  if (kind === k) paint(true);
}
async function act(d) {
  if (busy) return;
  busy = true;
  try {
    if (d.ov === "map") { await juiceReady(); const n = farmPlusOne(); c.desk.overlay.toast(n ? `Mapa ${n} contado.` : "Nenhuma sessão de farm aberta."); if (!n && !kind) await c.desk.overlay.show("farm"); }
    else if (d.ov === "take") await take(d.text ?? item?.text);
    else if (d.ov === "tri") { Q.on = !Q.on; keepQ(); if (Q.on) pump(); }
    else if (d.ov === "trimin") { Q.min = Number(d.v); keepQ(); }
    else if (d.ov === "trirm") { Q.list = Q.list.filter((x) => String(x.id) !== d.v); keepQ(); }
    else if (d.ov === "triclear") { Q.list = []; keepQ(); }
    else if (d.ov === "triopen") { const x = Q.list.find((y) => String(y.id) === d.v); if (x) { readItem(x.text); await c.desk.overlay.show("item"); } }
    else if (d.ov === "lv") setLv(lvOf() + Number(d.v));
    else if (d.ov === "camp") forced = d.v === "1";
    else if (d.ov === "pot") { item.potUi.open = !item.potUi.open; }
    else if (d.ov === "potmod") { const x = item.pot.extra[Number(d.v)]; if (x && (x.on || fits(item.pot, x))) x.on = !x.on; }
    else if (d.ov === "potgo") potGo();
    else if (d.ov === "price") readPrice();
    else if (d.ov === "tab") { item.tab = d.v; if (d.v === "want" && !item.want) findWant(); }
    else if (d.ov === "want") findWant();
    else if (d.ov === "wanttrade") window.open(item?.want?.r?.url ?? "", "_blank", "noopener");
    else if (d.ov === "filter") flipFilter(d.v);
    else if (d.ov === "market") { setMarket(true); c.phaseChanged(); if (item?.text && !item.price) readPrice(); }
    else if (d.ov === "maybe") readMaybe(d.v);
    else if (d.ov === "range") setRange(Number(d.v));
    else if (d.ov === "seller") { item.seller = item.seller === Number(d.v) ? null : Number(d.v); }
    else if (d.ov === "modrange") modRange(d.v);
    else if (d.ov === "trade") window.open(item?.price?.url ?? "", "_blank", "noopener");
    else if (d.ov === "stop") { await juiceAct({ jc: "stop" }); juiceGo("farm"); c.openView("juice"); await c.desk.overlay.hide(); await c.desk.focus(); }
    else if (d.jc) await juiceAct(d);
    else if (d.cf) await craftAct(d);
  } catch (e) {
    c.desk.overlay.toast(e.message);
  } finally {
    busy = false;
  }
  paint();
}
export async function overlayItem(text) {
  if (Date.now() - takenAt < 1500) return;
  if (kind === "craft" && pasteItem(text, true, true)) return paint();
  if (Q.on && marketOpen()) { addToTriage(text); if (!kind && !(await c.desk.overlay.state()).barNow) await c.desk.overlay.show("search"); return; }
  const st = await c.desk.overlay.state();
  if (!st.on || !st.auto) return;
  readItem(text);
  await c.desk.overlay.show("item", { auto: true });
}
// avisos também aparecem no overlay: a janela principal pode estar atrás do jogo
export const overlaySay = (m) => { if (kind) c.desk.overlay.toast(m); };
// baixa os desenhos que faltam antes de a pessoa precisar deles: o primeiro aperto do atalho já sai rápido
async function warmIcons() {
  if (!marketOpen()) return;
  try {
    const l = (await c.api(`/api/scan/icons?league=${encodeURIComponent(c.state.league)}`)).icons.filter((x) => x.src.startsWith("/api/"));
    await Promise.all([0, 1, 2].map(async () => { for (let x; (x = l.shift()); ) await fetch(x.src).catch(() => {}); }));
  } catch {}
}
export const syncOverlay = () => c?.desk.overlay.set({ kinds: overlayKinds(), prices: marketOpen(), league: c.state.league });
export function initOverlay(ctx) {
  c = ctx;
  syncOverlay();
  setTimeout(warmIcons, 15000);
  c.desk.overlay.onState(opened);
  c.desk.overlay.onDo(act);
  document.addEventListener("codex-price", async (e) => { await c.desk.overlay.show("item"); await readItem(e.detail); if (!item?.price) readPrice(); });
  c.desk.overlay.state().then((s) => s.kind && opened(s.kind)); // tela recarregada com o overlay aberto
  setInterval(() => paint(), 700);
  if (Q.on || Q.list.some((x) => x.st !== "done" && !x.err)) pump();
}

// ---------- ajustes ----------
const keyName = (k) => (k ? k.split("+").map((x) => `<kbd>${esc(x)}</kbd>`).join("+") : "sem atalho");
export async function overlayPane(el) {
  const s = await c.desk.overlay.state();
  if (!el?.isConnected) return;
  el.innerHTML = `<h3>Overlay no jogo</h3><p class="muted small">Uma janela pequena por cima do jogo. Recolhida, vira uma barrinha: clique nela ou use um atalho pra abrir, e arraste pela ponta pra mudar de lugar. Deixe o jogo em <b>Windowed Fullscreen</b> ou em janela: em tela cheia exclusiva nada aparece por cima. O Codex lê o que você copia com Ctrl+C e, só quando você aperta o atalho de preços, a tela. Não manda tecla nem clique pro jogo.</p>
    <label class="check-line"><input type="checkbox" data-ovs="on" ${s.on ? "checked" : ""}> Usar o overlay</label>
    <label class="check-line"><input type="checkbox" data-ovs="auto" ${s.auto ? "checked" : ""} ${s.on ? "" : "disabled"}> Mostrar a conferência quando eu copiar um item no jogo</label><label class="check-line"><input type="checkbox" data-ovs="autoPrice" ${s.autoPrice ? "checked" : ""} ${s.on ? "" : "disabled"}> Já buscar o preço de parecidos no trade</label><label class="check-line"><input type="checkbox" data-ovs="shade" ${s.shade ? "checked" : ""} ${s.on ? "" : "disabled"}> Escurecer o jogo na conferência e recolher quando eu clicar fora</label><p class="muted small">Aberta pelo Ctrl+C, ela também recolhe sozinha em 15 segundos se o mouse não estiver nela. As outras abas não escurecem nada, porque você usa enquanto joga.</p><div class="section-title">Barrinha recolhida</div><div class="seg" role="group" aria-label="Quando mostrar a barrinha">${[["game", "Só no jogo"], ["always", "Sempre"], ["off", "Não mostrar"]].map(([k, l]) => `<button type="button" class="${s.bar === k ? "on" : ""}" aria-pressed="${s.bar === k}" data-ovbar="${k}" ${s.on ? "" : "disabled"}>${l}</button>`).join("")}</div><p class="muted small">${s.bar === "always" ? "O overlay fica por cima de qualquer programa." : "Saiu do jogo com Alt+Tab, o overlay some. Voltou, ele reaparece como estava."}</p>
    <div class="section-title">Atalhos</div><div class="ov-keys">${Object.entries(LABEL).filter(([k]) => !s.hide.includes(k)).map(([k, [t, d]]) => `<div class="ov-key"><div><b>${t}</b><small>${d}</small>${s.on && s.failed.includes(k) ? '<small class="bad-txt">Outro programa já usa este atalho. Troque.</small>' : ""}${/\+[A-Z\d]$/.test(s.keys[k] ?? "") ? '<small class="bad-txt">O jogo também lê esta letra e pode fazer outra coisa. Prefira uma tecla F.</small>' : ""}</div><button class="btn small ghost" data-ovk="${k}" ${s.on ? "" : "disabled"} title="Clique e aperte o novo atalho">${keyName(s.keys[k])}</button></div>`).join("")}</div>
    <div class="section-title">Abas do overlay</div><div class="ov-hide">${Object.entries(LABEL).filter(([k]) => !["last", "item", "prices", "map", "take"].includes(k)).map(([k, [t]]) => `<label class="check-line"><input type="checkbox" data-ovhide="${k}" ${s.hide.includes(k) ? "" : "checked"} ${s.on ? "" : "disabled"}> ${t}</label>`).join("")}</div><p class="muted small">Desmarque o que você não usa: some a aba e o atalho dela. Conferir item fica sempre, porque é onde o Ctrl+C abre.</p><div class="section-title">Preços na tela</div><div class="seg" role="group" aria-label="Moeda dos preços na tela">${[["exalted", "Exalted"], ["divine", "Divine"], ["chaos", "Chaos"]].map(([k, l]) => `<button type="button" class="${s.unit === k ? "on" : ""}" aria-pressed="${s.unit === k}" data-ovunit="${k}" ${s.on ? "" : "disabled"}>${l}</button>`).join("")}</div><p class="muted small">Cada aperto do atalho tira uma foto da tela, reconhece os itens pelo desenho e mostra o preço de uma unidade no poe.ninja. A foto não sai do seu PC. Equipamento raro não entra: pra ele, use Ctrl+C.${s.prices ? "" : " Na campanha, só depois do Ato 4."}</p><div class="section-title">Aparência</div><div class="ov-look"><label class="field">Opacidade<input type="range" min="40" max="100" step="5" value="${s.opacity}" data-ovs="opacity" title="A conferência com fundo escurecido é sempre sólida"></label><label class="field">Tamanho<input type="range" min="80" max="140" step="5" value="${s.size}" data-ovs="size"></label></div>
    <div class="row"><button class="btn small" data-ovb="try" ${s.on ? "" : "disabled"}>Ver o overlay</button><button class="btn small ghost" data-ovb="pos">Voltar pro lugar original</button><button class="btn small ghost" data-ovb="keys">Atalhos de fábrica</button></div>`;
  const redo = () => overlayPane(el);
  el.onchange = async (e) => { if (e.target.dataset.ovhide) { e.stopPropagation(); await c.desk.overlay.set({ hide: [...el.querySelectorAll("[data-ovhide]:not(:checked)")].map((x) => x.dataset.ovhide) }); return redo(); } const k = e.target.dataset.ovs; if (!k) return; e.stopPropagation(); await c.desk.overlay.set({ [k]: e.target.type === "checkbox" ? e.target.checked : Number(e.target.value) }); if (e.target.type === "checkbox") redo(); };
  el.onclick = async (e) => {
    const b = e.target.closest("[data-ovb],[data-ovk],[data-ovbar],[data-ovunit]");
    if (!b) return;
    if (b.dataset.ovbar) { await c.desk.overlay.set({ bar: b.dataset.ovbar }); return redo(); }
    if (b.dataset.ovunit) { await c.desk.overlay.set({ unit: b.dataset.ovunit }); return redo(); }
    if (b.dataset.ovb === "try") return void c.desk.overlay.show("item");
    if (b.dataset.ovb === "pos") return void c.desk.overlay.set({ resetPos: true });
    if (b.dataset.ovb === "keys") { await c.desk.overlay.set({ resetKeys: true }); return redo(); }
    // captura: os atalhos param de valer enquanto isso, senão o próprio Codex engole a tecla
    await c.desk.overlay.freeze(true);
    b.classList.add("on");
    b.textContent = "Aperte o atalho…";
    const end = async (key) => {
      removeEventListener("keydown", down, true);
      removeEventListener("blur", stop);
      if (key !== undefined) await c.desk.overlay.set({ key: b.dataset.ovk, value: key }).catch((err) => c.alertBox(String(err.message).replace(/^.*Error: /, "")));
      await c.desk.overlay.freeze(false);
      redo();
    };
    const stop = () => end();
    const down = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (["Control", "Shift", "Alt", "Meta", "AltGraph"].includes(ev.key)) return;
      if (ev.key === "Escape") return end();
      if (["Backspace", "Delete"].includes(ev.key) && !ev.ctrlKey && !ev.altKey) return end("");
      const base = /^Key[A-Z]$/.test(ev.code) ? ev.code.slice(3) : /^Digit\d$/.test(ev.code) ? ev.code.slice(5) : /^Numpad\d$/.test(ev.code) ? `num${ev.code.slice(6)}` : ev.key;
      end([ev.ctrlKey && "Ctrl", ev.altKey && "Alt", ev.shiftKey && "Shift", base].filter(Boolean).join("+"));
    };
    addEventListener("keydown", down, true);
    addEventListener("blur", stop);
  };
}
