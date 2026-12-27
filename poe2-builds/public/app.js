import { renderTree, jewelColor } from "./tree.js";
import { GROUPS as RX_GROUPS, buildRegex, matchLine, itemTitle, suggest as rxSuggest } from "./regex.js";
import { startEmbers } from "./embers.js";
import { startSelects } from "./select.js";
import { startNumbers, startHints, askConfirm, askText } from "./controls.js";
import { initCraft, renderCraft, pasteItem, craftLive } from "./craft.js";
import { initJuice, renderJuice, juiceGo, juicePaste, juiceChecking } from "./juice.js";
import { SLOT_PT, ROMAN, SET_SUFFIX, BODY_RUNE_PT } from "./slots.js";
import { startStale } from "./start.js";
import { job } from "./jobs.js";
import { initNews, newsOnStart } from "./news.js";
import { initNinja, openNinjaPanel } from "./ninja-panel.js";
import { initExtras, bindExtras, startHtml, tourHtml, historyHtml, historyStale, filterHtml, checkVersions, engineNote, versionsStale, appUpdateHtml } from "./extras.js";
import { initOverlay, overlayItem, overlayPane, overlaySay, syncOverlay } from "./overlay-host.js";
import { campaignPage, choiceHtml, levelOf, setLevel } from "./campaign.js";
import { canView, guessPhase, inCampaign, marketOpen, phase, setMarket, setPhase } from "./phase.js";

// presente só no aplicativo de PC (Electron)
const desk = window.codexApp ?? null;

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e4 ? Math.round(n / 1e3) + "k" : Math.round(n).toLocaleString("pt-BR"));
const pct = (n) => (n == null ? "—" : (Math.round(n * 10) / 10).toLocaleString("pt-BR") + "%");

const CLASS_COLORS = {
  Warrior: ["#7a1d14", "#c0392b"],
  Ranger: ["#1f4d1a", "#5aa34a"],
  Huntress: ["#2d5a1f", "#9bcc4a"],
  Witch: ["#3a1450", "#9b4ac0"],
  Sorceress: ["#14325a", "#4a8fd0"],
  Mercenary: ["#5a3a14", "#c08a3a"],
  Monk: ["#1f4a5a", "#4ab0c0"],
  Druid: ["#3a4a14", "#a0b04a"],
  Duelist: ["#5a1f3a", "#c04a7a"],
  Shadow: ["#1f1f3a", "#6a6ad0"],
};

const ATTR = { str: "Força", dex: "Destreza", int: "Inteligência" };

const state = {
  meta: null,
  league: "",
  builds: [],
  selClass: null,
  selAsc: null,
  classTab: "asc",
  view: "season",
  build: null,
  buildTab: "items",
  me: null,
  compare: null,
  rates: null,
  progTab: "me",
  budget: { slot: null, value: 50, currency: "exalted", maxLevel: "", status: "online", baseMode: "category", corrupted: "any", minScorePct: 0, sort: "match", preset: null, plan: null, planFor: null, planLoading: null, result: null, loading: false },
  specIdx: null,
  itemSetIdx: null,
  itemSel: null,
  season: null,
  seasonSel: null,
  seasonDoll: "mine",
  doctor: { data: null, loading: false, error: null },
  engine: null,
  hunt: { budget: Number(localStorage.getItem("huntBudget")) || 50, amount: Number(localStorage.getItem("huntAmount")) || Number(localStorage.getItem("huntBudget")) || 50, currency: localStorage.getItem("huntCur") || "exalted", count: 4, status: "online", only: null, running: false, order: [], results: {} },
  tools: { resist: { cur: { fire: 0, cold: 0, lightning: 0, chaos: 0 }, cap: 75, useChaos: false, filled: false, budget: "", currency: "exalted", budgetEx: 0, maxLevel: "", status: "securable", running: false, order: [], results: {}, slots: Object.fromEntries(["helmet", "body", "gloves", "boots", "belt", "amulet", "ring1", "ring2", "shield", "focus"].map((k) => [k, { on: ["helmet", "gloves", "boots", "belt", "ring1", "ring2"].includes(k), type: "auto" }])) } },
};

const slotPt = (s) => SLOT_PT[s] ?? s;
const DOLL = { "Weapon 1": "w1", "Weapon 2": "w2", Helmet: "helm", "Body Armour": "body", Gloves: "gloves", Boots: "boots", Amulet: "amulet", "Ring 1": "ring1", "Ring 2": "ring2", "Ring 3": "ring3", Belt: "belt" };
const dolls = {};

const iconUrl = (it) => it?.art?.icon ?? (it?.art?.path ? `https://cdn.poe2db.tw/image/${it.art.path}.webp` : null);
const runeImg = (r) => (r.art ? `<span class="rune-img"><img src="/art/craft/${esc(r.art.split("/").pop())}.webp" alt="" loading="lazy" onerror="this.remove()"></span>` : '<i class="rune-img none"></i>');
const itemImg = (it) => {
  const u = iconUrl(it);
  const alt = it?.art?.alt && it.art.alt !== u ? it.art.alt : "";
  // se a arte do jogo falhar, tenta o ícone do guia (Mobalytics) antes de desistir
  return u ? `<img class="item-img" src="${esc(u)}" alt="" loading="lazy" ${alt ? `data-alt="${esc(alt)}" ` : ""}onerror="if(this.dataset.alt){this.src=this.dataset.alt;this.dataset.alt=''}else this.remove()">` : alt ? `<img class="item-img" src="${esc(alt)}" alt="" loading="lazy" onerror="this.remove()">` : "";
};
const JEWEL_PT = { emerald: "Esmeralda", sapphire: "Safira", ruby: "Rubi", diamond: "Diamante", "time-lost-emerald": "Esmeralda Perdida no Tempo", "time-lost-sapphire": "Safira Perdida no Tempo", "time-lost-ruby": "Rubi Perdido no Tempo", "time-lost-diamond": "Diamante Perdido no Tempo" };

// Cabeçalho de visão: o título diz o que está na tela; o seletor tem largura fixa (não estica com o texto).
const splitStage = (t) => {
  const m = /^(.*?)\s*·\s*(n[ií]vel\s+\d+\s*[–-]\s*\d+)\s*$/i.exec(String(t ?? "").trim());
  return m ? { name: m[1].trim(), range: m[2] } : { name: String(t ?? "").trim(), range: "" };
};
const viewHead = ({ kicker, title, sub = "", badge = "", tools = "" }) => `<div class="view-head"><div class="vh-text"><div class="vh-kicker">${esc(kicker)}</div><h3 class="vh-title" title="${esc(title)}">${esc(title)}${badge ? `<span class="vh-badge">${esc(badge)}</span>` : ""}</h3>${sub ? `<div class="vh-sub">${sub}</div>` : ""}</div>${tools ? `<div class="vh-tools">${tools}</div>` : ""}</div>`;
const pickOpt = (value, label, selected) => `<option value="${esc(value)}" ${selected ? "selected" : ""}>${esc(label)}</option>`;

// Botão de compra padrão (todas as telas). PoE2: compra direta = ir ao hideout do vendedor;
// whisper só pra peça de negociação (sem compra direta); sem nenhum dos dois, abre a busca no site.
const needLoginBtn = (small = true) => `<button class="btn ${small ? "small " : ""}gold" data-need-login title="O trade só manda a viagem pro hideout pra sessão logada">⇢ Ir pro hideout</button>`;
const buyBtn = (l, { queryId = "", url = "", big = false } = {}) => {
  const cls = big ? "btn gold" : "btn small gold";
  if (l?.hideoutToken) return `<button class="${cls}" data-buy-travel="${esc(l.hideoutToken)}" data-buy-query="${esc(queryId)}" data-buy-seller="${esc(l.seller ?? "")}" title="${state.meta?.hasSession ? "Abre o hideout do vendedor no jogo (o jogo precisa estar aberto e logado na mesma conta)" : "Precisa do POESESSID em Ajustes → Trade e dados"}">⇢ Ir pro hideout</button>`;
  if (l?.instant) return needLoginBtn(!big);
  if (l?.whisper) return `<button class="${big ? "btn" : "btn small"}" data-copy="${esc(l.whisper)}" title="Peça de negociação (sem compra direta): cole no chat do jogo">Copiar whisper</button>`;
  return url ? `<a class="${big ? "btn" : "btn small"}" href="${esc(url)}" target="_blank" rel="noopener">Abrir no trade ↗</a>` : "";
};
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-buy-travel]");
  if (!btn || btn.disabled) return;
  if (!state.meta?.hasSession) {
    alertBox("Pra ir pro hideout, cole seu POESESSID em Ajustes → Trade e dados.", "info", 6000);
    return openSettings("data");
  }
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> viajando…';
  try {
    await api("/api/trade/travel", { method: "POST", body: { token: btn.dataset.buyTravel, league: state.league, queryId: btn.dataset.buyQuery || "" } });
    btn.innerHTML = "✓ indo pro hideout";
    alertBox(`Viajando pro hideout${btn.dataset.buySeller ? ` de ${btn.dataset.buySeller}` : ""}. Compre lá com o vendedor.`, "info", 5000);
  } catch (err) {
    btn.innerHTML = old;
    btn.disabled = false;
    alertBox(err.message);
    if (/POESESSID|sessão/i.test(err.message)) openSettings("data");
  }
});
const RUNE_TYPE = { SoulCore: "soul core", Idol: "ídolo", Talisman: "talismã" };
const RARITY_COLOR = { UNIQUE: "unique", RARE: "rare", MAGIC: "magic", NORMAL: "normal" };

// Encaixes em cima do item, como no jogo: a runa de verdade dentro do aro. Duas colunas; arma e item estreito, uma.
const RUNE_ART = (r) => (r?.art ? `/art/craft/${r.art.split("/").pop()}.webp` : "");
function socketsHtml(it) {
  const list = it.guideRunes?.length ? it.guideRunes : it.socketed ?? [];
  const n = Math.min(6, Math.max(it.sockets ?? 0, list.length));
  if (!n) return "";
  // sem o nome da runa (efeito somado ou desconhecido), o aro aparece cheio, sem desenho
  const known = new Set(list.flatMap((r) => r.mods ?? []).map((t) => t.replace(/\d+/g, "#")));
  const lines = Math.min(n, list.length + (it.runes ?? []).filter((t) => !/^Bonded:/i.test(t) && !known.has(t.replace(/\d+/g, "#"))).length);
  const narrow = (it.art?.w ?? 2) < 2;
  return `<span class="doll-sockets ${narrow ? "col" : ""}" data-n="${n}">${Array.from({ length: n }, (_, i) => {
    const r = list[i];
    const src = RUNE_ART(r);
    return `<i class="${r || i < lines ? "on" : ""}">${src ? `<img src="${esc(src)}" alt="${esc(r.name)}" onerror="this.remove()">` : ""}</i>`;
  }).join("")}</span>`;
}
const dollCell = (slot, it, key, { sel, cov, at } = {}) => `<div class="doll-cell ${DOLL[at ?? slot] ?? "extra"} ${it ? it.rarity : "empty"} ${sel === slot ? "sel" : ""}" data-doll="${esc(slot)}" data-dollkey="${key}"${cov != null ? ` style="--cov:${covColor(cov)}"` : ""}>
  ${it ? itemImg(it) : ""}${it ? socketsHtml(it) : ""}<span class="doll-label">${esc(it ? it.name : slotPt(slot))}</span>${cov != null ? `<span class="doll-cov">${cov}%</span>` : ""}</div>`;

// Sets de armas: a troca aparece no lugar das armas, como no jogo. O Master at Arms tem três.
const dollSet = {};
const setsIn = (gear, rules) => (rules?.third || gear["Weapon 1 Set 3"] || gear["Weapon 2 Set 3"] ? 3 : gear["Weapon 1 Swap"] || gear["Weapon 2 Swap"] ? 2 : 1);
const bodyRunesHtml = (list) => (list?.length ? `<div class="body-runes"><span>Runas no corpo</span>${list.map((r) => `<i class="on" title="${esc(`${BODY_RUNE_PT[r.slot] ?? r.slot}: ${r.name}${r.mods.length ? `\n${r.mods.join("\n")}` : ""}`)}">${RUNE_ART(r) ? `<img src="${esc(RUNE_ART(r))}" alt="${esc(r.name)}" onerror="this.remove()">` : ""}</i>`).join("")}</div>` : "");
function dollHtml(gear, key, opts = {}) {
  dolls[key] = gear;
  const n = setsIn(gear, opts.rules);
  const cur = Math.min(dollSet[key] ?? 1, n);
  const slotFor = (s) => (/^Weapon [12]$/.test(s) ? s + SET_SUFFIX[cur] : s);
  const main = Object.keys(DOLL).filter((s) => gear[s] || !/Ring 3/.test(s) || opts.rules?.ring3).map((s) => {
    const real = slotFor(s);
    return dollCell(real, gear[real], key, { sel: opts.sel, cov: opts.cov?.[real], at: s });
  }).join("");
  // os botões em cima de cada coluna de arma (como no jogo e nos sites de build)
  const pair = (side) => `<div class="doll-set-pair ${side}" role="group" aria-label="Set de armas">${ROMAN.slice(1, n + 1).map((r, i) => `<button type="button" class="doll-set ${cur === i + 1 ? "on" : ""}" data-dollset="${i + 1}" data-dollsetkey="${key}" aria-pressed="${cur === i + 1}" title="Set de armas ${r}">${r}</button>`).join("")}</div>`;
  const setBar = n > 1 ? `<div class="doll-sets">${pair("left")}${pair("right")}</div>` : "";
  const extras = Object.keys(gear).filter((s) => !DOLL[s] && !/^Weapon [12] (Swap|Set 3)$/.test(s)).sort((a, b) => (SLOT_ORDER.indexOf(a) + 1 || 99) - (SLOT_ORDER.indexOf(b) + 1 || 99));
  return `${setBar}<div class="doll">${main}</div>${extras.length ? `<div class="doll-extras">${extras.map((s) => dollCell(s, gear[s], key, { sel: opts.sel, cov: opts.cov?.[s] })).join("")}</div>` : ""}${bodyRunesHtml(opts.bodyRunes)}`;
}

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { "content-type": "application/json", ...(opts.headers ?? {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(data?.error ?? `Erro ${r.status}`), { status: r.status, retryIn: data?.retryIn ?? null });
  return data;
}

function alertBox(msg, kind = "error", ms = 7000) {
  const el = document.createElement("div");
  el.className = `alert ${kind === "info" ? "info" : ""}`;
  el.textContent = msg;
  $("#alerts").appendChild(el);
  setTimeout(() => el.remove(), ms);
}

const usageForLeague = () => {
  const u = state.meta?.usage;
  if (!u?.length) return null;
  const l = (state.league || "").toLowerCase();
  return u.find((x) => x.league.toLowerCase() === l || x.slug === l.replace(/\s+/g, "")) ?? u.find((x) => l && x.league.toLowerCase().includes(l)) ?? null;
};

const classByName = (n) => state.meta.classes.find((c) => c.name === n);
const ascClass = (asc) => state.meta.classes.find((c) => c.ascendancies.some((a) => a.name === asc))?.name;

const artOf = (name) => state.meta?.art?.asc?.[name] ?? state.meta?.art?.classes?.[name] ?? null;

const artStyle = (name, size, zoom = 1, focusY = 0.5) => {
  const a = artOf(name);
  const sp = a && state.meta.art.sprites[a.file];
  if (!sp) return null;
  const k = (size * zoom) / a.s;
  const extra = size * zoom - size;
  const x = a.x * k + extra / 2;
  const y = a.y * k + extra * focusY;
  return `background-image:url('${sp.url}');background-size:${sp.w * k}px ${sp.h * k}px;background-position:-${x}px -${y}px`;
};

const thumbs = {};

async function buildThumbs() {
  const art = state.meta?.art;
  if (!art?.sprites) return;
  const imgs = {};
  await Promise.all(Object.values(art.sprites).map((sp) => new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      imgs[sp.url] = im;
      res();
    };
    im.onerror = res;
    im.src = sp.url;
  })));
  const S = 256;
  const zoom = 1.38;
  const focusY = 0.4;
  for (const name of [...Object.keys(art.classes ?? {}), ...Object.keys(art.asc ?? {})]) {
    const a = artOf(name);
    const im = a && imgs[art.sprites[a.file]?.url];
    if (!im) continue;
    const side = a.s / zoom;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    c.getContext("2d").drawImage(im, a.x + (a.s - side) / 2, a.y + (a.s - side) * focusY, side, side, 0, 0, S, S);
    try {
      thumbs[name] = c.toDataURL("image/webp", 0.9);
    } catch {}
  }
}

const portrait = (name, size, extra = "") => {
  if (thumbs[name]) return `<div class="portrait ${extra}" style="width:${size}px;height:${size}px;background-image:url('${thumbs[name]}');background-size:cover"></div>`;
  const st = artStyle(name, size, 1.38, 0.4);
  if (st) return `<div class="portrait ${extra}" style="width:${size}px;height:${size}px;${st}"></div>`;
  const cls = classByName(name) ? name : ascClass(name) ?? name;
  const [a, b] = CLASS_COLORS[cls] ?? ["#333", "#777"];
  return `<div class="portrait crest ${extra}" style="width:${size}px;height:${size}px;font-size:${size * 0.42}px;background:radial-gradient(circle at 35% 30%, ${b}, ${a} 70%)">${esc(name[0])}</div>`;
};

const heroArt = (name) => {
  const st = artStyle(name, 560);
  return st ? `<div class="hero-art" style="${st}"></div>` : "";
};

const crest = (cls) => portrait(cls, 64, "ringed");

const tagHtml = (tags = []) => `<div class="tags">${tags.map((t) => `<span class="tag ${esc(t.id)}" title="${esc(t.why)}">${esc(t.label)}</span>`).join("")}</div>`;

const divider = (label, extra = "") => `<div class="divider ${extra}"><span>${label}</span></div>`;

function renderClasses() {
  const u = usageForLeague();
  const classes = [...state.meta.classes].sort((a, b) => (u?.byClass[b.name] ?? 0) - (u?.byClass[a.name] ?? 0));
  $("#classes").innerHTML = `<div class="strip-inner">${classes.map((c) => {
    const p = u?.byClass[c.name];
    const count = state.builds.filter((b) => b.className === c.name).length;
    return `<button class="medal ${state.selClass === c.name ? "active" : ""}" data-class="${esc(c.name)}" title="${esc(c.name)} · ${count} build${count === 1 ? "" : "s"} no catálogo">
      ${portrait(c.name, 78, "ringed")}
      <span class="medal-name">${esc(c.name)}</span>
      <span class="medal-pct">${p != null ? pct(p) : count ? `${count} build${count === 1 ? "" : "s"}` : "&nbsp;"}</span>
    </button>`;
  }).join("")}</div>`;
}

const baseAsc = (name) => {
  for (const c of state.meta.classes) {
    const a = c.ascendancies.find((x) => x.name === name);
    if (a) return a.replaces ?? a.name;
  }
  return name;
};

const mergedAsc = (cl) => {
  const u = usageForLeague();
  return cl.ascendancies.filter((a) => !a.replaces).map((a) => {
    const names = [a.name, ...cl.ascendancies.filter((v) => v.replaces === a.name).map((v) => v.name)];
    const stats = names.map((n) => u?.byAsc[n]).filter(Boolean);
    return {
      ...a,
      cls: cl.name,
      variants: names.slice(1),
      names,
      pct: stats.length ? stats.reduce((t, x) => t + x.pct, 0) : null,
      trend: stats.reduce((t, x) => t + (x.trend ?? 0), 0),
      builds: state.builds.filter((b) => names.includes(b.ascendancy)),
    };
  });
};

const allMergedAsc = () => state.meta.classes.flatMap(mergedAsc).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));

const ascRows = (cls) => mergedAsc(classByName(cls)).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));

const buildRow = (b, pick = false) => `<div class="build-row ${state.season?.buildId === b.id ? "followed" : ""}" ${pick ? "data-follow" : "data-build"}="${esc(b.id)}">
  ${portrait(b.ascendancy || b.className, 58, "ringed")}
  <div class="grow">
    <h4>${esc(b.title)}${b.outdated ? `<span class="old-badge" title="Feita na versão ${esc(b.outdated.version)} do jogo (atual ${esc(b.outdated.current)})">versão ${esc(b.outdated.version)}</span>` : ""}</h4>
    <div class="build-meta">${esc(b.ascendancy || b.className)} · ${esc(b.mainSkill)} · nível ${b.level}${b.stages > 1 ? ` · ${b.stages} etapas` : ""}${b.source?.site ? ` · ${esc(b.source.site)}` : ""}</div>
    ${tagHtml(b.tags)}
  </div>
  <div class="build-stats">${state.season?.buildId === b.id ? '<span class="follow-badge">★ seguindo</span>' : ""}${b.dps ? `<span>DPS <b>${fmt(b.dps)}</b></span>` : ""}${b.ehp ? `<span>EHP <b>${fmt(b.ehp)}</b></span>` : ""}</div>
</div>`;

const trendHtml = (t) => (t > 0 ? `<span class="trend-up">▲ ${pct(t)}</span>` : t < 0 ? `<span class="trend-down">▼ ${pct(Math.abs(t))}</span>` : "");

const emptyBuilds = (asc) => `<div class="empty">Nenhuma build ${asc ? `de ${esc(asc)}` : ""} no seu catálogo ainda.<br>
  Cole o link do Path of Building de um guia ou de um personagem que você viu jogando.
  <div style="margin-top:12px"><button class="btn gold" data-action="add">+ Adicionar build</button></div></div>`;

const ascCard = (a, cls) => {
  const n = a.builds.length;
  return `<div class="asc-card ${state.selAsc === a.name ? "active" : ""}" data-asc="${esc(a.name)}" data-cls="${esc(cls)}">
    ${portrait(a.name, 118, "ringed big")}
    <h3>${esc(a.name)}</h3>
    <div class="asc-sub">${esc(cls)}</div>${a.variants?.length ? `<div class="asc-variant">variante: ${a.variants.map(esc).join(", ")}</div>` : ""}
    ${a.pct != null ? `<div class="asc-pct">${pct(a.pct)}</div>` : ""}
    <div class="asc-foot">${trendHtml(a.trend ?? 0)} ${n} build${n === 1 ? "" : "s"}</div>
  </div>`;
};

function renderBrowse() {
  const c = $("#content");
  const u = usageForLeague();
  if (!state.selClass) {
    const allAsc = allMergedAsc();
    const lead = allAsc[0]?.name ?? state.meta.classes[0].name;
    c.innerHTML = `<section class="hero">${heroArt(lead)}<div class="hero-text"><div class="eyebrow">Liga ${esc(state.league || "")}</div><h2>Escolha sua classe, exilado</h2><p>${u ? "Ascendências ordenadas pelo uso real dos jogadores na liga." : "Aqui ficam as builds que você guardou, por classe."} Escolha uma classe na faixa acima.</p></div></section>
      <div id="local-new"></div>
      ${divider(u ? "Ascendências mais jogadas" : "Ascendências")}
      <div class="asc-grid">${allAsc.slice(0, u ? 8 : 12).map((a) => ascCard(a, a.cls)).join("")}</div>
      ${divider("Builds do catálogo")}
      <div class="build-list">${state.builds.length ? state.builds.map((x) => buildRow(x)).join("") : emptyBuilds()}</div>`;
    api("/api/local/build-files").then((r) => {
      const html = localFilesHtml(r, { onlyNew: true });
      const el = $("#local-new");
      if (el && html) el.innerHTML = `${divider("Novas no seu PC")}<div class="pob-list panel local-new">${html}<div class="muted small">Arquivos .build que você baixou (Downloads) ou que estão no Build Planner do jogo.</div></div>`;
    }).catch(() => {});
    return;
  }
  const cls = classByName(state.selClass);
  const rows = ascRows(state.selClass);
  const classBuilds = state.builds.filter((b) => b.className === state.selClass);
  let body = "";
  if (state.selAsc) {
    const builds = classBuilds.filter((b) => baseAsc(b.ascendancy) === state.selAsc);
    body = `${divider(`Builds de ${esc(state.selAsc)}`)}
      <div class="build-list">${builds.length ? builds.map((x) => buildRow(x)).join("") : emptyBuilds(state.selAsc)}</div>`;
  } else if (state.classTab === "asc") {
    body = `<div class="asc-grid">${rows.map((a) => ascCard(a, state.selClass)).join("")}</div>
      ${divider("Builds da classe")}<div class="build-list">${classBuilds.length ? classBuilds.map((x) => buildRow(x)).join("") : emptyBuilds()}</div>`;
  } else {
    body = rows.map((a, i) => `<div class="rank-block"><div class="rank-head" data-asc="${esc(a.name)}" data-cls="${esc(state.selClass)}">${portrait(a.name, 48, "ringed")}${u ? `<span class="rank-n">${i + 1}</span>` : ""}<h3>${esc(a.name)}</h3>${a.pct != null ? `<span class="asc-pct small">${pct(a.pct)}</span>` : ""}</div>
      <div class="build-list">${a.builds.length ? a.builds.map((x) => buildRow(x)).join("") : `<div class="empty slim">Sem builds no catálogo.</div>`}</div></div>`).join("");
  }
  const r = state.selAsc ? rows.find((x) => x.name === state.selAsc) : null;
  const attrs = Object.entries(cls.attrs ?? {}).sort((a, b) => b[1] - a[1]).filter(([, v], i, arr) => v === arr[0][1]).map(([k]) => ATTR[k]).join(" / ");
  c.innerHTML = `<section class="hero">${heroArt(state.selAsc ?? state.selClass)}<div class="hero-text">
      <div class="eyebrow">${state.selAsc ? `Ascendência de ${esc(state.selClass)}` : `Classe · ${esc(attrs)}`}</div>
      <h2>${esc(state.selAsc ?? state.selClass)}</h2>
      <p>${state.selAsc ? (r?.pct != null ? `${pct(r.pct)} dos jogadores da liga ${trendHtml(r.trend ?? 0)}` : "Uso na liga indisponível no momento") : `${u?.byClass[state.selClass] != null ? `${pct(u.byClass[state.selClass])} dos jogadores da liga · ` : ""}${cls.ascendancies.filter((a) => !a.replaces).length} ascendências`}</p>
      ${state.selAsc ? `<div class="hero-actions"><button class="btn ghost" data-action="back-class">← ${esc(state.selClass)}</button></div>` : ""}
    </div></section>
    ${state.selAsc ? "" : `<div class="tabs"><div class="tab ${state.classTab === "asc" ? "active" : ""}" data-classtab="asc">Ascendências</div><div class="tab ${state.classTab === "top" ? "active" : ""}" data-classtab="top">${u ? "Mais usadas" : "Builds por ascendência"}</div></div>`}
    ${body}`;
}

function renderSide() {
  const s = $("#side");
  const u = usageForLeague();
  const rankRow = (a, i) => `<div class="rank" data-asc="${esc(a.name)}" data-cls="${esc(a.cls)}">${portrait(a.name, 34, "ringed")}<span class="grow">${esc(a.name)}<small>${esc(a.cls)}</small></span>${a.pct != null ? `<span class="rank-pct">${pct(a.pct)}</span>` : ""}</div>`;
  const src = `<div class="side-foot">${u ? `Uso na liga ${esc(u.league)}${u.total ? ` · ${u.total.toLocaleString("pt-BR")} personagens` : ""}` : "Uso na liga indisponível agora"}</div>`;
  if (!state.selClass) {
    const top = allMergedAsc();
    s.innerHTML = `${u ? `<div class="side-box"><h4>Mais usadas</h4>${top.slice(0, 10).map(rankRow).join("")}${src}</div>` : ""}
      ${state.builds.length ? `<div class="side-box"><h4>Recentes</h4>${state.builds.slice(0, 6).map((b) => `<div class="mini" data-build="${esc(b.id)}">${portrait(b.ascendancy || b.className, 30, "ringed")}<span class="grow"><b>${esc(b.title)}</b><small>${esc(b.mainSkill)}</small></span></div>`).join("")}</div>` : ""}`;
    return;
  }
  const rows = ascRows(state.selClass);
  const list = state.selAsc ? rows.filter((r) => r.name === state.selAsc) : rows;
  s.innerHTML = `<div class="side-box"><h4>${u ? "Mais usadas" : "Ascendências"} · ${esc(state.selAsc ?? state.selClass)}</h4>` + list.map((a) => `${rankRow({ ...a, cls: state.selClass })}${a.builds.slice(0, 4).map((b) => `<div class="mini sub" data-build="${esc(b.id)}"><span class="grow"><b>${esc(b.title)}</b><small>${esc(b.mainSkill)}${b.dps ? ` · DPS ${fmt(b.dps)}` : ""}</small></span></div>`).join("")}`).join("") + `${src}</div>`;
}

const modLine = (cls, text) => `<div class="mod ${cls}">${esc(text)}</div>`;

function itemBody(item, hit) {
  const parts = [];
  if (item.props?.length) parts.push(`<div class="props">${item.props.map((p) => { const [k, v] = p.split(": "); return `<div>${esc(k)}: <b>${esc(v)}</b></div>`; }).join("")}</div><div class="sep"></div>`);
  if (item.levelReq) parts.push(`<div class="req">Requer nível ${item.levelReq}${item.ilvl ? ` · ilvl ${item.ilvl}` : ""}</div>`);
  if (item.enchants?.length) parts.push(`<div class="sep"></div>` + item.enchants.map((t) => modLine("enchant", t)).join(""));
  if (item.implicits?.length) parts.push(`<div class="sep"></div>` + (item.implicitsShown ?? item.implicits).map((t) => modLine("imp", t)).join(""));
  if (item.explicits?.length) parts.push(`<div class="sep"></div>` + item.explicits.map((m) => {
    const text = typeof m === "string" ? m : m.text;
    const cls = typeof m === "string" ? "" : m.crafted ? "crafted" : m.fractured ? "fractured" : m.desecrated ? "desecrated" : "";
    return hit?.(text) ? `<div class="mod hit">✔ ${esc(text)}</div>` : modLine(cls, m.shown ?? text);
  }).join(""));
  // único com mods sorteados: o guia já vem com o que ele pede; aqui, o que mais pode vir
  for (const r of item.rolls ?? []) {
    const short = r.from.length <= 5;
    parts.push(`<div class="rolls"><b>${r.n > 1 ? `Mais ${r.n} mods sorteados` : "Mais 1 mod sorteado"} entre ${r.from.length}</b>${short ? r.from.map((v) => `<div>${esc(v.text)}</div>`).join("") : `<details><summary>${esc(r.from.slice(0, 4).map((v) => v.name).join(", "))}… ver todos</summary>${r.from.map((v) => `<div>${esc(v.text)}</div>`).join("")}</details>`}</div>`);
  }
  // runas com nome e imagem (do guia, ou reconhecidas no seu item); sem nome certo, só o texto do efeito
  const socketed = item.guideRunes?.length ? item.guideRunes : item.socketed;
  if (socketed?.length) {
    const grp = [];
    for (const r of socketed) {
      const g = grp.find((x) => x.name === r.name);
      if (g) g.n++;
      else grp.push({ ...r, n: 1 });
    }
    const total = Math.max(item.sockets ?? 0, socketed.length);
    parts.push(`<div class="sep"></div><div class="rune-box named">${grp.map((r) => `<div class="rune-row">${runeImg(r)}<div><b>${r.n > 1 ? `${r.n}× ` : ""}${esc(r.name)}</b>${r.mods.map((m) => `<span>${esc(m)}</span>`).join("")}${r.bonded?.length ? `<small title="Efeito “Bonded”: extra que só vale se a sua build puder usar">vinculada: ${esc(r.bonded.join(" · "))}</small>` : ""}</div></div>`).join("")}${total > socketed.length ? `<div class="rune-row free"><i class="rune-img none"></i><div><span>${(item.runes ?? []).some((t) => !/^Bonded:/i.test(t) && !socketed.some((r) => r.mods.some((m) => m.replace(/\d+/g, "#") === t.replace(/\d+/g, "#")))) ? "Outras runas não reconhecidas" : `${total - socketed.length} encaixe${total - socketed.length > 1 ? "s" : ""} vazio${total - socketed.length > 1 ? "s" : ""}`}</span></div></div>` : ""}</div>`);
  }
  else if (item.runes?.length) parts.push(`<div class="sep"></div><div class="rune-box"><div class="rune-t"><span class="rune-ico"></span>Runas${item.sockets ? ` · ${item.sockets} encaixe${item.sockets > 1 ? "s" : ""}` : ""}</div>${item.runes.map((t) => (/^Bonded:/i.test(t) ? `<div class="mod rune bonded" title="Efeito “Bonded” da runa: extra condicional">${esc(t.replace(/^Bonded:\s*/i, ""))}<small>vinculada</small></div>` : modLine("rune", t))).join("")}</div>`);
  else if (item.sockets) parts.push(`<div class="sep"></div><div class="rune-box empty"><div class="rune-t"><span class="rune-ico"></span>${item.sockets} encaixe${item.sockets > 1 ? "s" : ""} vazio${item.sockets > 1 ? "s" : ""}</div></div>`);
  if (item.corrupted) parts.push(modLine("corrupted", "Corrompido"));
  return parts.join("");
}

const guideRepeats = (item) => {
  const flat = (t) => String(t).toLowerCase().replace(/^\s*\d+\.\s*/, "").replace(/\s+/g, " ").trim();
  const have = new Set([item.name, item.base, ...(item.implicits ?? []), ...(item.explicits ?? []).map((m) => (typeof m === "string" ? m : m.text))].map(flat));
  return String(item.guide).split("\n").map(flat).filter(Boolean).every((l) => have.has(l));
};
const guideHtml = (item) => (item.guide && !guideRepeats(item) ? `<div class="guide-note in-item"><span>Guia</span>${esc(item.guide)}</div>` : "");
const itemCard = (slot, item, extra = "", attrs = "") => `<div class="item ${esc(item.rarity)}${itemImg(item) ? " has-art" : ""}" ${attrs}>
    <div class="item-head">${slot ? `<div class="slot">${esc(slotPt(slot))}</div>` : ""}<div class="name">${esc(item.name)}</div>${item.base && item.base !== item.name ? `<div class="base">${esc(item.base)}</div>` : ""}</div>
    <div class="item-main">${itemImg(item) ? `<div class="item-art">${itemImg(item)}</div>` : ""}<div class="item-body">${itemBody(item)}</div></div>${extra}
  </div>`;

function itemHtml(slot, item, id) {
  if (!item) return "";
  return itemCard(slot, item, `${guideHtml(item)}<div class="item-actions"><button class="btn small gold" data-item="${esc(id)}">Buscar similar ↗</button><button class="btn small" data-trade-opts="${esc(id)}">⚙ Filtros</button><button class="btn small" data-budget-item="${esc(id)}" data-slot="${esc(slot)}">💰 Orçamento</button></div>`);
}

function showItemTip(cell, item, slot) {
  const tip = $("#itemtip");
  tip.innerHTML = itemCard(slot, item);
  tip.classList.remove("hidden");
  const r = cell.getBoundingClientRect();
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  let left = r.right + 12;
  if (left + tw > window.innerWidth - 8) left = r.left - tw - 12;
  if (left < 8) left = 8;
  const top = Math.max(8, Math.min(window.innerHeight - th - 8, r.top));
  tip.style.left = left + "px";
  tip.style.top = top + "px";
}

const SLOT_ORDER = ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Ring 3", "Belt", "Weapon 1 Swap", "Weapon 2 Swap", "Weapon 1 Set 3", "Weapon 2 Set 3", "Flask 1", "Flask 2", "Charm 1", "Charm 2", "Charm 3", "Charm 4", "Prospero's Coin 1", "Prospero's Coin 2"];

const currentSet = () => {
  const b = state.build;
  const idx = state.itemSetIdx ?? b.activeItemSet;
  return b.itemSets[idx] ?? { slots: {} };
};

function tabItems() {
  const b = state.build;
  const set = currentSet();
  const ids = { ...set.slots };
  (b.specs[state.specIdx ?? b.activeSpec]?.sockets ?? []).forEach((s, i) => (ids[`Joia ${i + 1}`] = s.item));
  const gear = Object.fromEntries(Object.entries(ids).filter(([, id]) => b.items[id]).map(([slot, id]) => [slot, b.items[id]]));
  if (!state.itemSel || !gear[state.itemSel]) state.itemSel = ["Weapon 1", "Body Armour", ...Object.keys(gear)].find((s) => gear[s]) ?? null;
  const isIdx = state.itemSetIdx ?? b.activeItemSet;
  const isT = splitStage(b.itemSets[isIdx]?.title || `Conjunto ${isIdx + 1}`);
  const sel = b.itemSets.length > 1 ? viewHead({ kicker: "Itens", title: isT.name, sub: [isT.range, `${Object.keys(gear).length} itens`].filter(Boolean).join(" · "), tools: `<select id="itemset" data-prefix="Conjunto" style="width:300px">${b.itemSets.map((s, i) => pickOpt(i, splitStage(s.title || `Conjunto ${i + 1}`).range || s.title || `Conjunto ${i + 1}`, i === isIdx)).join("")}</select>` }) : "";
  const cur = state.itemSel ? itemHtml(state.itemSel, gear[state.itemSel], ids[state.itemSel]) : `<div class="empty">Build sem itens.</div>`;
  return `${sel}<div class="gear-layout"><div class="gear-doll panel">${dollHtml(gear, "build", { sel: state.itemSel, ...(b.kits?.[isIdx] ?? {}) })}<div class="doll-hint">passe o mouse para ver · clique para abrir</div>${b.kits?.[isIdx]?.squire ? `<div class="squire"><h4>Equipamento do Escudeiro</h4>${dollHtml(b.kits[isIdx].squire, "squire")}<div class="doll-hint">o Squire do Knight usa estas peças · passe o mouse para ver</div></div>` : ""}</div>
    <div class="gear-detail">${cur}</div></div>`;
}

const GEM_URL = (c) => (c?.icon ? `https://cdn.poe2db.tw/image/${c.icon}.webp` : null);
const kw = (s) => esc(s).replace(/\[([^\]|]+)\|([^\]]+)\]/g, '<span class="kw">$2</span>').replace(/\[([^\]]+)\]/g, '<span class="kw">$1</span>').replace(/\n/g, "<br>");
const gemKey = (g) => `${g.name}|${g.level}|${g.quality}`;
const gemCardOf = (g) => state.build?.gemCards?.[gemKey(g)] ?? null;
const GEM_COLOR_PT = { r: "Força", g: "Destreza", b: "Inteligência", w: "Sem atributo" };
const COST_PT = { Mana: "Mana", Life: "Vida", ES: "Energy Shield", Spirit: "Spirit" };

function gemOrb(g, card, size, extra = "") {
  const url = GEM_URL(card);
  const color = card?.color ?? (g.support ? "g" : "w");
  const initials = esc((g.name || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2));
  return `<div class="gem-orb c-${color} ${card?.lineage ? "lineage" : ""} ${g.enabled === false ? "off" : ""} ${g.support ? "sup" : "act"} ${extra}" style="--sz:${size}px" data-gem="${esc(gemKey(g))}"><span class="gem-fb">${initials}</span>${url ? `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>`;
}

function gemTipHtml(g, card) {
  if (!card) return `<div class="gemtip c-w"><div class="gt-head"><div class="gt-name">${esc(g.name)}</div></div><div class="gt-body"><div class="muted">Sem dados oficiais desta gema (talvez de uma versão antiga do jogo).</div></div></div>`;
  const props = [];
  props.push(`Nível <b>${g.level}</b>${g.quality ? ` · Qualidade <b>+${g.quality}%</b>` : ""}`);
  const cost = card.cost ? Object.entries(card.cost).map(([k, v]) => `<b>${v}</b> ${COST_PT[k] ?? k}`).join(", ") : "";
  const res = card.reservation ? Object.entries(card.reservation).map(([k, v]) => `<b>${v}</b> ${COST_PT[k[0].toUpperCase() + k.slice(1)] ?? k}`).join(", ") : "";
  if (cost) props.push(`Custo: ${cost}`);
  if (res) props.push(`Reserva: ${res}`);
  const tc = [card.cast && !card.kind?.includes("support") && !card.types.includes("Attack") ? `Tempo de conjuração <b>${(card.cast / 1000).toFixed(2)} s</b>` : "", card.crit ? `Crítico <b>${(card.crit / 100).toFixed(2)}%</b>` : ""].filter(Boolean).join(" · ");
  if (tc) props.push(tc);
  const lines = card.lines.map((l) => (l ? `<div class="gt-mod">${kw(l)}</div>` : `<div class="sep"></div>`)).join("");
  const qual = card.quality.map((q) => `<div class="gt-q">${q.real ? "" : `<span class="muted">Com ${q.at}% de qualidade:</span> `}${kw(q.text)}</div>`).join("");
  return `<div class="gemtip c-${card.color ?? "w"} ${card.lineage ? "lineage" : ""}"><div class="gt-head">${card.art ? `<img class="gt-art" src="https://cdn.poe2db.tw/image/${esc(card.art)}.webp" alt="" onerror="this.remove()">` : ""}<div class="gt-name">${esc(card.name)}</div><div class="gt-sub">${card.kind === "support" ? "Gema de suporte" : card.kind === "spirit" ? "Gema de spirit" : "Gema de skill"}${card.tags.length ? ` · ${esc(card.tags.join(", "))}` : ""}</div></div>
    <div class="gt-body"><div class="gt-props">${props.join("<br>")}</div>
    ${card.desc ? `<div class="sep"></div><div class="gt-desc">${kw(card.desc)}</div>` : ""}
    ${lines ? `<div class="sep"></div>${lines}` : ""}
    ${qual ? `<div class="sep"></div>${qual}` : ""}
    ${card.extra.length ? `<div class="sep"></div><div class="gt-extra">Também concede: ${esc(card.extra.join(", "))}</div>` : ""}
    ${card.color ? `<div class="gt-attr">${GEM_COLOR_PT[card.color]}</div>` : ""}</div></div>`;
}

function showGemTip(el, g, card) {
  const tip = $("#itemtip");
  tip.innerHTML = gemTipHtml(g, card);
  tip.classList.remove("hidden");
  const r = el.getBoundingClientRect();
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  let left = r.right + 12;
  if (left + tw > window.innerWidth - 8) left = r.left - tw - 12;
  if (left < 8) left = 8;
  tip.style.left = left + "px";
  tip.style.top = Math.max(8, Math.min(window.innerHeight - th - 8, r.top - 10)) + "px";
}

const gemLookup = {};

function tabGems() {
  const b = state.build;
  const idx = Math.min(state.skillSetIdx ?? b.activeSkillSet, b.skillSets.length - 1);
  const ss = b.skillSets[idx] ?? { groups: [] };
  const mine = state.me?.skills ?? null;
  const mainName = b.mainSkill;
  const groups = ss.groups.filter((g) => g.gems.length).map((g, i) => ({ g, i, actives: g.gems.filter((x) => !x.support), sups: g.gems.filter((x) => x.support) }));
  const rank = (x) => (x.actives.some((a) => a.name === mainName) ? 0 : !x.g.enabled ? 3 : x.actives.length ? 1 : 2);
  groups.sort((a, b2) => rank(a) - rank(b2) || a.i - b2.i);
  for (const k of Object.keys(gemLookup)) delete gemLookup[k];
  const reg = (g) => (gemLookup[gemKey(g)] = g);
  const ssT = splitStage(ss.title || `Conjunto ${idx + 1}`);
  const sel = b.skillSets.length > 1 ? viewHead({ kicker: "Gemas", title: ssT.name, sub: [ssT.range, `${groups.length} grupos de skill`].filter(Boolean).join(" · "), tools: `<select id="skillset" data-prefix="Conjunto" style="width:300px">${b.skillSets.map((s, i) => pickOpt(i, splitStage(s.title || `Conjunto ${i + 1}`).range || s.title || `Conjunto ${i + 1}`, i === idx)).join("")}</select>` }) : "";
  const cards = groups.map(({ g, actives, sups }) => {
    const main = actives[0] ?? g.gems[0];
    const mc = gemCardOf(main);
    reg(main);
    const myGroup = mine ? mine.find((grp) => grp.some((x) => !x.support && actives.some((a) => a.name === x.name))) : null;
    const myMain = myGroup?.find((x) => x.name === main.name);
    // nível do guia: do arquivo, ou do site do guia (Mobalytics) quando o .build não traz
    const guideLv = main.guessed ? main.guideLevel ?? null : main.level;
    const lvlNote = myMain && guideLv && myMain.level < guideLv ? `<span class="gem-cmp warn">você: nível ${myMain.level}</span>` : "";
    const usedNote = mine && actives.length && !myGroup ? `<span class="gem-cmp miss">você não usa</span>` : "";
    const otherActs = actives.slice(1);
    const links = [...otherActs, ...sups];
    const missing = (x) => mine && myGroup && x.support && !myGroup.some((m) => m.name === x.name);
    const meta = mc ? [mc.cost ? Object.entries(mc.cost).map(([k, v]) => `${v} ${COST_PT[k] ?? k}`).join(" · ") : "", mc.reservation ? Object.entries(mc.reservation).map(([k, v]) => `reserva ${v} ${k}`).join(" · ") : "", mc.crit ? `crítico ${(mc.crit / 100).toFixed(1)}%` : ""].filter(Boolean) : [];
    const recs = (mc?.rec ?? []).filter((n) => !g.gems.some((x) => x.name === n)).slice(0, 6);
    return `<div class="skill-card panel ${g.enabled ? "" : "disabled"} ${main.name === mainName ? "main" : ""}">
      <div class="skill-main">
        ${gemOrb(main, mc, 76, "big")}
        <div class="grow skill-info">
          <div class="skill-name">${esc(main.name)}${main.name === mainName ? '<span class="main-badge">skill principal</span>' : ""}${g.enabled ? "" : '<span class="off-badge">desativado</span>'}${usedNote}${lvlNote}</div>
          <div class="skill-sub">${guideLv ? `Nível ${guideLv}` : "Nível não informado no guia"}${main.guideSet ? ` · <span class="gem-set">Set de arma ${ROMAN[main.guideSet] ?? main.guideSet}</span>` : ""}${main.quality ? ` · ${main.quality}% qualidade` : ""}${g.slot ? ` · ${esc(slotPt(g.slot))}` : ""}${meta.length ? ` · ${esc(meta.join(" · "))}` : ""}</div>
          ${mc?.tags?.length ? `<div class="gem-tags">${mc.tags.slice(0, 6).map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
          ${mc?.desc ? `<div class="skill-desc">${kw(mc.desc)}</div>` : ""}
          ${g.note ? `<div class="guide-note"><span>Guia</span>${esc(g.note)}</div>` : ""}
        </div>
      </div>
      ${links.length ? `<div class="skill-links"><div class="links-line"></div>${links.map((x) => {
        const c = gemCardOf(x);
        reg(x);
        const miss = missing(x);
        return `<div class="link ${miss ? "missing" : ""}">${gemOrb(x, c, 50, miss ? "miss" : "")}<div class="link-name">${esc(x.name)}</div><div class="link-lv">${x.support && x.level <= 1 ? "" : x.level}${x.quality ? ` · ${x.quality}%` : ""}${miss ? " · <b>falta</b>" : ""}</div></div>`;
      }).join("")}</div>` : '<div class="muted" style="font-size:13px;margin-top:var(--s3)">Sem suportes.</div>'}
      ${recs.length ? `<div class="skill-recs"><span class="recs-t">O jogo também recomenda</span>${recs.map((n) => {
        const rg = { name: n, level: 20, quality: 0, support: true, enabled: true };
        reg(rg);
        return gemOrb(rg, gemCardOf(rg), 30, "rec");
      }).join("")}</div>` : ""}
    </div>`;
  }).join("");
  const note = mine ? `<div class="muted" style="font-size:13px;margin-bottom:var(--s3)">Comparando com seu personagem: suportes com anel laranja você ainda não tem nessa skill.</div>` : "";
  return `${sel}${note}<div class="skill-grid">${cards}</div>`;
}

let treeData = null;
let treeCtrl = null;
const loadTree = async () => (treeData ??= await fetch("/game/tree.json").then((r) => r.json()));

// Opções de árvore: as árvores do arquivo (iguais repetidas viram uma só) + as de cada variante do guia (atos, mapas…).
function treeOptions(b) {
  const opts = [];
  const seen = new Map();
  b.specs.forEach((s, i) => {
    const sig = [...s.nodes].sort((x, y) => x - y).join(",");
    if (seen.has(sig)) {
      seen.get(sig).same.push(i);
      return;
    }
    const o = { key: `s:${i}`, spec: i, title: s.title || `Árvore ${i + 1}`, nodes: s.nodes, sockets: s.sockets ?? [], ws: s.ws, same: [i] };
    seen.set(sig, o);
    opts.push(o);
  });
  const only = opts.length === 1 && b.specs.length > 1;
  for (const o of opts) if (o.same.length > 1) o.title = only ? `Árvore final do guia (igual em todos os níveis)` : `${o.title} (+${o.same.length - 1} iguais)`;
  const vs = (b.guideExtra?.variants ?? []).filter((v) => v.tree?.length);
  const guide = vs.map((v) => ({ key: `v:${v.id}`, title: `${v.title}${v.id === b.guideVariant ? " · a do seu .build" : ""}`, nodes: v.tree, ws: v.ws, jewelsExtra: v.jewels, group: "Árvores do guia (Mobalytics)" }));
  return { opts, guide, only };
}

async function tabTree() {
  const b = state.build;
  const { opts, guide, only } = treeOptions(b);
  const all = [...opts, ...guide];
  const activeKey = opts.find((o) => o.same.includes(b.activeSpec))?.key ?? opts[0]?.key;
  const cur = all.find((o) => o.key === state.treeKey) ?? all.find((o) => o.key === `s:${state.specIdx}`) ?? all.find((o) => o.key === activeKey) ?? all[0];
  const spec = cur ? { nodes: cur.nodes, sockets: cur.sockets ?? [] } : null;
  const mineNodes = state.me?.nodes?.length ? state.me.nodes : null;
  const mainVar = (b.guideExtra?.variants ?? []).find((v) => v.id === b.guideVariant);
  const guideJewels = cur?.jewelsExtra ?? (cur?.spec != null ? mainVar?.jewels : null) ?? {};
  // set de arma: do próprio arquivo (PoB) ou, se o .build não diz, da variante do guia
  const hasWs = (w) => w && (w[1]?.length || w[2]?.length || w[3]?.length);
  const wsSrc = hasWs(cur?.ws) ? cur.ws : cur?.spec != null && hasWs(mainVar?.ws) ? mainVar.ws : null;
  const weaponSets = {};
  if (wsSrc) for (const n of [1, 2, 3]) for (const id of wsSrc[n] ?? []) (weaponSets[id] ??= []).push(n);
  const nWs = [1, 2, 3].map((n) => (wsSrc?.[n] ?? []).length);
  setTimeout(async () => {
    await loadTree();
    const host = $("#tree-host");
    if (!host || !spec) return;
    treeCtrl?.destroy();
    const jewels = {};
    for (const s of spec.sockets ?? []) {
      const it = b.items?.[s.item];
      if (it) jewels[String(s.node)] = { name: it.name || it.base, base: it.base, rarity: it.rarity, mods: [...(it.implicits ?? []), ...(it.explicits ?? [])].map((m) => (typeof m === "string" ? m : m.text)).filter(Boolean) };
    }
    const allocated = new Set(spec.nodes.map(String));
    for (const [node, j] of Object.entries(guideJewels)) {
      if (jewels[node] || !allocated.has(String(node))) continue;
      jewels[node] = { name: j.unique ? j.name : `Joia ${JEWEL_PT[j.kind] ?? j.name}`, base: j.unique ? "Joia única" : j.name, kind: j.kind, rarity: j.unique ? "UNIQUE" : "RARE", mods: j.mods, trade: j.trade, fromGuide: true };
    }
    const guideLink = b.source?.link || b.guideUrl || "";
    const fromBuildFile = b.format === "build";
    treeCtrl = renderTree(host, { tree: treeData, art: state.meta.art, allocated: spec.nodes, compare: mineNodes, ascendancy: b.ascendancy, className: b.className, tooltip: $("#tooltip"), jewels, weaponSets, jewelNote: fromBuildFile ? "O guia (.build) não diz qual joia vai aqui: o arquivo do Build Planner só marca o encaixe." : "A build não tem joia neste encaixe.", guideLink });
    const mine = new Set((mineNodes ?? []).map(String));
    const nodes = spec.nodes.map((id) => ({ id: String(id), ...treeData.nodes[id] })).filter((n) => n.n);
    const ks = nodes.filter((n) => n.k === "k" && !n.asc);
    const nt = nodes.filter((n) => n.k === "n" && !n.asc);
    const asc = nodes.filter((n) => n.asc && (n.k === "n" || n.k === "k"));
    const sockets = nodes.filter((n) => n.k === "j" && !n.asc);
    const jewelCard = (n) => {
      const j = jewels[n.id];
      return `<div class="node-card jewel ${j ? "" : "empty-jewel"}" data-node="${n.id}" title="Clique para ver na árvore"${j ? ` style="--jc:${jewelColor(j)}"` : ""}>${j ? `<span class="jewel-gem ${/unique/i.test(j.rarity ?? "") ? "uniq" : ""}"></span>` : ""}${j?.trade ? `<a class="btn small jewel-trade" href="${esc(j.trade)}" target="_blank" rel="noopener" title="Abre a busca no trade oficial">Buscar no trade ↗</a>` : ""}${n.i !== undefined ? nodeIcon(n) : ""}<div><b class="${j && /unique/i.test(j.rarity ?? "") ? "uniq" : ""}">${esc(j ? j.name : "Encaixe sem joia informada")}</b>${j ? `${j.base && j.base !== j.name ? `<div class="s muted">${esc(j.base)}${j.fromGuide ? " · do guia" : ""}</div>` : ""}${j.mods.slice(0, 5).map((m) => `<div class="s">${esc(m)}</div>`).join("")}` : `<div class="s muted">${fromBuildFile ? "O guia não diz qual joia vai aqui" : "Sem joia na build"}</div>`}</div></div>`;
    };
    const missing = (n) => mineNodes && !mine.has(n.id);
    const card = (n, cls) => `<div class="node-card ${cls} ${missing(n) ? "missing" : ""}" data-node="${n.id}" title="Clique para ver na árvore">${n.i !== undefined ? nodeIcon(n) : ""}<div><b>${esc(n.n)}</b>${missing(n) ? '<span class="miss-tag">falta</span>' : ""}${n.s.map((s) => `<div class="s">${esc(s)}</div>`).join("")}</div></div>`;
    const sortMiss = (list) => (mineNodes ? [...list].sort((a, c) => missing(c) - missing(a)) : list);
    const nJ = sockets.filter((n) => jewels[n.id]).length;
    $("#tree-lists").innerHTML = `${asc.length ? `<div class="section-title">Ascendência</div><div class="node-list">${sortMiss(asc).map((n) => card(n, "asc")).join("")}</div>` : ""}
      ${sockets.length ? `<div class="section-title" style="margin-top:14px">Joias (${nJ} de ${sockets.length} encaixes)</div>${!nJ && fromBuildFile ? `<p class="muted" style="margin:0 0 8px;font-size:13px">O arquivo do Build Planner marca os encaixes, mas não diz quais joias usar.${guideLink ? ` Veja no <a href="${esc(guideLink)}" target="_blank" rel="noopener">guia original ↗</a>.` : ""}</p>` : ""}<div class="node-list">${sockets.map(jewelCard).join("")}</div>` : ""}
      ${ks.length ? `<div class="section-title" style="margin-top:14px">Keystones</div><div class="node-list">${sortMiss(ks).map((n) => card(n, "keystone")).join("")}</div>` : ""}
      <div class="section-title" style="margin-top:14px">Notáveis (${nt.length})${mineNodes ? ` · <span class="miss-count">${nt.filter(missing).length} faltando</span>` : ""}</div><div class="node-list">${sortMiss(nt).map((n) => card(n, "")).join("")}</div>`;
  });
  const optHtml = (o) => pickOpt(o.key, o.title.replace(" · a do seu .build", " ★"), o === cur);
  const sel = all.length > 1 ? `<select id="tree-opt" data-prefix="Árvore" style="width:300px">${guide.length ? `<optgroup label="Do arquivo .build">${opts.map(optHtml).join("")}</optgroup><optgroup label="Árvores do guia (Mobalytics)">${guide.map(optHtml).join("")}</optgroup>` : opts.map(optHtml).join("")}</select>` : `<span class="muted">${spec?.nodes.length ?? 0} pontos alocados</span>`;
  const src = state.me?.source;
  const meAge = state.me ? (src?.fetchedAt ? `lido ${ago(Date.parse(src.fetchedAt))}` : state.me.updatedAt ? `de ${new Date(state.me.updatedAt).toLocaleDateString("pt-BR")}` : "") : "";
  const cmpNote = mineNodes ? `<span class="muted" style="font-size:13px">Comparando com seu personagem${meAge ? ` (${esc(meAge)})` : ""}: <span class="lg miss"></span> laranja = falta pegar · <span class="lg extra"></span> azul = só você tem</span>` : `<span class="muted" style="font-size:13px">Importe seu personagem para ver o que falta na árvore.</span>`;
  const wsNote = nWs.some(Boolean) ? `<div class="ws-note">${nWs.map((n, i) => (n || i < 2 ? `<span class="ws-it"><span class="ws-dot ws${i + 1}"></span><b>Set de arma ${ROMAN[i + 1]}</b> ${n} pontos</span>` : "")).join("")}<span class="muted">Pontos que só valem com aquele set na mão. Cores: vermelho (I), verde (II)${nWs[2] ? " e roxo (III)" : ""}.</span></div>` : "";
  const onlyNote = only && !guide.length ? `<div class="muted" style="font-size:13px;margin:-4px 0 10px">O .build desse guia usa a mesma árvore em todos os níveis, por isso trocar a faixa de nível não mudava nada.</div>` : "";
  const curT = splitStage((cur?.title ?? "Árvore").replace(" · a do seu .build", "").replace(/ \(\+\d+ iguais\)$/, ""));
  const origin = cur?.key?.startsWith("v:") ? "árvore do guia (Mobalytics)" : "do arquivo da build";
  const head = viewHead({ kicker: "Árvore passiva", title: curT.name, badge: cur?.key === `v:${b.guideVariant}` ? "a do seu .build" : "", sub: [curT.range, `${cur?.nodes.length ?? 0} pontos`, origin].filter(Boolean).join(" · "), tools: all.length > 1 ? sel : "" });
  return `${head}<div class="tree-cmp">${cmpNote}</div>${wsNote}${onlyNote}<div class="tree-wrap" id="tree-host"><div class="empty"><span class="spinner"></span> carregando árvore…</div></div><div id="tree-lists"></div>`;
}

const nodeIcon = (n) => {
  const ic = treeData?.icons?.[n.i];
  const sh = treeData?.sheets?.skills;
  if (!ic || !sh) return "";
  const size = 34;
  const k = size / ic[2];
  return `<span class="node-ic ${n.k === "k" ? "k" : n.k === "n" ? "n" : ""}" style="background-image:url('${sh.url}');background-size:${sh.w * k}px ${sh.h * k}px;background-position:-${ic[0] * k}px -${ic[1] * k}px"></span>`;
};

// Texto do guia (Mobalytics): blocos já limpos no servidor; aqui só monta HTML escapado.
const gtParts = (parts) => parts.map((p) => {
  if (p.text === "\n") return "<br>";
  let t = esc(p.text);
  if (p.icon) t = `<span class="gt-ent"><img src="${esc(p.icon)}" alt="" loading="lazy" onerror="this.remove()">${t}</span>`;
  else if (p.b) t = `<b>${t}</b>`;
  if (p.i) t = `<i>${t}</i>`;
  return p.href ? `<a href="${esc(p.href)}" target="_blank" rel="noopener">${t}</a>` : t;
}).join("");
const gtBlocks = (blocks) => blocks.map((bl) => (bl.t === "h" ? `<h4>${gtParts(bl.parts)}</h4>` : bl.t === "ul" || bl.t === "ol" ? `<${bl.t}>${bl.items.map((it) => `<li>${gtParts(it)}</li>`).join("")}</${bl.t}>` : `<p>${gtParts(bl.parts)}</p>`)).join("");
const SECTION_PT = { "build overview": "Visão geral", "how it plays": "Como se joga", "how it works": "Como funciona", changelog: "Mudanças", "strengths and weaknesses": "Pontos fortes e fracos", "quest rewards": "Recompensas de missão" };

function guideTextHtml(b) {
  const tx = b.guideExtra?.texts;
  if (!tx) return "";
  const v = (b.guideExtra.variants ?? []).find((x) => x.id === b.guideVariant);
  const vDesc = v && tx.variantDesc?.[v.id];
  const card = (title, body, cls = "") => `<section class="gt-card panel ${cls}"><h3 class="gt-title">${esc(SECTION_PT[title.toLowerCase()] ?? title)}${SECTION_PT[title.toLowerCase()] ? `<small>${esc(title)}</small>` : ""}</h3><div class="gt-body">${body}</div></section>`;
  const parts = [];
  for (const sec of tx.sections) {
    if (sec.strengths || sec.weaknesses) parts.push(card(sec.title, `<div class="gt-sw"><div class="gt-good"><h4>Fortes</h4>${gtBlocks(sec.strengths ?? [])}</div><div class="gt-bad"><h4>Fracos</h4>${gtBlocks(sec.weaknesses ?? [])}</div></div>`, "wide"));
    else parts.push(card(sec.title, gtBlocks(sec.blocks), /changelog/i.test(sec.title) ? "muted-card" : /overview/i.test(sec.title) ? "wide" : ""));
  }
  if (vDesc?.length) parts.splice(1, 0, card(`Sua variante: ${v.title}`, gtBlocks(vDesc)));
  if (tx.quests?.length) {
    const byAct = {};
    for (const q of tx.quests) (byAct[q.act || "Outros"] ??= []).push(q);
    parts.push(card("Quest Rewards", `<p class="muted" style="margin-top:0">Recompensas permanentes das missões que o guia recomenda escolher.</p><div class="gt-quests">${Object.entries(byAct).map(([act, qs]) => `<div class="gt-act"><h4>${esc(act.replace(/^Act/, "Ato"))}</h4>${qs.map((q) => `<div class="gt-q"><b>${esc(q.name)}</b><span class="muted">${esc(q.area)}</span><span class="gt-reward">${esc(q.reward)}</span></div>`).join("")}</div>`).join("")}</div>`, "wide"));
  }
  return parts.length ? `<div class="section-title">Do guia (${esc(b.source?.site?.includes("Mobalytics") || /mobalytics/.test(b.source?.link ?? "") ? "Mobalytics" : "site do guia")}) <span class="muted" style="text-transform:none;letter-spacing:0">· texto do autor, em inglês</span></div><div class="gt-grid">${parts.join("")}</div>` : "";
}

function tabNotes() {
  const b = state.build;
  const guideHtml = guideTextHtml(b);
  return `${guideHtml}${b.notes || !guideHtml ? `<div class="section-title" ${guideHtml ? 'style="margin-top:16px"' : ""}>Notas do PoB</div>` : ""}
    ${b.notes ? `<div class="notes">${esc(b.notes)}</div>` : guideHtml ? "" : `<div class="empty panel">O autor não deixou notas no PoB. Veja os guias abaixo.</div>`}
    <div class="section-title" style="margin-top:16px">Guia completo</div>
    <div class="row">${b.guideUrl ? `<a class="btn gold" href="${esc(b.guideUrl)}" target="_blank" rel="noopener">Abrir guia salvo ↗</a>` : ""}${b.source?.link ? `<a class="btn" href="${esc(b.source.link)}" target="_blank" rel="noopener">Origem (${esc(b.source.site)}) ↗</a>` : ""}${b.guides.map((g) => `<a class="btn ghost" href="${esc(g.url)}" target="_blank" rel="noopener">${esc(g.label)} ↗</a>`).join("")}</div>
    <div class="row" style="margin-top:10px"><input id="guide-url" class="grow" placeholder="Cole aqui o link do guia (Maxroll, Mobalytics, vídeo...)" value="${esc(b.guideUrl ?? "")}"><button class="btn" data-action="save-guide">Salvar link</button></div>
    <div class="section-title" style="margin-top:16px">Minhas anotações</div>
    <textarea id="my-notes" rows="6" placeholder="Anote o que quiser sobre a build...">${esc(b.myNotes ?? "")}</textarea>
    <div class="row" style="margin-top:8px"><button class="btn" data-action="save-notes">Salvar anotações</button></div>`;
}

const covColor = (c) => (c >= 80 ? "var(--ok)" : c >= 50 ? "#d0a03c" : "var(--bad)");

function tabProgress() {
  const b = state.build;
  const cmp = state.compare;
  let html = "";
  const sub = state.progTab === "guide" ? "guide" : "me";
  const segHtml = `<div class="prog-seg"><div class="seg"><button class="${sub === "me" ? "on" : ""}" data-progtab="me">Seu personagem × build</button><button class="${sub === "guide" ? "on" : ""}" data-progtab="guide">Etapas do guia</button></div></div>`;
  if (sub === "me") {
  if (cmp) {
    const warn = [!cmp.sameClass && "classe diferente", !cmp.sameAsc && "ascendência diferente", !cmp.skillOk && `não usa ${b.mainSkill}`].filter(Boolean);
    html += `<div class="stage panel"><h3>Seu personagem × build</h3><div class="lv">nível ${cmp.level}${warn.length ? ` · ⚠ ${warn.join(", ")}` : ""}</div>
      <div style="margin:8px 0">${cmp.checks.map((c) => `<span class="check ${c.ok ? "ok" : "bad"}">${esc(c.label)}: <b>${c.label === "DPS" || c.label === "EHP total" ? fmt(c.mine) : c.mine}${c.unit ?? ""}</b> <span class="muted">/ ${c.label === "DPS" || c.label === "EHP total" ? fmt(c.target) : c.target}${c.unit ?? ""}</span></span>`).join("")}</div>
      <div class="section-title" style="margin-top:10px">O que trocar primeiro</div>
      ${cmp.slots.filter((s) => s.coverage < 95).map((s, i) => `<div class="prio"><div class="n">${i + 1}</div><div><div class="t"><b>${esc(slotPt(s.slot))}</b> → ${esc(s.target.name)} <span class="muted">${esc(s.target.base !== s.target.name ? s.target.base : "")}</span></div>
        <div class="r">${esc(s.reasons.join(" · "))}${s.levelOk ? "" : ` · item final pede nível ${s.target.levelReq}: busque versão de leveling`}</div>
        ${s.missing.length ? `<div class="r">Falta: ${esc(s.missing.slice(0, 4).join("; "))}${s.missing.length > 4 ? "…" : ""}</div>` : ""}</div>
        <div style="text-align:right"><div class="cov"><i style="width:${s.coverage}%;background:${covColor(s.coverage)}"></i></div><small class="muted">${s.coverage}% do item da build</small><br>${s.target.rarity === "UNIQUE" ? `<button class="btn small" data-trade-item='${esc(JSON.stringify(s.target))}'>Trade ↗</button> ` : ""}<button class="btn small" data-budget-slot="${esc(s.slot)}" data-maxlevel="${cmp.level < 90 ? cmp.level : ""}">💰 ${cmp.level < 90 ? `Buscar ≤ nv ${cmp.level}` : "Orçamento"}</button></div></div>`).join("") || `<div class="empty">Seu equipamento já cobre a build. Hora de fazer conteúdo!</div>`}
      ${cmp.missingNotables.length ? `<div class="section-title" style="margin-top:10px">Notáveis da build que você ainda não pegou</div><div class="muted">${esc(cmp.missingNotables.join(" · "))}</div>` : ""}
      <div class="row" style="margin-top:10px"><button class="btn small ghost" data-action="me">Atualizar meu personagem</button></div></div>`;
  } else {
    html += `<div class="stage panel"><h3>Compare com seu personagem</h3><p class="muted">Importe o PoB do seu personagem (no Path of Building: Importar/Exportar → importar personagem da conta → gerar código) para ver o que comprar primeiro, com base no seu nível.</p><button class="btn gold" data-action="me">Importar meu personagem</button></div>`;
  }
  html += `<details class="doc-more panel" ${cmp ? "" : "open"}><summary>Equipamento final da build <span class="muted">· do que mais pesa pro que menos pesa</span></summary><div class="doc-list">${b.buyOrder.map((o, i) => `<div class="prio"><div class="n">${i + 1}</div><div><div class="t"><b>${esc(slotPt(o.slot))}</b> → <span style="color:var(--${o.rarity === "UNIQUE" ? "unique" : o.rarity === "RARE" ? "rare" : "magic"})">${esc(o.name)}</span></div><div class="r">${esc([...o.reasons, o.levelReq ? `requer nível ${o.levelReq}` : ""].filter(Boolean).join(" · "))}</div></div></div>`).join("")}</div></details>`;
  return segHtml + html;
  }
  if (b.stagesView.length) {
    html += `<div class="section-title" style="margin-top:6px">Etapas do guia</div>` + b.stagesView.map((st) => `<div class="stage panel"><h3>${esc(st.title)}</h3><div class="lv">nível ${st.from}–${st.to}${st.guessed ? " (estimado)" : ""} · ${st.points} pontos</div>
      ${st.items.length ? `<div class="section-title" style="margin-top:8px">Itens desta etapa (prioridade)</div>${st.items.map((it, i) => `<div class="prio"><div class="n">${i + 1}</div><div><div class="t"><b>${esc(slotPt(it.slot))}</b> → <span style="color:var(--${it.item.rarity === "UNIQUE" ? "unique" : it.item.rarity === "RARE" ? "rare" : "magic"})">${esc(it.item.name)}</span></div><div class="r">${esc(it.reasons.join(" · "))}</div></div><div>${it.item.base || it.item.rarity === "UNIQUE" ? `<button class="btn small" data-trade-item='${esc(JSON.stringify(it.item))}' data-maxlevel="${st.to}">Trade ↗</button>` : ""}</div></div>`).join("")}` : ""}
      ${st.newGems.length ? `<div class="section-title" style="margin-top:8px">Gemas novas</div><div>${st.newGems.map((g) => `<span class="gem active">${esc(g)}</span>`).join("")}</div>` : ""}
      ${st.passives.length ? `<div class="section-title" style="margin-top:8px">Passivas importantes novas</div><div class="muted">${st.passives.map((p) => `<span title="${esc(p.stats.join("\n"))}">${esc(p.name)}</span>`).join(" · ")}</div>` : ""}</div>`).join("");
  }
  html += `<div class="section-title" style="margin-top:6px">Plano por nível</div>` + b.levelPlan.map((br) => `<div class="stage panel"><h3>${esc(br.title)}</h3><div class="lv">nível ${br.from}–${br.to}</div>
    <ul>${br.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
    ${br.unlocks.length ? `<div class="section-title" style="margin-top:8px">Únicos da build liberados aqui</div>${br.unlocks.map((u) => `<div class="prio"><div class="n">★</div><div><div class="t" style="color:var(--unique)">${esc(u.item.name)}</div><div class="r">${esc(slotPt(u.slot))} · requer nível ${u.item.levelReq}</div></div><div><button class="btn small" data-trade-item='${esc(JSON.stringify(u.item))}'>Trade ↗</button></div></div>`).join("")}` : ""}
    ${br.leveling.length ? `<div class="section-title" style="margin-top:8px">Versões de leveling (mesmos mods, nível ≤ ${br.to})</div>${br.leveling.map((l) => `<div class="prio"><div class="n">⚔</div><div><div class="t"><b>${esc(slotPt(l.slot))}</b> <span class="muted">${esc(l.item.base)}</span></div><div class="r">${esc(l.reasons.join(" · "))}</div></div><div><button class="btn small" data-budget-slot="${esc(l.slot)}" data-maxlevel="${br.to}">💰 Buscar</button></div></div>`).join("")}` : ""}</div>`).join("");
  return segHtml + html;
}

const priceToEx = (p) => {
  if (!p) return null;
  const r = state.rates ?? {};
  if (p.currency === "exalted") return p.amount;
  if (p.currency === "divine" && r.divine) return p.amount * r.divine;
  if (p.currency === "chaos" && r.chaos) return p.amount * r.chaos;
  return null;
};

const CURRENCY_PT = { exalted: "Exalted", divine: "Divine", chaos: "Chaos", annul: "Annulment", alch: "Alchemy", regal: "Regal", vaal: "Vaal" };
const CURRENCY_NAME = { exalted: "Exalted Orb", divine: "Divine Orb", chaos: "Chaos Orb", annul: "Orb of Annulment", alch: "Orb of Alchemy", regal: "Regal Orb", vaal: "Vaal Orb", wisdom: "Scroll of Wisdom", mirror: "Mirror of Kalandra" };
const curIcon = (id) => (state.meta?.currencyIcons?.includes(id) ? `/art/currency/${id}.png` : null);
const cur = (id, cls = "") => {
  const src = curIcon(id);
  const name = CURRENCY_NAME[id] ?? CURRENCY_PT[id] ?? id;
  return src ? `<img class="cur ${cls}" src="${src}" alt="${esc(name)}" title="${esc(name)}">` : `<span class="cur-txt">${esc(CURRENCY_PT[id] ?? id)}</span>`;
};
const exAmt = (v, cls = "") => `<span class="amt">${typeof v === "number" ? (Math.round(v * 10) / 10).toLocaleString("pt-BR") : esc(v)}${cur("exalted", cls)}</span>`;
const divAmt = (v, cls = "") => `<span class="amt">${typeof v === "number" ? v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : esc(v)}${cur("divine", cls)}</span>`;

// ---------- dinheiro: valor + moeda, convertido pela cotação ----------
const MONEY_CUR = ["exalted", "divine", "chaos"];
const exPer = (c) => (c === "exalted" ? 1 : state.rates?.[c] || null);
const toExAmt = (amount, c) => {
  const r = exPer(c);
  return r ? (Number(amount) || 0) * r : null;
};
const fromEx = (ex, c) => {
  const r = exPer(c);
  return r ? ex / r : null;
};
const roundMoney = (v, c) => (c === "exalted" ? Math.round(v) : c === "chaos" ? Math.round(v) : Math.round(v * 100) / 100);
function moneyConvHtml(amount, c) {
  const ex = toExAmt(amount, c);
  if (ex === null) return `<span class="muted small">sem cotação agora</span>`;
  const others = (c === "divine" ? ["exalted", "chaos"] : ["divine", "exalted", "chaos"]).filter((x) => x !== c && exPer(x)).map((x) => `<span class="amt">${roundMoney(fromEx(ex, x), x).toLocaleString("pt-BR")}${cur(x, "sm")}</span>`);
  // na linha do rótulo só cabe uma: a que ajuda a ter noção do valor
  return others.length ? `≈ ${others[0]}` : "";
}
function moneyField(prefix, label, amount, c) {
  return `<label class="field money-field"><span>${esc(label)}</span><span class="money"><input id="${prefix}-amt" type="number" min="0" step="${c === "divine" ? "0.5" : "5"}" value="${esc(amount)}"><select id="${prefix}-cur" data-money="${prefix}">${MONEY_CUR.map((x) => `<option value="${x}" ${x === c ? "selected" : ""} data-icon="${esc(curIcon(x) ?? "")}">${esc(CURRENCY_PT[x])}</option>`).join("")}</select></span><small class="money-conv" id="${prefix}-conv">${moneyConvHtml(amount, c)}</small></label>`;
}
// troca de moeda mantém o valor (500 ex → 2,37 div), digitar atualiza a conversão na hora
document.addEventListener("input", (e) => {
  const m = /^(.+)-amt$/.exec(e.target.id ?? "");
  if (!m) return;
  const c = $(`#${m[1]}-cur`)?.value ?? "exalted";
  const el = $(`#${m[1]}-conv`);
  if (el) el.innerHTML = moneyConvHtml(e.target.value, c);
});

/* ---------- orçamento: caçar o item mais perto do guia que cabe no bolso ---------- */
const BUD_GROUP = { damage: ["dano", "dmg"], "skill-level": ["skill", "skl"], life: ["vida", "life"], es: ["ES", "es"], resist: ["resist.", "res"], movement: ["movim.", "mov"], spirit: ["spirit", "spi"], defence: ["defesa", "def"], attribute: ["atrib.", "attr"], mana: ["mana", "mana"], loot: ["loot", "other"], other: ["outro", "other"] };
const BUD_PRESETS = [
  ["cheap", "Barato que resolve", "Aceita ~45% do guia; mínimos em 60% do alvo. Ordena por custo-benefício.", { minScorePct: 45, needF: 0.6, sort: "value" }],
  ["balanced", "Equilibrado", "Pelo menos 65% do guia; mínimos em 75%. Ordena pelo mais perto do guia.", { minScorePct: 65, needF: 0.75, sort: "match" }],
  ["guide", "Igual ao guia", "85%+ do guia; mínimos em 90%. Pra quem tem moeda.", { minScorePct: 85, needF: 0.9, sort: "match" }],
];
const BUD_SCORE = [[0, "Qualquer"], [40, "40%"], [60, "60%"], [75, "75%"], [90, "90%"]];
const fmtN = (v) => (v === null || v === undefined || v === "" ? "—" : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("pt-BR") : (Math.round(v * 10) / 10).toLocaleString("pt-BR"));

function budgetItemId() {
  const set = currentSet();
  return set.slots[state.budget.slot];
}

async function loadBudgetPlan() {
  const bs = state.budget;
  const id = budgetItemId();
  const key = `${state.build.id}:${id}`;
  if (!id || bs.planFor === key || bs.planLoading === key) return;
  bs.planLoading = key;
  try {
    bs.plan = await api("/api/trade/plan", { method: "POST", body: { buildId: state.build.id, itemId: id } });
    bs.planFor = key;
    bs.result = null;
    bs.preset = null;
  } catch (e) {
    bs.plan = null;
    bs.planFor = key;
    bs.planError = e.message;
  }
  bs.planLoading = null;
  if (state.buildTab === "budget") render();
}

function budRowHtml(r, i) {
  const [g, gc] = BUD_GROUP[r.group] ?? BUD_GROUP.other;
  const dis = r.unmatched || !r.target;
  const pips = [1, 2, 3].map((n) => `<button class="pip ${r.imp >= n ? "on" : ""}" data-bud="imp" data-i="${i}" data-v="${r.imp === n ? n - 1 : n}" title="Importância ${n}" ${dis || r.mode === "off" ? "disabled" : ""}></button>`).join("");
  const mode = (m, l) => `<button class="${r.mode === m ? "on" : ""}" data-bud="mode" data-i="${i}" data-v="${m}" ${dis && m !== "off" ? "disabled" : ""}>${l}</button>`;
  return `<div class="bud-row ${r.mode} ${dis ? "dis" : ""}">
    <span class="bud-g g-${gc}">${esc(g)}</span>
    <div class="bud-label"><b>${esc(r.label)}</b>${r.note ? `<small>${esc(r.note)}</small>` : ""}${r.from?.length > 1 ? `<small>soma de: ${esc(r.from.join(" · "))}</small>` : ""}</div>
    <div class="bud-target"><small>alvo</small><b>${fmtN(r.target)}</b></div>
    <div class="seg mini">${mode("need", "Precisa")}${mode("score", "Pontua")}${mode("off", "Ignora")}</div>
    <div class="bud-min">${r.mode === "need" ? `<small>mínimo</small><input type="number" data-bud-min="${i}" value="${esc(r.min ?? "")}" min="0" step="1" style="width:92px">` : r.mode === "score" ? `<small>importância</small><span class="pips">${pips}</span>` : ""}</div>
  </div>`;
}

function budHitChip(h) {
  const cls = h.value === null || !h.ratio ? "miss" : h.below ? "low below" : h.ratio >= 1 ? "ok" : h.ratio >= 0.7 ? "mid" : "low";
  const v = h.value === null ? "falta" : `${fmtN(h.value)}<span>/${fmtN(h.target)}</span>`;
  return `<span class="mchip ${cls}" title="${esc(h.label)}: ${h.value === null ? "não tem" : `${fmtN(h.value)} de ${fmtN(h.target)} (${Math.round(h.ratio * 100)}%)`}${h.need ? ` · obrigatório (mínimo ${fmtN(h.min)})` : ""}${h.below ? " — abaixo do mínimo" : ""}">${h.below ? "⚠ " : ""}${esc(h.label.length > 34 ? h.label.slice(0, 33) + "…" : h.label)} <b>${v}</b></span>`;
}

const budTier = (p) => (p >= 90 ? "t-a" : p >= 70 ? "t-b" : p >= 50 ? "t-c" : "t-d");

function budListingHtml(l, badges, isHit, full = 0, extra = "") {
  const rarity = /unique/i.test(l.rarity) || l.rarity === 3 ? "UNIQUE" : "RARE";
  const pct = l.pct ?? 0;
  const over = full && l.score > full ? Math.round(((l.score - full) / full) * 100) : 0;
  const when = l.indexed ? ago(Date.parse(l.indexed)) : "";
  const eq = l.equip && (l.equip.pdps || l.equip.edps)
    ? [["pDPS", l.equip.pdps], ["eDPS", l.equip.edps], ["APS", l.equip.aps]].filter(([, v]) => v)
    : l.equip ? [["Armadura", l.equip.ar], ["Evasão", l.equip.ev], ["ES", l.equip.es]].filter(([, v]) => v) : [];
  const ex = l.priceEx ?? priceToEx(l.price);
  const mods = [
    ...l.implicits.map((m) => `<div class="bl-mod imp">${esc(m)}</div>`),
    ...l.explicits.map((m) => `<div class="bl-mod ${isHit(m) ? "ok" : ""}">${esc(m)}</div>`),
    ...l.runes.map((m) => `<div class="bl-mod rune">${esc(m)}</div>`),
  ].join("");
  const travel = l.hideoutToken
    ? `<button class="btn gold bl-go" data-buy-travel="${esc(l.hideoutToken)}" data-buy-query="${esc(l.queryId ?? state.budget.result?.id ?? "")}" data-buy-seller="${esc(l.seller ?? "")}" title="${state.meta?.hasSession ? "O jogo precisa estar aberto e logado na mesma conta" : "Precisa do POESESSID em Ajustes → Trade e dados"}">⇢ Ir pro hideout</button>`
    : "";
  const whisper = !travel && l.instant ? needLoginBtn(false) : !travel && l.whisper ? `<button class="btn small gold" data-copy="${esc(l.whisper)}" title="Peça de negociação (sem compra direta): cole no chat do jogo">Copiar whisper</button>` : "";
  return `<article class="bl ${l.lead ? "t-b" : budTier(pct)} ${l.below ? "is-below" : ""}">
    <div class="bl-art" data-letter="${esc((l.base || "?").slice(0, 1))}">${l.icon ? `<img src="${esc(l.icon)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('noimg');this.remove()">` : ""}</div>
    <div class="bl-body">
      <div class="bl-top">
        <div class="bl-name"><b style="color:var(--${RARITY_COLOR[rarity]})">${esc(l.name || l.base)}</b>${l.name ? `<span>${esc(l.base)}</span>` : ""}${l.corrupted ? '<em class="badge bad">corrompido</em>' : ""}<small class="bl-req">${[l.ilvl ? `ilvl ${l.ilvl}` : "", l.reqLevel ? `requer nível ${l.reqLevel}` : ""].filter(Boolean).join(" · ")}</small></div>
        ${badges.length ? `<div class="bud-badges">${badges.map((b) => `<span class="badge ${b[0]}">${b[1]}</span>`).join("")}</div>` : ""}
      </div>
      <div class="bl-score ${l.lead ? "lead" : ""}">${l.lead ? `${l.lead}<small>${pct}% do item do guia` : `<b>${pct}%</b><span class="bl-bar"><i style="width:${Math.min(100, pct)}%"></i></span><small>do guia`}${over ? ` · <span class="ok-txt">passa ${over}% do alvo</span>` : ""}</small>${eq.length ? `<span class="bl-eq">${eq.map(([k, v]) => `${k} <b>${fmtN(v)}</b>`).join("")}</span>` : ""}</div>
      ${extra}
      ${(l.hits ?? []).length ? `<div class="bud-hits">${l.hits.map(budHitChip).join("")}</div>` : ""}
      <div class="bl-mods">${mods}</div>
    </div>
    <aside class="bl-buy">
      <div class="bl-price-box">
        ${l.price ? `<div class="bl-price"><b>${fmtN(l.price.amount)}</b>${cur(l.price.currency)}<span class="bl-cur-name">${esc(CURRENCY_PT[l.price.currency] ?? l.price.currency)}</span></div>` : '<div class="bl-price none">sem preço</div>'}
        <div class="bl-stats">
          ${l.price?.currency === "exalted"
            ? `<div><small>em Divine</small><b>${state.rates?.divine ? `≈ ${fmtN(Math.round((l.price.amount / state.rates.divine) * 100) / 100)}` : "—"}</b></div>`
            : `<div><small>em Exalted</small><b>${ex ? `≈ ${fmtN(Math.round(ex))}` : "—"}</b></div>`}
          ${l.perExText !== undefined ? `<div title="Quanto melhora por Exalted gasto, comparado com as outras ofertas desta lista."><small>custo-benefício</small><b>${l.perExText}</b></div>` : `<div title="Quanto da nota (% do guia) você leva por Exalted gasto. Maior = melhor negócio."><small>nota por ex</small><b>${l.perEx ? `${fmtN(l.perEx)}%` : "—"}</b></div>`}
        </div>
      </div>
      <div class="bl-seller"><i class="dot ${l.online ? "on" : ""}"></i><span class="nm">${esc(l.seller || "vendedor")}</span><small>${l.online ? "online" : "offline"}${when ? ` · ${when}` : ""}</small></div>
      <div class="bl-actions">${travel}${whisper}</div>
    </aside>
  </article>`;
}

function budSorted(r) {
  const bs = state.budget;
  const list = [...(r.listings ?? [])];
  const px = (l) => l.priceEx ?? priceToEx(l.price) ?? Infinity;
  if (bs.sort === "price") list.sort((a, b) => px(a) - px(b));
  else if (bs.sort === "value") list.sort((a, b) => (b.perEx ?? -1) - (a.perEx ?? -1) || b.pct - a.pct);
  else list.sort((a, b) => (a.below ?? 0) - (b.below ?? 0) || b.pct - a.pct || b.score - a.score || px(a) - px(b));
  return list;
}

function budBadges(r) {
  const list = r.listings ?? [];
  const out = new Map();
  const add = (l, b) => l && (out.get(l.id) ?? out.set(l.id, []).get(l.id)).push(b);
  const px = (l) => l.priceEx ?? priceToEx(l.price);
  const good = list.filter((l) => !l.below);
  add([...good].sort((a, b) => b.pct - a.pct || b.score - a.score)[0], ["gold", "★ mais perto do guia"]);
  add([...good].filter((l) => l.perEx).sort((a, b) => b.perEx - a.perEx)[0], ["green", "💰 melhor custo-benefício"]);
  const ok = good.filter((l) => l.pct >= Math.max(50, (state.budget.minScorePct || 0)) && px(l) !== null).sort((a, b) => px(a) - px(b))[0];
  add(ok, ["blue", "⚡ barato que resolve"]);
  return out;
}

function tabBudget() {
  const b = state.build;
  const set = currentSet();
  const slots = Object.entries(set.slots).filter(([s]) => !/flask|charm/i.test(s)).sort((a, c) => (SLOT_ORDER.indexOf(a[0]) + 1 || 99) - (SLOT_ORDER.indexOf(c[0]) + 1 || 99));
  const bs = state.budget;
  if (!bs.slot || !set.slots[bs.slot]) bs.slot = slots[0]?.[0] ?? null;
  const item = b.items[set.slots[bs.slot]];
  const key = `${b.id}:${set.slots[bs.slot]}`;
  if (item && bs.planFor !== key) loadBudgetPlan();
  const plan = bs.planFor === key ? bs.plan : null;
  const r = bs.result;
  const tpl = (x) => x.toLowerCase().replace(/[+-]?\d+(\.\d+)?/g, "#").replace(/[+-]#/g, "#").replace(/\s*\(local\)\s*$/, "").trim();
  const hitTpl = new Set((plan?.rows ?? []).filter((x) => x.mode !== "off" && x.text).map((x) => tpl(x.text)));
  const resOn = (plan?.rows ?? []).some((x) => x.mode !== "off" && x.group === "resist");
  const isHit = (m) => hitTpl.has(tpl(m)) || (resOn && /resistance/i.test(m)) || ((plan?.rows ?? []).some((x) => x.key === "p:life" && x.mode !== "off") && /maximum life/i.test(m));
  const divRate = state.rates?.divine;
  const budEx = bs.currency === "divine" && divRate ? (Number(bs.value) || 0) * divRate : Number(bs.value) || 0;
  const rows = plan?.rows ?? [];
  const active = rows.filter((x) => x.mode !== "off");

  const head = `<div class="stage panel bud-top">
    <div class="bud-target-card">${item ? itemCard(bs.slot, item, "") : ""}</div>
    <div class="bud-ctl">
      <h3>Caçar no trade</h3>
      <p class="muted">O mais perto do item do guia que cabe no seu bolso. Cada mod conta pontos pela importância; os marcados <b>Precisa</b> viram filtro obrigatório.</p>
      <div class="budget-form">
        <label class="field">Slot<select id="b-slot">${slots.map(([s]) => `<option value="${esc(s)}" ${s === bs.slot ? "selected" : ""}>${esc(slotPt(s))}</option>`).join("")}</select></label>
        ${moneyField("b", "Orçamento", bs.value, bs.currency)}
        <label class="field">Nível máx.<input id="b-level" type="number" min="1" max="100" value="${esc(bs.maxLevel)}" placeholder="qualquer" style="width:96px"></label>
        <label class="field">Vendedor<select id="b-status"><option value="online" ${bs.status === "online" ? "selected" : ""}>Online</option><option value="securable" ${bs.status === "securable" ? "selected" : ""}>Compra instantânea</option><option value="any" ${bs.status === "any" ? "selected" : ""}>Qualquer</option></select></label>
        <label class="field">Base<select id="b-base"><option value="category" ${bs.baseMode !== "exact" ? "selected" : ""}>Qualquer ${esc(plan?.item?.type || "do tipo")}</option><option value="exact" ${bs.baseMode === "exact" ? "selected" : ""}>Só ${esc(item?.base || "a mesma base")}</option></select></label>
        <label class="field">Corrompido<select id="b-corr"><option value="any" ${bs.corrupted !== "no" ? "selected" : ""}>Tanto faz</option><option value="no" ${bs.corrupted === "no" ? "selected" : ""}>Não</option></select></label>
      </div>
    </div>
  </div>`;

  if (!item) return head;
  if (item.rarity === "UNIQUE") {
    return `${head}<div class="stage panel"><h3>Único: ${esc(item.name)}</h3><p class="muted">A busca traz o próprio ${esc(item.name)}, do mais barato pro mais caro, dentro do orçamento.</p><button class="btn gold big" data-bud="go" ${bs.loading ? "disabled" : ""}>${bs.loading ? '<span class="spinner"></span> buscando…' : "Buscar"}</button></div>${budResults(r, isHit)}`;
  }
  if (!plan) return `${head}<div class="stage panel">${bs.planError ? `<div class="empty slim">${esc(bs.planError)}</div>` : '<div class="muted"><span class="spinner"></span> lendo o item do guia…</div>'}</div>`;

  const noMods = !rows.length;
  const presets = BUD_PRESETS.map(([k, l, d]) => `<button class="${bs.preset === k ? "on" : ""}" data-bud="preset" data-v="${k}" title="${esc(d)}">${l}</button>`).join("");
  const score = BUD_SCORE.map(([v, l]) => `<button class="${(Number(bs.minScorePct) || 0) === v ? "on" : ""}" data-bud="score" data-v="${v}">${l}</button>`).join("");
  return `${head}
  <div class="stage panel bud-plan">
    <div class="bud-head"><div><h3>O que importa nesse item</h3><p class="muted">${active.length} de ${rows.length} em uso. Clique pra mudar; a nota de cada oferta é a soma dos pontos (100 por mod que bate o alvo × importância).</p></div><div class="seg presets">${presets}</div></div>
    ${noMods ? `<div class="empty slim">O guia não descreve mods pra esse item${item.base ? ` (só a base ${esc(item.base)})` : ""}. A busca traz a base pelo preço.</div>` : `<div class="bud-rows">${rows.map(budRowHtml).join("")}</div>`}
    ${plan.notes?.length ? `<div class="muted small bud-note">${plan.notes.map(esc).join(" ")}</div>` : ""}
    <div class="bud-foot">
      <div class="bud-score"><span class="field-t">Nota mínima no trade</span><div class="seg mini">${score}</div><small class="muted">corta ofertas abaixo dessa % do guia</small></div>
      <div class="grow"></div>
      ${r?.complexity ? `<div class="bud-cx" title="O trade recusa buscas complexas demais (limite ~196)."><small>complexidade</small><span class="bar"><i style="width:${Math.min(100, Math.round((r.complexity / 196) * 100))}%"></i></span></div>` : ""}
      <button class="btn gold big" data-bud="go" ${bs.loading ? "disabled" : ""}>${bs.loading ? '<span class="spinner"></span> buscando…' : r ? "Buscar de novo" : "Buscar"}</button>
    </div>
  </div>
  ${budResults(r, isHit)}`;
}

function budResults(r, isHit) {
  if (!r) return "";
  const bs = state.budget;
  const badges = budBadges(r);
  const sortBtn = (k, l) => `<button class="${bs.sort === k ? "on" : ""}" data-bud="sort" data-v="${k}">${l}</button>`;
  const list = budSorted(r);
  const mine = r.mine;
  const mineHtml = mine ? `<div class="bud-mine panel"><div class="bud-pct sm" style="--p:${Math.min(100, mine.pct)}"><b>${mine.pct}%</b></div><div><span class="field-t">Seu item agora</span><div><b>${esc(mine.name || mine.base)}</b> <span class="muted">${esc(mine.base && mine.base !== mine.name ? mine.base : "")}</span></div><div class="bud-hits">${(mine.hits ?? []).map(budHitChip).join("")}</div></div><div class="muted small">Ofertas acima de ${mine.pct}% são upgrade.</div></div>` : "";
  const strat = r.strategyNote ? `<div class="bud-strat"><b>Modo simplificado:</b> ${esc(r.strategyNote)}. Mostrando ${list.length} por ${r.strategy === "count" ? "preço, reordenados pela nota" : "preço"}.</div>` : "";
  return `${mineHtml}${strat}<div class="bud-res-head"><div><b>${r.total}</b> no trade · mostrando ${list.length}</div><div class="seg mini">${sortBtn("match", "Mais perto do guia")}${sortBtn("value", "Custo-benefício")}${sortBtn("price", "Mais barato")}</div><div class="grow"></div><a class="btn" href="${esc(r.url)}" target="_blank" rel="noopener">Abrir no trade ↗</a></div>
    ${list.map((l) => budListingHtml(l, [...(badges.get(l.id) ?? []), ...(mine && l.pct > mine.pct ? [["up", `▲ +${l.pct - mine.pct}% vs o seu`]] : [])], isHit, r.full)).join("") || `<div class="empty panel">Nada nesse orçamento com essa nota. Baixe a nota mínima, troque alguns “Precisa” por “Pontua” ou aumente o orçamento.</div>`}`;
}

const priceHtml = (l) => {
  const ex = l.priceEx ?? priceToEx(l.price);
  return l.price ? `<span class="amt big"><b>${l.price.amount}</b>${cur(l.price.currency)}</span>${ex && l.price.currency !== "exalted" ? `<br><small class="muted">≈ ${exAmt(Math.round(ex), "sm")}</small>` : ""}` : '<span class="muted">sem preço</span>';
};

function listingHtml(l, isHit, top = "") {
  const rarity = /unique/i.test(l.rarity) || l.rarity === 3 ? "UNIQUE" : "RARE";
  return `<div class="listing panel">${l.icon ? `<img class="listing-ic" src="${esc(l.icon)}" alt="" loading="lazy" onerror="this.remove()">` : ""}<div>${top}<div class="listing-name" style="color:var(--${RARITY_COLOR[rarity]})">${esc(l.name)} <span class="muted">${esc(l.base)}</span></div>
    <div style="font-size:13px">${l.implicits.map((m) => `<div class="mod imp">${esc(m)}</div>`).join("")}${l.explicits.map((m) => `<div class="mod ${isHit?.(m) ? "hit" : ""}">${isHit?.(m) ? "✔ " : ""}${esc(m)}</div>`).join("")}${l.runes.map((m) => `<div class="mod rune">${esc(m)}</div>`).join("")}${l.corrupted ? '<div class="mod corrupted">Corrompido</div>' : ""}</div>
    <div class="muted" style="font-size:12px;margin-top:4px">${esc(l.seller)}${l.online ? " · online" : ""}${l.reqLevel ? ` · requer nível ${l.reqLevel}` : ""}</div></div>
    <div class="price">${priceHtml(l)}${buyBtn(l, { queryId: l.queryId ?? "" }) ? `<br>${buyBtn(l, { queryId: l.queryId ?? "" })}` : ""}</div></div>`;
}

/* ---------- ferramentas: fechar resistências ---------- */

const RK_SLOTS = [
  ["helmet", "Elmo", true], ["body", "Peitoral", true], ["gloves", "Luvas", true], ["boots", "Botas", true],
  ["belt", "Cinto"], ["amulet", "Amuleto"], ["ring1", "Anel 1"], ["ring2", "Anel 2"], ["shield", "Escudo", true], ["focus", "Foco"],
];
const RK_TYPES = [["auto", "Igual à peça da build"], ["any", "Qualquer defesa"], ["str", "Força · Armadura"], ["dex", "Destreza · Evasão"], ["int", "Inteligência · Energy Shield"], ["strdex", "Força + Destreza"], ["strint", "Força + Inteligência"], ["dexint", "Destreza + Inteligência"]];
const RK_EL = [["fire", "Fogo"], ["cold", "Frio"], ["lightning", "Raio"], ["chaos", "Caos"]];
const RK_CUR = [["exalted", "Exalted Orb"], ["divine", "Divine Orb"], ["chaos", "Chaos Orb"]];
const searchKey = (k) => (k.startsWith("ring") ? "ring" : k);

const rk = () => state.tools.resist;

function rkDeficits() {
  const r = rk();
  const d = {};
  for (const [e] of RK_EL) d[e] = e === "chaos" && !r.useChaos ? 0 : Math.max(0, Math.round(r.cap - (Number(r.cur[e]) || 0)));
  return d;
}

function rkFillFromMe() {
  const dres = state.doctor?.data?.engine?.used ? state.doctor.data.me.res : null;
  const st = state.season?.me?.stats;
  if (!st && !dres) return false;
  const r = rk();
  r.cur = dres ? { fire: Math.round(dres.fire ?? 0), cold: Math.round(dres.cold ?? 0), lightning: Math.round(dres.lightning ?? 0), chaos: Math.round(dres.chaos ?? 0) } : { fire: Math.round(st.FireResist ?? 0), cold: Math.round(st.ColdResist ?? 0), lightning: Math.round(st.LightningResist ?? 0), chaos: Math.round(st.ChaosResist ?? 0) };
  r.filled = true;
  if (!r.maxLevel && state.season.me.level < 100) r.maxLevel = String(state.season.me.level);
  return true;
}

const rkDeficitHtml = () => {
  const d = rkDeficits();
  const miss = RK_EL.filter(([e]) => d[e] > 0);
  return miss.length ? `<span class="muted">Faltam:</span> ${miss.map(([e, l]) => `<span class="def-chip el-${e}">${l} <b>${d[e]}%</b></span>`).join("")}` : `<span class="ok-txt">Tudo no limite. Nada a buscar.</span>`;
};

function rkKits() {
  const r = rk();
  const d = rkDeficits();
  const need = RK_EL.map(([e]) => e).filter((e) => d[e] > 0);
  // todas as resistências contam: trocar peça pode tirar de uma que já estava no limite (aí ela volta a faltar)
  const els = RK_EL.map(([e]) => e).filter((e) => e !== "chaos" || r.useChaos);
  const total = need.reduce((t, e) => t + d[e], 0);
  const cov = (v) => total - els.reduce((t, e) => t + Math.max(0, (d[e] ?? 0) - v[e]), 0);
  const keys = r.order;
  const opts = keys.map((k) => (r.results[searchKey(k)]?.listings ?? []).filter((l) => l.priceEx != null));
  let states = [{ v: { fire: 0, cold: 0, lightning: 0, chaos: 0 }, cost: 0, picks: [], used: [] }];
  keys.forEach((k, i) => {
    const next = [];
    for (const s of states) {
      // "trocar todas": cada slot marcado precisa receber uma peça (não pode pular)
      if (!r.useAll) next.push(s);
      for (const l of opts[i]) {
        if (s.used.includes(l.id)) continue;
        const cost = s.cost + l.priceEx;
        if (r.budgetEx && cost > r.budgetEx) continue;
        // troca: entra a resistência da peça nova e sai a da peça que você usa hoje nesse slot
        const v = { ...s.v };
        const cur = r.curRes?.[k]?.res ?? {};
        for (const e of els) v[e] += l.res[e] - (cur[e] ?? 0);
        next.push({ v, cost, picks: [...s.picks, { key: k, l }], used: [...s.used, l.id] });
      }
    }
    const seen = new Set();
    const uniq = next.filter((s) => {
      const key = `${cov(s.v)}|${Math.round(s.cost * 10)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const byCov = [...uniq].sort((a, b) => cov(b.v) - cov(a.v) || a.cost - b.cost).slice(0, 350);
    const byValue = [...uniq].filter((s) => s.picks.length).sort((a, b) => a.cost / Math.max(1, cov(a.v)) - b.cost / Math.max(1, cov(b.v))).slice(0, 350);
    states = [...new Set([states[0], ...byCov, ...byValue])];
  });
  // fecha tudo = (novas − as que saem) + o que você tem ≥ limite em cada resistência.
  // Entre kits de preço parecido (até 10% do mais barato), ganha o que passa menos do limite.
  const over = (v) => els.reduce((t, e) => t + Math.max(0, v[e] - (d[e] ?? 0)), 0);
  const full0 = states.filter((s) => s.picks.length && cov(s.v) >= total);
  const cheapest = Math.min(...full0.map((s) => s.cost), Infinity);
  const bucket = (c) => Math.floor(c / Math.max(1, cheapest * 0.1));
  const full = full0.sort((a, b) => bucket(a.cost) - bucket(b.cost) || over(a.v) - over(b.v) || a.cost - b.cost || a.picks.length - b.picks.length);
  const pickDistinct = (list) => {
    const out = [];
    for (const s of list) {
      const sig = s.used.slice().sort().join(",");
      if (out.some((o) => o.used.slice().sort().join(",") === sig)) continue;
      out.push(s);
      if (out.length >= 3) break;
    }
    return out;
  };
  if (full.length) return { full: true, total, kits: pickDistinct(full).map((s) => ({ ...s, cov: cov(s.v) })) };
  const part = states.filter((s) => s.picks.length).sort((a, b) => cov(b.v) - cov(a.v) || a.cost - b.cost);
  return { full: false, total, kits: pickDistinct(part).map((s) => ({ ...s, cov: cov(s.v) })) };
}

const exLabel = (ex) => `${exAmt(ex)}${state.rates?.divine && ex >= state.rates.divine * 0.5 ? ` <small class="muted">≈ ${divAmt(Number((ex / state.rates.divine).toFixed(2)), "sm")}</small>` : ""}`;

// Compra: no PoE2 a peça de compra direta se compra indo ao hideout do vendedor (o jogo precisa estar aberto).
// Sem compra direta: whisper (negociação) ou abrir a busca no site.
function kitBuyBtn(p) {
  const res = rk().results[searchKey(p.key)];
  if (p.l.hideoutToken) return `<button class="btn small gold" data-kit-travel="${esc(p.l.id)}" data-kit-key="${esc(searchKey(p.key))}" title="${state.meta?.hasSession ? "Abre o hideout do vendedor no jogo (o jogo precisa estar aberto e logado na mesma conta)" : "Precisa do POESESSID em Ajustes → Trade e dados"}">⇢ Ir pro hideout</button>`;
  if (p.l.instant) return needLoginBtn(true);
  if (p.l.whisper) return `<button class="btn small" data-copy="${esc(p.l.whisper)}" title="Peça de negociação: cole no chat do jogo">Copiar whisper</button>`;
  return res?.url ? `<a class="btn small" href="${esc(res.url)}" target="_blank" rel="noopener">Abrir no trade ↗</a>` : "";
}
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-kit-travel]");
  if (!btn || btn.disabled) return;
  const res = rk().results[btn.dataset.kitKey];
  const l = res?.listings?.find((x) => x.id === btn.dataset.kitTravel);
  if (!l?.hideoutToken) return;
  if (!state.meta?.hasSession) {
    alertBox("Pra ir pro hideout, cole seu POESESSID em Ajustes → Trade e dados.", "info", 6000);
    return openSettings("data");
  }
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> viajando…';
  try {
    await api("/api/trade/travel", { method: "POST", body: { token: l.hideoutToken, league: state.league, queryId: res.queryId } });
    btn.innerHTML = "✓ indo pro hideout";
    alertBox(`Viajando pro hideout de ${l.seller}. Compre lá com o vendedor.`, "info", 5000);
  } catch (err) {
    btn.innerHTML = old;
    btn.disabled = false;
    alertBox(err.message);
    if (/POESESSID|sessão/i.test(err.message)) openSettings("data");
  }
});

function rkKitHtml(kit, i, full, total) {
  const r = rk();
  const slotLabel = (k) => RK_SLOTS.find(([s]) => s === k)?.[1] ?? k;
  const bars = RK_EL.filter(([e]) => e !== "chaos" || r.useChaos).map(([e, l]) => {
    const now = Number(r.cur[e]) || 0;
    const after = now + kit.v[e];
    const ok = after >= r.cap;
    return `<div class="kit-res el-${e}"><span>${l}</span><div class="kit-bar"><i class="now" style="width:${Math.max(0, Math.min(100, (now / r.cap) * 100))}%"></i><i class="add" style="left:${Math.max(0, Math.min(100, (now / r.cap) * 100))}%;width:${Math.max(0, Math.min(100, ((Math.min(after, r.cap) - Math.max(now, 0)) / r.cap) * 100))}%"></i></div><b class="${ok ? "ok-txt" : "bad-txt"}">${after}%</b></div>`;
  }).join("");
  const whispers = kit.picks.filter((p) => !p.l.hideoutToken && !p.l.instant).map((p) => p.l.whisper).filter(Boolean).join("\n");
  return `<div class="kit panel ${i === 0 ? "best" : ""}"><div class="kit-head"><div><div class="kit-title">${i === 0 ? (full ? "Mais barato que fecha tudo" : "O que chega mais perto") : `Alternativa ${i}`}</div><div class="muted" style="font-size:13px">${kit.picks.length} ite${kit.picks.length === 1 ? "m" : "ns"}${full ? "" : ` · cobre ${Math.round((kit.cov / Math.max(1, total)) * 100)}% do que falta`}</div></div><div class="kit-cost">${exLabel(kit.cost)}</div></div>
    <div class="kit-bars">${bars}</div>
    <div class="kit-items">${kit.picks.map((p) => `<div class="kit-item">${p.l.icon ? `<img src="${esc(p.l.icon)}" alt="" loading="lazy" onerror="this.remove()">` : ""}<div class="grow"><div class="kit-slot">${esc(slotLabel(p.key))}</div><div class="kit-name">${esc(p.l.name || p.l.base)} <span class="muted">${esc(p.l.name ? p.l.base : "")}</span></div>
      ${r.curRes?.[p.key]?.name ? `<div class="kit-replace">troca: <b>${esc(r.curRes[p.key].name)}</b>${RK_EL.some(([e]) => r.curRes[p.key].res[e]) ? ` <span class="muted">(${RK_EL.filter(([e]) => r.curRes[p.key].res[e]).map(([e, l]) => `${r.curRes[p.key].res[e]}% ${l.toLowerCase()}`).join(", ")})</span>` : ""}</div>` : ""}
      <div class="kit-chips">${RK_EL.filter(([e]) => p.l.res[e] || r.curRes?.[p.key]?.res?.[e]).map(([e, l]) => {
        const net = p.l.res[e] - (r.curRes?.[p.key]?.res?.[e] ?? 0);
        return `<span class="def-chip el-${e} ${net < 0 ? "neg" : ""}" title="${esc(`Peça nova ${p.l.res[e]}% · a sua dá ${r.curRes?.[p.key]?.res?.[e] ?? 0}%`)}">${net >= 0 ? "+" : ""}${net}% ${l.toLowerCase()}${r.curRes?.[p.key]?.res?.[e] ? ` <small>(${p.l.res[e]}−${r.curRes[p.key].res[e]})</small>` : ""}</span>`;
      }).join("")}${(p.l.essHits ?? []).map((h) => typeof h === "string" ? `<span class="def-chip ess-hit">✓ ${esc(h)}</span>` : `<span class="def-chip ${h.worse ? "ess-miss" : "ess-hit"}" title="${esc(h.mine ? `Afixo que a build pede · você tem ${h.mine} hoje` : "Afixo que a build pede")}">${h.worse ? "↓" : "✓"} ${esc(h.label)} ${h.v}${h.mine ? ` <small>(você ${h.mine})</small>` : ""}</span>`).join("")}${r.results[searchKey(p.key)]?.essentials?.length && !(p.l.essHits ?? []).length ? `<span class="def-chip ess-miss" title="Não tem nenhum dos afixos que o item da build pede">sem afixos da build</span>` : ""}</div></div>
      <div class="kit-price"><span class="kit-p">${priceHtml(p.l)}</span>${kitBuyBtn(p)}</div></div>`).join("")}</div>
    ${whispers ? `<div class="row" style="justify-content:flex-end;margin-top:var(--s3)"><button class="btn small" data-copy="${esc(whispers)}" title="Só das peças de negociação (sem compra direta)">Copiar whispers (negociação)</button></div>` : ""}</div>`;
}

function rkResultsHtml() {
  const r = rk();
  if (!r.order.length) return "";
  const keys = [...new Set(r.order.map(searchKey))];
  const done = keys.every((k) => r.results[k] && !r.results[k].loading);
  const status = `<div class="rk-status">${keys.map((k) => {
    const x = r.results[k];
    const label = KIT_LABEL[k];
    if (!x || x.loading) return `<span class="rk-st"><span class="spinner"></span> ${label}</span>`;
    if (x.error) return `<span class="rk-st bad" title="${esc(x.error)}">✕ ${label}</span>`;
    const ess = x.essentials?.length ? `${x.withEssentials ? "com" : "sem"} ${x.essentials.map((e) => e.label.replace(/^(\+|\d)/, "").slice(0, 24)).join(" + ")}` : "";
    return `<a class="rk-st ${x.listings.length ? "ok" : "none"}" href="${esc(x.url)}" target="_blank" rel="noopener" title="${esc([ess && `Afixos da build: ${ess}`, x.note].filter(Boolean).join(" · "))}">${x.listings.length ? "✓" : "○"} ${label}${x.defLabel ? ` <small class="def-used">${esc(x.defLabel)}</small>` : ""} · ${x.listings.length} oferta${x.listings.length === 1 ? "" : "s"}${x.essentials?.length ? ` <small class="${x.withEssentials ? "ess-on" : "ess-off"}">${x.withEssentials ? `+ ${x.essNeed > 1 ? `${x.essNeed} afixos` : "1 afixo"} da build` : "só resist."}</small>` : ""} ↗</a>`;
  }).join("")}</div>
  ${(() => { const m = keys.map((k) => r.results[k]).find((x) => x?.minLvl); return m ? `<div class="muted small" style="margin:0 0 var(--s3)">Só peças de nível ${m.minLvl}+ (você está no ${m.charLevel}).</div>` : ""; })()}
  ${keys.some((k) => r.results[k]?.note) ? `<div class="rk-notes warn-bar">${keys.filter((k) => r.results[k]?.note).map((k) => `<div><b>${KIT_LABEL[k]}:</b> ${esc(r.results[k].note)}</div>`).join("")}</div>` : ""}`;
  if (!done) return status;
  const errs = keys.map((k) => r.results[k]).filter((x) => x?.error);
  if (errs.length === keys.length) return status + `<div class="empty">${esc(errs[0].error)}</div>`;
  const res = rkKits();
  if (!res.kits.length) return status + `<div class="empty">Nenhuma combinação dentro do orçamento com preço conhecido. Aumente o orçamento, libere mais slots ou mude o tipo de defesa.</div>`;
  return status + `${res.full ? "" : `<div class="warn-bar">Com esses slots${r.budgetEx ? " e esse orçamento" : ""} não dá pra fechar tudo. Abaixo, o que chega mais perto.</div>`}<div class="kits">${res.kits.map((k, i) => rkKitHtml(k, i, res.full, res.total)).join("")}</div>`;
}

const KIT_LABEL = { helmet: "Elmo", body: "Peitoral", gloves: "Luvas", boots: "Botas", belt: "Cinto", amulet: "Amuleto", ring: "Anéis", shield: "Escudo", focus: "Foco" };

const TOOL_TABS = [["resist", "Fechar resistências"], ["regex", "Regex dos vendedores"], ["filter", "Filtro de loot"]];
// fechar resistências monta kits à venda: só faz sentido com o mercado aberto
const toolTabs = () => (marketOpen() ? TOOL_TABS : TOOL_TABS.filter(([k]) => k !== "resist"));
const toolTab = () => { const l = toolTabs(); return l.some(([k]) => k === state.toolTab) ? state.toolTab : l[0][0]; };
const toolTabsHtml = () => `<div class="tabs tool-tabs">${toolTabs().map(([k, l]) => `<div class="tab ${toolTab() === k ? "active" : ""}" data-tooltab="${k}">${l}</div>`).join("")}</div>`;

const rxState = () => {
  if (!state.rx) {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem("codexRegex") || "null");
    } catch {}
    state.rx = saved ?? { keys: [], params: { move: 15 }, test: "", suggested: false };
  }
  return state.rx;
};
const rxSave = () => {
  try {
    localStorage.setItem("codexRegex", JSON.stringify(state.rx));
  } catch {}
};

function rxSuggestNow() {
  const x = rxState();
  const s = rxSuggest({ build: state.season?.build ?? state.build ?? null, me: state.me ?? null });
  x.keys = s.keys;
  x.params = { ...x.params, ...s.params };
  x.why = s.why;
  x.suggested = 2;
  rxSave();
}

function rxOutputHtml() {
  const x = rxState();
  const rx = buildRegex(x.keys, x.params);
  const n = rx.length;
  const lines = String(x.test || "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const tests = lines.map((b) => {
    const m = matchLine(rx, b);
    return { b, ok: m === undefined ? null : !!m, line: m };
  });
  return `<div class="rx-out ${n > 250 ? "over" : ""}">
      <code id="rx-code">${rx ? esc(rx) : '<span class="muted">marque o que você quer destacar</span>'}</code>
      <div class="rx-meta"><span class="rx-count ${n > 250 ? "bad" : n > 50 ? "warn" : ""}">${n}/250</span><button class="btn gold" data-rx="copy" ${rx ? "" : "disabled"}>Copiar</button></div>
    </div>
    ${n > 250 ? '<div class="bad-txt small">Passou de 250 caracteres: o jogo corta. Desmarque alguma coisa.</div>' : n > 50 ? '<div class="muted small">Se o jogo cortar (versões antigas aceitavam só 50), desmarque o menos importante.</div>' : ""}
    ${tests.length ? `<div class="rx-tests">${tests.map((t) => `<div class="rx-test ${t.ok ? "ok" : t.ok === null ? "err" : "no"}"><b>${t.ok ? "✔ destaca" : t.ok === null ? "regex inválida" : "✖ não destaca"}</b><span><i>${esc(itemTitle(t.b).slice(0, 60))}</i>${t.line ? ` — por “${esc(t.line.slice(0, 60))}”` : ""}</span></div>`).join("")}</div>` : ""}`;
}

function renderRegexTool() {
  const x = rxState();
  if (x.suggested !== 2 && (state.season?.build || state.me)) rxSuggestNow();
  const on = new Set(x.keys);
  const c = $("#content");
  c.innerHTML = `<section class="hero tools-hero"><div class="hero-text"><div class="eyebrow">Ferramentas · campanha</div><h2>Regex dos vendedores</h2><p>Marque o que te interessa, copie e cole na busca do vendedor (Ctrl+F na janela de compra). O jogo acende os itens que têm qualquer uma das coisas marcadas. Funciona no baú também.</p></div></section>
    ${toolTabsHtml()}
    <div class="rx-grid">
      <div class="stage panel rx-pick">
        <div class="rx-head"><div><h3>O que procurar</h3>${x.why?.length ? `<p class="muted small">Sugerido: ${x.why.map(esc).join(" · ")}.</p>` : ""}</div><div class="row"><button class="btn" data-rx="suggest">Sugerir pra minha build</button><button class="btn ghost" data-rx="clear">Limpar</button></div></div>
        ${RX_GROUPS.map((g) => `<div class="rx-group"><div class="section-title">${esc(g.label)}</div>${g.hint ? `<p class="muted small rx-hint">${esc(g.hint)}</p>` : ""}<div class="rx-opts">${g.opts.map(([k, l]) => k === "move"
          ? `<span class="rx-move ${on.has(k) ? "on" : ""}"><button class="rx-opt ${on.has(k) ? "on" : ""}" data-rx-key="move">${esc(l)}</button><span class="seg mini">${[0, 10, 15, 20, 25, 30].map((v) => `<button class="${(x.params.move ?? 10) === v ? "on" : ""}" data-rx-move="${v}">${v ? `${v}%+` : "qualquer"}</button>`).join("")}</span></span>`
          : `<button class="rx-opt ${on.has(k) ? "on" : ""}" data-rx-key="${k}">${esc(l)}</button>`).join("")}</div></div>`).join("")}
      </div>
      <div class="rx-side">
        <div class="stage panel rx-result"><div class="section-title">Seu regex</div><div id="rx-output">${rxOutputHtml()}</div>
          <p class="muted small" style="margin-top:var(--s3)">No jogo: abra o vendedor → <b>Ctrl+F</b> → <b>Ctrl+V</b>. Os itens que batem ficam com contorno. Os textos do jogo são em inglês, então o regex também é.</p></div>
        <div class="stage panel"><div class="section-title">Testar com um item</div><p class="muted small">No jogo, passe o mouse no item e aperte <b>Ctrl+C</b>; cole aqui (pode colar vários, separados por uma linha em branco).</p><textarea id="rx-test" rows="7" placeholder="Rarity: Rare\nGale Stride\nDragonscale Boots\n...\n20% increased Movement Speed">${esc(x.test ?? "")}</textarea></div>
      </div>
    </div>`;
}

document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-rx],[data-rx-key],[data-rx-move],[data-tooltab]");
  if (!t) return;
  if (t.dataset.tooltab) {
    state.toolTab = t.dataset.tooltab;
    return render();
  }
  const x = rxState();
  if (t.dataset.rxKey) {
    const k = t.dataset.rxKey;
    x.keys = x.keys.includes(k) ? x.keys.filter((y) => y !== k) : [...x.keys, k];
  } else if (t.dataset.rxMove !== undefined) {
    x.params.move = Number(t.dataset.rxMove);
    if (!x.keys.includes("move")) x.keys.push("move");
  } else if (t.dataset.rx === "suggest") rxSuggestNow();
  else if (t.dataset.rx === "clear") {
    x.keys = [];
    x.why = [];
  } else if (t.dataset.rx === "copy") {
    const rx = buildRegex(x.keys, x.params);
    await navigator.clipboard.writeText(rx).catch(() => {});
    return alertBox("Regex copiado. No vendedor: Ctrl+F e Ctrl+V.", "info", 3000);
  }
  rxSave();
  renderRegexTool();
});
document.addEventListener("input", (e) => {
  if (e.target.id !== "rx-test") return;
  rxState().test = e.target.value;
  rxSave();
  const el = $("#rx-output");
  if (el) el.innerHTML = rxOutputHtml();
});

function renderTools() {
  if (toolTab() === "regex") return renderRegexTool();
  if (toolTab() === "filter") return void ($("#content").innerHTML = filterHtml(toolTabsHtml()));
  const r = rk();
  if (!r.filled) rkFillFromMe();
  const c = $("#content");
  c.innerHTML = `<section class="hero tools-hero"><div class="hero-text"><div class="eyebrow">Ferramentas · ${esc(state.league)}</div><h2>Fechar resistências</h2><p>Diga quanto você tem de resistência e quais peças pode trocar. O Codex busca no trade e monta o kit mais barato que leva tudo ao limite.</p></div></section>
    ${toolTabsHtml()}
    <div class="rk-grid">
      <div class="stage panel"><div class="section-title">Suas resistências</div>
        <div class="rk-res">${RK_EL.map(([e, l]) => `<label class="rk-in el-${e} ${e === "chaos" && !r.useChaos ? "off" : ""}"><span>${l}</span><input type="number" data-rk-cur="${e}" value="${esc(r.cur[e])}" step="1"><small>%</small></label>`).join("")}</div>
        <div class="row" style="margin-top:var(--s3)"><label class="field">Limite<input id="rk-cap" type="number" value="${esc(r.cap)}" min="1" max="90" style="width:90px"></label><label class="check-line"><input type="checkbox" id="rk-chaos" ${r.useChaos ? "checked" : ""}> Fechar caos também</label>${state.season?.me?.stats ? '<button class="btn small ghost" data-action="rk-fill">Puxar do meu personagem</button>' : ""}</div>
        <div class="rk-def" id="rk-def">${rkDeficitHtml()}</div>
        <div class="section-title" style="margin-top:var(--s5)">Mercado</div>
        <div class="budget-form rk-market">
          <label class="field">Quanto quer gastar<input id="rk-budget" type="number" min="0" value="${esc(r.budget)}" placeholder="opcional"></label>
          <label class="field">Moeda<select id="rk-currency">${RK_CUR.map(([v, t]) => `<option value="${v}" ${curIcon(v) ? `data-icon="${curIcon(v)}"` : ""} ${r.currency === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <label class="field">Nível máx.<input id="rk-level" type="number" min="1" max="100" value="${esc(r.maxLevel)}" placeholder="qualquer"></label>
          <label class="field">Vendedor<select id="rk-status"><option value="online" ${r.status === "online" ? "selected" : ""}>Online</option><option value="securable" ${r.status === "securable" ? "selected" : ""}>Compra instantânea</option><option value="any" ${r.status === "any" ? "selected" : ""}>Qualquer</option></select></label>
        </div>
        <label class="check-line rk-all"><input type="checkbox" id="rk-all" ${r.useAll ? "checked" : ""}> Trocar todas as peças marcadas <small class="muted">(desligado: usa só as que precisar, o kit mais barato que fecha)</small></label>
        ${state.season?.build ? `<label class="check-line rk-ess"><input type="checkbox" id="rk-ess" ${r.essentials !== false ? "checked" : ""}> Manter os afixos essenciais da build em cada peça <small class="muted">(vida, movimento, +nível de skill… do item de ${esc(state.season.build.title ?? "sua build")})</small></label>` : ""}
        <button class="btn gold big rk-go" id="rk-go" data-action="rk-search" ${r.running ? "disabled" : ""}>${r.running ? '<span class="spinner"></span> buscando…' : "Buscar kits"}</button>
      </div>
      <div class="stage panel"><div class="section-title">Peças que você pode trocar</div>
        <div class="rk-slots">${RK_SLOTS.map(([k, l, armour]) => {
          const s = r.slots[k];
          return `<div class="rk-slot ${s.on ? "on" : ""}"><button class="rk-toggle" data-rk-slot="${k}"><span class="rk-box">${s.on ? "✓" : ""}</span>${l}</button>${armour && s.on ? `<select data-rk-type="${k}">${RK_TYPES.map(([v, t]) => `<option value="${v}" ${s.type === v ? "selected" : ""}>${t}</option>`).join("")}</select>` : ""}</div>`;
        }).join("")}</div>
      </div>
    </div>
    <div id="rk-results">${rkResultsHtml()}</div>`;
}

function rkReadForm() {
  const r = rk();
  r.cap = Number($("#rk-cap")?.value) || 75;
  r.useChaos = !!$("#rk-chaos")?.checked;
  if ($("#rk-ess")) r.essentials = $("#rk-ess").checked;
  if ($("#rk-all")) r.useAll = $("#rk-all").checked;
  r.budget = $("#rk-budget")?.value ?? r.budget;
  r.currency = $("#rk-currency")?.value ?? r.currency;
  r.maxLevel = $("#rk-level")?.value ?? r.maxLevel;
  r.status = $("#rk-status")?.value ?? r.status;
  document.querySelectorAll("[data-rk-cur]").forEach((el) => (r.cur[el.dataset.rkCur] = el.value));
}

function rkRefresh() {
  const el = $("#rk-results");
  if (el) el.innerHTML = rkResultsHtml();
  const btn = $("#rk-go");
  if (btn) {
    btn.disabled = rk().running;
    btn.innerHTML = rk().running ? '<span class="spinner"></span> buscando…' : "Buscar kits";
  }
}

async function rkSearch() {
  const r = rk();
  if (r.running) return;
  rkReadForm();
  const d = rkDeficits();
  const need = Object.values(d).reduce((t, v) => t + v, 0);
  if (!need) return alertBox("Suas resistências já estão no limite.", "info", 4000);
  const keys = RK_SLOTS.map(([k]) => k).filter((k) => r.slots[k].on);
  if (!keys.length) return alertBox("Escolha pelo menos uma peça para trocar.", "info", 4000);
  const amount = Number(r.budget) || 0;
  r.budgetEx = 0;
  if (amount) {
    const rate = r.currency === "exalted" ? 1 : state.rates?.[r.currency];
    if (!rate) return alertBox("Cotação offline: informe o orçamento em Exalted.", "error", 6000);
    r.budgetEx = amount * rate;
  }
  // parte de cada peça no que falta: com "trocar todas" cada uma traz só a sua fatia; senão, um pouco mais (o kit pode usar menos peças)
  const share = Math.max(10, Math.round((need / keys.length) * (r.useAll ? 1 : 1.3)));
  r.order = keys;
  r.results = {};
  r.running = true;
  rkRefresh();
  // o que cada peça atual já dá: a nova substitui, então precisa dar isso + a parte que falta
  r.curRes = (await api("/api/tools/my-res").catch(() => null))?.slots ?? {};
  const needEls = RK_EL.map(([e]) => e).filter((e) => d[e] > 0);
  const curNeed = (k) => {
    const of = (kk) => needEls.reduce((t, e) => t + (r.curRes[kk]?.res?.[e] ?? 0), 0);
    return k === "ring" ? Math.min(of("ring1"), of("ring2")) : of(k);
  };
  for (const k of [...new Set(keys.map(searchKey))]) {
    r.results[k] = { loading: true };
    rkRefresh();
    const type = k === "ring" ? "any" : r.slots[k]?.type ?? "any";
    if (r.stopped) {
      r.results[k] = { error: r.stopped };
      continue;
    }
    try {
      r.results[k] = await api("/api/tools/resist-slot", { method: "POST", body: { league: state.league, slot: k, type, deficits: d, share: (k === "ring" ? Math.round(share * 0.9) : share) + curNeed(k), maxPriceEx: r.budgetEx || 0, maxLevel: Number(r.maxLevel) || 0, status: r.status, essentials: r.essentials !== false, rates: state.rates ?? null } });
    } catch (e) {
      r.results[k] = { error: e.message };
      // trade limitou: não adianta seguir nos outros slots agora
      if (/limitou/i.test(e.message)) {
        r.stopped = e.message;
        alertBox(e.message, "error", 9000);
      }
    }
    rkRefresh();
  }
  r.stopped = null;
  r.running = false;
  rkRefresh();
}

/* ---------- minha temporada ---------- */

const NEED_HINT = {
  resist: (n) => (n.gap ? `faltam ${n.gap}%` : "no limite"),
  attr: (n) => (n.gap ? `requisito: faltam ${n.gap}` : "requisito ok"),
  life: (n) => `${Math.round((n.ratio ?? 1) * 100)}% da build`,
  es: (n) => `${Math.round((n.ratio ?? 1) * 100)}% da build`,
  spirit: (n) => (n.gap ? `faltam ${n.gap} para as auras/persistentes` : "ok"),
  damage: (n) => `${Math.round((n.ratio ?? 1) * 100)}% do dano da build`,
  movement: (n) => (n.gap ? `faltam ${n.gap}%` : "ok"),
};

function needCard(n) {
  const ratio = n.ratio ?? (n.target ? n.mine / n.target : 1);
  const show = (v) => (n.big ? fmt(v) : v);
  const cls = n.ok ? "ok" : n.severity > 0.45 ? "bad" : "warn";
  return `<div class="need ${cls} ${n.el ? `el-${n.el}` : ""}"><div class="need-top"><span class="need-label">${esc(n.label)}</span><span class="need-val"><b>${show(n.mine)}${n.unit ?? ""}</b> <small>/ ${show(n.target)}${n.unit ?? ""}</small></span></div>
    <div class="need-bar"><i style="width:${Math.max(3, Math.min(100, ratio * 100))}%"></i></div><div class="need-hint">${esc(NEED_HINT[n.kind]?.(n) ?? "")}</div></div>`;
}

const NEED_PT = { str: "Força", dex: "Destreza", int: "Inteligência", spirit: "Spirit" };
const needChip = (g) => (g?.need ? `<span class="gchip need" title="Com este item no lugar do atual, você deixa de cumprir esse requisito.">⚠ faltariam ${Object.entries(g.need).map(([k, v]) => `${v} de ${NEED_PT[k]}`).join(" e ")}</span>` : "");
const huntMoney = () => {
  const h = state.hunt;
  return h.currency === "exalted" ? exAmt(h.budget) : `<span class="amt">${h.amount}${cur(h.currency)}</span> (≈ ${exAmt(h.budget, "sm")})`;
};
const huntFind = (slot, id) => state.hunt.results[slot]?.listings?.find((l) => l.id === id);

// resultado de um slot: usado na lista do caçador e dentro da comparação do slot
function huntOffers(r, limit = 6) {
  const mine = r.unique ? 0 : r.minePct ?? Math.round((r.mineScore / r.targetScore) * 100);
  const tpl = (x) => x.toLowerCase().replace(/[+-]?\d+(\.\d+)?/g, "#").replace(/[+-]#/g, "#").trim();
  const want = (r.entries ?? []).map((e) => tpl(e.text));
  const isHit = (m) => want.includes(tpl(m)) || ((r.entries ?? []).some((e) => e.why === "resist") && /resistance/i.test(m));
  const all = r.listings ?? [];
  const good = all.filter((l) => l.gain > 0);
  const bestPpe = Math.max(0.0001, ...good.filter((l) => l.priceEx && !l.eng?.need).map((l) => l.gain / Math.max(1, l.priceEx)));
  const wants = [...(r.entries ?? [])].sort((a, b) => b.imp - a.imp).slice(0, 6).map((e) => esc(e.text));
  let html = wants.length ? `<p class="hs-line"><b>A busca valoriza:</b> ${wants.join(" · ")}</p>` : "";
  if (r.strategyNote) html += `<p class="hs-line warn-txt">Busca simplificada: ${esc(r.strategyNote)}.</p>`;
  if (r.engineError) html += `<p class="hs-line warn-txt">O motor não respondeu (${esc(r.engineError)}). A ordem usa só os mods.</p>`;
  if (!good.length) {
    const why = r.cheapest ? `Nenhum ${esc(r.target.name)} cabe em ${huntMoney()}. O mais barato custa ${priceHtml(r.cheapest).replace(/<br>.*$/, "")}.`
      : !all.length ? "Nenhuma oferta com esses mods cabe no orçamento."
        : r.unique && r.engine ? `Testei ${esc(r.target.name)} no seu personagem de hoje e ele não melhora nada sozinho. Costuma compensar só com o resto da build pronto.`
          : `Testei ${all.length} ofertas que cabem no orçamento e nenhuma melhora o que você já usa.`;
    return `${html}<div class="empty slim hs-none">${why}</div>`;
  }
  if (r.engine) html += `<p class="hs-line">Cada porcentagem é o seu personagem com o item no lugar do atual.</p>`;
  html += `<div class="hs-list">${good.slice(0, limit).map((l, i) => {
    const ppe = l.priceEx ? l.gain / Math.max(1, l.priceEx) : null;
    const lead = l.eng ? gainChips(l.eng) : "";
    const badges = [];
    if (i === 0 && good.length > 1 && !l.eng?.need) badges.push(["gold", "★ maior ganho"]);
    if (ppe !== null && ppe >= bestPpe * 0.999 && good.length > 1 && !l.eng?.need) badges.push(["green", "💰 melhor custo-benefício"]);
    return budListingHtml({ ...l, lead, below: false, queryId: r.queryId, pct: r.unique ? 100 : l.pctTarget, hits: [], perEx: null, perExText: ppe !== null ? (ppe >= bestPpe * 0.99 ? "melhor" : ppe >= bestPpe / 2 ? "bom" : "caro") : "—" }, badges, isHit, 0, !lead && !r.unique && l.pctTarget > mine ? `<div class="hs-gain"><span class="badge up">▲ +${l.pctTarget - mine}% vs o seu</span></div>` : "");
  }).join("")}</div>`;
  if (good.length > limit) html += `<p class="hs-line">Mais ${good.length - limit} ofertas também melhoram, com ganho menor.</p>`;
  return html;
}

function huntPlanHtml() {
  const h = state.hunt;
  const p = h.plan;
  if (!p) return h.running ? "" : `<div class="hunt-plan"><div class="hunt-plan-head"><span class="spinner"></span> Montando a melhor compra…</div></div>`;
  if (p.failed) return `<div class="warn-bar">Não deu pra montar a lista de compras: ${esc(p.failed)}. As ofertas de cada slot estão abaixo.</div>`;
  if (!p.picks.length) return `<div class="empty hs-none">Nada que caiba em ${huntMoney()} melhora seu personagem nesses slots. Aumente o valor ou procure em mais slots.</div>`;
  const rows = p.picks.map((x, i) => {
    const r = h.results[x.slot];
    const l = huntFind(x.slot, x.id);
    if (!l) return "";
    const buy = buyBtn(l, { queryId: r.queryId ?? "", url: r.url ?? "" });
    const g = x.eng ?? l.eng;
    return `<div class="prio"><div class="n">${i + 1}</div><div class="hp-art">${l.icon ? `<img src="${esc(l.icon)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div><div><div class="t"><b>${esc(slotPt(x.slot))}</b> → <span style="color:var(--${RARITY_COLOR[/unique/i.test(l.rarity) ? "UNIQUE" : "RARE"]})">${esc(l.name || l.base)}</span> <span class="muted">${l.name ? esc(l.base) : ""}</span></div>
      <div class="r">${g ? gainChips(g) : r.unique ? "único da build" : `de ${r.minePct}% para ${l.pctTarget}% do item da build`}</div></div>
      <div class="price">${priceHtml(l)}${buy ? `<br>${buy}` : ""}</div></div>`;
  }).join("");
  const left = h.budget - p.spent;
  return `<div class="hunt-plan"><div class="hunt-plan-head">Com ${huntMoney()}, compre nesta ordem</div>${rows}
    <div class="hunt-total"><div>${p.total && p.picks.length > 1 ? `<span>Tudo junto:</span> ${gainChips(p.total)}` : ""}</div><span>Gasta ≈ ${exAmt(Math.round(p.spent), "sm")}${left >= 1 ? ` e sobram ≈ ${exAmt(Math.floor(left), "sm")}` : ""}</span></div>
    ${p.engine && p.picks.length > 1 ? '<p class="hs-line">O ganho de cada linha já conta os itens de cima.</p>' : ""}${left > h.budget * 0.4 && h.count < 10 ? '<p class="hs-line">Sobrou bastante: procure em mais slots pra usar o resto.</p>' : ""}</div>`;
}

function huntResultsHtml() {
  const h = state.hunt;
  if (!h.order.length) return `<p class="hs-line">O Codex procura no trade os slots que mais rendem, testa cada oferta no seu personagem e monta a melhor compra que cabe no seu dinheiro. Só entram itens que você já pode usar (até o nível ${state.season?.me?.level ?? "do personagem"}).</p>`;
  let html = h.running ? "" : huntPlanHtml();
  html += h.order.map((slot) => {
    const r = h.results[slot];
    const head = `<div class="hunt-slot-head"><b>${esc(slotPt(slot))}</b>`;
    if (!r) return `<div class="hunt-slot">${head}<span class="muted">na fila</span></div></div>`;
    if (r.loading) return `<div class="hunt-slot">${head}<span class="muted"><span class="spinner"></span> buscando e testando no seu personagem…</span></div></div>`;
    if (r.error) return `<div class="hunt-slot">${head}<span class="bad-txt">${esc(r.error)}</span></div></div>`;
    if (r.owned) return `<div class="hunt-slot">${head}<span class="ok-txt">você já tem ${esc(r.target.name)}</span></div></div>`;
    const good = (r.listings ?? []).filter((l) => l.gain > 0);
    const best = good[0];
    const info = best ? `<b>${good.length}</b> ${good.length === 1 ? "oferta melhora" : "ofertas melhoram"} · a melhor custa ${priceHtml(best).replace(/<br>.*$/, "")} ${best.eng ? gainChips(best.eng) : ""}` : r.cheapest ? `o mais barato custa ${priceHtml(r.cheapest).replace(/<br>.*$/, "")}` : "nada melhor no orçamento";
    return `<details class="hunt-slot" data-hs="${esc(slot)}" ${h.open?.has(slot) ? "open" : ""}><summary>${head}<span class="hs-info">${r.unique ? `<span class="hs-uniq">único <b>${esc(r.target.name)}</b></span>` : ""}${info}</span><span class="hs-open">${best ? "ver ofertas ▾" : "por quê ▾"}</span><a class="btn small" href="${esc(r.url)}" target="_blank" rel="noopener">Abrir no trade ↗</a></div></summary>${huntOffers(r)}</details>`;
  }).join("");
  return html;
}

// caça de um slot só, mostrada dentro da comparação dele
function slotHuntHtml(slot) {
  const r = state.hunt.results[slot];
  if (!r) return "";
  const note = `<span class="muted">até ${huntMoney()}, ${{ online: "vendedor online", securable: "compra instantânea", any: "qualquer vendedor" }[state.hunt.status]}</span>`;
  const top = `<div class="sh-head"><h4>Ofertas pra este slot</h4>${note}<button class="btn ghost small" data-action="hunt-focus">Mudar valor</button>${r.url ? `<a class="btn small" href="${esc(r.url)}" target="_blank" rel="noopener">Abrir no trade ↗</a>` : ""}</div>`;
  if (r.loading) return `${top}<div class="empty slim"><span class="spinner"></span> buscando e testando no seu personagem…</div>`;
  if (r.error) return `${top}<div class="warn-bar">${esc(r.error)}</div>`;
  if (r.owned) return `${top}<div class="empty slim">Você já tem ${esc(r.target.name)}.</div>`;
  return top + huntOffers(r, 4);
}

function renderHunt() {
  const el = $("#hunt-results");
  if (el) el.innerHTML = huntResultsHtml();
  const sh = $("#slot-hunt");
  if (sh) sh.innerHTML = slotHuntHtml(sh.dataset.slot);
  const btn = $("#hunt-go");
  if (btn) {
    btn.innerHTML = state.hunt.running === "all" ? (state.hunt.stop ? "Parando…" : "Parar") : "Caçar upgrades";
    btn.disabled = state.hunt.running === "all" ? !!state.hunt.stop : !!state.hunt.running;
    btn.classList.toggle("gold", state.hunt.running !== "all");
  }
  for (const b of document.querySelectorAll("[data-hunt-slot]")) b.disabled = !!state.hunt.running;
}

// Slots na ordem de quanto o item do guia renderia em você (motor); sem motor, os mais longe da build.
function huntOrder(plan, count) {
  const gear = new Map((state.doctor.data?.gear ?? []).map((g) => [g.slot, g.gain?.score ?? 0]));
  return plan.compare.slots.filter((s) => s.coverage < 95 && !/Swap|Set 3|Coin|^(Arm|Leg) \d/.test(s.slot)).map((s, i) => ({ slot: s.slot, k: gear.size ? gear.get(s.slot) ?? -1 : 0, i })).sort((a, b) => b.k - a.k || a.i - b.i).slice(0, count).map((s) => s.slot);
}

async function runHunt(only = null) {
  const h = state.hunt;
  const plan = state.season?.plan;
  if (!plan) return;
  if (h.running) {
    if (h.running === "all" && !only) { h.stop = true; renderHunt(); }
    return;
  }
  h.amount = Number($("#hunt-amt")?.value) || h.amount;
  h.currency = $("#hunt-cur")?.value ?? h.currency;
  const ex = toExAmt(h.amount, h.currency);
  if (ex === null) return alertBox(`Sem cotação de ${CURRENCY_PT[h.currency]} agora; use Exalted.`, "info", 4000);
  const status = $("#hunt-status")?.value ?? h.status;
  // mudou dinheiro ou vendedor: os resultados antigos não valem mais
  if (Math.round(ex) !== h.budget || status !== h.status || !only) Object.assign(h, { results: {}, order: [], plan: null, open: new Set() });
  h.budget = Math.round(ex);
  h.status = status;
  localStorage.setItem("huntAmount", h.amount);
  localStorage.setItem("huntCur", h.currency);
  localStorage.setItem("huntBudget", h.budget);
  h.count = Number($("#hunt-count")?.value) || h.count;
  const list = only ? [only] : huntOrder(plan, h.count);
  if (!only) h.order = list;
  if (!list.length) return alertBox("Seus itens já estão no nível da build. Nada pra caçar.", "info", 4000);
  h.running = only ? "one" : "all";
  h.stop = false;
  const run = (h.run = (h.run ?? 0) + 1);
  renderHunt();
  for (const slot of list) {
    if (h.stop) break;
    h.results[slot] = { loading: true };
    renderHunt();
    let r;
    try {
      r = await api("/api/season/hunt", { method: "POST", body: { league: state.league, slot, budget: h.budget, status: h.status, weights: state.doctor.data?.weights ?? null, rates: state.rates ?? null } });
    } catch (e) {
      r = { error: e.message };
      if (/limitou/i.test(e.message)) {
        h.stop = true;
        alertBox(e.message, "error", 9000);
      }
    }
    if (run !== h.run) return; // trocou de build, liga ou personagem no meio
    h.results[slot] = r;
    renderHunt();
  }
  h.running = false;
  if (!only) {
    h.order = h.order.filter((s) => h.results[s]);
    const slots = h.order.map((s) => ({ slot: s, engine: h.results[s].engine, listings: (h.results[s].listings ?? []).map((l) => ({ id: l.id, gain: l.gain, priceEx: l.priceEx, need: l.eng?.need })) })).filter((s) => s.listings.length);
    renderHunt();
    const p = await api("/api/season/hunt/plan", { method: "POST", body: { slots, budget: h.budget, weights: state.doctor.data?.weights ?? null } }).catch((e) => ({ failed: e.message, picks: [] }));
    if (run !== h.run) return;
    h.plan = p;
  }
  renderHunt();
}

const resetHunt = () => Object.assign(state.hunt, { run: (state.hunt.run ?? 0) + 1, running: false, stop: false, order: [], results: {}, plan: null, open: new Set() });

// caça disparada de fora do caçador: abre o slot no equipamento e mostra as ofertas ali
async function huntHere(slot) {
  if (state.hunt.running) return alertBox("Já tem uma caça rodando. Espere terminar ou clique em Parar.", "info", 4000);
  if (state.seasonSel !== slot || !$("#slot-hunt")) {
    state.seasonSel = slot;
    await render();
  }
  const p = runHunt(slot);
  ($("#slot-hunt .sh-head") ?? $(".slot-compare"))?.scrollIntoView({ behavior: "smooth", block: "start" });
  return p;
}

document.addEventListener("toggle", (e) => {
  const s = e.target.dataset?.hs;
  if (s) (state.hunt.open ??= new Set())[e.target.open ? "add" : "delete"](s);
}, true);

function seasonSlotPanel(plan) {
  const s = plan.compare.slots.find((x) => x.slot === state.seasonSel);
  if (!s) return `<div class="empty">Clique num slot para comparar seu item com o da build.</div>`;
  const t = s.target;
  const unique = t.rarity === "UNIQUE";
  const same = unique && s.mine?.name === t.name;
  const plainTarget = t.guideRunes ? { ...t, runes: [], guideRunes: undefined, sockets: 0 } : t;
  const pctOf = (r) => Math.round(r.ratio * 100);
  const unit = (r) => (/%/.test(r.text) ? "%" : "");
  const num = (x) => String(x).replace(".", ",");
  const rows = [...(s.rows ?? [])].sort((a, b) => a.ratio - b.ratio);
  const rowHtml = (r) => {
    const st = r.ratio >= 1 ? "ok" : r.have == null ? "no" : "mid";
    const have = r.have == null ? "não tem" : r.need == null ? "tem" : `${num(r.have)}${unit(r)}`;
    return `<li class="${st}"><span class="cr-t">${esc(r.text)}</span><span class="cr-h">${have}${r.rune ? `<small>${r.rune === r.have ? "vem da runa" : `${num(r.rune)}${unit(r)} da runa`}</small>` : ""}</span><span class="cr-b" role="img" aria-label="${pctOf(r)}%"><i style="width:${pctOf(r)}%"></i></span></li>`;
  };
  // runas: o que a build usa e você ainda não tem (só quando dá pra saber as duas)
  const names = (l) => (l ?? []).map((r) => r.name);
  const mineR = names(s.mine?.socketed);
  const runeKnown = !s.mine?.runes?.length || mineR.length;
  const wantR = [...(t.guideRunes ?? [])];
  const lackR = runeKnown ? wantR.filter((r) => { const i = mineR.indexOf(r.name); if (i < 0) return true; mineR.splice(i, 1); return false; }) : [];
  const lackG = lackR.reduce((l, r) => { const g = l.find((x) => x.name === r.name); if (g) g.n++; else l.push({ ...r, n: 1 }); return l; }, []);
  const runeRows = lackG.map((r) => `<li class="no rune-li"><span class="cr-t">${runeImg(r)}${r.n > 1 ? `${r.n}× ` : ""}${esc(r.name)}</span><span class="cr-h">não tem</span><span class="cr-b"><i style="width:0"></i></span></li>`).join("");
  const table = rows.length || runeRows ? `<div class="cmp-rows"><div class="cr-head"><span>A build pede</span><span>Você tem</span><span></span></div><ul>${rows.map(rowHtml).join("")}${runeRows}</ul></div>` : "";
  const uniqueNote = unique && !same ? `<p class="cmp-note">A build usa um item único aqui. Os mods do seu item não contam: o slot só fecha com <b>${esc(t.name)}</b>.</p>` : "";
  return `<div class="slot-compare"><div class="slot-compare-head"><h3>${esc(slotPt(s.slot))}</h3><span class="cov-big" style="color:${covColor(s.coverage)}">${s.coverage}%</span><span class="muted">do item da build</span>
      <div class="cmp-act"><button class="btn gold small" data-hunt-slot="${esc(s.slot)}">💰 Caçar este slot</button><button class="btn small" data-trade-item='${esc(JSON.stringify(plainTarget))}'>Similar ao da build ↗</button></div></div>
    <div class="slot-compare-cols"><div><div class="mini-title">Seu item</div>${s.mine ? itemCard("", s.mine) : '<div class="empty slim">vazio</div>'}</div>
      <div><div class="mini-title">Item da build</div>${itemCard("", t)}</div></div>
    ${s.levelOk ? "" : `<p class="cmp-note">O item da build pede nível ${t.levelReq}. A caça busca versões que você já pode usar.</p>`}${uniqueNote}${table}<div id="slot-hunt" data-slot="${esc(s.slot)}">${slotHuntHtml(s.slot)}</div></div>`;
}

function oldWarn(b, full) {
  const o = b.outdated;
  const parts = [o.missingNodes ? `${o.missingNodes} passiva${o.missingNodes === 1 ? "" : "s"}` : "", o.missingGems?.length ? `${o.missingGems.length} gema${o.missingGems.length === 1 ? "" : "s"} (${o.missingGems.slice(0, 4).join(", ")}${o.missingGems.length > 4 ? "…" : ""})` : ""].filter(Boolean);
  return `<div class="warn-bar old-warn"><span class="old-ico">⌛</span><div class="grow"><b>Build da versão ${esc(o.version)} do jogo</b> (atual: ${esc(o.current)}).${parts.length ? ` ${esc(parts.join(" e "))} não existe${parts.length > 1 || o.missingNodes > 1 ? "m" : ""} mais.` : ""} Prefira um guia atualizado antes de seguir.</div>${full ? '<button class="btn small danger" data-action="delete">Remover do catálogo</button>' : '<button class="btn small ghost" data-action="pick-build">Trocar build</button>'}</div>`;
}

/* ---------- diagnóstico ---------- */

const signed = (v, d = 0) => `${v >= 0 ? "+" : ""}${(Math.round(v * 10 ** d) / 10 ** d).toLocaleString("pt-BR")}`;
const pctChip = (v, label, cls) => (Math.abs(v) >= 0.01 ? `<span class="gchip ${cls} ${v < 0 ? "neg" : ""}">${signed(v * 100, Math.abs(v) < 0.1 ? 1 : 0)}% ${label}</span>` : "");

function gainChips(g) {
  if (!g) return "";
  const parts = [pctChip(g.dps, "dano", "dmg"), pctChip(g.ehp, "EHP", "ehp")];
  if (Math.abs(g.hit) >= 0.02 && Math.abs(g.hit - g.ehp) > 0.02) parts.push(pctChip(g.hit, "maior golpe", "hit"));
  if (g.res) parts.push(`<span class="gchip res ${g.res < 0 ? "neg" : ""}">${signed(g.res)}% resist.</span>`);
  if (g.chaos) parts.push(`<span class="gchip chaos ${g.chaos < 0 ? "neg" : ""}">${signed(g.chaos)}% caos</span>`);
  if (Math.abs(g.move ?? 0) >= 0.01) parts.push(pctChip(g.move, "movimento", "move"));
  const need = needChip(g);
  const html = parts.filter(Boolean).join("") + need;
  return html ? `<span class="gchips">${html}</span>` : '<span class="gchips"><span class="gchip zero">quase nada</span></span>';
}

const VERDICT = { ok: "em dia", warn: "atenção", bad: "fraca", none: "sem cálculo" };
const AREA_ICO = { defesa: "🛡", dano: "⚔", clear: "➶", geral: "⚠", "árvore": "✦" };

function engineBanner() {
  const e = state.engine;
  if (!e || e.installed) return "";
  if (e.installing) return `<div class="engine-bar panel"><span class="spinner"></span><div class="grow"><b>Preparando o motor de cálculo…</b><div class="muted">O andamento está no aviso do canto da tela. As contas aparecem aqui quando terminar.</div></div></div>`;
  return `<div class="engine-bar panel"><span class="engine-ico">⚙</span><div class="grow"><b>Ligue o motor de cálculo</b><div class="muted">É o próprio Path of Building rodando escondido: calcula seu DPS, o maior golpe que você aguenta e quanto cada troca de item, passiva ou suporte rende de verdade. Baixa ~40 MB do GitHub, uma vez.</div>${e.error ? `<div class="bad-txt">${esc(e.error)}</div>` : ""}</div><button class="btn gold" data-action="engine-install">Instalar</button></div>`;
}

function compareRows(d) {
  const m = d.me;
  const g = d.guide;
  const hasG = g && (g.dps || g.life || g.pool);
  const row = (label, a, b, fmtv = fmt, good = (x, y) => x >= y * 0.9, cls = "") => {
    if (a == null && b == null) return "";
    const ok = b == null || a == null ? null : good(a, b);
    const tip = Object.keys(TERM).find((k) => label.startsWith(k));
    return `<tr class="${cls}"><td>${tip ? `<span class="term" title="${esc(TERM[tip])}">${label}</span>` : label}</td><td class="${ok === false ? "bad-txt" : ok ? "ok-txt" : ""}">${a == null ? "—" : fmtv(a)}</td>${hasG ? `<td class="muted">${b == null ? "—" : fmtv(b)}</td>` : ""}</tr>`;
  };
  const resF = (v) => `${Math.round(v)}%`;
  const resOk = (x) => x >= 75;
  const weakest = Object.entries(m.hits ?? {}).filter(([k, v]) => k !== "chaos" && v).sort((a, b) => a[1] - b[1])[0];
  const HIT_PT = { physical: "físico", fire: "fogo", cold: "frio", lightning: "raio", chaos: "caos" };
  return `<table class="doc-table"><thead><tr><th></th><th>Você</th>${hasG ? "<th>Meta</th>" : ""}</tr></thead><tbody>
    ${row("DPS", m.dps || null, hasG ? g.dps || null : null)}
    ${row("Vida", m.life, hasG ? g.life : null)}
    ${m.es || g?.es ? row("Energy Shield", m.es, hasG ? g.es : null) : ""}
    ${row("EHP", m.ehp || null, hasG ? g.ehp || null : null)}
    ${weakest ? row(`Maior golpe (${HIT_PT[weakest[0]]})`, weakest[1], hasG ? g.hits?.[weakest[0]] ?? null : null) : ""}
    ${row("Resist. fogo", m.res?.fire, hasG ? 75 : null, resF, resOk, "el-fire")}
    ${row("Resist. frio", m.res?.cold, hasG ? 75 : null, resF, resOk, "el-cold")}
    ${row("Resist. raio", m.res?.lightning, hasG ? 75 : null, resF, resOk, "el-lightning")}
    ${row("Resist. caos", m.res?.chaos, hasG ? g.res?.chaos : null, resF, (x, y) => x >= Math.min(y, 0), "el-chaos")}
    ${m.move != null ? row("Movimento", m.move, hasG ? g.move : null, (v) => `${signed((v - 1) * 100)}%`, (x, y) => x >= y - 0.05) : ""}
  </tbody></table>`;
}

const TERM = { "EHP": "Vida efetiva: quanto dano você aguenta somando vida, resistências, evasão e armadura.", "Maior golpe": "O maior golpe único que você aguenta com a vida cheia, do tipo mais fraco." };
const actBtn = (a, label) => (a ? `<button class="btn small ${a.type === "hunt" ? "gold" : "ghost"}" data-doc-act='${esc(JSON.stringify(a))}'>${label}</button>` : "");
const ACT_LABEL = { hunt: (a) => (a.slot ? `Caçar ${slotPt(a.slot)}` : "Caçar upgrades"), kit: () => "Montar kit de resistência", tree: () => "Ver na árvore", gems: () => "Ver gemas", me: () => "Importar de novo" };

function stepHtml(s, i) {
  return `<div class="next doc-step ${s.urgent ? "urgent" : ""} ${i === 0 ? "first" : ""}"><span class="next-n">${i + 1}</span><div class="grow"><div class="next-t">${esc(s.title)}</div><div class="next-d">${esc(s.detail)}</div>${s.gain ? gainChips(s.gain) : ""}</div>${actBtn(s.action, ACT_LABEL[s.action?.type]?.(s.action) ?? "")}</div>`;
}

function doctorDetails(d) {
  let html = "";
  const useful = (d.nodes ?? []).filter((x) => Math.abs(x.gain.score) >= 0.3);
  const flat = (d.nodes?.length ?? 0) - useful.length;
  if (d.nodes?.length) html += `<details class="doc-more panel"><summary>Passivas do guia que você não tem <span class="muted">· ganho de cada uma no seu personagem</span></summary><div class="doc-list">${useful.slice(0, 15).map((x) => `<div class="doc-li"><span class="grow"><b>${esc(x.name)}</b> <small class="muted">${esc(x.kind)}</small><div class="muted small">${esc((x.stats ?? []).join(" · "))}</div></span>${gainChips(x.gain)}</div>`).join("")}</div><p class="muted small">Cada nó calculado sozinho, sem o caminho até ele.${flat ? ` Outros ${flat} não mudam seus números (efeito condicional, de outra skill ou que o cálculo não mede).` : ""}</p></details>`;
  if (d.gear?.length) html += `<details class="doc-more panel"><summary>Itens do guia no seu personagem <span class="muted">· trocando um de cada vez</span></summary><div class="doc-list">${d.gear.map((x) => `<div class="doc-li"><span class="grow"><b>${esc(slotPt(x.slot))}</b> → <span style="color:var(--${RARITY_COLOR[x.rarity] ?? "rare"})">${esc(x.name)}</span>${x.partial ? ' <small class="muted">(estimado)</small>' : ""}<div class="muted small">você: ${esc(x.mine?.name ?? "vazio")}${x.levelReq > d.level ? ` · pede nível ${x.levelReq}` : ""}</div></span>${gainChips(x.gain)}<button class="btn small" data-hunt-slot="${esc(x.slot)}">Caçar</button></div>`).join("")}</div></details>`;
  if (d.gems && (d.gems.have.length || d.gems.missing.length)) {
    const rows = [
      ...d.gems.have.map((x) => ({ name: x.name, kind: "have", g: x.worth })),
      ...d.gems.missing.map((x) => ({ name: x.name, kind: "want", g: x.gain })),
      ...(d.gems.level ? [{ name: `${d.gems.level.name}`, kind: "level", g: d.gems.level.gain, note: `nível ${d.gems.level.from} → ${d.gems.level.to}` }] : []),
    ];
    rows.sort((a, b) => Math.abs(b.g?.dps ?? 0) - Math.abs(a.g?.dps ?? 0));
    const max = Math.max(0.05, ...rows.map((r) => Math.abs(r.g?.dps ?? 0)));
    const pill = { have: ["você usa", "tirar ele custa"], want: ["do guia", "colocar ele dá"], level: ["subir nível", "subir dá"] };
    html += `<details class="doc-more panel gem-panel" open><summary>Suportes de ${esc((typeof d.engine?.mySkill === "string" ? d.engine.mySkill : d.engine?.mySkill?.name) || "sua skill principal")} <span class="muted">— quanto cada um mexe no seu dano (calculado pelo motor)</span></summary>
      <div class="gem-legend"><span><i class="gem-dot have"></i>você usa: quanto o dano cai se tirar</span><span><i class="gem-dot want"></i>do guia: quanto sobe se colocar</span></div>${rows.some((x) => Math.abs(x.g?.dps ?? 0) < 0.01) ? '<p class="muted small" style="padding:0">“Não muda o DPS” não quer dizer inútil: alcance, projéteis extras e efeitos com condição não entram nessa conta.</p>' : ""}
      <div class="gem-rows">${rows.map((r) => {
        const v = r.g?.dps ?? 0;
        const pct = Math.round(Math.abs(v) * 1000) / 10;
        const w = Math.max(2, Math.round((Math.abs(v) / max) * 100));
        const tiny = Math.abs(v) < 0.01;
        return `<div class="gem-row ${r.kind}"><span class="gem-ico ${r.kind}"></span><span class="gem-name"><b>${esc(r.name)}</b><small class="gem-pill ${r.kind}">${pill[r.kind][0]}</small>${r.note ? `<small class="muted">${esc(r.note)}</small>` : ""}</span>
          <span class="gem-bar"><i style="width:${tiny ? 2 : w}%"></i></span>
          <span class="gem-val">${tiny ? '<span class="muted">não muda o DPS</span>' : `<b>${r.kind === "have" ? "−" : "+"}${pct.toLocaleString("pt-BR")}%</b> <small>dano</small>`}</span></div>`;
      }).join("")}</div></details>`;
  }
  return html;
}

function doctorHtml() {
  const ds = state.doctor;
  let html = engineBanner();
  if (ds.loading && !ds.data) return html + `<div class="doc-loading panel"><span class="spinner"></span> ${state.engine?.installed ? "Calculando com o motor do Path of Building… (a primeira vez demora uns segundos)" : "Analisando…"}</div>`;
  if (ds.error) return html + `<div class="warn-bar">${esc(ds.error)} <button class="btn small ghost" data-action="doctor-reload">Tentar de novo</button></div>`;
  const d = ds.data;
  if (!d) return html;
  const stageOpts = `<option value="auto" ${d.stage.auto ? "selected" : ""}>Automático pelo seu nível</option>${d.stages.map((s) => `<option value="${s.idx}" ${!d.stage.auto && s.idx === d.stage.idx ? "selected" : ""}>${esc(splitStage(s.title).range ? splitStage(s.title).range.replace(/^n/, "N") : `${s.title} (${s.from}–${s.to})`)}</option>`).join("")}`;
  const stage = splitStage(d.stage.title);
  const shown = ds.all ? d.steps : d.steps.slice(0, 4);
  html += `<div class="doc-head"><div class="doc-verdict"><span class="vchip ${d.verdict.defense}">🛡 Defesa: ${VERDICT[d.verdict.defense]}</span><span class="vchip ${d.verdict.offense}">⚔ Dano: ${d.verdict.offense === "bad" ? "fraco" : VERDICT[d.verdict.offense]}</span>${ds.loading ? '<span class="muted"><span class="spinner"></span> recalculando…</span>' : ""}</div>
    ${d.stages.length > 1 ? `<label class="field doc-stage">Comparar com a etapa<select id="doc-stage">${stageOpts}</select></label>` : ""}</div>
    ${d.engine.error ? `<div class="warn-bar">Motor: ${esc(d.engine.error)}</div>` : ""}
    <div class="doc-grid"><div class="panel doc-compare"><div class="mini-title">Você e a meta</div>${compareRows(d)}<p class="muted small">Meta: o guia no nível ${d.level}${stage.range ? `, etapa ${esc(stage.range)}` : ""}; nas resistências, o limite de 75%.${d.engine.used ? "" : " Números do seu PoB: com o motor ligado o guia também é calculado no seu nível."}</p></div>
    <div class="doc-todo"><div class="mini-title">O que fazer agora, em ordem</div><div class="next-steps">${d.steps.length ? shown.map(stepHtml).join("") : '<div class="next"><span class="next-ico">★</span><div><div class="next-t">Você está no ritmo da build.</div><div class="next-d">Agora é farmar. Use o caçador para upgrades finos.</div></div></div>'}</div>${d.steps.length > 4 ? `<button class="btn ghost small doc-all" data-action="doctor-all">${ds.all ? "Mostrar só os 4 primeiros" : `Ver mais ${d.steps.length - 4}`}</button>` : ""}</div></div>
`;
  return html;
}

const doctorMoreHtml = () => {
  const more = state.doctor.data && !state.doctor.error ? doctorDetails(state.doctor.data) : "";
  return more ? `${divider("De onde vem o seu dano e a sua defesa")}${more}` : "";
};

function renderDoctor() {
  const el = $("#doctor");
  if (el) el.innerHTML = doctorHtml();
  const more = $("#doctor-more");
  if (more) more.innerHTML = doctorMoreHtml();
}

async function loadDoctor() {
  const ds = state.doctor;
  if (ds.loading) return;
  ds.loading = true;
  ds.error = null;
  renderDoctor();
  try {
    state.engine = await api("/api/engine").catch(() => state.engine);
    renderDoctor();
    ds.data = await api("/api/doctor");
  } catch (e) {
    ds.error = e.message;
  }
  ds.loading = false;
  if (state.view === "season" && ds.data?.engine?.used) {
    const y = window.scrollY;
    await render();
    window.scrollTo({ top: y });
  } else renderDoctor();
}

const ENGINE_STEPS = ["Procurar", "Baixar", "Trocar", "Testar"];
// o que o motor está fazendo agora, em palavras
const engineNow = (x) => {
  const g = x?.job;
  if (!g || g.stage === "look") return [0, { text: "Procurando a versão mais nova do Path of Building…" }];
  if (g.stage === "down") return [1, { pct: g.total ? (g.done / g.total) * 100 : null, text: g.total ? `${g.from && g.from !== g.tag ? `${g.from} → ` : ""}${g.tag ?? ""}: ${g.done.toLocaleString("pt-BR")} de ${g.total.toLocaleString("pt-BR")} arquivos` : `Listando os arquivos da ${g.tag ?? "versão nova"}…` }];
  if (g.stage === "swap") return [2, { text: "Trocando o motor antigo pelo novo…" }];
  return [3, { text: "Conferindo…" }];
};
let engineJob = false;
// leva a pessoa pra tela de que o texto fala: { view, tab, strat, settings }
async function goTo(g) {
  if (g.settings) return openSettings(g.settings);
  if (!canView(g.view)) return alertBox("Isso fica no modo Endgame. Troque no alto da tela.", "info");
  if (g.tab && g.view === "juice") juiceGo(g.tab, g.strat);
  if (g.tab && g.view === "tools") state.toolTab = g.tab;
  state.view = g.view;
  await render();
  window.scrollTo({ top: 0 });
}
async function installEngine(resume = false) {
  if (engineJob) return;
  engineJob = true;
  const had = state.engine?.installed;
  const j = job("engine", { title: had ? "Atualizando o motor de cálculo" : "Instalando o motor de cálculo", steps: ENGINE_STEPS });
  const again = { label: "Tentar de novo", run: () => installEngine() };
  const paint = () => { renderDoctor(); paintEnginePane(); };
  try {
    if (!resume) state.engine = await api("/api/engine/install", { method: "POST" });
    paint();
    for (;;) {
      j.step(...engineNow(state.engine));
      await new Promise((r) => setTimeout(r, 600));
      state.engine = await api("/api/engine").catch(() => state.engine);
      paintEnginePane();
      if (!state.engine?.installing) break;
    }
    const l = state.engine.last;
    if (!l?.ok) throw new Error(l?.error ?? "a instalação parou no meio");
    j.step(3, { text: "Fazendo uma conta de teste…" });
    await api("/api/engine/test", { method: "POST" });
    versionsStale();
    historyStale();
    if (l.same) j.done("Você já tem a versão mais nova", `Path of Building ${esc(l.to)}, testado agora.`);
    else {
      j.done(had ? "Motor de cálculo atualizado" : "Motor de cálculo instalado", `Path of Building ${l.from ? `${esc(l.from)} → ` : ""}<b>${esc(l.to)}</b>, testado e funcionando.${state.me ? " Refazendo as contas do seu personagem." : ""}`, { ms: 14000 });
      state.doctor.data = null;
      if (state.view === "season") render();
    }
  } catch (e) {
    j.fail("O motor não atualizou", `${esc(e.message)}${had ? "<br>O que você já tinha continua funcionando." : ""}`, { actions: [again] });
  }
  engineJob = false;
  paint();
}
function paintEnginePane() {
  const el = $("#engine-st");
  if (!el) return;
  const e = state.engine, btn = $("#engine-go");
  if (!e) return;
  const busy = !!e.installing || engineJob;
  if (btn) { btn.disabled = busy; btn.innerHTML = busy ? '<span class="spinner"></span> Atualizando' : e.installed ? "Procurar e atualizar" : "Instalar"; }
  const [, now] = engineNow(e);
  const v = state.versions?.engine;
  el.innerHTML = `<div class="eng"><div><small>Instalado</small><b>${e.installed ? esc(e.version ?? "sim") : "não"}</b></div><div><small>Mais novo</small><b class="${v?.old ? "gold-txt" : ""}">${v?.latest ? esc(v.latest) : "…"}</b></div><div><small>Situação</small><b class="${busy ? "" : e.installed && !v?.old ? "ok-txt" : "gold-txt"}">${busy ? "atualizando" : !e.installed ? "falta instalar" : v?.old ? "tem versão nova" : v?.latest ? "em dia" : "conferindo"}</b></div></div>
    ${busy ? `<div class="job-bar ${now.pct == null ? "wait" : ""}"><i style="width:${now.pct ?? 35}%"></i></div><p class="muted small">${esc(now.text)}</p>` : e.last?.ok ? `<p class="ok-txt small">✓ ${e.last.same ? "Conferido agora: já era a mais nova." : `Atualizado${e.last.from ? ` de ${esc(e.last.from)}` : ""} pra ${esc(e.last.to)}.`}</p>` : e.last ? `<p class="bad-txt small">Não atualizou: ${esc(e.last.error)}</p>` : ""}`;
}

async function docAction(a) {
  const b = state.season?.build;
  if (a.type === "hunt") {
    if (a.slot) return huntHere(a.slot);
    return $("#hunt-go")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  if (a.type === "me") return openMe();
  if (a.type === "kit") {
    rkFillFromMe();
    state.view = "tools";
    await render();
    return window.scrollTo({ top: 0 });
  }
  if (a.type === "tree" && b) return openBuild(b.id, "tree");
  if (a.type === "gems" && b) return openBuild(b.id, "gems");
}

// trocou de parte do jogo, ou o mercado abriu: a tela e o overlay acompanham
async function phaseChanged() {
  if (!canView(state.view)) state.view = "season";
  if (inCampaign() && !marketOpen() && state.buildTab === "budget") state.buildTab = "items";
  if (desk?.overlay) syncOverlay();
  await render();
}
function paintPhase() {
  const now = phase();
  document.body.classList.toggle("campaign", now === "campaign");
  document.body.classList.toggle("no-market", !marketOpen());
  $("#phase").innerHTML = [["campaign", "Campanha"], ["endgame", "Endgame"]].map(([k, l]) => `<button type="button" class="${now === k ? "on" : ""}" aria-pressed="${now === k}" data-ph="set" data-v="${k}">${l}</button>`).join("");
  document.querySelectorAll(".top-tab[data-nav]").forEach((t) => t.classList.toggle("hidden", !canView(t.dataset.nav)));
}
document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-ph]");
  if (!t) return;
  const { ph, v } = t.dataset;
  if (ph === "set") {
    const first = !phase();
    if (phase() === v) return;
    setPhase(v);
    await phaseChanged();
    if (first) scrollTo({ top: 0 });
  } else if (ph === "market") { setMarket(true); await phaseChanged(); }
  else if (ph === "lv") { setLevel(state.season, levelOf(state.season) + Number(v)); renderSeason(); }
  else if (ph === "tool") { state.view = "tools"; state.toolTab = v; await render(); scrollTo({ top: 0 }); }
});
// a campanha precisa da build inteira (gemas de cada etapa), não só do resumo
const camp = { id: null, build: null, busy: false };
function campaignBuild(id) {
  if (!id || camp.id === id) return camp.build;
  if (!camp.busy) { camp.busy = true; api(`/api/builds/${id}`).then((b) => { camp.build = b; }, (e) => { camp.build = null; alertBox(e.message); }).finally(() => { camp.id = id; camp.busy = false; if (state.view === "season") renderSeason(); }); }
  return undefined;
}
const huntHtml = () => {
  const h = state.hunt;
  return `${divider("Caçador de upgrades")}<div class="stage panel hunt" id="hunt">
    <div class="budget-form">
      ${moneyField("hunt", "Quanto você tem", h.amount, h.currency)}
      <label class="field">Slots<select id="hunt-count">${[3, 4, 6, 10].map((n) => `<option value="${n}" ${n === h.count ? "selected" : ""}>Os ${n} que mais rendem</option>`).join("")}</select></label>
      <label class="field">Vendedor<select id="hunt-status"><option value="online" ${h.status === "online" ? "selected" : ""}>Online</option><option value="securable" ${h.status === "securable" ? "selected" : ""}>Compra instantânea</option><option value="any" ${h.status === "any" ? "selected" : ""}>Qualquer</option></select></label>
      <button class="btn ${h.running === "all" ? "" : "gold"}" id="hunt-go" data-action="hunt" ${h.running === "one" ? "disabled" : ""}>${h.running === "all" ? "Parar" : "Caçar upgrades"}</button>
    </div>
    <div id="hunt-results">${huntResultsHtml()}</div></div>`;
};
function renderSeason() {
  const c = $("#content");
  if (!phase()) { c.innerHTML = choiceHtml(guessPhase(state.season?.me?.level)); return; }
  const sv = state.season;
  const b = sv?.build;
  const me = sv?.me;
  const plan = sv?.plan;
  const who = b ? b.ascendancy || b.className : me ? me.ascendancy || me.className : state.meta.classes[0].name;
  let html = `<section class="hero season-hero">${heroArt(who)}<div class="hero-text bh-head"><div class="bh-info">
    <div class="eyebrow">Minha temporada · ${esc(state.league)}</div>
    <h2 ${b ? `title="${esc(b.title)}"` : ""}>${b ? esc(b.title) : "Vamos começar"}</h2>
    <p>${b ? `${esc(b.ascendancy || b.className)} · ${esc(b.mainSkill)}` : "Três passos e o Codex passa a dizer o que trocar, o que comprar e quanto custa."}${me ? ` · <b>você: nível ${me.level}</b> ${esc(me.ascendancy || me.className)}` : ""}</p>
    ${b ? tagHtml(b.tags) : ""}
    ${!b ? `<div class="hero-cta"><button class="btn gold big" data-action="${state.builds.length ? "pick-build" : "add"}">${state.builds.length ? "Escolher build" : "+ Adicionar build"}</button>${me ? "" : '<button class="btn ghost big" data-action="me">Importar personagem</button>'}</div>` : !me ? `<div class="hero-cta"><button class="btn gold big" data-action="me">Importar meu personagem</button></div>` : ""}</div>
    ${b ? `<div class="hero-actions bh-actions"><button class="btn gold" data-build="${esc(b.id)}">Abrir build</button><button class="btn ghost" data-action="pick-build">Trocar build</button></div>` : ""}</div></section>`;

  if (!b || !me) {
    if (b?.outdated) html += oldWarn(b, false);
    html += startHtml({ b, me, builds: state.builds, row: buildRow });
    if (b) {
      if (!state.seasonSel) state.seasonSel = "Weapon 1";
      html += `${divider("Equipamento da build")}<div class="gear-layout"><div class="gear-doll panel">${dollHtml(b.gear, "target", { sel: null, rules: b.rules, bodyRunes: b.bodyRunes })}</div><div class="gear-detail"><div class="empty">Passe o mouse nos itens. Depois de importar seu personagem, cada slot mostra quanto você já tem.</div></div></div>`;
    }
    c.innerHTML = b ? html : `<div class="season-empty">${html}</div>`;
    return;
  }

  if (b.outdated) html += oldWarn(b, false);
  if (inCampaign()) {
    const full = campaignBuild(b.id);
    c.innerHTML = html + (full === undefined ? '<div class="empty slim"><span class="spinner"></span> abrindo a build…</div>' : `<div class="cpg">${campaignPage({ s: sv, build: full, lv: levelOf(sv), market: marketOpen(), esc, slotPt })}</div>${marketOpen() ? huntHtml() : ""}`);
    return;
  }
  const warn = [!plan.compare.sameClass && "classe diferente da build", !plan.compare.sameAsc && "ascendência diferente", !plan.compare.skillOk && `você não usa ${b.mainSkill}`].filter(Boolean);
  if (warn.length) html += `<div class="warn-bar">⚠ ${esc(warn.join(" · "))}: confira se importou o personagem certo.</div>`;
  html += engineNote() + tourHtml();
  html += `${divider("Diagnóstico")}<div id="doctor">${doctorHtml()}</div>
    ${plan.needs.some((n) => !n.ok) && !state.doctor.data?.engine?.used ? `${divider("O que a build pede")}<div class="needs">${plan.needs.filter((n) => !n.ok).map(needCard).join("")}</div>` : ""}
    ${plan.needs.some((n) => n.ok) && !state.doctor.data?.engine?.used ? `<div class="needs-ok"><span class="needs-ok-t">Em dia</span>${plan.needs.filter((n) => n.ok).map((n) => `<span class="ok-chip ${n.el ? `el-${n.el}` : ""}">✓ ${esc(n.label)} <b>${n.big ? fmt(n.mine) : n.mine}${n.unit ?? ""}</b></span>`).join("")}</div>` : ""}`;

  html += huntHtml();
  // no seu boneco, a peça fica no seu set; a comparação é com o set equivalente do guia
  const mineView = state.seasonDoll === "mine";
  const at = (s) => (mineView ? s.mineSlot ?? s.slot : s.slot);
  const cov = Object.fromEntries(plan.compare.slots.map((s) => [at(s), s.coverage]));
  if (!state.seasonSel || !plan.compare.slots.some((s) => s.slot === state.seasonSel)) state.seasonSel = plan.compare.slots[0]?.slot ?? null;
  const gear = state.seasonDoll === "mine" ? me.gear : b.gear;
  html += `${divider("Equipamento, slot por slot")}<div class="row doll-switch" id="slots"><div class="seg"><button class="${state.seasonDoll === "mine" ? "on" : ""}" data-doll-view="mine">Meu equipamento</button><button class="${state.seasonDoll === "target" ? "on" : ""}" data-doll-view="target">Da build</button></div><span class="muted" style="font-size:13px">Cor e % = quanto seu item entrega do item da build.</span></div>
    <div class="gear-layout"><div class="gear-doll panel">${dollHtml(gear, "season", { sel: at(plan.compare.slots.find((s) => s.slot === state.seasonSel) ?? { slot: state.seasonSel }), cov, ...(({ rules, bodyRunes }) => ({ rules, bodyRunes }))(state.seasonDoll === "mine" ? me : b) })}</div><div class="gear-detail">${seasonSlotPanel(plan)}</div></div>`;

  html += `<div id="doctor-more">${doctorMoreHtml()}</div>${divider("Sua evolução")}<div id="evolution">${historyHtml()}</div>`;
  c.innerHTML = html;
  if (!state.doctor.data && !state.doctor.loading && !state.doctor.error) loadDoctor();
}

function openPickBuild() {
  showModal(`<h2>Qual build você vai seguir?</h2>
    <div class="build-list">${state.builds.map((x) => buildRow(x, true)).join("") || '<div class="empty">Catálogo vazio.</div>'}</div>
    <div class="row" style="margin-top:12px"><button class="btn gold" data-action="add">+ Adicionar build</button>${state.season?.buildId ? '<button class="btn ghost" data-action="unfollow">Parar de seguir</button>' : ""}</div>`);
}

async function follow(buildId) {
  try {
    state.season = await api("/api/season", { method: "PUT", body: { buildId } });
    state.doctor = { data: null, loading: false, error: null };
    resetHunt();
    state.seasonSel = null;
    hideModal();
    state.view = "season";
    await render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (e) {
    alertBox(e.message);
  }
}

const loadSeason = async () => {
  const before = state.season?.me && JSON.stringify([state.season.me.level, state.season.me.gear]);
  state.season = await api("/api/season").catch(() => null);
  historyStale();
  // personagem mudou: os ganhos calculados antes não valem mais
  if (before && state.season?.me && before !== JSON.stringify([state.season.me.level, state.season.me.gear])) resetHunt();
};

async function renderBuild() {
  const b = state.build;
  const s = b.stats ?? {};
  const dps = s.CombinedDPS || s.FullDPS || s.TotalDPS || 0;
  const stat = (label, v, cls = "") => (v === undefined || v === null || Number.isNaN(v) ? "" : `<div class="stat ${cls}"><small>${label}</small><b>${v}</b></div>`);
  const tabs = [["items", "Itens"], ["tree", "Árvore"], ["gems", "Gemas"], ["progress", "Progressão"], ["notes", "Descrição & Leveling"], ...(marketOpen() ? [["budget", "Orçamento"]] : [])];
  const tabBody = { items: tabItems, tree: tabTree, gems: tabGems, progress: tabProgress, notes: tabNotes, budget: tabBudget }[state.buildTab];
  $("#content").innerHTML = `<section class="hero build-hero">${heroArt(b.ascendancy || b.className)}
      <div class="hero-text bh-head"><div class="bh-info">
        <div class="eyebrow">${esc(b.ascendancy || b.className)} · nível ${b.level}${b.source?.link ? ` · <a href="${esc(b.source.link)}" target="_blank" rel="noopener">${esc(b.source.site)}</a>` : ""}</div>
        <h2 title="${esc(b.title)}">${esc(b.title)}</h2>
        <p>${esc(b.mainSkill)}</p>
        ${tagHtml(b.tags)}
      </div>
      <div class="hero-actions bh-actions"><button class="btn ghost" data-action="back">← Voltar</button>${state.season?.buildId === b.id ? '<span class="follow-badge">★ Seguindo</span>' : `<button class="btn gold" data-follow="${esc(b.id)}">★ Seguir esta build</button>`}<button class="btn gold" data-action="to-game">⇪ Enviar pro jogo</button><button class="btn ghost" data-action="rename">Renomear</button><button class="btn danger" data-action="delete">Remover</button></div></div>
      <div class="stat-strip">${stat("DPS", dps ? fmt(dps) : undefined)}${stat("EHP", s.TotalEHP ? fmt(s.TotalEHP) : undefined)}${stat("Vida", s.Life > 1 ? fmt(s.Life) : undefined)}${stat("Energy Shield", s.EnergyShield ? fmt(s.EnergyShield) : undefined)}${stat("Mana", s.Mana ? fmt(s.Mana) : undefined)}${stat("Spirit", s.Spirit)}${stat("Fogo", s.FireResist !== undefined ? s.FireResist + "%" : undefined, "fire")}${stat("Frio", s.ColdResist !== undefined ? s.ColdResist + "%" : undefined, "cold")}${stat("Raio", s.LightningResist !== undefined ? s.LightningResist + "%" : undefined, "lightning")}${stat("Caos", s.ChaosResist !== undefined ? s.ChaosResist + "%" : undefined, "chaos")}${stat("Movimento", s.EffectiveMovementSpeedMod ? "+" + Math.round((s.EffectiveMovementSpeedMod - 1) * 100) + "%" : undefined)}</div>
    </section>
    ${b.outdated ? oldWarn(b, true) : ""}
    <div class="tabs">${tabs.map(([k, l]) => `<div class="tab ${state.buildTab === k ? "active" : ""}" data-buildtab="${k}">${l}</div>`).join("")}</div>
    <div id="tab-body">${await tabBody()}</div>`;
}

function renderAmbient() {
  const el = $("#ambient");
  const hasWall = $("#wallpaper").classList.contains("has-image");
  const sb = state.season?.build;
  const name = state.view === "build" && state.build ? state.build.ascendancy || state.build.className : state.view === "season" ? sb?.ascendancy || sb?.className : state.selAsc ?? state.selClass;
  const st = !hasWall && name ? artStyle(name, 1100) : null;
  el.classList.toggle("off", !st);
  if (st) el.setAttribute("style", st);
}

async function render() {
  if (!canView(state.view)) state.view = "season";
  paintPhase();
  applyWallpaper();
  updateMeChip();
  $("#classes").classList.toggle("hidden", state.view !== "browse");
  if (state.view === "browse") renderClasses();
  renderAmbient();
  document.querySelectorAll(".top-tab").forEach((t) => t.classList.toggle("active", t.dataset.nav === (state.view === "build" ? "browse" : state.view)));
  $(".layout").classList.toggle("detail", state.view !== "browse");
  $("#itemtip").classList.add("hidden");
  if (state.view === "build" && state.build) await renderBuild();
  else if (state.view === "season") renderSeason();
  else if (state.view === "craft") await renderCraft();
  else if (state.view === "juice") await renderJuice();
  else if (state.view === "tools") renderTools();
  else {
    renderBrowse();
    renderSide();
  }
}

async function loadBuilds() {
  state.builds = await api("/api/builds");
}

async function openBuild(id, tab) {
  try {
    state.build = await api(`/api/builds/${id}`);
    state.view = "build";
    state.buildTab = tab ?? "items";
    state.specIdx = null;
    state.treeKey = null;
    state.itemSetIdx = null;
    state.budget.result = null;
    state.budget.slot = null;
    state.itemSel = null;
    state.skillSetIdx = null;
    state.compare = state.me ? await api(`/api/builds/${id}/compare`).catch(() => null) : null;
    if (!state.selClass || state.selClass !== state.build.className) state.selClass = state.build.className;
    await render();
    window.scrollTo({ top: 0 });
  } catch (e) {
    alertBox(e.message);
  }
}

async function tradeSimilar(item, opts = {}) {
  const w = window.open("about:blank", "_blank");
  if (w) w.document.write('<body style="background:#0b0908;color:#c8a96a;font-family:serif;display:grid;place-items:center;height:100vh"><h2>Montando a busca no trade…</h2></body>');
  try {
    const r = await api("/api/trade/similar", { method: "POST", body: { league: state.league, item, opts } });
    if (r.unmatched?.length) alertBox(`Mods sem filtro no trade (ficaram de fora): ${r.unmatched.join("; ")}`, "info", 9000);
    if (w) w.location.href = r.url;
    else window.open(r.url, "_blank");
  } catch (e) {
    if (w) w.close();
    alertBox(e.message);
  }
}

function openTradeOptions(item) {
  showModal(`<h2>Buscar similar no trade</h2>
    <p class="muted">${esc(item.name)} — ${esc(item.base)}</p>
    <div class="budget-form">
      <label class="field">% do valor dos mods<input id="o-pct" type="number" value="80" min="10" max="100" style="width:100px"></label>
      <label class="field">Mínimo de mods<input id="o-min" type="number" value="${Math.max(1, item.explicits.length - 1)}" min="1" max="${Math.max(1, item.explicits.length)}" style="width:100px"></label>
      <label class="field">Nível máx.<input id="o-lvl" type="number" placeholder="qualquer" style="width:100px"></label>
      <label class="field">Vendedor<select id="o-status"><option value="online">Online</option><option value="securable">Compra instantânea</option><option value="any">Qualquer</option></select></label>
      <label class="field"><span>Base exata</span><input id="o-exact" type="checkbox"></label>
    </div>
    <button class="btn gold" id="o-go">Abrir no trade ↗</button>`);
  $("#o-go").onclick = () => {
    const opts = { pct: Number($("#o-pct").value) / 100, minMods: Number($("#o-min").value), maxLevel: Number($("#o-lvl").value) || undefined, status: $("#o-status").value, exactBase: $("#o-exact").checked };
    hideModal();
    tradeSimilar(item, opts);
  };
}

function readBudgetForm() {
  const bs = state.budget;
  bs.slot = $("#b-slot")?.value ?? bs.slot;
  bs.value = $("#b-amt")?.value ?? bs.value;
  bs.currency = $("#b-cur")?.value ?? bs.currency;
  bs.maxLevel = $("#b-level")?.value ?? bs.maxLevel;
  bs.status = $("#b-status")?.value ?? bs.status;
  bs.baseMode = $("#b-base")?.value ?? bs.baseMode;
  bs.corrupted = $("#b-corr")?.value ?? bs.corrupted;
  for (const el of document.querySelectorAll("[data-bud-min]")) {
    const r = bs.plan?.rows?.[Number(el.dataset.budMin)];
    if (r) r.min = el.value === "" ? null : Number(el.value);
  }
}

async function runBudget() {
  const bs = state.budget;
  readBudgetForm();
  const maxPriceEx = Math.round((toExAmt(bs.value, bs.currency) ?? 0) * 100) / 100;
  if (!maxPriceEx && Number(bs.value) > 0) alertBox(`Sem cotação de ${CURRENCY_PT[bs.currency]}; buscando sem limite de preço.`, "info", 4000);
  bs.loading = true;
  await render();
  try {
    bs.result = await api("/api/trade/budget", { method: "POST", body: { league: state.league, buildId: state.build.id, itemId: budgetItemId(), slot: bs.slot, rates: state.rates ?? null, rows: (bs.plan?.rows ?? []).map((r) => ({ key: r.key, mode: r.mode, min: r.min, imp: r.imp })), opts: { maxPriceEx, maxLevel: Number(bs.maxLevel) || undefined, status: bs.status, baseMode: bs.baseMode, corrupted: bs.corrupted, minScorePct: Number(bs.minScorePct) || 0, sort: bs.sort === "price" ? "price" : "match", count: 20 } } });
  } catch (e) {
    alertBox(e.message);
  }
  bs.loading = false;
  await render();
}

async function budgetAction(t) {
  const bs = state.budget;
  readBudgetForm();
  const a = t.dataset.bud;
  const r = bs.plan?.rows?.[Number(t.dataset.i)];
  if (a === "mode" && r) {
    r.mode = t.dataset.v;
    if (r.mode !== "off" && !r.imp) r.imp = 1;
    if (r.mode === "need" && (r.min === null || r.min === undefined)) r.min = Math.floor(Math.abs(r.target) * 0.7);
    // DPS físico e os mods de dano local da arma contam a mesma coisa: ligar um desliga o outro
    if (r.key === "eq:pdps" && r.mode !== "off") for (const x of bs.plan.rows) if (x.covered === "DPS físico") x.mode = "off";
    if (r.covered === "DPS físico" && r.mode !== "off") {
      r.imp = r.imp || 2;
      const d = bs.plan.rows.find((x) => x.key === "eq:pdps");
      if (d) d.mode = "off";
    }
    bs.preset = null;
  } else if (a === "imp" && r) {
    r.imp = Number(t.dataset.v);
    bs.preset = null;
  } else if (a === "preset") {
    const p = BUD_PRESETS.find((x) => x[0] === t.dataset.v)?.[3];
    if (!p) return;
    bs.preset = t.dataset.v;
    bs.minScorePct = p.minScorePct;
    bs.sort = p.sort;
    for (const x of bs.plan?.rows ?? []) if (x.mode === "need" && x.target) x.min = x.group === "skill-level" ? Math.max(1, Math.round(Math.abs(x.target) * p.needF)) : Math.floor(Math.abs(x.target) * p.needF);
  } else if (a === "score") {
    bs.minScorePct = Number(t.dataset.v);
    bs.preset = null;
  } else if (a === "sort") {
    const was = bs.sort;
    bs.sort = t.dataset.v;
    if (bs.result && (was === "price") !== (bs.sort === "price")) return runBudget();
  } else if (a === "go") return runBudget();
  render();
}

function showModal(html, cls = "") {
  $("#modal").className = `modal ${cls}`.trim();
  $("#modal-body").onclick = null;
  $("#modal-body").onchange = null;
  $("#modal-body").innerHTML = html;
  $("#modal").classList.remove("hidden");
  $("#modal-body").scrollTop = 0;
  document.body.classList.add("modal-open");
}
function hideModal() {
  $("#modal").classList.add("hidden");
  document.body.classList.remove("modal-open");
}

function openAdd(prefill = "", auto = false) {
  let picked = [];
  showModal(`<h2>Adicionar build</h2>
    <div class="section-title">Encontradas no seu PC</div>
    <div id="local-files" class="pob-list"><div class="muted"><span class="spinner"></span> procurando .build em Downloads e no Build Planner…</div></div>
    <div class="or-sep"><span>ou arraste</span></div>
    <label class="drop" id="add-drop"><input type="file" id="add-files" accept=".build,.zip,application/json,application/zip" multiple hidden>
      <span class="drop-ico">⇪</span><span class="drop-t">Arraste os arquivos <b>.build</b> (ou o <b>.zip</b> do guia) aqui ou clique pra escolher</span>
      <span class="drop-s">Pode mandar vários (Act 1, Act 2, Endgame…): viram as etapas da build.</span>
      <span class="drop-files" id="add-picked"></span></label>
    <div class="or-sep"><span>ou cole</span></div>
    <textarea id="add-input" rows="3" placeholder="Link do guia (Mobalytics…), link/código do Path of Building (Maxroll, pobb.in, poe.ninja…) ou o conteúdo de um .build">${esc(prefill)}</textarea>
    <div class="row" style="margin-top:var(--s3)"><input id="add-title" class="grow" placeholder="Nome (opcional)"><button class="btn gold" id="add-go">Adicionar</button></div>
    <div class="discover"><span class="muted small">Onde achar:</span><span id="discover-links"></span></div>`);
  api("/api/local/build-files").then((r) => {
    const el = $("#local-files");
    if (el) el.innerHTML = localFilesHtml(r);
  }).catch((e) => {
    const el = $("#local-files");
    if (el) el.innerHTML = `<div class="empty slim">${esc(e.message)}</div>`;
  });
  api("/api/discover").then((links) => {
    const el = $("#discover-links");
    if (el) el.innerHTML = links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener" title="${esc(l.how)}">${esc(l.label)} ↗</a>`).join("");
  }).catch(() => {});
  const showPicked = () => {
    $("#add-picked").innerHTML = picked.map((f) => `<span class="file-chip">${esc(f.name)}</span>`).join("");
    $("#add-drop").classList.toggle("has", picked.length > 0);
  };
  const take = async (list) => {
    const arr = [...list].filter((f) => /\.(build|zip)$/i.test(f.name) || f.type === "application/json");
    if (!arr.length) return alertBox("Escolha arquivos .build ou o .zip do guia.", "info", 3500);
    const b64 = (buf) => {
      const u = new Uint8Array(buf);
      let s = "";
      for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
      return btoa(s);
    };
    picked = await Promise.all(arr.map(async (f) => (/\.zip$/i.test(f.name) ? { name: f.name, zip: b64(await f.arrayBuffer()) } : { name: f.name, text: await f.text() })));
    showPicked();
  };
  $("#add-files").onchange = (e) => take(e.target.files);
  const drop = $("#add-drop");
  drop.addEventListener("dragover", (e) => {
    e.preventDefault();
    drop.classList.add("over");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    take(e.dataTransfer.files);
  });
  const go = async () => {
    const btn = $("#add-go");
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> lendo build…';
    try {
      const payload = picked.length ? { files: picked, title: $("#add-title").value } : { input: $("#add-input").value, title: $("#add-title").value };
      const s = await api("/api/builds", { method: "POST", body: payload });
      hideModal();
      await loadBuilds();
      alertBox(`Build adicionada: ${s.title}`, "info", 4000);
      if (!state.season?.buildId) await api("/api/season", { method: "PUT", body: { buildId: s.id } }).then((v) => (state.season = v)).catch(() => null);
      state.selClass = s.className;
      state.selAsc = s.ascendancy ? baseAsc(s.ascendancy) : null;
      await openBuild(s.id);
    } catch (e) {
      btn.disabled = false;
      btn.textContent = "Adicionar";
      alertBox(e.message);
    }
  };
  $("#add-go").onclick = go;
  if (auto && prefill) go();
}

async function openToGame() {
  const b = state.build;
  const stages = b.exportStages ?? [];
  const folder = await api("/api/planner-folder").then((r) => r.folder).catch(() => "");
  showModal(`<h2>Enviar pro jogo</h2>
    <p class="muted">O Codex grava o arquivo <b>.build</b> direto na pasta do Build Planner do Path of Exile 2. No jogo: abra a árvore de passivas (P) → botão do Build Planner no canto superior esquerdo → escolha a build.</p>
    ${folder ? `<div class="path-box">${esc(folder)}</div>` : ""}
    ${stages.length > 1 ? `<div class="section-title">Etapas (${stages.length})</div><div class="stage-picks">${stages.map((t, i) => `<label class="check-line"><input type="checkbox" data-stage="${i}" checked> ${esc(t)} <a class="dl" href="/api/builds/${esc(b.id)}/build-file?stage=${i}" download>baixar</a></label>`).join("")}</div>` : `<p><a class="btn small ghost" href="/api/builds/${esc(b.id)}/build-file?stage=0" download>Baixar o .build</a></p>`}
    <div class="row" style="justify-content:flex-end;margin-top:var(--s4)"><button class="btn gold big" id="tg-go">Enviar pro jogo</button></div>`);
  $("#tg-go").onclick = async () => {
    const sel = [...document.querySelectorAll("[data-stage]")].filter((x) => x.checked).map((x) => Number(x.dataset.stage));
    if (stages.length > 1 && !sel.length) return alertBox("Marque pelo menos uma etapa.", "info", 3000);
    try {
      let files = [];
      let dir = "";
      if (stages.length <= 1 || sel.length === stages.length) {
        const r = await api(`/api/builds/${b.id}/to-game`, { method: "POST", body: { stage: "all" } });
        files = r.files;
        dir = r.folder;
      } else {
        for (const i of sel) {
          const r = await api(`/api/builds/${b.id}/to-game`, { method: "POST", body: { stage: i } });
          files.push(...r.files);
          dir = r.folder;
        }
      }
      hideModal();
      alertBox(`${files.length} arquivo${files.length === 1 ? "" : "s"} enviado${files.length === 1 ? "" : "s"} pro Build Planner. Abra a árvore no jogo (P).`, "info", 7000);
    } catch (e) {
      alertBox(e.message);
    }
  };
}

const ago = (ms) => {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 90) return "agora";
  if (s < 3600) return `${Math.round(s / 60)} min atrás`;
  if (s < 86400) return `${Math.round(s / 3600)} h atrás`;
  return new Date(ms).toLocaleDateString("pt-BR");
};

async function afterMeChange() {
  startStale();
  state.doctor = { data: null, loading: false, error: null };
  await loadSeason();
  resetHunt();
  if (state.build) {
    state.compare = await api(`/api/builds/${state.build.id}/compare`).catch(() => null);
    state.budget.maxLevel = state.me?.level < 90 ? String(state.me.level) : "";
  }
  await render();
}

async function useMeFromPob(file, btn) {
  if (btn) btn.classList.add("busy");
  try {
    state.me = await api("/api/me", { method: "POST", body: { pobFile: file } });
    hideModal();
    alertBox(`Personagem: ${state.me.ascendancy || state.me.className} nível ${state.me.level}. Atualiza sozinho quando você salvar no Path of Building.`, "info", 6000);
    await afterMeChange();
  } catch (e) {
    alertBox(e.message);
  }
  if (btn) btn.classList.remove("busy");
}

async function openMe() {
  const me = state.me;
  const src = me?.source;
  showModal(`<h2>Meu personagem</h2>
    ${me ? `<p>Atual: <b>${esc(src?.character ? `${src.character} · ` : "")}${esc(me.ascendancy || me.className)}</b> nível ${me.level} · ${esc(me.mainSkill)} <span class="muted">${src?.file ? `· do Path of Building (${esc(src.file)}), atualiza sozinho` : src?.ninja ? `· do poe.ninja, lido ${ago(Date.parse(src.fetchedAt))}` : src?.account ? `· da conta ${esc(src.account)}, lido ${ago(Date.parse(src.fetchedAt))}` : `· atualizado ${new Date(me.updatedAt).toLocaleString("pt-BR")}`}</span>${me ? ' <button class="btn small gold" id="me-refresh">↻ Atualizar</button>' : ""}</p>` : ""}
    <div class="section-title">Salvos no Path of Building</div>
    <div id="pob-list" class="pob-list"><div class="muted"><span class="spinner"></span> procurando…</div></div>
    <p class="muted small">No Path of Building 2: <b>Importar/Exportar</b> → importe o personagem da sua conta → salve a build (Ctrl+S). Escolha aqui uma vez: quando você reimportar e salvar no PoB, o Codex pega a versão nova sozinho.</p>
    <div class="or-sep"><span>ou pelo poe.ninja</span></div>
    ${desk?.ninja ? `<p class="muted small">Abre a página do seu personagem aqui dentro e traz tudo de lá: itens, árvore e gemas. Na primeira vez você acha o personagem; depois o Codex já abre nele.</p><p><button class="btn gold" id="me-ninja">${src?.ninja ? "Atualizar pelo poe.ninja" : "Achar meu personagem no poe.ninja"}</button></p><div class="or-sep"><span>ou cole o código</span></div>` : `<p class="muted small">Cole abaixo o <b>link da página do seu personagem no poe.ninja</b> (poe.ninja/poe2/builds/…/character/…): assim o Codex consegue atualizar sozinho depois. Também aceita o código do Path of Building. Ou use o favorito <a href="${bookmarklet("me")}" data-bookmarklet><b>É o meu personagem</b></a> (arraste pra barra de favoritos): na página do personagem, um clique e pronto.</p>`}
    <textarea id="me-input" rows="3" placeholder="Código ou link do PoB do seu personagem"></textarea>
    <div class="row" style="margin-top:10px"><button class="btn gold" id="me-go">Importar código</button>${me ? '<button class="btn danger" id="me-del">Remover</button>' : ""}</div>
    <details class="acc-more"><summary>Direto da conta (pathofexile.com)</summary><p class="muted small">Hoje o site só entrega personagens do PoE1 por este caminho. Fica pronto pra quando a GGG liberar os do PoE2.</p><div id="acc-box" class="acc-box"><div class="muted"><span class="spinner"></span> verificando a sessão…</div></div></details>`);
  api("/api/local/pob").then((r) => {
    const el = $("#pob-list");
    if (!el) return;
    if (!r.builds.length) {
      el.innerHTML = `<div class="empty slim">Nenhuma build salva em <code>${esc(r.folder)}</code>${r.exists ? "" : " (pasta não existe)"}.</div>`;
      return;
    }
    el.innerHTML = r.builds.slice(0, 30).map((x) => `<div class="pob-row ${src?.file === x.file ? "on" : ""}" data-pob-file="${esc(x.file)}">${portrait(x.ascendancy || x.className || "Witch", 34, "ringed")}<span class="grow"><b>${esc(x.name)}</b><small>${esc(x.ascendancy || x.className)} · nível ${x.level}${x.skill ? ` · ${esc(x.skill)}` : ""}</small></span><span class="muted small">${ago(x.mtime)}</span></div>`).join("") + `<div class="muted small mono">${esc(r.folder)}</div>`;
  }).catch((e) => {
    const el = $("#pob-list");
    if (el) el.innerHTML = `<div class="empty slim">${esc(e.message)}</div>`;
  });
  const accBox = $("#acc-box");
  const accList = async (account) => {
    const el = $("#acc-chars");
    if (!el) return;
    el.innerHTML = '<div class="muted"><span class="spinner"></span> buscando personagens…</div>';
    try {
      const r = await api("/api/me/account/characters", { method: "POST", body: { account } });
      if (!r.characters.length) {
        el.innerHTML = '<div class="empty slim">Nenhum personagem de PoE2 nessa conta.</div>';
        return;
      }
      el.innerHTML = r.characters.map((c) => `<div class="pob-row ${src?.character === c.name ? "on" : ""}" data-acc-char="${esc(c.name)}">${portrait(c.ascendancy || c.className || "Witch", 34, "ringed")}<span class="grow"><b>${esc(c.name)}</b><small>${esc(c.class)} · nível ${c.level}${c.league ? ` · ${esc(c.league)}` : ""}</small></span><span class="muted small">importar</span></div>`).join("");
    } catch (e) {
      el.innerHTML = `<div class="empty slim">${esc(e.message)}</div>`;
    }
  };
  api("/api/me/account").then((a) => {
    if (!accBox) return;
    if (!a.hasSession) {
      accBox.innerHTML = `<p class="muted small">Puxa o personagem direto da sua conta, sem Path of Building. Precisa do <b>POESESSID</b> (o mesmo do “Ir pro hideout”).</p><button class="btn gold" id="acc-settings">Configurar em Ajustes</button>`;
      $("#acc-settings").onclick = () => openSettings("data");
      return;
    }
    accBox.innerHTML = `<div class="row nowrap"><input id="acc-name" class="grow" placeholder="Nome da conta, ex.: Fulano#1234" value="${esc(a.account)}"><button class="btn gold" id="acc-load">Ver personagens</button></div><div class="muted small">O nome com o #1234 aparece no seu perfil em pathofexile.com.</div><div id="acc-chars" class="pob-list"></div>`;
    $("#acc-load").onclick = () => accList($("#acc-name").value.trim());
    $("#acc-name").onkeydown = (e) => e.key === "Enter" && accList(e.target.value.trim());
    $("#acc-chars").onclick = async (e) => {
      const row = e.target.closest("[data-acc-char]");
      if (!row || row.classList.contains("busy")) return;
      row.classList.add("busy");
      row.querySelector(".muted.small").innerHTML = '<span class="spinner"></span>';
      try {
        state.me = await api("/api/me/account/import", { method: "POST", body: { account: $("#acc-name").value.trim(), character: row.dataset.accChar } });
        hideModal();
        alertBox(`Personagem importado: ${row.dataset.accChar}, nível ${state.me.level}`, "info", 4000);
        await afterMeChange();
      } catch (err) {
        row.classList.remove("busy");
        row.querySelector(".muted.small").textContent = "importar";
        alertBox(err.message);
      }
    };
    if (a.account) accList(a.account);
  }).catch((e) => accBox && (accBox.innerHTML = `<div class="empty slim">${esc(e.message)}</div>`));
  if ($("#me-ninja")) $("#me-ninja").onclick = () => meByNinja(src?.ninja ? src.link : "");
  if ($("#me-refresh")) $("#me-refresh").onclick = (e) => refreshMe(e.currentTarget, true);
  $("#me-go").onclick = async () => {
    const typed = $("#me-input").value.trim();
    if (desk?.ninja && /^https?:\/\/poe\.ninja\/\S+\/character\//i.test(typed)) return meByNinja(typed.replace(/^http:/i, "https:"));
    try {
      state.me = await api("/api/me", { method: "POST", body: { input: $("#me-input").value } });
      hideModal();
      if (state.me.source?.linkOnly) {
        window.open(state.me.source.link, "_blank", "noopener");
        alertBox("Link do poe.ninja guardado. O poe.ninja não deixa o Codex ler sozinho, então abri a página do seu personagem: clique lá no favorito “É o meu personagem” pra trazer a versão nova. Das próximas vezes, o botão Atualizar já abre essa página.", "info", 12000);
      } else alertBox(`Personagem importado: nível ${state.me.level}`, "info", 4000);
      await afterMeChange();
    } catch (e) {
      alertBox(e.message);
    }
  };
  if ($("#me-del")) $("#me-del").onclick = async () => {
    await api("/api/me", { method: "DELETE" });
    state.me = null;
    state.compare = null;
    hideModal();
    await afterMeChange();
  };
}

const localGroups = new Map();

function localFilesHtml(r, { onlyNew = false } = {}) {
  const groups = (r?.groups ?? []).filter((g) => !onlyNew || g.imported < g.count);
  for (const g of groups) localGroups.set(g.key, g);
  if (!groups.length) return onlyNew ? "" : `<div class="empty slim">Nenhum arquivo .build em Downloads nem na pasta do Build Planner do jogo.</div>`;
  return groups.slice(0, 12).map((g) => {
    const asc = state.meta.classes.flatMap((c) => c.ascendancies).find((a) => a.iid === g.ascendancy || a.name === g.ascendancy);
    const done = g.imported >= g.count;
    return `<div class="pob-row local-row">${portrait(asc?.name ?? "Witch", 34, "ringed")}<span class="grow"><b>${esc(g.title)}</b><small>${esc(asc?.name ?? g.ascendancy ?? "")} · ${g.count} arquivo${g.count === 1 ? "" : "s"} · ${esc(g.zip ? `${g.rootLabel} (${g.zip})` : g.rootLabel)} · ${ago(g.mtime)}${g.author ? ` · ${esc(g.author)}` : ""}</small></span>${done ? '<span class="ok-chip">✓ no catálogo</span>' : `<button class="btn small gold" data-local-add="${esc(g.key)}">Adicionar</button>`}</div>`;
  }).join("");
}

async function addLocalGroup(key, btn) {
  const g = localGroups.get(key);
  if (!g) return;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';
  try {
    const s = await api("/api/builds", { method: "POST", body: { localFiles: g.files.map((f) => f.path) } });
    hideModal();
    await loadBuilds();
    alertBox(`Build adicionada: ${s.title}`, "info", 4000);
    if (!state.season?.buildId) await api("/api/season", { method: "PUT", body: { buildId: s.id } }).then((v) => (state.season = v)).catch(() => null);
    await openBuild(s.id);
  } catch (e) {
    btn.disabled = false;
    btn.textContent = "Adicionar";
    alertBox(e.message);
  }
}
const bookmarklet = (kind = "add") => {
  const code = `(async()=>{const re=/https?:\\/\\/(?:poe2?\\.ninja\\/(?:poe2\\/)?pob\\/[\\w-]+|pobb\\.in\\/[\\w-]+|maxroll\\.gg\\/poe2\\/pob\\/[\\w-]+|pob\\.codes\\/b\\/[\\w-]+|poe2db\\.tw\\/pob\\/[\\w-]+)/;const isCode=v=>/^[A-Za-z0-9_\\-+/]{200,}={0,2}$/.test(v);let s=null,from='';${kind === "me" ? "const p=location.pathname.split('/');const isB=p[2]==='builds'&&p[4]==='character'&&p[6],isP=p[2]==='profile'&&p[5]==='character'&&p[6];if(/poe\\.ninja$/.test(location.hostname)&&(isB||isP)){const lg=isB?p[3]:p[4],acc=isB?p[5]:p[3];try{const ix=await fetch('/poe2/api/data/build-index-state').then(r=>r.json());const L=(ix.leagueBuilds||[]).find(x=>x.leagueUrl===lg);const ov=(L?L.leagueName:lg).toLowerCase().split(' ').join('-');const d=await fetch('/api/protected/characters/poe2/builds/0/character?account='+acc+'&name='+p[6]+'&overview='+encodeURIComponent(ov)+'&timeMachine=').then(r=>r.json());if(d.pathOfBuildingExport){s=d.pathOfBuildingExport;from=location.origin+p.slice(0,7).join('/')}}catch(e){}}" : ""};if(!s)for(const e of document.querySelectorAll('a[href],input,textarea')){const v=(e.href||e.value||'').trim();const m=v.match(re);if(m){s=m[0];break}if(isCode(v)){s=v;break}}if(!s){const m=document.body.innerText.match(re);if(m)s=m[0]}if(!s){try{const c=(await navigator.clipboard.readText()).trim();if(re.test(c)||isCode(c))s=c}catch(e){}}if(!s){alert('Codex: não achei link/código do PoB nesta página. Clique em Path of Building, copie e clique de novo.');return}window.open('http://localhost:${location.port || 80}/#${kind}='+encodeURIComponent(s)+(from?'&from='+encodeURIComponent(from):''),'poe2codex')})()`;
  return "javascript:" + encodeURIComponent(code);
};

const SETTINGS_TABS = [["bg", "Fundo"], ["fx", "Efeitos"], ["send", "Mandar pro Codex"], ["engine", "Motor de cálculo"], ["data", "Trade e dados"], ...(desk?.overlay ? [["overlay", "Overlay"]] : []), ...(desk ? [["app", "Aplicativo"]] : [])];

function settingsPane(tab) {
  if (tab === "bg") return `<h3>Fundo</h3><p class="muted small">Muda na hora; o fundo fica visível atrás desta janela.</p><div id="wp-box">${wallpaperGrid()}</div>`;
  if (tab === "fx") return `<h3>Efeitos</h3><label class="check-line"><input type="checkbox" id="fx-embers" ${localStorage.getItem("embers") !== "off" ? "checked" : ""}> Brasas animadas</label><p class="muted small">Desligar alivia computador mais fraco. Recarrega a página.</p>`;
  if (tab === "app") return `<h3>Aplicativo</h3><div id="app-pane"><span class="spinner"></span></div>`;
  if (tab === "overlay") return '<div id="ov-pane"></div>';
  if (tab === "send" && desk) return `<h3>Mandar pro Codex</h3><p>Com dois favoritos no seu navegador, uma build do Maxroll, pobb.in ou poe.ninja vem pra cá com um clique.</p><p><a class="btn gold" href="http://127.0.0.1:${location.port}/#fav" target="_blank" rel="noopener">Abrir no navegador pra pegar os favoritos</a></p><p class="muted small">O Codex precisa estar aberto na hora de clicar no favorito.</p>`;
  if (tab === "send") return `<h3>Mandar pro Codex</h3><p>Arraste estes botões para a barra de favoritos do navegador:</p><p class="row"><a class="btn gold" href="${bookmarklet()}" data-bookmarklet>Mandar pro Codex</a><a class="btn" href="${bookmarklet("me")}" data-bookmarklet>É o meu personagem</a></p><p class="muted small"><b>É o meu personagem</b>: na página do seu personagem no poe.ninja (ou qualquer página com o PoB dele), clique e ele vira o seu personagem no Codex. Pra atualizar depois, é só abrir a página de novo e clicar.</p><p class="muted small">Na página de um guia ou personagem (Maxroll, pobb.in, poe.ninja…), clique no favorito: ele pega o link ou código do PoB que está na página (ou na área de transferência) e abre aqui já adicionando. Só lê o que já está aberto no seu navegador.</p>`;
  if (tab === "engine") return `<h3>Motor de cálculo</h3><p class="muted small">É o Path of Building 2 rodando escondido: calcula DPS, defesas e quanto cada troca rende no diagnóstico e no caçador.</p><div id="engine-st"><span class="spinner"></span></div><div class="row" style="margin-top:var(--s3)"><button class="btn gold" id="engine-go" data-action="engine-install">Procurar e atualizar</button></div><p class="muted small">São uns 1.300 arquivos do GitHub do Path of Building. Dá pra continuar usando o Codex enquanto baixa.</p>`;
  return `<h3>Trade e dados</h3>
    <div class="sess-box"><div class="row"><b>Sessão do site</b>${state.meta.hasSession ? '<span class="ok-chip">✓ configurada</span>' : '<span class="muted">não configurada</span>'}</div>
    <p class="muted small">Com o POESESSID da sua conta o Codex consegue o botão <b>Ir pro hideout</b> das ofertas (igual ao do site) e o trade recusa menos buscas. ${desk ? "Fica só neste PC, cifrado pelo Windows." : "Fica só neste PC, em <code>data/config.json</code>."}</p>
    <p class="muted small">Como pegar: entre em pathofexile.com logado → F12 → Aplicativo (Application) → Cookies → pathofexile.com → copie o valor de <b>POESESSID</b>. Não mande pra ninguém: ele dá acesso à sua conta no site.</p>
    <div class="row nowrap"><input id="sess-in" type="password" autocomplete="off" spellcheck="false" placeholder="${state.meta.hasSession ? "•••••••• (colar outro pra trocar)" : "cole o POESESSID aqui"}" class="grow"><button class="btn gold" id="sess-save">Salvar</button>${state.meta.hasSession ? '<button class="btn ghost" id="sess-clear">Remover</button>' : ""}</div></div><p>Dados do jogo: árvore ${esc(state.meta.treeVersion.replace("_", "."))}</p><p class="muted small">${desk ? "Os dados do jogo vêm com o aplicativo: depois de um patch grande, instale a versão nova." : "Quando sair patch, rode <code>npm run update-data</code>."}</p>`;
}

async function paintAppPane() {
  const i = await desk.info();
  const el = $("#app-pane");
  if (!el) return;
  el.innerHTML = `<label class="check-line"><input type="checkbox" data-app-pref="clipboard" ${i.prefs.clipboard ? "checked" : ""}> Ler o item quando eu apertar Ctrl+C no jogo</label><p class="muted small">Vale pro overlay, pro Craft em andamento e pro Conferir mapa. Só lê texto que o jogo copia de um item; o resto da área de transferência é ignorado.</p>
    <label class="check-line"><input type="checkbox" data-app-pref="onTop" ${i.prefs.onTop ? "checked" : ""}> Manter a janela por cima do jogo</label><p class="muted small">O jogo precisa estar em janela ou janela sem borda.</p>
    <div class="section-title">Ao clicar em fechar</div><div class="seg" role="group" aria-label="Ao clicar em fechar"><button type="button" class="${i.prefs.tray ? "on" : ""}" aria-pressed="${!!i.prefs.tray}" data-app-close="1">Ficar na bandeja</button><button type="button" class="${i.prefs.tray ? "" : "on"}" aria-pressed="${!i.prefs.tray}" data-app-close="0">Encerrar o Codex</button></div><p class="muted small">Na bandeja, ao lado do relógio, os atalhos e a barrinha do jogo continuam funcionando. Pra sair de vez, clique com o botão direito no ícone e escolha <b>Sair do Codex</b>.</p>
    <div class="section-title">Seus dados</div><p class="muted small">Builds, personagem, farm e ajustes ficam em <code>${esc(i.home)}</code>. Atualizar ou desinstalar o aplicativo não apaga essa pasta.</p>
    <div class="row"><button class="btn small" data-app-do="import">Trazer de um Codex antigo</button><button class="btn small ghost" data-app-do="home">Abrir a pasta</button></div>
    <p class="muted small" style="margin-top:var(--s4)">Versão ${esc(i.version)} · F5 recarrega · F11 tela cheia · Ctrl e +/− mudam o tamanho</p><div id="app-update">${appUpdateHtml()}</div>`;
}

function openSettings(tab = state.settingsTab ?? "bg") {
  state.settingsTab = tab;
  showModal(`<div class="settings"><nav class="settings-nav"><h2>Ajustes</h2>${SETTINGS_TABS.map(([k, l]) => `<button class="settings-tab ${k === tab ? "on" : ""}" data-settings-tab="${k}">${l}</button>`).join("")}</nav><section class="settings-pane">${settingsPane(tab)}</section></div>`, "settings-modal");
  const body = $("#modal-body");
  body.onclick = async (e) => {
    const tb = e.target.closest("[data-settings-tab]");
    if (tb) return openSettings(tb.dataset.settingsTab);
    const shut = e.target.closest("[data-app-close]");
    if (shut) { await desk.pref("tray", shut.dataset.appClose === "1"); return paintAppPane(); }
    const doit = e.target.closest("[data-app-do]")?.dataset.appDo;
    if (doit === "home") return desk.openHome();
    if (doit === "import") {
      const r = await desk.importData().catch((err) => alertBox(String(err.message).replace(/^.*Error: /, "")));
      if (r) alertBox(`Trouxe ${r.builds} builds do Codex e ${r.forja} da Forja.`, "info", 5000);
      return;
    }
    if (e.target.id === "sess-save" || e.target.id === "sess-clear") {
      const v = e.target.id === "sess-clear" ? "" : ($("#sess-in")?.value ?? "").trim();
      if (e.target.id === "sess-save" && !v) return alertBox("Cole o POESESSID no campo.", "info", 3000);
      const r = await api("/api/config/session", { method: "PUT", body: { poesessid: v } }).catch((err) => alertBox(err.message));
      if (!r) return;
      state.meta.hasSession = r.hasSession;
      if (!r.hasSession) alertBox("Sessão removida.", "info", 3500);
      else if (r.loggedIn === false) alertBox("Salvei, mas o pathofexile.com diz que essa sessão NÃO está logada. Entre na sua conta em www.pathofexile.com (não no pathofexile2.com), recarregue a página e copie o POESESSID de novo, dos cookies de www.pathofexile.com.", "error", 14000);
      else alertBox(r.loggedIn ? "Sessão salva e logada: preços com sua conta e Ir pro hideout liberados." : "Sessão salva (não consegui confirmar o login agora).", "info", 5000);
      return openSettings("data");
    }
    const del = e.target.closest("[data-wp-del]");
    if (del) {
      e.stopPropagation();
      const r = await api(`/api/wallpapers?name=${encodeURIComponent(del.dataset.wpDel)}`, { method: "DELETE" }).catch((err) => alertBox(err.message));
      if (r) state.meta.wallpapers = r.wallpapers;
      applyWallpaper(true);
      return ($("#wp-box").innerHTML = wallpaperGrid());
    }
    const t = e.target.closest("[data-wp]");
    if (!t) return;
    localStorage.setItem("wallpaper", t.dataset.wp);
    wpAuto = null;
    applyWallpaper(true);
    $("#wp-box").innerHTML = wallpaperGrid();
  };
  if (tab === "app") paintAppPane();
  if (tab === "overlay") overlayPane($("#ov-pane"));
  body.onchange = async (e) => {
    if (e.target.dataset.appPref) return void desk.pref(e.target.dataset.appPref, e.target.checked);
    if (e.target.id === "fx-embers") {
      localStorage.setItem("embers", e.target.checked ? "on" : "off");
      return location.reload();
    }
    if (e.target.id !== "wp-file" || !e.target.files[0]) return;
    const file = e.target.files[0];
    try {
      const res = await fetch(`/api/wallpapers?name=${encodeURIComponent(file.name)}`, { method: "PUT", body: file });
      const r = await res.json();
      if (!res.ok) throw new Error(r.error ?? "falhou");
      state.meta.wallpapers = r.wallpapers;
      localStorage.setItem("wallpaper", r.url);
      applyWallpaper(true);
      $("#wp-box").innerHTML = wallpaperGrid();
    } catch (err) {
      alertBox(`Não deu pra usar a imagem: ${err.message}`);
    }
  };
  if (tab === "engine") api("/api/engine").then((e) => {
    state.engine = e;
    paintEnginePane();
    checkVersions().then((v) => { state.versions = v; paintEnginePane(); });
  }).catch(() => {});
}
let wpKey = null;
let wpAuto = null;

function wallpaperChoice() {
  const pref = localStorage.getItem("wallpaper") ?? "build";
  const wps = state.meta?.wallpapers ?? [];
  const arts = Object.keys(state.meta?.art?.asc ?? {});
  if (pref === "none") return null;
  if (pref === "build") {
    const b = state.season?.build;
    const n = b?.ascendancy || b?.className || state.me?.ascendancy || state.me?.className;
    if (n && artOf(n)) return `art:${n}`;
    wpAuto ??= arts[Math.floor(Math.random() * arts.length)] ? `art:${arts[Math.floor(Math.random() * arts.length)]}` : null;
    return wpAuto;
  }
  if (pref === "auto") {
    const pool = [...wps, ...arts.map((a) => `art:${a}`)];
    wpAuto ??= pool[Math.floor(Math.random() * pool.length)] ?? null;
    return wpAuto;
  }
  if (pref.startsWith("art:")) return artOf(pref.slice(4)) ? pref : null;
  return wps.includes(pref) ? pref : null;
}

const artTileStyle = (name) => {
  const a = artOf(name);
  const sp = a && state.meta.art.sprites[a.file];
  if (!sp) return "";
  const px = sp.w === a.s ? 0 : (a.x / (sp.w - a.s)) * 100;
  const py = sp.h === a.s ? 0 : (a.y / (sp.h - a.s)) * 100;
  return `background-image:url('${sp.url}');background-size:${(sp.w / a.s) * 100}% ${(sp.h / a.s) * 100}%;background-position:${px}% ${py}%`;
};

function applyWallpaper(force = false) {
  const choice = wallpaperChoice();
  if (!force && choice === wpKey) return;
  wpKey = choice;
  const el = $("#wallpaper");
  el.innerHTML = "";
  el.classList.remove("has-image", "has-art");
  el.style.backgroundImage = "";
  if (!choice) return;
  if (choice.startsWith("art:")) {
    el.innerHTML = `<div class="wp-art" style="${artTileStyle(choice.slice(4))}"></div>`;
    el.classList.add("has-art");
    return;
  }
  el.classList.add("has-image");
  if (/\.(mp4|webm)$/i.test(choice)) el.innerHTML = `<video src="${choice}" autoplay muted loop playsinline></video>`;
  else el.style.backgroundImage = `url("${choice}")`;
}

function wallpaperGrid() {
  const pref = localStorage.getItem("wallpaper") ?? "build";
  const b = state.season?.build;
  const followed = b?.ascendancy || b?.className || state.me?.ascendancy || state.me?.className;
  const art = (n) => `<span class="wp-thumb" style="${artTileStyle(n)}"></span>`;
  const tile = (v, label, thumb, extra = "", hint = "") => `<div class="wp-tile ${pref === v ? "on" : ""}" data-wp="${esc(v)}"${hint ? ` title="${esc(hint)}"` : ""}>${thumb}<span class="wp-label">${esc(label)}</span>${extra}</div>`;
  const mine = (state.meta.wallpapers ?? []).map((w) => {
    const name = decodeURIComponent(w.split("/").pop());
    const th = /\.(mp4|webm)$/i.test(w) ? '<span class="wp-thumb plain">▶</span>' : `<span class="wp-thumb" style="background-image:url('${w}');background-size:cover;background-position:center"></span>`;
    return tile(w, name, th, `<button class="wp-del" data-wp-del="${esc(name)}" title="Remover">×</button>`, name);
  }).join("");
  return `<div class="wp-row">
      ${tile("build", followed ? `Da build (${followed})` : "Da build seguida", followed && artOf(followed) ? art(followed) : '<span class="wp-thumb plain">★</span>')}
      ${tile("auto", "Aleatório", '<span class="wp-thumb plain">✦</span>')}
      ${tile("none", "Só o tema", '<span class="wp-thumb plain theme"></span>')}
      ${mine}
      <label class="wp-tile wp-add" title="Usar uma imagem ou vídeo do seu computador"><input type="file" id="wp-file" accept="image/*,video/mp4,video/webm" hidden><span class="wp-thumb plain">+</span><span class="wp-label">Imagem do PC</span></label>
    </div>
    <div class="mini-title">Artes do jogo</div>
    <div class="wp-arts">${state.meta.classes.map((cl) => cl.ascendancies.filter((a) => artOf(a.name)).map((a) => tile(`art:${a.name}`, a.name, art(a.name))).join("")).join("")}</div>`;
}
async function loadRates() {
  state.rates = null;
  const el = $("#rate");
  el.className = "rate-chip loading";
  el.innerHTML = '<span class="ico">◈</span><span>…</span>';
  try {
    state.rates = await api(`/api/currency?league=${encodeURIComponent(state.league)}`);
    if (!state.rates?.divine) throw new Error();
    el.className = "rate-chip";
    el.innerHTML = `<span class="rate-pair">${divAmt(1)}<span class="eq">=</span>${exAmt(Math.round(state.rates.divine))}</span>`;
    el.title = `1 Divine Orb vale ${Math.round(state.rates.divine)} Exalted Orbs (poe.ninja)`;
  } catch {
    el.className = "rate-chip off";
    el.innerHTML = '<span class="ico">◈</span><span title="Cotação indisponível">offline</span>';
  }
}

document.addEventListener("click", async (e) => {
  if (e.target.closest("[data-bookmarklet]")) {
    e.preventDefault();
    return alertBox("Arraste o botão para a barra de favoritos do navegador.", "info", 4000);
  }
  const t = e.target.closest("[data-class],[data-asc],[data-build],[data-follow],[data-nav],[data-doll],[data-doll-view],[data-node],[data-hunt-slot],[data-rk-slot],[data-classtab],[data-buildtab],[data-action],[data-item],[data-trade-opts],[data-budget-item],[data-budget-slot],[data-trade-item],[data-copy],[data-close],[data-doc-act],[data-local-add],[data-pob-file],[data-progtab]");
  if (!t) return;
  if (t.dataset.close !== undefined || t.id === "modal") return hideModal();
  if (t.tagName === "SUMMARY" || e.target.closest("a[href]")) return;
  if (t.dataset.progtab) {
    state.progTab = t.dataset.progtab;
    render();
    return;
  }
  if (t.dataset.nav) {
    state.view = t.dataset.nav;
    if (state.view === "season") await loadSeason();
    await render();
    return window.scrollTo({ top: 0 });
  }
  if (t.dataset.follow) return follow(t.dataset.follow);
  if (t.dataset.docAct) return docAction(JSON.parse(t.dataset.docAct));
  if (t.dataset.localAdd) return addLocalGroup(t.dataset.localAdd, t);
  if (t.dataset.pobFile) return useMeFromPob(t.dataset.pobFile, t);
  if (t.dataset.rkSlot) {
    rkReadForm();
    const sl = state.tools.resist.slots[t.dataset.rkSlot];
    sl.on = !sl.on;
    return render();
  }
  if (t.dataset.dollView) {
    state.seasonDoll = t.dataset.dollView;
    return render();
  }
  if (t.dataset.doll) {
    if (t.dataset.dollkey === "build") state.itemSel = t.dataset.doll;
    else if (t.dataset.dollkey === "season") state.seasonSel = (state.seasonDoll === "mine" && state.season?.plan?.compare.slots.find((s) => s.mineSlot === t.dataset.doll)?.slot) || t.dataset.doll;
    else return;
    const y = window.scrollY;
    await render();
    return window.scrollTo({ top: y });
  }
  if (t.dataset.node) {
    treeCtrl?.focus(t.dataset.node);
    return $("#tree-host")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  if (t.dataset.huntSlot) return huntHere(t.dataset.huntSlot);
  if (t.dataset.copy !== undefined) {
    await navigator.clipboard.writeText(t.dataset.copy);
    return alertBox("Whisper copiado.", "info", 2500);
  }
  if (t.dataset.tradeOpts) {
    e.stopPropagation();
    return openTradeOptions(state.build.items[t.dataset.tradeOpts]);
  }
  if (t.dataset.budgetItem) {
    e.stopPropagation();
    state.budget.slot = t.dataset.slot;
    state.budget.result = null;
    state.budget.planFor = null;
    state.buildTab = "budget";
    return render();
  }
  if (t.dataset.budgetSlot) {
    state.budget.slot = t.dataset.budgetSlot;
    state.budget.maxLevel = t.dataset.maxlevel ?? "";
    state.budget.result = null;
    state.budget.planFor = null;
    state.buildTab = "budget";
    return render();
  }
  if (t.dataset.tradeItem) return tradeSimilar(JSON.parse(t.dataset.tradeItem), { maxLevel: Number(t.dataset.maxlevel) || undefined });
  if (t.dataset.item) return tradeSimilar(state.build.items[t.dataset.item]);
  if (t.dataset.build) {
    hideModal();
    return openBuild(t.dataset.build, t.dataset.tab);
  }
  if (t.dataset.buildtab) {
    state.buildTab = t.dataset.buildtab;
    return render();
  }
  if (t.dataset.classtab) {
    state.classTab = t.dataset.classtab;
    return render();
  }
  if (t.dataset.asc) {
    state.selClass = t.dataset.cls || ascClass(t.dataset.asc);
    state.selAsc = baseAsc(t.dataset.asc);
    state.view = "browse";
    await render();
    return window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (t.dataset.class) {
    state.selClass = state.selClass === t.dataset.class && state.view === "browse" && !state.selAsc ? null : t.dataset.class;
    state.selAsc = null;
    state.view = "browse";
    return render();
  }
  const a = t.dataset.action;
  if (a === "add") return openAdd();
  if (a === "me") return openMe();
  if (a === "hunt") return runHunt();
  if (a === "hunt-focus") {
    $(".hunt")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return $("#hunt-amt")?.focus({ preventScroll: true });
  }
  if (a === "engine-install") return installEngine();
  if (a === "doctor-all") {
    state.doctor.all = !state.doctor.all;
    return renderDoctor();
  }
  if (a === "doctor-reload") {
    state.doctor.error = null;
    state.doctor.data = null;
    return loadDoctor();
  }
  if (a === "to-game") return openToGame();
  if (a === "rk-search") return rkSearch();
  if (a === "rk-fill") {
    rkReadForm();
    rkFillFromMe();
    return render();
  }
  if (a === "pick-build") return openPickBuild();
  if (a === "unfollow") return follow(null);
  if (a === "back") {
    state.view = "browse";
    state.selAsc = state.build?.ascendancy ? baseAsc(state.build.ascendancy) : null;
    return render();
  }
  if (a === "back-class") {
    state.selAsc = null;
    return render();
  }
  if (a === "budget-search") return runBudget();
  if (a === "delete") {
    if (!(await askConfirm(`"${state.build.title}" sai do seu catálogo. As anotações dela também.`, { title: "Remover build", okText: "Remover", danger: true }))) return;
    await api(`/api/builds/${state.build.id}`, { method: "DELETE" });
    await loadBuilds();
    await loadSeason();
    state.view = "browse";
    return render();
  }
  if (a === "rename") {
    const title = (await askText("Renomear build", state.build.title))?.trim();
    if (!title) return;
    await api(`/api/builds/${state.build.id}`, { method: "PATCH", body: { title } });
    state.build.title = title;
    await loadBuilds();
    return render();
  }
  if (a === "save-guide") {
    const guideUrl = $("#guide-url").value;
    await api(`/api/builds/${state.build.id}`, { method: "PATCH", body: { guideUrl } });
    state.build.guideUrl = guideUrl;
    alertBox("Link do guia salvo.", "info", 2500);
    return render();
  }
  if (a === "save-notes") {
    const myNotes = $("#my-notes").value;
    await api(`/api/builds/${state.build.id}`, { method: "PATCH", body: { myNotes } });
    state.build.myNotes = myNotes;
    return alertBox("Anotações salvas.", "info", 2500);
  }
});

document.addEventListener("input", (e) => {
  if (e.target.dataset?.rkCur !== undefined || e.target.id === "rk-cap") {
    rkReadForm();
    const el = $("#rk-def");
    if (el) el.innerHTML = rkDeficitHtml();
  }
});

document.addEventListener("change", async (e) => {
  if (e.target.dataset?.rkType) {
    state.tools.resist.slots[e.target.dataset.rkType].type = e.target.value;
    return;
  }
  if (e.target.id === "rk-chaos") {
    rkReadForm();
    return render();
  }
  // muda só a montagem dos kits: não precisa buscar de novo no trade
  if (e.target.id === "rk-all") {
    rkReadForm();
    return rkRefresh();
  }
  if (e.target.id === "spec") {
    state.specIdx = Number(e.target.value);
    return render();
  }
  if (e.target.id === "tree-opt") {
    state.treeKey = e.target.value;
    if (e.target.value.startsWith("s:")) state.specIdx = Number(e.target.value.slice(2));
    return render();
  }
  if (e.target.id === "skillset") {
    state.skillSetIdx = Number(e.target.value);
    return render();
  }
  if (e.target.id === "itemset") {
    state.itemSetIdx = Number(e.target.value);
    return render();
  }
  if (e.target.id === "doc-stage") {
    const v = e.target.value;
    state.season = await api("/api/season", { method: "PUT", body: { stage: v === "auto" ? null : Number(v) } }).catch(() => state.season);
    return loadDoctor();
  }
  if (e.target.id === "hunt-count" || e.target.id === "hunt-status") {
    state.hunt.count = Number($("#hunt-count").value) || state.hunt.count;
    state.hunt.status = $("#hunt-status").value;
    return;
  }
  if (e.target.id === "b-slot") {
    state.budget.slot = e.target.value;
    state.budget.result = null;
    state.budget.planFor = null;
    return render();
  }
  if (e.target.dataset?.money) {
    const pre = e.target.dataset.money;
    const inp = $(`#${pre}-amt`);
    const prev = e.target.dataset.prev || (pre === "b" ? state.budget.currency : state.hunt.currency) || "exalted";
    const ex = toExAmt(inp?.value, prev);
    const next = e.target.value;
    if (ex !== null && exPer(next) && inp) inp.value = roundMoney(fromEx(ex, next), next);
    if (inp) inp.step = next === "divine" ? "0.5" : "5";
    e.target.dataset.prev = next;
    if (pre === "b") {
      state.budget.currency = next;
      state.budget.value = inp?.value;
    } else if (pre === "hunt") {
      state.hunt.currency = next;
      state.hunt.amount = Number(inp?.value) || 0;
    }
    const el = $(`#${pre}-conv`);
    if (el) el.innerHTML = moneyConvHtml(inp?.value, next);
    return;
  }
});

// Esc fecha a janela aberta (seletor e confirmação por cima tratam o Esc deles antes)
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !e.defaultPrevented && !$("#modal").classList.contains("hidden")) $("#modal .modal-close").click();
});
// erro de rede num clique qualquer vira aviso, nunca botão mudo
addEventListener("unhandledrejection", (e) => alertBox(e.reason?.message ?? "Algo falhou. Tente de novo."));
$("#modal").addEventListener("click", (e) => {
  if (e.target.id === "modal") hideModal();
});
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-bud]");
  if (!t || t.disabled) return;
  e.preventDefault();
  budgetAction(t);
});
$("#btn-add").onclick = () => openAdd();
$("#btn-me").onclick = () => openMe();
$("#btn-settings").onclick = () => openSettings();
$("#league").onchange = async (e) => {
  state.league = e.target.value;
  resetHunt();
  if (desk?.overlay) syncOverlay();
  const hadPrices = Boolean(state.economy);
  state.economy = null;
  await Promise.all([loadRates(), hadPrices ? loadEconomy() : null]);
  render();
};

document.addEventListener("mouseover", (e) => {
  const gEl = e.target.closest("[data-gem]");
  if (gEl) {
    const g = gemLookup[gEl.dataset.gem];
    if (g) showGemTip(gEl, g, state.build?.gemCards?.[gEl.dataset.gem]);
    return;
  }
  const c = e.target.closest("[data-doll]");
  if (!c) return;
  const it = dolls[c.dataset.dollkey]?.[c.dataset.doll];
  if (it) showItemTip(c, it, c.dataset.doll);
});
document.addEventListener("mouseout", (e) => {
  const c = e.target.closest("[data-doll],[data-gem]");
  if (c && !c.contains(e.relatedTarget)) $("#itemtip").classList.add("hidden");
});
window.addEventListener("scroll", () => $("#itemtip").classList.add("hidden"), { passive: true });

// preços da economia inteira (Craft e Mapas): uma leitura por liga, com repetição só quando pedida
async function loadEconomy() {
  state.economy = await api(`/api/economy?league=${encodeURIComponent(state.league)}`).catch((e) => {
    alertBox(`Preços: ${e.message}`);
    return { items: {}, live: false, updated: new Date().toISOString(), league: state.league };
  });
  return state.economy;
}
const toolCtx = { state, esc, api, alertBox: (...a) => { alertBox(...a); if (desk?.overlay) overlaySay(a[0]); }, exAmt, divAmt, askConfirm, askText, showModal, hideModal, loadEconomy, go: (g) => goTo(g), render: () => render(), phaseChanged: () => phaseChanged() };
initCraft(toolCtx);
initJuice(toolCtx);
// na bandeja a janela não está à vista, mesmo que o sistema diga que o foco é dela
let inView = true, burn = null;
desk?.onSeen?.((on) => { inView = on; burn?.(on); });
initNews({ desk, esc, showModal, hideModal, modalOpen: () => !$("#modal").classList.contains("hidden") || !!document.querySelector(".phc, .dialog-ov, .nj"), go: goTo });
initExtras({ ...toolCtx, desk, slotPt, openSettings: (t) => openSettings(t) });
bindExtras();

if (desk) {
  initNinja({ desk, esc });
  desk.onCharacter?.((input, from) => takeCharacter(input, from));
  desk.onOpen?.((hash) => openHash(hash));
  if (desk.overlay) initOverlay({ ...toolCtx, desk, cur, openView: (v) => { state.view = v; render(); } });
  desk.onItem((text) => {
    if (craftLive() && pasteItem(text, true)) return;
    const here = inView && document.hasFocus();
    if (juiceChecking() && here) return void juicePaste(text);
    if (desk.overlay && !here) overlayItem(text);
  });
  let on = false;
  setInterval(() => {
    const want = craftLive() || juiceChecking();
    if (want !== on) desk.watch((on = want));
  }, 700);
  // build adicionada pelo favorito do navegador aparece ao voltar pra janela
  addEventListener("focus", async () => {
    const before = state.builds.map((b) => b.id).join();
    await loadBuilds().catch(() => {});
    if (state.builds.map((b) => b.id).join() !== before && ["browse", "season"].includes(state.view)) render();
  });
}

async function boot() {
  startSelects();
  startNumbers();
  startHints();
  if (localStorage.getItem("embers") !== "off") burn = startEmbers($("#embers"));
  try {
    state.meta = await api("/api/meta");
  } catch (e) {
    $("#content").innerHTML = `<div class="empty panel">${esc(e.message)}</div>`;
    return;
  }
  if (state.meta.app && !desk && /^#(me|add)=/.test(decodeURIComponent(location.hash))) {
    const r = await api("/api/app/open", { method: "POST", body: { hash: decodeURIComponent(location.hash) } }).catch(() => null);
    if (r?.ok) {
      history.replaceState(null, "", "/");
      document.body.innerHTML = '<div class="to-app"><b>✦</b><h1>Mandei pro aplicativo</h1><p>Continua lá na janela do Wraeclast Codex. Pode fechar esta aba.</p></div>';
      return;
    }
  }
  applyWallpaper();
  await buildThumbs();
  if (state.meta.errors?.leagues) alertBox(`Ligas do trade: ${state.meta.errors.leagues}`, "error", 12000);
  const ids = state.meta.leagues.map((l) => l.id);
  state.league = state.meta.currentLeague ?? ids[0] ?? "Standard";
  $("#league").innerHTML = (ids.length ? state.meta.leagues : [{ id: state.league, text: state.league }]).map((l) => `<option value="${esc(l.id)}" ${l.id === state.meta.currentLeague ? 'data-badge="atual"' : ""} ${l.id === state.league ? "selected" : ""}>${esc(l.text)}</option>`).join("");
  const [me] = await Promise.all([api("/api/me").catch(() => null), loadBuilds(), loadRates(), loadSeason()]);
  state.me = me;
  if (!state.season?.buildId && !state.builds.length) state.view = "season";
  if (me && me.level < 90) state.budget.maxLevel = String(me.level);
  await render();
  checkVersions().then((v) => { state.versions = v; if (v?.engine?.old && state.view === "season") render(); });
  newsOnStart(!phase() && !me && !state.builds.length).catch(() => {});
  api("/api/engine").then((e) => { state.engine = e; if (e.installing) installEngine(true); }).catch(() => {});
  // personagem vindo da conta: atualiza sozinho se a última leitura tem mais de 15 min
  if (me?.source?.account && Date.now() - Date.parse(me.source.fetchedAt ?? 0) > 15 * 60 * 1000) {
    api("/api/me/refresh", { method: "POST" }).then(async (m) => {
      if (!m) return;
      state.me = m;
      await afterMeChange();
    }).catch(() => {});
  }
  const hash = decodeURIComponent(location.hash || "");
  if (hash === "#fav") {
    history.replaceState(null, "", "/");
    openSettings("send");
  } else if (hash) await openHash(hash);
}

// #me=<código>&from=<página> e #add=<link>: vêm do favorito do navegador
async function openHash(hash) {
  if (hash.startsWith("#add=")) {
    history.replaceState(null, "", "/");
    openAdd(hash.slice(5), true);
  }
  if (hash.startsWith("#me=")) {
    history.replaceState(null, "", "/");
    const [input, fromPart] = hash.slice(4).split("&from=");
    const r = await takeCharacter(input, fromPart ? decodeURIComponent(fromPart) : "");
    alertBox(r.ok ? `Seu personagem: ${r.text}` : r.text, r.ok ? "info" : "error", 4500);
  }
}
async function takeCharacter(input, from) {
  try {
    state.me = await api("/api/me", { method: "POST", body: { input, from } });
    ninjaGot = true;
    hideModal();
    await afterMeChange();
    return { ok: true, text: `${state.me.ascendancy || state.me.className} nível ${state.me.level}` };
  } catch (e) {
    return { ok: false, text: e.message };
  }
}

boot();

// Atualizar o personagem: um lugar só (botão do topo e modal "Meu personagem"), regra por origem.
const meAge = (me) => {
  const t = Date.parse(me?.source?.fetchedAt ?? me?.updatedAt ?? 0);
  return t ? ago(t) : "";
};
function updateMeChip() {
  const btn = $("#btn-me");
  if (!btn) return;
  const me = state.me;
  const src = me?.source;
  const live = !!(src?.file || src?.account || src?.ninja);
  btn.classList.toggle("me-chip", !!me);
  btn.innerHTML = me ? `<span class="me-dot ${live ? "live" : "stale"}"></span><span class="me-txt"><b>${esc(me.ascendancy || me.className)} ${me.level}</b><small>${live ? `lido ${esc(meAge(me))}` : "sem origem: ligar"}</small></span>` : "Meu personagem";
  btn.title = me ? (live ? `Seu personagem (${src.file ? "Path of Building" : src.ninja ? "poe.ninja" : "conta"}). Clique pra ver ou atualizar.` : "Seu personagem entrou como código colado. Clique pra ligar ao poe.ninja ou ao Path of Building.") : "Importe seu personagem";
}
// poe.ninja não deixa o Codex ler sozinho: os dados vêm pelo favorito, que roda na página do poe.ninja.
function ninjaSteps() {
  const src = state.me?.source;
  showModal(`<h2>Atualizar pelo poe.ninja</h2>
    <p class="muted">O poe.ninja não deixa programas lerem os dados dele. Então quem busca o personagem é o favorito “É o meu personagem”, rodando dentro da página do poe.ninja, no seu navegador.</p>
    <ol class="nl-steps">
      <li><b>Abra sua página</b> no poe.ninja (botão abaixo).</li>
      <li>Lá, clique em <b>Refresh character</b> (topo da página) pra ele ler o jogo agora.</li>
      <li>Clique no favorito <b>É o meu personagem</b> na barra de favoritos. O Codex atualiza sozinho.</li>
    </ol>
    <div class="row" style="gap:10px;flex-wrap:wrap"><a class="btn gold" href="${esc(src?.link ?? "https://poe.ninja/poe2/builds")}" target="_blank" rel="noopener">Abrir minha página no poe.ninja ↗</a></div>
    <div class="nl-bk"><b>Ainda não tem o favorito?</b> Aperte Ctrl+Shift+B pra mostrar a barra de favoritos e <b>arraste</b> este botão até ela: <a class="btn small" href="${bookmarklet("me")}" data-bookmarklet>É o meu personagem</a><br><small class="muted">Prefere sem favorito? Importe o personagem no Path of Building 2 (login oficial da GGG), salve, e escolha o arquivo em Meu personagem: o Codex relê sozinho a cada vez que você salvar.</small></div>`);
}

async function refreshMe(btn, fromModal = false) {
  const src = state.me?.source;
  if (desk?.ninja && !src?.account && !src?.file) return meByNinja(src?.link ?? "");
  if (!src?.account && !src?.file && !src?.ninja) return askNinjaLink();
  if (src.ninja) return ninjaSteps();
  const watch = meWatch();
  const j = job("me", { title: "Atualizando seu personagem", steps: ["Ler", "Calcular", "Comparar"] });
  j.step(0, { text: src.file ? `Lendo ${src.file} do Path of Building…` : "Lendo da sua conta…" });
  if (btn) btn.disabled = true;
  try {
    state.me = src.account ? await api("/api/me/refresh", { method: "POST" }) : await api("/api/me");
    if (fromModal) hideModal();
    await meResult(j, await watch);
  } catch (err) {
    j.fail("Não deu pra atualizar", esc(err.message), { actions: [{ label: "Tentar de novo", run: () => refreshMe() }] });
  }
  if (btn?.isConnected) btn.disabled = false;
}
// Retrato de antes, tirado enquanto o novo chega: é ele que diz o que mudou
const meWatch = () => (state.me ? api("/api/history").then((h) => ({ at: h.list.at(-1)?.at, name: h.name })).catch(() => null) : Promise.resolve(null));
const pctTxt = (a, b) => { if (!a || b == null) return ""; const d = ((b - a) / a) * 100; return Math.abs(d) < 0.5 ? "igual" : `${d > 0 ? "+" : "−"}${Math.abs(d).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`; };
async function meResult(j, before) {
  j.step(1, { text: "Fazendo as contas no Path of Building…" });
  const [h] = await Promise.all([api("/api/history").catch(() => null), afterMeChange()]);
  j.step(2, { text: "Vendo o que mudou…" });
  historyStale();
  const [old, now] = h?.list?.length > 1 ? h.list.slice(-2) : [null, h?.list?.[0]];
  const who = `${state.me.ascendancy || state.me.className} nível ${state.me.level}`;
  if (!before || before.name !== h?.name) return j.done("Personagem no Codex", `${esc(who)}, ${state.me.nodes?.length ?? 0} pontos na árvore.`);
  if (h.list.at(-1)?.at === before.at) return j.done("Personagem em dia", state.me.source?.ninja ? "Nada mudou desde a última leitura. Trocou algo há pouco? O poe.ninja só vê depois de uma leitura nova na página dele." : "Nada mudou desde a última leitura.");
  const same = old.skill === now.skill && old.engine === now.engine;
  const slots = (now.changed ?? []).map((x) => slotPt(x.slot));
  const line = (l, v) => (v ? `<div><span>${l}</span><b class="${/^\+/.test(v) ? "ok-txt" : /^−/.test(v) ? "bad-txt" : ""}">${v}</b></div>` : "");
  j.done("Personagem atualizado", `<div class="job-d">${line("Nível", old.level !== now.level ? `${old.level} → ${now.level}` : "")}${same ? line("Dano", pctTxt(old.dps, now.dps)) + line("Vida efetiva", pctTxt(old.ehp, now.ehp)) : ""}</div>${slots.length ? `<p>Trocou: ${esc(slots.slice(0, 5).join(", "))}${slots.length > 5 ? "…" : ""}.</p>` : ""}`, { ms: 15000, actions: [{ label: "Ver o que melhorar", run: async () => { state.view = "season"; await render(); $("#doctor")?.scrollIntoView({ block: "start" }); } }] });
}
let ninjaBefore = null, ninjaGot = false;
function meByNinja(url) {
  hideModal();
  ninjaBefore = meWatch();
  ninjaGot = false;
  openNinjaPanel(url, async () => {
    if (!ninjaGot) return;
    const j = job("me", { title: "Atualizando seu personagem", steps: ["Ler", "Calcular", "Comparar"] });
    await meResult(j, await ninjaBefore).catch((e) => j.fail("Não deu pra calcular", esc(e.message)));
  });
}

// Voltou pro Codex (ex.: do jogo ou do PoB): relê o personagem sozinho se ele vem do arquivo do PoB ou da conta.
let meFocusAt = 0;
window.addEventListener("focus", async () => {
  const src = state.me?.source;
  if (!src?.file && !src?.account) return;
  if (Date.now() - meFocusAt < (src.account ? 120000 : 5000)) return;
  meFocusAt = Date.now();
  try {
    const m = src.account ? await api("/api/me/refresh", { method: "POST" }) : await api("/api/me");
    if (!m) return;
    const changed = m.level !== state.me.level || (m.nodes?.length ?? 0) !== (state.me.nodes?.length ?? 0) || m.updatedAt !== state.me.updatedAt;
    state.me = m;
    if (changed) await afterMeChange();
  } catch {}
});

// troca o set de armas do boneco
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-dollset]");
  if (!b) return;
  e.stopPropagation();
  dollSet[b.dataset.dollsetkey] = Number(b.dataset.dollset);
  render();
});

// Personagem sem origem (código colado): pede só o link do poe.ninja, uma vez.
function askNinjaLink() {
  showModal(`<h2>Ligar seu personagem ao poe.ninja</h2>
    <p>Seu personagem entrou como <b>código colado</b>, então o Codex não sabe de onde reler. Faça isso uma vez só:</p>
    <ol class="nl-steps">
      <li>Abra a página do seu personagem no poe.ninja e copie o endereço da barra do navegador.<br><small class="muted">Serve o da sua página de perfil (poe.ninja/poe2/profile/<i>conta</i>/<i>liga</i>/character/<i>personagem</i>) ou o do ranking de builds.</small></li>
      <li>Cole aqui:</li>
    </ol>
    <div class="row nl-row"><input id="nl-link" class="grow" type="url" placeholder="https://poe.ninja/poe2/profile/…/character/…" autocomplete="off" spellcheck="false"><button class="btn" id="nl-paste" type="button" title="Colar da área de transferência">Colar</button><button class="btn gold" id="nl-go" disabled>Ligar</button></div>
    <p class="muted small" style="margin:4px 0 0">Também dá pra arrastar o endereço da barra do navegador pra dentro do campo.</p>
    <p class="nl-hint muted" id="nl-hint">&nbsp;</p>
    <div class="nl-bk"><b>Favorito atualizado:</b> apague o “É o meu personagem” antigo da barra e arraste este no lugar: <a class="btn small" href="${bookmarklet("me")}" data-bookmarklet>É o meu personagem</a><br><small class="muted">Depois de ligar, é assim que se atualiza: Atualizar no Codex abre sua página do poe.ninja, e um clique no favorito traz o personagem novo.</small></div>`);
  const inp = $("#nl-link");
  const go = $("#nl-go");
  const hint = $("#nl-hint");
  const valid = (v) => /poe\.ninja\/poe2\/(builds\/[^/\s]+\/character\/[^/\s]+\/[^/\s?#]+|profile\/[^/\s]+\/[^/\s]+\/character\/[^/\s?#]+)/i.test(v);
  inp.oninput = () => {
    const v = inp.value.trim();
    go.disabled = !valid(v);
    hint.textContent = !v ? "\u00a0" : valid(v) ? "Link certo." : "Esse não parece o link de um personagem do poe.ninja (precisa ter /character/ no meio).";
    hint.className = `nl-hint ${!v ? "muted" : valid(v) ? "ok" : "bad"}`;
  };
  inp.onkeydown = (e) => e.key === "Enter" && !go.disabled && go.click();
  const put = (txt) => {
    const m = /https?:\/\/[^\s"'<>]+/.exec(String(txt ?? ""));
    inp.value = (m ? m[0] : String(txt ?? "")).trim();
    inp.oninput();
  };
  $("#nl-paste").onclick = async () => {
    try {
      put(await navigator.clipboard.readText());
    } catch {
      hint.textContent = "O navegador não liberou a área de transferência. Clique no campo e use Ctrl+V, ou arraste o link pra dentro dele.";
      hint.className = "nl-hint bad";
      inp.focus();
    }
  };
  inp.addEventListener("drop", (e) => {
    const txt = e.dataTransfer?.getData("text/uri-list") || e.dataTransfer?.getData("text/plain");
    if (!txt) return;
    e.preventDefault();
    put(txt);
  });
  inp.addEventListener("paste", (e) => {
    const txt = e.clipboardData?.getData("text");
    if (!txt) return;
    e.preventDefault();
    put(txt);
  });
  go.onclick = async () => {
    go.disabled = true;
    go.innerHTML = '<span class="spinner"></span>';
    try {
      state.me = await api("/api/me", { method: "POST", body: { input: inp.value.trim() } });
      hideModal();
      if (state.me.source?.linkOnly) {
        updateMeChip();
        ninjaSteps();
      } else {
        alertBox(`Personagem atualizado: nível ${state.me.level}.`, "info", 4000);
        await afterMeChange();
      }
    } catch (err) {
      go.disabled = false;
      go.textContent = "Ligar";
      hint.textContent = err.message;
      hint.className = "nl-hint bad";
    }
  };
  setTimeout(() => inp.focus(), 50);
}

document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-need-login]")) return;
  alertBox("Essa peça é de compra direta: se compra indo ao hideout do vendedor. O trade só libera a viagem pra uma sessão logada, e a sua não está. Pegue o POESESSID de www.pathofexile.com (logado) e cole em Ajustes → Trade e dados; depois busque de novo.", "error", 14000);
  openSettings("data");
});
