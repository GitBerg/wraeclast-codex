// Tela Craft: escolher o alvo, achar a rota mais barata e seguir passo a passo.
import * as E from "./vendor/crafted-exile/engine.js";
import { analyseTarget, assign, counts, maxAffixes, FORGE_NAME } from "./craft-search.js";
import { potential, condsOf } from "./craft-potential.js";
import { lostOf, reconcile } from "./craft-own.js";
import { initSheet, openSheet, sheetWants, sheetHtml, SHEET_ACT, gate, gateHtml } from "./craft-sheet.js";
import { later, keepFocus } from "./repaint.js";
import { ESS_PT, ESS_TIERS, ESS_FIX, ESS_EXTRA, ALLOYS, EMOTIONS, CATALYSTS, LEARN_SOURCES, artUrl } from "./craft-learn.js";
import { CLASS_PT, CLASS_GROUPS, DEF_PT, RECIPES, CONCEPTS, RULES, SOURCES, explain, omenWhy, tierOf } from "./craft-text.js";

const KEY = "codexCraft";
let ctx = null;
let gd = null;
let eng = null;
let loading = null;
let worker = null;
let seq = 0;
const jobs = new Map();
const S = { tab: "plan", base: null, ilvl: 82, conds: [], budget: 300, basePrice: 1, results: null, stale: false, prog: null, err: null, open: 0, q: "", live: null, picker: { cls: "Ring", q: "", page: null }, addQ: "", saved: null, market: {}, learnQ: "", learnPart: "orbs" };

const esc = (s) => ctx.esc(s);
const round = (v, d = 0) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString("pt-BR", { maximumFractionDigits: d });
const pct = (v) => (v <= 0 ? "0%" : v < 0.001 ? "<0,1%" : v < 0.1 ? `${round(v * 100, 1)}%` : `${round(v * 100)}%`);
const nm = (t) => ctx.esc(String(t).replace(/\n/g, " / "));
// o que quase todo mundo procura vem primeiro; o resto em ordem alfabética
const HOT = [/^\+# to maximum Life$/, /Movement Speed$/, /to Spirit$/, /Level of all/, /to (Fire|Cold|Lightning|Chaos) Resistance$/, /all Elemental Resistances/, /(Attack|Cast) Speed$/, /more Spell Damage$|increased Spell Damage$|increased Physical Damage$/, /Critical (Hit Chance|Damage Bonus)/, /maximum Energy Shield$/, /Rarity of Items/];
const hot = (n) => { const i = HOT.findIndex((r) => r.test(n)); return i < 0 ? 99 : i; };
const fmtMod = (i) => E.rangeText(gd.mods[i]).replace(/\n/g, " / ");

// ---------- preços ----------
const eco = () => ctx.state.economy;
const prices = () => ({ league: eco()?.league ?? "", updated: eco()?.updated ?? "", source: eco()?.source ?? "", ex: { ...Object.fromEntries(Object.entries(eco()?.items ?? {}).map(([k, v]) => [k, v.ex])), "Fresh base": Math.max(0, Number(S.basePrice) || 0) } });
const divine = () => eco()?.items?.["Divine Orb"]?.ex ?? null;
export function money(ex, { small = false } = {}) {
  if (ex == null || !Number.isFinite(ex)) return '<span class="muted">sem preço</span>';
  const d = divine();
  if (d && ex >= d) return ctx.divAmt(Number((ex / d).toFixed(ex / d >= 10 ? 0 : 1)), small ? "sm" : "");
  return ctx.exAmt(ex >= 10 ? Math.round(ex) : Number(ex.toFixed(ex < 1 ? 2 : 1)), small ? "sm" : "");
}
const icon = (name, cls = "") => {
  const p = gd?.raw.icons[name];
  const src = p ? `/art/craft/${p.split("/").pop()}` : eco()?.items?.[name]?.img || artUrl(name);
  return src ? `<img class="ci ${cls}" src="${esc(src)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : `<span class="ci ci-none ${cls}">◆</span>`;
};
const priceTag = (name) => {
  const v = E.priceOf(prices(), name);
  return v === undefined ? '<span class="muted small">sem preço</span>' : money(v, { small: true });
};

// ---------- estado ----------
const save = () => {
  try {
    const { base, ilvl, conds, budget, basePrice, tab, ownBudget, sheet } = S;
    localStorage.setItem(KEY, JSON.stringify({ base: base == null ? null : gd.bases[base].id, ilvl, conds, budget, basePrice, tab, ownBudget, sheet: sheet && { ...sheet, busy: null }, live: S.live && { ...S.live, recalc: false } }));
  } catch {}
};
const restore = () => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!d) return;
    const b = d.base ? gd.baseById.get(d.base) : undefined;
    if (b === undefined) return;
    Object.assign(S, { base: b, ilvl: d.ilvl, conds: d.conds ?? [], budget: d.budget ?? 300, basePrice: d.basePrice ?? 1, tab: d.tab ?? "plan", ownBudget: d.ownBudget ?? 10 });
    // ficha guardada só vale no mesmo dia: os preços e a cabeça da pessoa já são outros
    if (d.sheet && Date.now() - d.sheet.at < 864e5) S.sheet = { ...d.sheet, res: d.sheet.res?.map((g) => ({ ...g, vbusy: false })) ?? null };
    if (d.live && gd.version === d.live.version) S.live = { ...d.live, outlook: null, busy: false };
  } catch {}
};
async function ensure() {
  loading ??= fetch("/craft/game.json").then((r) => {
    if (!r.ok) throw new Error("Não achei os dados de craft (data/craft/game.json).");
    return r.json();
  }).then((raw) => {
    gd = new E.GameData(raw);
    eng = new E.CraftEngine(gd);
    S.base = gd.findBase("Ruby Ring");
    restore();
  }).catch((e) => {
    loading = null;
    throw e;
  });
  await loading;
  if (!ctx.state.economy) await ctx.loadEconomy();
}
function ask(msg, onProgress) {
  if (!worker) {
    worker = new Worker("/craft-worker.js", { type: "module" });
    worker.onmessage = ({ data }) => {
      const j = jobs.get(data.id);
      if (!j) return;
      if (data.progress) return j.onProgress?.(data.progress);
      jobs.delete(data.id);
      if (data.error) j.reject(new Error(data.error));
      else j.resolve(data);
    };
    worker.onerror = (e) => {
      for (const j of jobs.values()) j.reject(new Error(e.message || "O cálculo parou."));
      jobs.clear();
      worker = null;
    };
  }
  const id = ++seq;
  return new Promise((resolve, reject) => {
    jobs.set(id, { resolve, reject, onProgress });
    worker.postMessage({ ...msg, id });
  });
}
const stopWorker = () => {
  worker?.terminate();
  worker = null;
  for (const j of jobs.values()) j.reject(Object.assign(new Error("cancelado"), { cancelled: true }));
  jobs.clear();
};

const B = () => gd.bases[S.base];
const pageKey = () => B().p;
const est = (page = pageKey()) => !!gd.raw.pages[page].est;
// mods do alvo cuja chance ninguém mediu
const flat = (conds) => [...new Map(conds.flatMap((c) => c.any ?? [c]).map((c) => [`${c.side}|${c.norm}`, c])).values()];
const unknownConds = (conds = S.conds, base = S.base) => flat(conds).filter((c) => { const p = gd.bases[base].p; const hit = gd.page(base).pool.map(([i]) => i).filter((i) => gd.norm(i) === c.norm && gd.mods[i].g === c.side && gd.mods[i].f[0] === c.family); return hit.length && hit.every((i) => gd.origin(p, i) === 2); });
const costHtml = (r, o) => (r.range ? `${money(r.range[0], o)} a ${money(r.range[1], o)}` : money(r.costPerSuccessEx, o));
const engConds = (conds = S.conds) => conds.map((c) => ({ family: c.family, norm: c.norm, side: c.side, minTier: c.minTier }));
const infoNow = () => analyseTarget(gd, S.base, S.ilvl, { conds: engConds() });
const limits = () => maxAffixes(gd, { base: S.base, rarity: "rare", mods: [] });
const touch = () => {
  if (S.results) S.stale = true;
  save();
};

// famílias de mod que a base aceita, com os tiers liberados pelo ilvl
function families(base = S.base, ilvl = S.ilvl) {
  const page = gd.page(base);
  const key = gd.bases[base].p;
  const map = new Map();
  const total = page.pool.reduce((t, [i, w]) => t + (gd.mods[i].l <= ilvl ? w : 0), 0) || 1;
  const put = (i, w, des) => {
    const m = gd.mods[i];
    if (m.g !== "prefix" && m.g !== "suffix") return;
    const k = `${des ? "d|" : ""}${gd.typeKey(i)}`;
    if (!map.has(k)) map.set(k, { key: k, norm: gd.norm(i), family: m.f[0], side: m.g, des, tags: m.tg, tiers: [], w: 0, q: des ? 2 : gd.origin(key, i) });
    const f = map.get(k);
    const ok = m.l <= ilvl;
    f.tiers.push({ i, l: m.l, tier: gd.tier(key, i)?.tier ?? 1, ok, chance: des ? null : w / total });
    if (ok && !des) f.w += w / total;
  };
  for (const [i, w] of page.pool) put(i, w, false);
  for (const [i, w] of page.des) put(i, w, true);
  const list = [...map.values()].filter((f) => f.tiers.some((t) => t.ok));
  for (const f of list) f.tiers.sort((a, b) => a.tier - b.tier);
  return list.sort((a, b) => a.des - b.des || hot(a.norm) - hot(b.norm) || a.norm.replace(/^[^a-z]*/i, "").localeCompare(b.norm.replace(/^[^a-z]*/i, "")));
}
const famOf = (c, fams = families()) => fams.find((f) => f.norm === c.norm && f.side === c.side && f.family === c.family);

// ---------- pedaços de tela ----------
const TABS = [["plan", "Planejar"], ["live", "Passo a passo"], ["profit", "Craftar ou comprar"], ["learn", "Aprender"]];
const tabsHtml = () => `<div class="tabs tool-tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${S.tab === k}" class="tab ${S.tab === k ? "active" : ""}" data-cf="tab" data-v="${k}">${l}${k === "live" && S.live && !S.live.done ? '<i class="dot-live" title="Craft em andamento"></i>' : ""}</button>`).join("")}</div>`;
export function priceNote() {
  const e = eco();
  if (!e) return "";
  const when = new Date(e.updated).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  if (e.live) return `<span class="pnote ok">Preços de agora · poe.ninja · ${esc(e.league)}</span>`;
  return `<span class="pnote warn">${e.snapshot ? "Preços de referência" : "Últimos preços lidos"} · ${when} · ${esc(e.league)} <button class="linkish" data-cf="reprice">Tentar de novo</button></span>`;
}
const baseImg = (i, cls = "") => {
  const u = gd.bases[i].ic ? `https://cdn.poe2db.tw/image/${gd.bases[i].ic}.webp` : "";
  return `<span class="base-img ${cls}">${u ? `<img src="${esc(u)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>`;
};
const baseSub = (b) => [CLASS_PT[b.c] ?? b.c, DEF_PT[b.p.replace(/^(Body_Armours|Boots|Gloves|Helmets)_/, "")]].filter(Boolean).join(" · ");

function slotsHtml(info) {
  const [mp, ms] = limits();
  const fams = families();
  const row = (side, n, label) => {
    const list = S.conds.map((c, i) => ({ c, i })).filter((x) => x.c.side === side);
    return `<div class="slot-col ${side}"><div class="slot-h"><b>${label}</b><span>${list.length} de ${n}</span></div>${Array.from({ length: Math.max(n, list.length) }, (_, k) => {
      const x = list[k];
      if (!x) return '<div class="aff-slot empty"><i></i><span>livre</span></div>';
      const f = famOf(x.c, fams);
      const t = f?.tiers.filter((y) => y.ok) ?? [];
      const ci = info.infos[x.i];
      const best = ci?.magicEss.length ? "essência" : ci?.desecratedOnly ? "desecração" : "";
      return `<div class="aff-slot ${f && t.length ? "" : "bad"}"><i></i><div class="aff-t"><span title="${nm(x.c.norm)}">${nm(x.c.norm)}</span><small>${f && t.length ? `${x.c.minTier === 1 ? "só T1" : `T${x.c.minTier} ou melhor`} · ${esc(fmtMod((f.tiers.find((y) => y.tier === x.c.minTier) ?? t.at(-1)).i))}` : "não existe nesta base ou neste ilvl"}${best ? ` · <em>${best}</em>` : ""}</small></div>
        <button class="x" data-cf="rm" data-v="${x.i}" title="Tirar do alvo" aria-label="Tirar ${nm(x.c.norm)}">✕</button></div>`;
    }).join("")}</div>`;
  };
  return `<div class="slots">${row("prefix", mp, "Prefixos")}${row("suffix", ms, "Sufixos")}</div>`;
}

function poolHtml() {
  const q = S.q.trim().toLowerCase();
  const fams = families().filter((f) => !q || f.norm.toLowerCase().includes(q) || f.tags.some((t) => t.includes(q)));
  const [mp, ms] = limits();
  const col = (side, label, max) => {
    const list = fams.filter((f) => f.side === side);
    const used = S.conds.filter((c) => c.side === side).length;
    const row = (f) => {
      const cur = S.conds.find((c) => c.norm === f.norm && c.side === f.side && c.family === f.family);
      const clash = !cur && S.conds.some((c) => c.family === f.family);
      const full = !cur && used >= max;
      return `<div class="fam ${cur ? "on" : ""} ${full || clash ? "off" : ""}" ${clash ? 'title="Já tem um mod da mesma família no alvo: o jogo não deixa os dois juntos."' : full ? 'title="Esse lado já está cheio no seu alvo."' : ""}><span class="fam-t">${nm(f.norm)}</span>
        <span class="fam-w" title="${f.des ? "Só por desecração; o jogo não publica o peso" : f.q === 2 ? "Ninguém mediu a chance deste mod. Dá pra usar no alvo: o custo sai como faixa." : `Chance de um Exalted Orb trazer este mod, em qualquer tier, com o item vazio${f.q === 1 ? " (medida em outro tipo de item)" : ""}`}">${f.des ? "osso" : f.q === 2 ? "?" : `${f.q === 1 ? "~" : ""}${pct(f.w)}`}</span>
        <span class="fam-tiers">${f.tiers.filter((t) => t.ok).slice(0, 8).map((t) => `<button data-cf="pick" data-k="${esc(f.key)}" data-t="${t.tier}" class="${cur?.minTier === t.tier ? "on" : ""}" ${full || clash ? "disabled" : ""} title="${esc(fmtMod(t.i))} · pede ilvl ${t.l}">T${t.tier}</button>`).join("")}</span></div>`;
    };
    const normal = list.filter((f) => !f.des);
    const des = list.filter((f) => f.des);
    return `<div class="fam-col"><div class="slot-h"><b>${label}</b><span>${normal.length} tipos</span></div><div class="fam-list">${normal.map(row).join("") || '<div class="empty slim">Nada com esse nome.</div>'}${des.length ? `<div class="fam-sep">Só por desecração</div>${des.map(row).join("")}` : ""}</div></div>`;
  };
  return `<div class="fam-cols">${col("prefix", "Prefixos", mp)}${col("suffix", "Sufixos", ms)}</div>`;
}

// passos de uma rota, em português
export function routeSteps(p, infos) {
  const T = { "": "", g: "Greater ", p: "Perfect " }[p.tier];
  const n = infos.length;
  const out = [];
  const trans = { transmute: "Orb of Transmutation", gtransmute: "Greater Orb of Transmutation", ptransmute: "Perfect Orb of Transmutation" }[p.start] ?? "Orb of Transmutation";
  if (p.start === "alch") out.push({ ic: ["Orb of Alchemy"], t: "Alchemy na base normal", d: `Vêm 4 mods de uma vez.${p.rebase ? ` Se não vier ${p.alchKeep === 2 ? "pelo menos 2 mods" : "nenhum mod"} do alvo, descarte e tente outra base.` : ""}` });
  else {
    out.push({ ic: [trans], t: "Transmute na base normal", d: "Procure um mod do seu alvo já no item azul, onde testar é barato." });
    if (p.rebase && !p.aug1 && p.magicGood === 1) out.push({ ic: ["Fresh base"], t: "Não veio um mod do alvo? Outra base", d: "Base normal e Transmute custam pouco: repita até sair um dos seus mods." });
    else if (p.rebase && p.magicGood === 1) out.push({ ic: [`${T}Orb of Augmentation`], t: "Augment como segunda chance", d: "Se o primeiro mod não serve, o Augment tenta o outro lado. Nenhum dos dois serviu? Descarte a base e recomece." });
    else out.push({ ic: [`${T}Orb of Augmentation`], t: p.magicGood === 2 ? "Augment até ter 2 mods do alvo" : "Augment se o primeiro mod não servir", d: p.rebase ? "Veio lixo? Descarte a base. Consertar item azul com Annul custa muito mais que uma base nova." : "Veio lixo? Tire com Annul e tente de novo." });
    if (p.start.startsWith("ess:")) out.push({ ic: [p.start.slice(4)], t: p.start.slice(4), d: "Vira raro já com um mod do alvo garantido." });
    else out.push({ ic: [`${T}Regal Orb`], t: `${T}Regal Orb`, d: "Vira raro e ganha mais um mod." });
  }
  out.push({ ic: [`${T}Exalted Orb`, ...(p.omens ? ["Omen of Sinistral Exaltation"] : [])], t: `${T}Exalted Orb${p.omens ? " com omen de lado" : ""}`, d: p.omens ? "Quando só falta um lado, o omen garante que o mod caia nele (Sinistral = prefixo, Dextral = sufixo)." : "Enquanto houver espaço no lado que falta. Aqui o omen custa mais do que ajuda." });
  if (p.rareEss) out.push({ ic: ["Perfect Essence of the Body"], t: "Essência Perfect ou Alloy, quando servir", d: "Troca um lixo por um mod garantido do alvo." });
  const only = infos.some((i) => i.desecratedOnly);
  if (p.bone || only) {
    const bone = `${p.bone === "ancient" ? "Ancient" : "Preserved"} ${{ weapon: "Jawbone", quiver: "Jawbone", armour: "Rib", jewellery: "Collarbone", jewel: "Cranium" }[gd.bases[S.base].cat] ?? "Rib"}`;
    out.push({ ic: [bone, ...(p.boneOm ? ["Omen of Sinistral Necromancy"] : []), ...(p.light ? ["Omen of Light"] : [])], t: `${bone} e Poço das Almas`, d: `${only ? "Um dos seus mods só existe por desecração." : `Quando faltar ${p.boneAt > 1 ? `até ${p.boneAt} mods` : "só 1 mod"} e houver espaço, use o osso no lugar do Exalt.`} Revele e escolha 1 entre 3.${p.boneOm ? " O omen garante o lado que falta." : ""}${p.light ? " Veio ruim? Annul com Omen of Light tira só ele, e você tenta de novo." : ""}` });
  }
  if (p.frac) out.push({ ic: ["Fracturing Orb"], t: "Trave um mod com Fracturing Orb", d: `Com ${p.frac === 1 ? "1 mod do alvo" : "2 mods do alvo"} e 4 mods no item. Travou o certo, segue; travou lixo, recomeça.` });
  if (p.forge) {
    const mat = FORGE_NAME[E.forgeMaterial(gd, S.base, p.forge)];
    out.push({ ic: [mat], t: `${mat} nos mods ruins e reforja`, d: `Quando faltar ${p.forgeAt === 1 ? "só 1 mod" : `até ${p.forgeAt} mods`}: marque todo lixo do lado que falta e use a bancada uma vez.` });
  }
  if (p.scrap >= n) out.push({ ic: ["Fresh base"], t: "Travou? Recomece", d: "Se o lado que falta encher de lixo, descarte. Nos preços de hoje, consertar sai mais caro que recomeçar." });
  else out.push({ ic: [p.remove === "annul" ? "Orb of Annulment" : `${{ "": "", g: "Greater ", p: "Perfect " }[p.chaosTier]}Chaos Orb`, ...(p.remove === "whittle" ? ["Omen of Whittling"] : [])], t: p.remove === "annul" ? "Annul no lixo" : p.remove === "whittle" ? "Chaos com Omen of Whittling" : "Chaos no lixo", d: `Só quando o item já tem ${p.scrap ? `${p.scrap} ou mais mods bons` : "algo a salvar"} e o lado que falta encheu.${p.omRem ? " Use o omen de lado pra proteger o que é bom." : ""}` });
  return out;
}

const startName = (p) => (p.start === "alch" ? "Começar com Alchemy" : p.start.startsWith("ess:") ? p.start.slice(4) : p.start === "transmute" ? "Transmute e Regal" : p.start === "gtransmute" ? "Greater Transmute e Regal" : "Perfect Transmute e Regal");
const routeName = (p) => `${startName(p)} → ${{ "": "", g: "Greater ", p: "Perfect " }[p.tier]}Exalt${p.omens ? " com omen" : ""}${p.bone ? " + desecração" : ""}${p.frac ? " + fratura" : ""}${p.forge ? ` → ${FORGE_NAME[E.forgeMaterial(gd, S.base, p.forge)]}` : ""}`;

function resultHtml(r, i, infos) {
  const open = S.open === i;
  const worst = Math.max(...S.results.map((x) => x.p90Ex).filter(Number.isFinite), 1);
  const bar = (v) => `${Math.max(1.5, Math.min(100, (v / worst) * 100))}%`;
  const over = S.budget > 0 && r.costPerSuccessEx > S.budget;
  const uses = Object.entries(r.avgUsage).filter(([k, n]) => n >= 0.05 && !/Bench|Fresh/.test(k)).map(([k, n]) => ({ k, n, c: (E.priceOf(prices(), k) ?? 0) * n })).sort((a, b) => b.c - a.c);
  const bases = 1 / Math.max(r.successRate, 1e-6) + (r.avgUsage["Fresh base"] ?? 0);
  return `<article class="route panel ${open ? "open" : ""} ${i === 0 ? "first" : ""}">
    <button class="route-h" data-cf="open" data-v="${i}" aria-expanded="${open}"><span class="route-n">${i + 1}</span><span class="route-t"><b>${esc(routeName(r.params))}</b><small>${i === 0 ? "a mais barata na simulação" : `${round((r.costPerSuccessEx / S.results[0].costPerSuccessEx - 1) * 100)}% mais cara que a primeira`} · ~${round(bases, bases < 10 ? 1 : 0)} bases por item${r.shaky ? " · alvo raro, número menos firme" : ""}</small></span>
      <span class="route-c ${over ? "over" : ""}">${costHtml(r)}<small>${r.range ? "custo esperado, do melhor ao pior caso" : "custo esperado"}</small></span><svg class="chev" viewBox="0 0 12 8" width="12" height="8"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
    ${open ? `<div class="route-b">
      <div class="spread" role="img" aria-label="Metade das vezes até ${Math.round(r.medianEx)} exalted; 1 em 10 passa de ${Math.round(r.p90Ex)}"><div class="spread-bar"><i class="p90" style="width:${bar(r.p90Ex)}"></i><i class="p50" style="width:${bar(r.medianEx)}"></i>${S.budget > 0 && S.budget <= worst ? `<u style="left:${bar(S.budget)}" title="Seu orçamento"></u>` : ""}</div>
        <div class="spread-l"><span><i class="k p50"></i>Metade das vezes: até ${money(r.medianEx, { small: true })}</span><span><i class="k p90"></i>Azar (1 em 10): mais de ${money(r.p90Ex, { small: true })}</span>${S.budget > 0 ? '<span><i class="k bud"></i>Seu orçamento</span>' : ""}</div></div>
      <div class="route-cols"><ol class="rsteps">${routeSteps(r.params, infos).map((s) => `<li><span class="rs-ic">${s.ic.map((n) => icon(n)).join("")}</span><div><b>${esc(s.t)}</b><p>${esc(s.d)}</p></div></li>`).join("")}</ol>
      <div class="shop"><div class="section-title">Lista de compras média</div><table><tbody>${uses.slice(0, 9).map((u) => `<tr><td>${icon(u.k)}</td><td>${esc(u.k)}</td><td class="num">${round(u.n, u.n < 10 ? 1 : 0)}×</td><td class="num">${money(u.c, { small: true })}</td></tr>`).join("")}<tr><td>${icon("Fresh base")}</td><td>${esc(B().n)} (base)</td><td class="num">${round(bases, bases < 10 ? 1 : 0)}×</td><td class="num">${money(bases * S.basePrice, { small: true })}</td></tr></tbody></table>
        <div class="route-go"><button class="btn gold" data-cf="start" data-v="${i}">Começar passo a passo</button><button class="btn ghost" data-cf="save" data-v="${i}">Salvar</button></div></div></div></div>` : ""}</article>`;
}

function planHtml() {
  const b = B();
  const info = infoNow();
  const ready = S.conds.length && !info.problems.length;
  const res = S.results;
  return `${tabsHtml()}
    <div class="recipes"><span class="rec-l">Começar por um exemplo</span><div class="rec-row">${RECIPES.map((r) => `<button class="rec" data-cf="recipe" data-v="${r.id}" title="${esc(r.note)}"><b>${esc(r.title)}</b><small class="t-${{ barato: "a", médio: "b", caro: "c" }[r.tag]}">${r.tag}</small></button>`).join("")}</div></div>
    <div class="craft-grid">
      <section class="stage panel target"><div class="section-title">1 · Seu alvo</div>
        <button class="base-card" data-cf="base" title="Trocar a base">${baseImg(S.base)}<span class="bc-t"><b>${esc(b.n)}</b><small>${esc(baseSub(b))}</small>${b.im.map((m) => `<em>${esc(fmtMod(m))}</em>`).join("")}</span><span class="bc-x">Trocar</span></button>
        <div class="tf"><label class="field">Nível do item<input type="number" min="1" max="100" value="${S.ilvl}" data-cfi="ilvl" style="width:100px"></label><label class="field">Base custa (ex)<input type="number" min="0" step="1" value="${S.basePrice}" data-cfi="basePrice" style="width:110px"></label><label class="field">Orçamento (ex)<input type="number" min="0" step="10" value="${S.budget}" data-cfi="budget" style="width:120px"></label></div>
        ${slotsHtml(info)}
        ${info.problems.length && S.conds.length ? `<div class="warn-box">Algum mod do alvo não cabe: suba o nível do item, aceite um tier menor ou tire o mod marcado em vermelho.</div>` : ""}
        ${unknownConds().length ? `<div class="note-box"><b>Chance desconhecida.</b> Ninguém mediu ainda ${unknownConds().map((c) => nm(c.norm)).join(" nem ")} em ${esc((CLASS_PT[b.c] ?? b.c).toLowerCase())}. O custo sai como faixa: do caso em que o mod é comum ao caso em que é raro.</div>` : est() ? `<div class="note-box"><b>Chances estimadas.</b> Os pesos de ${esc((CLASS_PT[b.c] ?? b.c).toLowerCase())} ainda não foram medidos; usamos os do mesmo mod em outros itens.</div>` : ""}
        ${S.prog ? `<div class="prog" role="status"><div class="prog-b"><i id="cf-bar" style="width:${(S.prog.done / S.prog.total) * 100}%"></i></div><div class="prog-l"><span id="cf-stage">${esc(S.prog.stage)}</span><button class="btn small ghost" data-cf="cancel">Cancelar</button></div></div>` : `<button class="btn gold wide-btn" data-cf="search" ${ready ? "" : "disabled"}>${res && S.stale ? "Recalcular a rota" : "Achar a rota mais barata"}</button>${S.conds.length ? "" : '<p class="muted small center">Escolha ao lado pelo menos um mod.</p>'}`}
        <div class="center">${priceNote()}</div>
      </section>
      <section class="stage panel pool"><div class="pool-h"><div class="section-title">2 · O que este item pode ter</div><input type="search" placeholder="Filtrar: life, fire, speed…" value="${esc(S.q)}" data-cfi="q" aria-label="Filtrar mods"></div>
        <p class="muted small">Clique no <b>pior tier que você aceita</b>. A porcentagem é a chance de um Exalted Orb trazer aquele mod num item vazio.</p><div id="cf-pool">${poolHtml()}</div></section>
    </div>
    ${S.err ? `<div class="warn-box">${esc(S.err)}</div>` : ""}
    ${res ? `<section class="routes ${S.stale ? "stale" : ""}"><div class="view-head"><div class="vh-text"><div class="vh-kicker">3 · Rotas simuladas com estes preços</div><h3 class="vh-title">${res.length ? `${costHtml(res[0])}<span class="vh-rest">por item pronto, em média</span>` : "Nenhuma rota terminou o item"}</h3><div class="vh-sub">${S.stale ? "Você mudou o alvo ou o preço: recalcule pra atualizar." : `Cada rota foi simulada ${round(res[0]?.runs ?? 0)} vezes, contando as bases perdidas.`}</div></div></div>
      ${res.length ? verdict(res[0]) + res.map((r, i) => resultHtml(r, i, info.infos)).join("") : '<div class="empty panel">Esse alvo é raro demais pra craftar. Aceite tiers menores ou tire um mod.</div>'}</section>` : ""}`;
}
function verdict(r) {
  if (!(S.budget > 0)) return "";
  if (r.range) return r.range[1] <= S.budget ? '<div class="verdict ok"><b>Cabe até no pior caso.</b> Mesmo se o mod for raro, a média fica dentro do orçamento.</div>' : r.range[0] > S.budget ? '<div class="verdict bad"><b>Não cabe nem no melhor caso.</b> Aceite um tier menor, tire um mod ou compre pronto.</div>' : '<div class="verdict mid"><b>Depende de um mod sem chance medida.</b> Se ele for comum, cabe; se for raro, não. Confira na aba Lucro quanto custa comprar pronto.</div>';
  if (r.p90Ex <= S.budget) return '<div class="verdict ok"><b>Cabe com folga.</b> Mesmo com azar, seu orçamento costuma terminar o item.</div>';
  if (r.costPerSuccessEx <= S.budget) return '<div class="verdict mid"><b>Cabe, com risco.</b> Na média dá, mas uma maré de azar passa do orçamento.</div>';
  return `<div class="verdict bad"><b>Não cabe na média.</b> Aceite um tier menor${S.conds.length > 2 ? ", tire um mod" : ""} ou confira na aba Lucro se comprar pronto sai mais barato.</div>`;
}

// ---------- passo a passo ----------
const L = () => S.live;
const liveInfos = () => analyseTarget(gd, L().item.base, L().item.ilvl, { conds: L().conds }).infos;
const liveParams = () => L().routes[L().route];
function nextOf(item = L().item) {
  return E.nextAction(eng, item, liveInfos(), liveParams());
}
const goodSet = (item = L().item) => assign(gd, item, liveInfos()).good;

function startLive(i) {
  const r = S.results[i];
  const order = [i, ...S.results.map((_, k) => k).filter((k) => k !== i)].slice(0, 4);
  S.live = { version: gd.version, title: `${B().n} · ${S.conds.length} mods`, conds: engConds(), item: E.newItem(gd, S.base, S.ilvl), routes: order.map((k) => S.results[k].params), route: 0, restart: S.results[0].costPerSuccessEx, budget: S.budget, basePrice: S.basePrice, spent: S.basePrice, bases: 1, hist: [], outlook: null, asking: null, done: false, seed: E.randomSeed(), nonce: 0 };
  void r;
  S.tab = "live";
  save();
  ctx.render();
  scrollTo({ top: 0 });
  updateOutlook();
}
// ---------- item que a pessoa só tem um ----------
function startOwn({ f, g, routes, chance }) {
  const item = E.cloneItem(f.item);
  Object.assign(S, { base: item.base, ilvl: item.ilvl, results: null, err: null, stale: false, tab: "live", sheet: null });
  S.live = { version: gd.version, own: true, name: f.item.name ?? null, title: `${f.item.name ?? f.base} · ${g.name}`, goal: g.name, conds: g.conds, item, routes, route: 0, restart: null, budget: (S.ownBudget ?? 10) * (divine() ?? 1), basePrice: 0, spent: 0, bases: 1, hist: [], outlook: null, asking: null, done: false, stopped: false, seed: E.randomSeed(), nonce: 0, now: f.now ?? null, value: g.value ?? null, chance0: chance, lostMods: [], ack: null, text: f.text, unknown: [] };
  save();
  updateOutlook();
}
async function ownOutlook(l) {
  const token = (l.token = (l.token ?? 0) + 1);
  l.recalc = true;
  paintLive();
  try {
    const left = Math.max(0, l.budget - l.spent), req = { item: l.item, conds: l.conds, prices: prices(), budget: left }; // sem o valor de venda: a rota é a que mais chega na meta, e quem pesa o dinheiro é o gate
    const missing = l.lostMods.length;
    let { list } = await ask({ type: "own-outlook", params: l.routes, ...req });
    if (L() !== l || l.token !== token) return;
    let best = [...list].sort((a, b) => b.score - a.score)[0];
    // as rotas do começo não servem mais pro item de agora: procura de novo a partir dele
    if (left > 0 && (!best || best.chance < 0.03 || missing)) {
      const { results } = await ask({ type: "own", req: { ...req, own: true, maxMs: 3000 } });
      if (L() !== l || l.token !== token) return;
      const same = results.filter((r) => !!r.params.safe === !!l.routes[0].safe), pick = same.length ? same : results.filter((r) => !r.params.safe).length && !l.routes[0].safe ? results : same;
      l.risky = !same.length && results.length ? { chance: results[0].chance, lose: results[0].lose, routes: results.map((r) => r.params) } : null;
      if (pick.length && (!best || pick[0].score > best.score)) { l.routes = pick.map((r) => r.params); l.route = 0; best = { i: 0, ...pick[0] }; }
    } else l.risky = null;
    l.route = best?.i ?? 0;
    l.recalc = false;
    l.outlook = best ?? { chance: 0, avg: 0 };
    // a ficha já mostrou esta conta antes de começar: não pergunta de novo no primeiro passo
    if (!l.hist.length && !l.ack && l.value != null) { const g = gate(l); if (g && !["over", "dead"].includes(g.why)) l.ack = { why: g.why, spent: 0 }; }
  } catch (e) {
    if (e.cancelled || L() !== l) return;
    l.recalc = false;
    l.outlook = { error: e.message };
  }
  save();
  paintLive();
}
async function updateOutlook() {
  const l = L();
  if (!l || l.done || l.stopped) return;
  if (l.own) return ownOutlook(l);
  const token = (l.token = (l.token ?? 0) + 1);
  const next = nextOf();
  if (!next || next.c === "rebase") {
    l.recalc = false;
    l.outlook = { none: true };
    return paintLive();
  }
  l.recalc = true;
  paintLive();
  try {
    const p = prices();
    p.ex["Fresh base"] = l.basePrice;
    const { list } = await ask({ type: "outlook", item: l.item, target: { conds: l.conds }, params: l.routes, prices: p, budget: Math.max(0, l.budget - l.spent), runs: 260 });
    if (L() !== l || l.token !== token) return;
    const usable = list.filter((x) => !x.missing.length && x.successRate > 0).sort((a, b) => a.expected - b.expected);
    l.recalc = false;
    const cur = list.find((x) => x.i === l.route);
    // só troca de rota se a outra for claramente mais barata daqui pra frente
    if (usable[0] && usable[0].i !== l.route && (!cur || cur.missing.length || !cur.successRate || usable[0].expected < cur.expected * 0.8)) {
      l.route = usable[0].i;
      l.switched = true;
      l.outlook = usable[0];
    } else l.outlook = cur;
    save();
    paintLive();
  } catch (e) {
    if (!e.cancelled && L() === l) {
      l.recalc = false;
      l.outlook = { error: e.message };
      paintLive();
    }
  }
}

const modRow = (r, i, item, { pick = null, good = null } = {}) => {
  const isGood = good?.has(i);
  const label = r.un ? `Mod desecrated oculto (${r.side ? "sufixo" : "prefixo"})` : r.fm && r.fm < 5 ? `Marcado pra reforjar (${r.side ? "sufixo" : "prefixo"})` : E.modLines(gd, r).join(" / ");
  const t = r.m >= 0 ? gd.tier(gd.bases[item.base].p, r.m) : null;
  const inner = `<span class="mr-s">${E.sideOf(gd, r) === 1 ? "S" : "P"}</span><span class="mr-t">${esc(label)}</span>${t ? `<small>T${t.tier}</small>` : ""}${r.fr ? '<small class="fr">travado</small>' : ""}${good ? `<b class="${isGood ? "g" : "j"}">${isGood ? "alvo" : r.un || r.fm ? "…" : "lixo"}</b>` : ""}`;
  return pick ? `<button class="mr pickable ${isGood ? "good" : ""}" data-cf="${pick}" data-v="${i}">${inner}</button>` : `<div class="mr ${isGood ? "good" : ""} ${r.fr ? "frac" : ""}">${inner}</div>`;
};
function itemCardHtml(item, good) {
  const b = gd.bases[item.base];
  const [mp, ms] = maxAffixes(gd, item);
  const [p, s] = counts(gd, item);
  const cls = { normal: "NORMAL", magic: "MAGIC", rare: "RARE" }[item.rarity];
  return `<div class="item ${cls} live-item"><div class="item-head"><div class="slot">${{ normal: "normal", magic: "mágico", rare: "raro" }[item.rarity]} · ilvl ${item.ilvl}</div><div class="name">${esc(b.n)}</div></div>${baseImg(item.base, "big")}
    <div class="live-mods">${item.mods.map((r, i) => modRow(r, i, item, { good })).join("") || '<div class="muted center small">sem mods ainda</div>'}</div>
    <div class="aff-count"><span>Prefixos ${Array.from({ length: mp }, (_, i) => `<i class="${i < p ? "on" : ""}"></i>`).join("")}</span><span>Sufixos ${Array.from({ length: ms }, (_, i) => `<i class="${i < s ? "on" : ""}"></i>`).join("")}</span></div></div>`;
}

// chance exata do próximo mod aleatório, por moeda
function addOdds(item, opt, unmet, asRare = false) {
  const it = asRare ? { ...item, rarity: "rare" } : item;
  const rows = E.addChances(gd, it, opt);
  const want = new Set(unmet.flatMap((u) => u.mods));
  return rows.filter((r) => want.has(r.mod)).reduce((t, r) => t + r.chance, 0);
}
const MINL = { "": 0, g: 35, p: 50 };
function optionsNow() {
  const l = L();
  const it = l.item;
  const { good, unmet } = assign(gd, it, liveInfos());
  if (!unmet.length || it.rarity === "normal") return [];
  const out = [];
  const put = (id, omens, hit, lose, note) => {
    const c = eng.byId.get(id);
    if (!c || eng.check(it, id, omens)) return;
    const names = [c.name, ...omens.map((o) => E.OMEN_BY_ID.get(o).name)];
    const cost = names.map((n) => E.priceOf(prices(), n));
    out.push({ id, names, hit, lose, note, cost: cost.some((x) => x === undefined) ? null : cost.reduce((a, b) => a + b, 0) });
  };
  if (it.rarity === "magic") {
    for (const [id, ml] of [["aug", 0], ["gaug", 44], ["paug", 70]]) put(id, [], addOdds(it, { minLevel: ml }, unmet), 0, "");
    for (const [t, id] of [["", "regal"], ["g", "gregal"], ["p", "pregal"]]) put(id, [], addOdds(it, { minLevel: MINL[t] }, unmet, true), 0, "vira raro");
    return out;
  }
  const sides = [...new Set(unmet.map((u) => u.side).filter((s) => s >= 0))];
  const [p, s] = counts(gd, it);
  const [mp, ms] = maxAffixes(gd, it);
  const open = [p < mp, s < ms];
  for (const [t, id] of [["", "exalt"], ["g", "gexalt"], ["p", "pexalt"]]) {
    put(id, [], addOdds(it, { minLevel: MINL[t] }, unmet), 0, "");
    if (sides.length === 1 && open[sides[0]] && open[1 - sides[0]]) put(id, [sides[0] ? "dextral_exaltation" : "sinistral_exaltation"], addOdds(it, { minLevel: MINL[t], sides }, unmet), 0, "só o lado que falta");
  }
  const free = it.mods.map((_, i) => i).filter((i) => !it.mods[i].fr);
  if (free.length) {
    const lose = free.filter((i) => good.has(i)).length / free.length;
    const chaos = (ml) => free.reduce((t, i) => t + (good.has(i) ? 0 : addOdds({ ...it, mods: it.mods.filter((_, k) => k !== i) }, { minLevel: ml }, unmet)), 0) / free.length;
    for (const [t, id] of [["", "chaos"], ["g", "gchaos"], ["p", "pchaos"]]) put(id, [], chaos(MINL[t]), lose, "tira 1 aleatório");
    if (free.some((i) => !good.has(i))) put("annul", [], null, lose, "só abre espaço");
    if (!it.mods.some((r) => r.fr)) for (const k of [1, 2, 3]) {
      const id = E.forgeMaterial(gd, it.base, k);
      if (k > 1 && id === "raw_bloodstone") continue;
      const cand = free.filter((i) => !good.has(i) && it.mods[i].m >= 0).map((i) => {
        const side = E.sideOf(gd, it.mods[i]);
        return addOdds({ ...it, mods: it.mods.filter((_, q) => q !== i) }, { minLevel: MINL[["", "", "g", "p"][k]], sides: [side] }, unmet);
      });
      if (cand.length) put(id, [], Math.max(...cand), 0, "uma vez só; o resultado trava");
    }
  }
  return out.sort((a, b) => (b.cost ? b.hit / b.cost : -1) - (a.cost ? a.hit / a.cost : -1));
}
function optionsHtml(next) {
  const list = optionsNow().filter((o) => o.hit === null || o.hit > 0).slice(0, 9);
  if (!list.length) return "";
  return `<details class="opts" ${L().optsOpen ? "open" : ""}><summary data-cf="opts">Comparar com as outras opções deste momento</summary><div class="tbl-wrap"><table class="opt-tbl"><thead><tr><th>Moeda</th><th class="num">Acerta um mod do alvo</th><th class="num">Perde um bom</th><th class="num">Custa</th><th class="num">Por acerto</th></tr></thead><tbody>${list.map((o) => `<tr class="${next?.c === o.id && (next.o?.length ?? 0) === o.names.length - 1 ? "cur" : ""}"><td><span class="opt-n">${o.names.map((n) => icon(n)).join("")}<span>${esc(o.names[0])}${o.names[1] ? `<small>+ ${esc(o.names[1])}</small>` : o.note ? `<small>${esc(o.note)}</small>` : ""}</span></span></td><td class="num">${o.hit === null ? "—" : pct(o.hit)}</td><td class="num ${o.lose > 0 ? "bad-txt" : ""}">${o.lose ? pct(o.lose) : "não"}</td><td class="num">${o.cost === null ? '<span class="muted">sem preço</span>' : money(o.cost, { small: true })}</td><td class="num">${o.hit && o.cost !== null ? money(o.cost / o.hit, { small: true }) : "—"}</td></tr>`).join("")}</tbody></table></div><p class="muted small">“Por acerto” é o preço dividido pela chance. Não conta o que acontece depois; a recomendação acima conta.</p></details>`;
}

// O que precisa ser informado depois de usar a moeda
function askSpec(a) {
  const l = L();
  const it = l.item;
  const id = a.c;
  const t = tierOf(id);
  const kind = t ? id.slice(1) : id;
  const ml = kind === "transmute" || kind === "aug" ? { "": 0, g: 44, p: 70 }[t] : MINL[t];
  const sideFrom = (sin, dex) => (a.o?.includes(sin) ? [0] : a.o?.includes(dex) ? [1] : undefined);
  const ch = [];
  if (kind === "transmute") ch.push({ t: "add", rarity: "magic", ml });
  else if (kind === "aug") ch.push({ t: "add", ml });
  else if (kind === "regal") ch.push({ t: "add", rarity: "rare", ml, sides: sideFrom("sinistral_coronation", "dextral_coronation") });
  else if (kind === "exalt") ch.push({ t: "add", ml, sides: sideFrom("sinistral_exaltation", "dextral_exaltation") });
  else if (kind === "alch") for (let i = 0; i < 4; i++) ch.push({ t: "add", rarity: "rare", ml: 0, n: `${i + 1} de 4` });
  else if (kind === "annul") { if (!a.o?.includes("light")) ch.push({ t: "del", side: sideFrom("sinistral_annulment", "dextral_annulment")?.[0] }); } // com Omen of Light sai o desecrated, sem dúvida
  else if (kind === "fracture") ch.push({ t: "lock" });
  else if (kind === "chaos") ch.push({ t: "del", side: sideFrom("sinistral_erasure", "dextral_erasure")?.[0], low: a.o?.includes("whittling") }, { t: "add", ml });
  else if (kind === "reveal") ch.push({ t: "reveal" });
  else if (kind === "reforge") it.mods.forEach((r) => r.fm && ch.push({ t: "forge", side: r.side, ml: { 1: 0, 2: 35, 3: 50 }[r.fm] ?? 0 }));
  else if (id.startsWith("ess:") && E.essenceKind(id.slice(4)) === "rare") ch.push({ t: "del", essence: true });
  else if (/jawbone|rib|collarbone|cranium/.test(id)) {
    const side = sideFrom("sinistral_necromancy", "dextral_necromancy")?.[0];
    if (!E.openSides(gd, it).filter((s) => side === undefined || s === side).length) ch.push({ t: "del", side });
    ch.push({ t: "bone", side });
  }
  return ch;
}
function useIt() {
  const l = L();
  const a = nextOf();
  if (!a) return;
  const ch = askSpec(a);
  if (!ch.length) return commit(a, applyFixed(a));
  l.asking = { a, ch, k: 0, item: E.cloneItem(l.item) };
  S.addQ = "";
  save();
  paintLive();
}
// moedas sem sorte: o próprio motor resolve
const applyFixed = (a) => eng.run(L().item, { c: a.c, o: a.o, n: L().nonce++, p: a.p }, L().seed).item;
function commit(a, item, sim = false) {
  const l = L();
  const c = eng.byId.get(a.c);
  const names = ["reveal", "reforge", "outro"].includes(a.c) ? [] : a.c === "rebase" ? ["Fresh base"] : [c.name, ...(a.o ?? []).map((o) => E.OMEN_BY_ID.get(o).name)];
  const p = prices();
  p.ex["Fresh base"] = l.basePrice;
  const cost = names.reduce((t, n) => t + (E.priceOf(p, n) ?? 0), 0);
  const before = l.item;
  l.hist.push({ c: a.c, name: a.c === "rebase" ? "Base nova" : c?.name ?? "Fora do plano", omens: names.slice(1), cost, prev: before, spent: l.spent, bases: l.bases, route: l.route, good: [goodSet(before).size, goodSet(item).size], sim });
  // o histórico guarda o item inteiro só dos últimos passos (desfazer); o resto fica resumido
  if (l.hist.length > 60) delete l.hist[l.hist.length - 61].prev;
  l.item = item;
  l.spent += cost;
  if (a.c === "rebase") l.bases++;
  l.asking = null;
  l.switched = false;
  l.done = !assign(gd, item, liveInfos()).unmet.length;
  if (l.own) l.lostMods = lostOf(gd, item, l.conds).map((x) => x.norm);
  save();
  paintLive();
  updateOutlook();
}
function advance(change) {
  const q = L().asking;
  change(q.item, q.ch[q.k]);
  q.k++;
  S.addQ = "";
  if (q.k >= q.ch.length || (q.a.c === "alch" && !E.openSides(gd, q.item).length)) {
    // essência no raro: o mod garantido entra depois do que saiu
    if (q.a.c.startsWith("ess:")) q.item.mods.push(E.rollValues(gd, gd.page(q.item.base).ess[q.a.c.slice(4)]));
    q.item.mods = q.item.mods.filter((r) => !r.gone).sort((a, b) => E.sideOf(gd, a) - E.sideOf(gd, b));
    return commit(q.a, q.item);
  }
  save();
  paintLive();
}
function askHtml() {
  const l = L();
  const q = l.asking;
  const step = q.ch[q.k];
  const c = eng.byId.get(q.a.c);
  const head = (t, d) => `<div class="ask"><div class="ask-h"><div><div class="vh-kicker">Você usou ${esc(c.name)}</div><h3>${t}</h3><p class="muted small">${d}</p></div><button class="btn small ghost" data-cf="unask">Voltar</button></div>`;
  const paste = window.codexApp ? '<div class="ask-paste"><b>Mais rápido:</b> passe o mouse no item dentro do jogo e aperte <kbd>Ctrl</kbd>+<kbd>C</kbd>. O Codex lê sozinho.</div>' : '<div class="ask-paste"><b>Mais rápido:</b> passe o mouse no item dentro do jogo, aperte <kbd>Ctrl</kbd>+<kbd>C</kbd> e aqui <kbd>Ctrl</kbd>+<kbd>V</kbd>. O Codex lê o item inteiro.</div>';
  if (step.t === "del") {
    let cand = q.item.mods.map((r, i) => i).filter((i) => !q.item.mods[i].fr && (step.side === undefined || E.sideOf(gd, q.item.mods[i]) === step.side));
    if (step.low && cand.length) {
      const lv = (i) => (q.item.mods[i].m >= 0 ? gd.mods[q.item.mods[i].m].l : 0);
      const lo = Math.min(...cand.map(lv));
      cand = cand.filter((i) => lv(i) === lo);
    }
    const good = goodSet(q.item);
    return `${head("Qual mod saiu?", "Clique no que sumiu do item.")}<div class="live-mods">${cand.map((i) => modRow(q.item.mods[i], i, q.item, { pick: "gone", good })).join("")}</div>${paste}</div>`;
  }
  if (step.t === "lock") {
    const good = goodSet(q.item);
    return `${head("Qual mod ficou travado?", "No jogo ele aparece como Fractured.")}<div class="live-mods">${q.item.mods.map((r, i) => i).filter((i) => !q.item.mods[i].ds && !q.item.mods[i].un).map((i) => modRow(q.item.mods[i], i, q.item, { pick: "lock", good })).join("")}</div>${paste}</div>`;
  }
  const it = { ...q.item, rarity: step.rarity ?? q.item.rarity };
  let rows;
  if (step.t === "reveal") {
    const u = it.mods.find((r) => r.un);
    const pg = gd.page(it.base);
    const have = new Set(it.mods.filter((r) => r.m >= 0).flatMap((r) => gd.mods[r.m].f));
    rows = [...pg.pool.map(([i]) => i), ...pg.des.map(([i]) => i)].filter((i) => gd.mods[i].g === (u?.side ? "suffix" : "prefix") && gd.mods[i].l <= it.ilvl && gd.mods[i].l >= (u?.ml ?? 0) && !gd.mods[i].f.some((f) => have.has(f))).map((mod) => ({ mod, chance: null, side: u?.side ?? 0 }));
  } else if (step.t === "bone") {
    const sides = E.openSides(gd, it).filter((s) => step.side === undefined || s === step.side);
    return `${head("De que lado ficou o mod oculto?", "O tooltip do jogo mostra Prefix ou Suffix.")}<div class="row">${sides.map((s) => `<button class="btn" data-cf="bone" data-v="${s}">${s ? "Sufixo (Suffix)" : "Prefixo (Prefix)"}</button>`).join("")}</div>${paste}</div>`;
  } else {
    const items = step.t === "forge" ? { ...it, mods: it.mods.filter((r, i) => i !== it.mods.findIndex((x) => x.fm && x.side === step.side)) } : it;
    rows = E.addChances(gd, items, { minLevel: step.ml, sides: step.t === "forge" ? [step.side] : step.sides });
  }
  const want = new Set(assign(gd, it, liveInfos()).unmet.flatMap((u) => u.mods));
  const by = new Map();
  for (const r of rows) {
    const k = gd.typeKey(r.mod);
    if (!by.has(k)) by.set(k, { norm: gd.norm(r.mod), side: r.side, chance: 0, want: false, tiers: [] });
    const g = by.get(k);
    g.chance += r.chance ?? 0;
    g.want ||= want.has(r.mod);
    g.tiers.push({ i: r.mod, tier: gd.tier(gd.bases[it.base].p, r.mod)?.tier ?? 1, want: want.has(r.mod) });
  }
  const f = S.addQ.trim().toLowerCase();
  const list = [...by.values()].filter((g) => !f || g.norm.toLowerCase().includes(f)).sort((a, b) => b.want - a.want || a.side - b.side || b.chance - a.chance);
  return `${head(step.t === "reveal" ? "Qual dos três você escolheu?" : step.n ? `Qual mod veio? (${step.n})` : "Qual mod veio?", "Clique no tier que apareceu. Os do seu alvo estão no topo.")}
    <input type="search" class="ask-q" placeholder="Digite parte do mod" value="${esc(S.addQ)}" data-cfi="addQ" aria-label="Filtrar mods">
    <div class="ask-list" id="cf-ask">${list.map((g) => `<div class="fam ${g.want ? "on" : ""}"><span class="mr-s">${g.side ? "S" : "P"}</span><span class="fam-t">${nm(g.norm)}</span><span class="fam-w">${g.chance ? pct(g.chance) : ""}</span><span class="fam-tiers">${g.tiers.sort((a, b) => a.tier - b.tier).map((t) => `<button data-cf="came" data-v="${t.i}" class="${t.want ? "on" : ""}" title="${esc(fmtMod(t.i))}">T${t.tier}</button>`).join("")}</span></div>`).join("") || '<div class="empty slim">Nada com esse nome.</div>'}</div>${paste}</div>`;
}

function outlookHtml(next) {
  const l = L();
  const left = l.budget - l.spent;
  const o = l.outlook;
  const spent = `<div class="ol-row"><span>Gasto até agora</span><b>${money(l.spent)}</b></div><div class="ol-row"><span>Bases usadas</span><b>${l.bases}</b></div><div class="ol-row"><span>Sobra do orçamento</span><b class="${left < 0 ? "bad-txt" : ""}">${left < 0 ? `passou ${money(-left)}` : money(left)}</b></div>`;
  if (l.done) return spent;
  if (o?.error) return `${spent}<div class="warn-box">Não consegui recalcular: ${esc(o.error)}</div>`;
  if (!o) return `${spent}<div class="ol-wait"><span class="spinner"></span> recalculando com o item atual…</div>`;
  if (o.none) return `${spent}<div class="ol-row"><span>Recomeçar custa, em média</span><b>${money(l.restart)}</b></div>`;
  const cheaper = !l.recalc && l.restart && o.expected > l.restart * 1.05 && l.item.rarity !== "normal" && next?.c !== "rebase";
  l.scrapHint = cheaper;
  return `<div class="gauge ${l.recalc ? "calc" : ""}" style="--v:${Math.round(o.inBudget * 100)}"><b>${pct(o.inBudget)}</b><small>chance de terminar com o que sobra</small></div>${spent}<div class="ol-row"><span>Falta gastar, em média</span><b>${money(o.expected)}</b></div>${l.item.mods.length && l.restart ? `<div class="ol-row"><span>Recomeçar custa, em média</span><b>${money(l.restart)}</b></div>` : ""}
    ${cheaper ? `<div class="verdict bad"><b>Este item já é brick.</b> Terminar daqui custa mais que recomeçar.<button class="btn small" data-cf="scrap">Descartar e recomeçar</button></div>` : left <= 0 ? '<div class="verdict bad"><b>Orçamento estourado.</b> É a hora de parar, ou de decidir com calma um valor novo.</div>' : o.inBudget < 0.15 ? '<div class="verdict mid"><b>Chance baixa.</b> Parar agora evita perder o resto do orçamento.</div>' : l.recalc ? '<div class="verdict" style="border-color:transparent"><span class="spinner"></span> recalculando…</div>' : '<div class="verdict ok"><b>Vale continuar.</b></div>'}`;
}

const histHtml = (l) => `${l.hist.length ? `<ol>${[...l.hist].reverse().slice(0, 40).map((h) => `<li>${icon(h.name === "Base nova" ? "Fresh base" : h.name)}<span>${esc(h.name)}${h.omens.length ? `<small>+ ${esc(h.omens.join(", "))}</small>` : ""}</span><b class="${h.good[1] > h.good[0] ? "up" : h.good[1] < h.good[0] ? "down" : ""}">${h.good[1]}/${l.conds.length}</b></li>`).join("")}</ol>` : '<p class="muted small">Cada orb usado aparece aqui, com quantos mods do alvo o item ficou.</p>'}`;
function liveHtml() {
  const l = L();
  // a ficha e o craft de item próprio são os mesmos do overlay, numa coluna
  if (S.sheet || l?.own) return `${tabsHtml()}<div class="own-page"><section class="stage panel own-main ov">${S.sheet ? sheetHtml() : ownHtml()}</section>${S.sheet ? "" : `<aside class="live-side">${itemCardHtml(l.item, goodSet())}<div class="stage panel hist"><div class="section-title">Histórico</div>${histHtml(l)}</div></aside>`}</div>`;
  if (!l) return `${tabsHtml()}<div class="empty panel big-empty"><h3>Nenhum craft em andamento</h3><p>Em <b>Planejar</b>, escolha o alvo, ache a rota e clique em “Começar passo a passo”. Aqui o Codex diz qual orb usar, você conta o que veio e ele recalcula.</p><button class="btn gold" data-cf="tab" data-v="plan">Ir pra Planejar</button></div>`;
  const next = l.done ? null : nextOf();
  const good = goodSet();
  let main;
  if (l.done) main = `<div class="done-box"><div class="done-star">✦</div><h3>Item pronto!</h3><p>Todos os mods do alvo estão nele. Custou ${money(l.spent)} e ${l.bases} ${l.bases === 1 ? "base" : "bases"}${l.restart ? `, contra ${money(l.restart)} de média` : ""}.</p><p class="muted">Agora dá pra usar qualidade, encaixes e Divine nos números. Vaal só por último: corrompido não aceita mais craft.</p><div class="row center-row"><button class="btn gold" data-cf="again">Fazer outro igual</button><button class="btn ghost" data-cf="tab" data-v="plan">Novo alvo</button></div></div>`;
  else if (l.asking) main = askHtml();
  else if (!next) main = `<div class="done-box"><h3>Não dá mais pra terminar este item</h3><p>O lado que falta está travado e nada seguro abre espaço.</p><button class="btn gold" data-cf="scrap">Descartar e recomeçar</button></div>`;
  else {
    const c = eng.byId.get(next.c);
    const om = (next.o ?? []).map((o) => E.OMEN_BY_ID.get(o));
    const x = explain(next.c, c.name);
    const mark = next.p !== undefined && c.interactiveMod ? l.item.mods[next.p] : null;
    main = `<div class="cf-next"><div class="vh-kicker">Próximo passo${l.switched ? " · a rota mudou, esta ficou mais barata" : ""}</div>
      <div class="next-h">${icon(next.c === "rebase" ? "Fresh base" : c.name, "xl")}<div><h3>${next.c === "rebase" ? "Descarte e pegue outra base" : next.c === "reforge" ? "Reforje na bancada do Varric" : next.c === "reveal" ? "Revele no Poço das Almas" : esc(c.name)}</h3><p>${esc(x.what)}</p></div><div class="next-p">${next.c === "rebase" ? money(l.basePrice) : /reveal|reforge/.test(next.c) ? "" : priceTag(c.name)}</div></div>
      ${om.map((o) => `<div class="omen">${icon(o.name)}<div><b>Ative antes: ${esc(o.name)}</b><p>${esc(omenWhy(o.id))}</p></div><div>${priceTag(o.name)}</div></div>`).join("")}
      ${mark ? `<div class="omen"><span class="ci ci-none">◆</span><div><b>Marque este mod</b><p>${esc(E.modLines(gd, mark).join(" / "))}</p></div></div>` : ""}
      <div class="why"><b>Por quê?</b> ${esc(x.why)}</div>
      <div class="next-go"><button class="btn gold" data-cf="use">${next.c === "rebase" ? "Peguei outra base" : "Usei, contar o que veio"}</button>${next.c === "rebase" ? "" : '<button class="btn ghost" data-cf="sim" title="Sorteia um resultado com as mesmas chances do jogo, sem gastar nada">Simular o resultado</button>'}${l.hist.length ? `<button class="btn ghost" data-cf="undo" ${l.hist.at(-1).prev ? "" : "disabled"}>Desfazer</button>` : ""}</div>
      ${optionsHtml(next)}</div>`;
  }
  const want = goalState(l);
  return `${tabsHtml()}<div class="live-grid"><aside class="live-side">${itemCardHtml(l.item, good)}<div class="stage panel goals"><div class="section-title">Alvo</div>${want.map((w) => `<div class="goal ${w.ok ? "ok" : ""}"><i>${w.ok ? "✓" : ""}</i><span>${condName(w.c)}</span><small>${condTier(w.c)}</small></div>`).join("")}</div></aside>
    <section class="stage panel live-main">${main}</section>
    <aside class="live-side"><div class="stage panel outlook"><div class="section-title">Vale continuar?</div>${outlookHtml(next)}<div class="center">${priceNote()}</div></div>
      <div class="stage panel hist"><div class="section-title">Histórico</div>${histHtml(l)}<button class="btn small ghost" data-cf="quit">Encerrar este craft</button></div></aside></div>`;
}
const paintLive = () => {
  if (ctx.state.view === "craft" && S.tab === "live") paint();
};
function simulate() {
  const l = L();
  const a = nextOf();
  if (!a) return;
  let p = a.p;
  if (a.c === "reveal") {
    const opts = eng.revealChoices(l.item, l.seed, l.nonce);
    const want = new Set(assign(gd, l.item, liveInfos()).unmet.flatMap((u) => u.mods));
    p = Math.max(0, opts.findIndex((i) => want.has(i)));
  }
  commit(a, eng.run(l.item, { c: a.c, o: a.o, n: l.nonce++, p }, l.seed).item, true);
}
export function pasteItem(text, quiet = false, anywhere = false) {
  if (!gd || !L() || L().done || (!anywhere && (ctx.state.view !== "craft" || S.tab !== "live"))) return false;
  const l = L();
  let r;
  try {
    r = E.parseItemText(gd, text);
  } catch (e) {
    if (!quiet) ctx.alertBox(`Não reconheci o item: ${e.message}. Copie com Ctrl+C dentro do jogo, com o jogo em inglês.`);
    return false;
  }
  if (l.stopped) return false;
  if (l.own && r.item.base === l.item.base && l.name && r.item.name && r.item.name !== l.name) {
    ctx.alertBox(`Este é outro item (${r.item.name}). O craft aberto é do ${l.name}. Pra trocar, ${craftKey ? `aperte ${craftKey} nele` : "use Craftar este item"}.`, "info", 6000);
    return quiet; // no overlay, não abre a conferência por cima do craft
  }
  if (r.item.base !== l.item.base) {
    if (!quiet) ctx.alertBox(`Esse item é ${gd.bases[r.item.base].n}, mas o craft é de ${gd.bases[l.item.base].n}.`);
    return false;
  }
  if (r.warnings.some((w) => /Unrecognised modifier/.test(w))) ctx.alertBox("Um mod do item colado não foi reconhecido e ficou de fora. Confira a lista.", "error", 6000);
  reconcile(gd, l.item, r.item);
  l.text = text;
  if (l.own && !l.name && r.item.name) l.name = r.item.name; // o mágico virou raro e ganhou nome
  const same = JSON.stringify(r.item.mods.map((m) => m.m).sort()) === JSON.stringify(l.item.mods.map((m) => m.m).sort()) && r.item.rarity === l.item.rarity;
  if (same) {
    if (!quiet) ctx.alertBox("O item colado é igual ao que já está aqui. Use a moeda no jogo e copie de novo.", "info", 4000);
    return false;
  }
  const a = l.asking?.a ?? nextOf() ?? (l.own ? { c: "outro" } : null);
  if (!a) return false;
  // item normal depois de um que tinha mods = base nova
  commit(r.item.rarity === "normal" && !l.own ? { c: "rebase" } : a, r.item);
  ctx.alertBox("Item lido do jogo.", "info", 2000);
  return true;
}

// ---------- lucro ----------
// mod do alvo do jeito que o trade procura: texto e valor mínimo do tier de cada linha ("Adds # to #" usa a média)
const minsOf = (mod, val) => { let k = 0; const lines = mod.t.split("\n"); return { text: lines.map((ln) => ln.replace(/\{\d+\}/g, "1")).join("\n"), min: lines.map((ln) => { const v = [...ln.matchAll(/\{(\d+)\}|(\d+(?:\.\d+)?)/g)].map((x) => (x[1] !== undefined ? val(k++) : Number(x[2]))); return v.length ? (/^Adds/.test(ln) && v.length > 1 ? (v[0] + v[1]) / 2 : v[0]) : null; }) }; };
function marketMod(c, base) {
  const key = gd.bases[base].p, i = gd.page(base).pool.map(([k]) => k).find((k) => gd.norm(k) === c.norm && gd.mods[k].g === c.side && gd.tier(key, k)?.tier === c.minTier), mod = gd.mods[i];
  const m = minsOf(mod, (k) => mod.r[k]?.[0] ?? 0);
  // o mesmo mod já guardado no outro lado: o trade soma os dois
  const twin = S.sheet?.item?.base === base ? S.sheet.rows.find((r) => r.keep && r.norm === c.norm) : null;
  if (twin) { const t = keptMod(S.sheet.item, twin); m.min = m.min.map((v, k) => (v == null || t.min[k] == null ? v : v + t.min[k])); }
  return m;
}
const keptMod = (item, r) => { const v = item.mods[r.i].v; return minsOf(gd.mods[r.m], (k) => Math.floor((v[k] ?? 0) * 0.9 * 10) / 10); };

const recipeConds = (r) => r.mods.map(([norm, minTier]) => {
  const b = gd.findBase(r.base);
  const i = gd.page(b).pool.find(([k]) => gd.norm(k) === norm)?.[0];
  return i === undefined ? null : { family: gd.mods[i].f[0], norm, side: gd.mods[i].g, minTier };
}).filter(Boolean);
const profitRows = () => [...(S.saved ?? []).filter((c) => c.plan?.base && gd.baseById.has(c.plan.base)).map((c) => ({ id: c.id, saved: true, title: c.title, base: gd.baseById.get(c.plan.base), ilvl: c.plan.ilvl, conds: c.plan.conds, basePrice: c.plan.basePrice ?? 1 })), ...RECIPES.map((r) => ({ id: r.id, title: r.title, base: gd.findBase(r.base), ilvl: r.ilvl, conds: recipeConds(r), basePrice: 1 }))];
// o que mostrar: os seus, joias, armadura ou armas
const PF = [["all", "Todos"], ["mine", "Seus"], ["jewel", "Joias"], ["armour", "Armadura"], ["weapon", "Armas"]];
const pfGroup = (r) => { const cl = gd.bases[r.base].c; const g = CLASS_GROUPS.find(([, l]) => l.includes(cl))?.[0] ?? ""; return cl === "Quiver" || /^Armas/.test(g) ? "weapon" : /^Armadura/.test(g) ? "armour" : "jewel"; };
const pfShown = () => { const f = S.pf ?? "all"; return profitRows().filter((r) => f === "all" || (f === "mine" ? r.saved : pfGroup(r) === f)); };
function profitHtml() {
  const has = profitRows().some((r) => r.saved);
  if (!has && S.pf === "mine") S.pf = "all";
  const rows = pfShown().map((r) => ({ ...r, m: S.market[r.id] ?? {} }));
  const gain = (r) => (r.m.cost && r.m.value ? r.m.value - r.m.cost : null);
  rows.sort((a, b) => (gain(b) ?? -1e15) - (gain(a) ?? -1e15));
  const busy = Object.values(S.market).some((m) => m.busy);
  return `${tabsHtml()}<div class="view-head"><div class="vh-text"><div class="vh-kicker">Craftar ou comprar</div><h3 class="vh-title">Fazer o item ou comprar pronto?</h3><div class="vh-sub">Clique em Calcular: o Codex simula o craft, procura no trade um item com os mesmos mods e diz o que sai mais barato. Se craftar custa bem menos do que o item vale, dá pra fazer e vender.</div></div><div class="vh-tools"><button class="btn gold" data-cf="calcall" ${busy ? "disabled" : ""}>${busy ? '<span class="spinner"></span> calculando' : S.pf && S.pf !== "all" ? "Calcular estes" : "Calcular todos"}</button></div></div>
    <div class="seg pf-seg" role="group" aria-label="Mostrar">${PF.filter(([k]) => k !== "mine" || has).map(([k, l]) => `<button type="button" class="${(S.pf ?? "all") === k ? "on" : ""}" aria-pressed="${(S.pf ?? "all") === k}" data-cf="pf" data-v="${k}">${l}</button>`).join("")}</div>
    <div class="note-box"><b>Vai vender?</b> O preço é o que os vendedores pedem (o do meio entre as 5 ofertas mais baratas), não o que alguém pagou. Conte com um lucro menor e com o tempo até vender.</div>
    <div class="tbl-wrap panel"><table class="pf-tbl"><thead><tr><th>Craft</th><th class="num" style="width:130px">Craftar custa</th><th class="num" style="width:140px">Pronto custa</th><th class="num" style="width:190px">O que compensa</th><th style="width:300px"></th></tr></thead><tbody>${rows.map((r) => {
      const g = gain(r);
      return `<tr><td><div class="pf-n">${baseImg(r.base, "sm")}<div><b>${esc(r.title)}</b>${r.saved ? '<span class="vh-badge">seu</span>' : ""}<small>${esc(gd.bases[r.base].n)} · ilvl ${r.ilvl} · ${r.conds.map((c) => `${nm(c.norm)} T${c.minTier}+`).join(" · ")}</small></div></div></td>
        ${!r.m.busy && !r.m.cost && !r.m.value && !r.m.err ? '<td class="num pf-wait" colspan="3">ainda não calculado</td>' : `<td class="num">${r.m.busy === "cost" ? '<span class="spinner"></span>' : r.m.cost ? money(r.m.cost) : "—"}</td><td class="num">${r.m.busy === "market" ? '<span class="spinner"></span>' : r.m.value ? `${money(r.m.value)}<small>${r.m.total} à venda</small>` : r.m.err ? `<span class="muted small" title="${esc(r.m.err)}">${r.m.total === 0 ? "nenhum à venda" : "trade não respondeu"}</span>` : "—"}</td>
        <td class="num">${g == null ? "—" : `<span class="pf-best ${g > 0 ? "ok-txt" : "bad-txt"}">${g > 0 ? "craftar" : "comprar pronto"}</span><small>${g > 0 ? "sobra" : "economiza"} ${money(Math.abs(g))}</small>`}</td>`}
        <td class="pf-a"><button class="btn small" data-cf="calc" data-v="${r.id}" ${r.m.busy ? "disabled" : ""}>Calcular</button><button class="btn small ghost" data-cf="load" data-v="${r.id}">Ver o craft</button>${r.m.url ? `<a class="btn small ghost" href="${esc(r.m.url)}" target="_blank" rel="noopener">Trade ↗</a>` : ""}${r.saved ? `<button class="btn small ghost" data-cf="del" data-v="${r.id}" title="Apagar">✕</button>` : ""}</td></tr>`;
    }).join("")}</tbody></table></div><div class="center">${priceNote()}</div>`;
}
async function calc(id) {
  const r = profitRows().find((x) => x.id === id);
  if (!r) return;
  const m = (S.market[id] = { busy: "cost" });
  repaintIf("profit");
  try {
    const p = prices();
    p.ex["Fresh base"] = r.basePrice;
    const { results } = await ask({ type: "search", req: { base: r.base, ilvl: r.ilvl, target: { conds: engConds(r.conds) }, prices: p, maxMs: 7000, finalRuns: 300, finalMs: 1200 } });
    m.cost = results[0]?.costPerSuccessEx ?? null;
    m.busy = "market";
    repaintIf("profit");
    const key = gd.bases[r.base].p;
    const mods = r.conds.map((c) => marketMod(c, r.base));
    const res = await ctx.api("/api/craft/market", { method: "POST", body: { league: ctx.state.league, base: gd.bases[r.base].n, mods } });
    Object.assign(m, res, { err: res.value ? "" : "Nenhuma oferta com preço em moeda conhecida." });
  } catch (e) {
    if (!e.cancelled) m.err = e.message;
  }
  m.busy = null;
  repaintIf("profit");
}
const repaintIf = (tab) => ctx.state.view === "craft" && S.tab === tab && paint();

// ---------- aprender ----------
function learnHtml() {
  const q = S.learnQ.trim().toLowerCase();
  const groups = [["Orbs básicos", ["transmute", "aug", "regal", "alch", "exalt", "chaos", "annul", "divine", "fracture", "vaal"]], ["Forgemarks (liga Conquerors)", ["crimson_iron", "scarlet_hide", "vermilion_gold", "raw_bloodstone", "bloodvial_komaki", "sanguar_thread"]], ["Desecração (Abyss)", ["preserved_jawbone", "preserved_rib", "preserved_collarbone", "preserved_cranium"]]];
  const card = (id) => {
    const c = eng.byId.get(id);
    const x = explain(id, c.name);
    const extra = id === "fracture" ? "Exige raro com 4 mods fraturáveis. O sorteio é entre todos: com 1 mod bom em 4, só 25% de acertar." : id === "divine" ? "Use no fim, quando os mods já são os certos e falta só o número alto." : id === "vaal" ? "Só no item terminado, e só se aceitar perder." : x.why;
    const fam = ["transmute", "aug", "regal", "exalt", "chaos"].includes(id) ? ["g", "p"].map((t) => eng.byId.get(t + id).name) : [];
    return { text: `${c.name} ${x.what} ${extra}`.toLowerCase(), html: `<div class="lc">${icon(c.name, "xl")}<div><b>${esc(c.name)}</b><p>${esc(x.what)}</p><p class="muted">${esc(extra)}</p></div><div class="lc-p">${priceTag(c.name)}${fam.map((n) => `<small title="${esc(n)}">${icon(n)} ${priceTag(n)}</small>`).join("")}</div></div>` };
  };
  // onde o mod entra, em palavras: junta as armas e os escudos quando valem todos
  const essCls = new Set(gd.bases.filter((b) => Object.keys(gd.raw.pages[b.p]?.ess ?? {}).length).map((b) => b.c));
  const where = (pages) => {
    let cls = [...new Set(gd.bases.filter((b) => pages.has(b.p)).map((b) => b.c))];
    if (cls.length > 20) return "qualquer arma, armadura, escudo, foco, aljava ou joalheria";
    const out = [];
    const all = (label, full) => { const list = full.filter((c) => essCls.has(c)); if (list.every((c) => cls.includes(c))) { out.push(label); cls = cls.filter((c) => !list.includes(c)); } };
    all("armas de ataque", ATTACK);
    all("armas de conjurador", ["Wand", "Staff", "Sceptre"]);
    all("armas de conjurador", ["Wand", "Staff"]);
    all("escudos", ["Buckler", "CrestShield", "Targe", "TowerShield"]);
    all("joalheria", ["Ring", "Amulet", "Belt"]);
    if (cls.length + out.length > 6 && ["Helmet", "Body Armour", "Gloves", "Boots"].every((c) => cls.includes(c))) all("armaduras", ["Helmet", "Body Armour", "Gloves", "Boots"]);
    out.push(...cls.map((c) => (CLASS_PT[c] ?? c).toLowerCase()));
    return out.length > 1 ? `${out.slice(0, -1).join(", ")} e ${out.at(-1)}` : out[0] ?? "";
  };
  // o que a essência garante: um mod por tipo de item, com a faixa de valores de todas as bases juntas
  const essMods = (name) => {
    if (ESS_EXTRA[name]) return [{ text: ESS_EXTRA[name][0], where: ESS_EXTRA[name][1] }];
    const defence = /Essence of Enhancement$/.test(name) && !name.startsWith("Perfect");
    const by = new Map();
    for (const [p, page] of Object.entries(gd.raw.pages)) {
      const mi = page.ess?.[name];
      if (mi === undefined) continue;
      const m = gd.mods[mi];
      const key = defence ? "def" : m.t; // a defesa muda com a base: uma linha só
      const g = by.get(key) ?? by.set(key, { m, pages: new Set(), r: m.r?.map((x) => [...x]) }).get(key);
      g.pages.add(p);
      m.r?.forEach((x, i) => { g.r[i][0] = Math.min(g.r[i][0], x[0]); g.r[i][1] = Math.max(g.r[i][1], x[1]); });
    }
    return [...by.values()].map((g) => ({ text: ESS_FIX[name] ?? (defence ? `(${g.r[0][0]}-${g.r[0][1]})% de aumento na defesa da base` : null) ?? E.rangeText({ ...g.m, r: g.r }).replace(/\n/g, " / "), where: where(g.pages) }));
  };
  const essRow = (label, name) => {
    const mods = essMods(name);
    return `<div class="es-r"><span class="es-t">${label}</span><div>${mods.map((m) => `<div class="es-m"><b>${esc(m.text)}</b><small>${esc(m.where)}</small></div>`).join("")}</div><div class="es-p">${priceTag(name)}</div></div>`;
  };
  const essCard = (fam) => {
    const names = ESS_TIERS.map(([pre, l]) => [l, `${pre}Essence of ${fam}`]).filter(([, n]) => gd.raw.essences.includes(n));
    // Lesser, normal e Greater dão o mesmo mod, só que maior: a lista de itens aparece uma vez
    const base = names.filter(([l]) => l !== "Perfect").map(([l, n]) => ({ l, n, mods: essMods(n) }));
    const wide = base.at(-1).mods;
    const steps = `<div class="es-steps">${base.map(({ l, n, mods }) => `<div class="es-s">${icon(n)}<span class="es-t">${l}</span><div>${mods.map((m) => `<b>${esc(m.text)}</b>`).join("")}</div><div class="es-p">${priceTag(n)}</div></div>`).join("")}</div><p class="es-w">Entra em ${esc(wide.length === 1 ? wide[0].where : wide.map((m) => `${m.where}`).join("; "))}.</p>`;
    const perf = names.find(([l]) => l === "Perfect")?.[1];
    const pm = perf ? essMods(perf) : [];
    const text = `essence essencia essência ${fam} ${ESS_PT[fam] ?? ""} ${names.map(([, n]) => n).join(" ")} ${[...base.flatMap((b) => b.mods), ...pm].map((m) => `${m.text} ${m.where}`).join(" ")}`.toLowerCase();
    return { text, html: `<div class="es"><div class="es-h"><b>Essence of ${esc(fam)}</b><span>${esc(ESS_PT[fam] ?? "")}</span></div>${steps}${perf ? `<div class="es-s perf">${icon(perf)}<span class="es-t">Perfect</span><div>${pm.map((m) => `<b>${esc(m.text)}</b><small>${esc(m.where)}</small>`).join("")}</div><div class="es-p">${priceTag(perf)}</div></div>` : ""}</div>` };
  };
  const modsCard = (name) => {
    const mods = essMods(name);
    return { text: `${name} ${mods.map((m) => `${m.text} ${m.where}`).join(" ")} ${/Alloy/.test(name) ? "alloy liga" : "essence essência essencia corrompida"}`.toLowerCase(), html: `<div class="es"><div class="es-h one">${icon(name, "xl")}<b>${esc(name)}</b><div class="es-p">${priceTag(name)}</div></div><div class="es-list">${mods.map((m) => `<div><b>${esc(m.text)}</b><small>${esc(m.where)}</small></div>`).join("")}</div></div>` };
  };
  const JW = [["Ruby", "ruby"], ["Sapphire", "saph"], ["Emerald", "emer"]];
  const jewels = (list, all, dia) => (all ? `<p class="em-all">${esc(all)}</p>` : `<ul class="em-l">${list.map((t, i) => `<li class="${JW[i][1]}"><span>${JW[i][0]}</span>${esc(t)}</li>`).join("")}${dia ? `<li class="diam"><span>Diamond</span>${esc(dia)}</li>` : ""}</ul>`);
  const emoCard = (e) => {
    const anc = `Ancient ${e.n}`;
    return { text: `${e.n} ${anc} delirium emoção emocao líquida joia ${(e.r ?? []).join(" ")} ${e.all ?? ""} ${(e.a ?? []).join(" ")} ${e.aAll ?? ""} ${e.d ?? ""}`.toLowerCase(), html: `<div class="es"><div class="es-h one">${icon(e.n, "xl")}<b>${esc(e.n)}</b><div class="es-p">${priceTag(e.n)}</div></div>${jewels(e.r, e.all, e.d)}<details class="em-a"><summary>${icon(anc)}<span>Versão Ancient, pra joia Time-Lost</span><span class="es-p">${priceTag(anc)}</span></summary>${e.a ? `<p class="es-w">Vale para as passivas ${e.on === "do raio" ? "dentro do raio" : `${e.on} dentro do raio`}.</p>` : ""}${jewels(e.a, e.aAll, e.ad)}</details></div>` };
  };
  const catCard = ([n, pt]) => {
    const a = `${n} Catalyst`, b = `Refined ${n} Catalyst`;
    return { text: `${a} ${b} catalisador qualidade ${pt} breach`.toLowerCase(), html: `<div class="lc">${icon(a, "xl")}<div><b>${esc(a)}</b><p>Aumenta os mods de ${esc(pt)}.</p></div><div class="lc-p">${priceTag(a)}<small title="${esc(b)}: a versão pra joias">${icon(b)} ${priceTag(b)}</small></div></div>` };
  };
  const omens = E.OMENS.map((o) => ({ text: `${o.name} ${OMEN_PT[o.id] ?? ""}`.toLowerCase(), html: `<div class="lc">${icon(o.name, "xl")}<div><b>${esc(o.name)}</b><p>${esc(OMEN_PT[o.id] ?? o.desc)}</p></div><div class="lc-p">${priceTag(o.name)}</div></div>` }));
  const sec = (t, list, intro = "", cls = "lc-grid") => {
    const l = list.filter((x) => !q || x.text.includes(q));
    return l.length ? `<div class="divider"><span>${t}</span></div>${intro ? `<p class="learn-i">${intro}</p>` : ""}<div class="${cls}">${l.map((x) => x.html).join("")}</div>` : "";
  };
  const fams = Object.keys(ESS_PT).filter((f) => gd.raw.essences.includes(`Greater Essence of ${f}`));
  const special = gd.raw.essences.filter((n) => /^Essence of (Hysteria|Delirium|Horror|Insanity|the Abyss|the Breach)$/.test(n));
  const PARTS = {
    orbs: ["Orbs", () => sec(...[groups[0]].map(([t, ids]) => [t, ids.map(card)])[0])],
    ess: ["Essências", () => sec("Essências", fams.map(essCard), "<b>Lesser, normal e Greater</b> transformam um item mágico (azul) em raro, com o mod garantido. <b>Perfect</b> é usada num item que já é raro: tira 1 mod aleatório e coloca o dela.", "es-grid") + sec("Essências corrompidas", special.map(modsCard), "Agem como a Perfect: tiram 1 mod aleatório do item raro e colocam o delas. Os Omens de Crystallisation escolhem se sai prefixo ou sufixo.", "es-cols") + sec("Alloys (Expedition)", ALLOYS.filter((n) => gd.raw.essences.includes(n)).map(modsCard), "Mesma regra das Perfect: item raro, sai 1 mod aleatório, entra o garantido.", "es-cols")],
    emo: ["Delirium", () => sec("Emoções líquidas (Delirium)", EMOTIONS.map(emoCard), "Têm dois usos. <b>Na joia:</b> numa joia rara, a emoção tira 1 mod aleatório e coloca o que está no card, que depende da cor da joia. <b>No amuleto:</b> três emoções, no Withered Willow do atlas, gravam uma notável da árvore; cada notável tem sua receita. Três iguais viram uma do nível seguinte, na ordem dos cards; as Potent e as Ancient ficam fora dessa troca, e as Ancient não servem pro amuleto. Não se usa emoção em waystone.", "es-grid")],
    cat: ["Catalisadores", () => sec("Catalisadores (Breach)", CATALYSTS.map(catCard), "Dão qualidade a <b>anel e amuleto</b>, e a qualidade aumenta só os mods daquele tipo. A versão Refined, na segunda linha do preço, faz o mesmo <b>em joias</b>. Um tipo substitui o outro.")],
    rest: ["Forgemarks e ossos", () => groups.slice(1).map(([t, ids]) => sec(t, ids.map(card))).join("")],
    omens: ["Omens", () => sec("Omens: mudam o próximo orb", omens)],
  };
  const part = PARTS[S.learnPart] ? S.learnPart : "orbs";
  // com busca, procura em tudo; sem busca, mostra um assunto por vez
  const body = q ? Object.values(PARTS).map(([, f]) => f()).join("") || `<div class="empty">Nada com “${esc(S.learnQ.trim())}”. Tente o nome em inglês, como no jogo.</div>` : PARTS[part][1]();
  return `${tabsHtml()}<section class="anat panel stage"><div class="anat-l"><div class="section-title">Como ler um item</div><div class="anat-item item RARE"><div class="item-head"><div class="slot">raro · ilvl 82</div><div class="name">Seu próximo anel</div></div><div class="anat-m"><div class="am p"><span>Prefixo</span>+95 to maximum Life<small>T3</small></div><div class="am p"><span>Prefixo</span>livre: cabe mais um mod<small></small></div><div class="am p"><span>Prefixo</span>livre<small></small></div><div class="am s"><span>Sufixo</span>+38% to Fire Resistance<small>T2</small></div><div class="am s"><span>Sufixo</span>+12% to Cold Resistance<small>T7</small></div><div class="am s"><span>Sufixo</span>livre<small></small></div></div></div></div>
      <div class="concepts">${CONCEPTS.map(([t, d]) => `<div><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join("")}</div></section>
    <div class="learn-q"><div class="seg" role="group" aria-label="Assunto">${Object.entries(PARTS).map(([k, [l]]) => `<button type="button" class="${!q && k === part ? "on" : ""}" aria-pressed="${!q && k === part}" data-cf="learnPart" data-v="${k}">${l}</button>`).join("")}</div><input type="search" placeholder="Procurar em tudo: vida, crítico, Omen…" value="${esc(S.learnQ)}" data-cfi="learnQ" aria-label="Procurar"></div>
    <div id="cf-learn">${body}</div>
    <div class="divider"><span>Regras da 1.0 que mais confundem</span></div><div class="rules">${RULES.map(([t, d]) => `<div class="stage panel"><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join("")}</div>
    <div class="srcs"><b>Fontes</b> ${[...SOURCES, ...LEARN_SOURCES].map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join(" · ")}</div>`;
}
const ATTACK = CLASS_GROUPS.find(([t]) => t === "Armas de ataque")[1].filter((c) => c !== "Quiver");
const OMEN_PT = { whittling: "O próximo Chaos tira o mod de menor nível.", sinistral_erasure: "O próximo Chaos tira só prefixo.", dextral_erasure: "O próximo Chaos tira só sufixo.", greater_exaltation: "O próximo Exalt coloca 2 mods.", sinistral_exaltation: "O próximo Exalt coloca só prefixo.", dextral_exaltation: "O próximo Exalt coloca só sufixo.", homogenising_exaltation: "O próximo Exalt coloca um mod do mesmo tipo de um que já existe.", sinistral_coronation: "O próximo Regal coloca só prefixo.", dextral_coronation: "O próximo Regal coloca só sufixo.", homogenising_coronation: "O próximo Regal coloca um mod do mesmo tipo de um que já existe.", sinistral_alchemy: "A próxima Alchemy sai com o máximo de prefixos.", dextral_alchemy: "A próxima Alchemy sai com o máximo de sufixos.", greater_annulment: "O próximo Annul tira 2 mods.", sinistral_annulment: "O próximo Annul tira só prefixo.", dextral_annulment: "O próximo Annul tira só sufixo.", light: "O próximo Annul tira só o mod desecrated.", sinistral_crystallisation: "A próxima Alloy, essência Perfect ou corrompida tira só prefixo.", dextral_crystallisation: "A próxima Alloy, essência Perfect ou corrompida tira só sufixo.", blessed: "O próximo Divine mexe só nos implícitos.", sanctification: "O próximo Divine num raro santifica o item: os números variam e ele não aceita mais craft.", corruption: "O próximo Vaal sempre muda alguma coisa.", sinistral_necromancy: "A próxima desecração coloca só prefixo.", dextral_necromancy: "A próxima desecração coloca só sufixo.", sovereign: "A próxima desecração de arma ou joalheria garante um mod de Ulaman.", liege: "A próxima desecração de arma ou joalheria garante um mod de Amanamu.", blackblooded: "A próxima desecração de arma ou joalheria garante um mod de Kurgal.", putrefaction: "Troca todos os mods por até 6 ocultos e corrompe o item.", abyssal_echoes: "Deixa sortear de novo, uma vez, as 3 opções do Poço das Almas." };

// ---------- escolha de base ----------
function pickerHtml() {
  const P = S.picker;
  const pages = [...new Set(gd.bases.filter((b) => b.c === P.cls).map((b) => b.p))];
  const q = P.q.trim().toLowerCase();
  const list = gd.bases.map((b, i) => ({ b, i })).filter(({ b }) => (q ? b.n.toLowerCase().includes(q) : b.c === P.cls && (!P.page || b.p === P.page)) && !/^(Runeforged|Runemastered) /.test(b.n)).sort((a, z) => z.b.dl - a.b.dl || a.b.n.localeCompare(z.b.n)).slice(0, 140);
  return `<h2>Escolher a base</h2><div class="bp"><nav class="bp-nav">${CLASS_GROUPS.map(([t, cs]) => `<div class="bp-g">${t}</div>${cs.filter((c) => gd.bases.some((b) => b.c === c)).map((c) => `<button class="${c === P.cls && !q ? "on" : ""}" data-cf="pcls" data-v="${c}">${CLASS_PT[c]}</button>`).join("")}`).join("")}</nav>
    <div class="bp-main"><div class="bp-top"><input type="search" placeholder="Procurar em todas as bases" value="${esc(P.q)}" data-cfi="pq" aria-label="Procurar base">${pages.length > 1 && !q ? `<div class="seg mini"><button class="${P.page ? "" : "on"}" data-cf="ppage" data-v="">Todas</button>${pages.map((p) => `<button class="${P.page === p ? "on" : ""}" data-cf="ppage" data-v="${p}">${esc(DEF_PT[p.replace(/^(Body_Armours|Boots|Gloves|Helmets)_/, "")] ?? p)}</button>`).join("")}</div>` : ""}</div>
    <div class="bp-grid" id="cf-bases">${list.map(({ b, i }) => `<button class="bp-c ${i === S.base ? "on" : ""}" data-cf="pbase" data-v="${i}">${baseImg(i)}<span><b>${esc(b.n)}</b><small>${esc(q ? baseSub(b) : `cai no nível ${b.dl}`)}</small>${b.im.slice(0, 2).map((m) => `<em>${esc(fmtMod(m))}</em>`).join("")}</span></button>`).join("") || '<div class="empty slim">Nenhuma base com esse nome.</div>'}</div></div></div>`;
}

// ---------- eventos ----------
function setBase(i) {
  S.base = i;
  const fams = families();
  S.conds = S.conds.filter((c) => famOf(c, fams));
  touch();
}
function loadSpec(r) {
  S.base = r.base;
  S.ilvl = r.ilvl;
  S.conds = r.conds.map((c) => ({ ...c }));
  S.basePrice = r.basePrice ?? S.basePrice;
  S.results = null;
  S.err = null;
  S.stale = false;
  save();
}
async function runSearch() {
  const info = infoNow();
  if (!S.conds.length || info.problems.length) return;
  S.err = null;
  S.prog = { done: 0, total: 1, stage: "Preparando a simulação" };
  paint();
  const snap = JSON.stringify([S.base, S.ilvl, S.conds, S.basePrice]);
  try {
    const { results } = await ask({ type: "search", req: { base: S.base, ilvl: S.ilvl, target: { conds: engConds() }, prices: prices() }, range: unknownConds().length > 0 }, (p) => {
      S.prog = p;
      const bar = document.getElementById("cf-bar");
      if (bar) {
        bar.style.width = `${Math.min(100, (p.done / p.total) * 100)}%`;
        document.getElementById("cf-stage").textContent = p.stage;
      }
    });
    S.results = results;
    S.open = 0;
    S.stale = snap !== JSON.stringify([S.base, S.ilvl, S.conds, S.basePrice]);
    S.prog = null;
    paint();
    document.querySelector(".routes")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  } catch (e) {
    S.prog = null;
    if (!e.cancelled) S.err = `O cálculo falhou: ${e.message}`;
    paint();
  }
}
const ACT = {
  ...SHEET_ACT,
  ownstop: () => { const l = L(); l.stopped = true; l.asking = null; save(); },
  ownresume: () => { L().stopped = false; save(); updateOutlook(); },
  ownkeep: (v) => { L().ack = { why: v, spent: L().spent }; save(); },
  ownmore: (v) => { const l = L(); l.budget += Number(v) * (divine() ?? 1); l.ack = null; save(); updateOutlook(); },
  ownspent: (v) => { const l = L(); l.spent = Math.max(0, l.spent + Number(v) * (divine() ?? 1)); save(); updateOutlook(); },
  ownrisk: () => { const l = L(); l.routes = l.risky.routes; l.route = 0; l.risky = null; save(); updateOutlook(); },
  ownprice: () => { document.dispatchEvent(new CustomEvent("codex-price", { detail: L().text })); return false; }, // quem mostra é o overlay
  ownagain: () => { openSheet(L().text); },
  ownend: () => { S.live = null; S.tab = "plan"; save(); },
  learnPart: (v) => { S.learnPart = v; S.learnQ = ""; paint(); },
  tab: (v) => { S.tab = v; save(); if (v === "live" && S.live && !S.live.outlook) updateOutlook(); if (v === "profit" && !S.saved) loadSaved(); },
  recipe: (v) => { const r = RECIPES.find((x) => x.id === v); loadSpec({ base: gd.findBase(r.base), ilvl: r.ilvl, conds: recipeConds(r) }); },
  rm: (v) => { S.conds.splice(Number(v), 1); touch(); },
  pick: (_, d) => {
    const f = families().find((x) => x.key === d.k);
    const t = Number(d.t);
    const i = S.conds.findIndex((c) => c.norm === f.norm && c.side === f.side && c.family === f.family);
    if (i >= 0 && S.conds[i].minTier === t) S.conds.splice(i, 1);
    else if (i >= 0) S.conds[i].minTier = t;
    else S.conds.push({ family: f.family, norm: f.norm, side: f.side, minTier: t });
    touch();
  },
  open: (v) => { S.open = S.open === Number(v) ? -1 : Number(v); },
  search: () => { runSearch(); return false; },
  cancel: () => { stopWorker(); S.prog = null; },
  reprice: async () => { await ctx.loadEconomy(true); if (S.results) S.stale = true; },
  base: () => { S.picker = { cls: B().c, q: "", page: null }; ctx.showModal(pickerHtml(), "craft-modal"); return false; },
  pcls: (v) => { S.picker = { cls: v, q: "", page: null }; ctx.showModal(pickerHtml(), "craft-modal"); return false; },
  ppage: (v) => { S.picker.page = v || null; ctx.showModal(pickerHtml(), "craft-modal"); return false; },
  pbase: (v) => { setBase(Number(v)); ctx.hideModal(); },
  start: async (v) => {
    if (S.live && !S.live.done && S.live.hist.length && !(await ctx.askConfirm("Já existe um craft em andamento. Começar este apaga o progresso do outro.", { title: "Trocar de craft?", okText: "Começar este" }))) return false;
    startLive(Number(v));
    return false;
  },
  save: async (v) => {
    const title = await ctx.askText("Nome do craft", `${B().n} · ${S.conds.length} mods`);
    if (!title) return false;
    await ctx.api("/api/crafts", { method: "POST", body: { title, plan: { base: B().id, ilvl: S.ilvl, conds: S.conds, basePrice: S.basePrice, route: S.results[Number(v)].params } } });
    S.saved = await ctx.api("/api/crafts");
    ctx.alertBox("Craft salvo. Ele aparece em Craftar ou comprar.", "info", 3500);
    return false;
  },
  use: () => { useIt(); return false; },
  sim: () => { simulate(); return false; },
  unask: () => { L().asking = null; },
  came: (v) => {
    const i = Number(v);
    advance((it, step) => {
      const r = E.rollValues(gd, i);
      if (step.rarity) it.rarity = step.rarity;
      if (step.t === "forge") {
        r.fr = 1;
        it.mods[it.mods.findIndex((x) => x.fm && x.side === step.side)] = r;
      } else if (step.t === "reveal") {
        r.ds = 1;
        it.mods[it.mods.findIndex((x) => x.un)] = r;
      } else it.mods.push(r);
    });
    return false;
  },
  lock: (_, d) => { advance((item) => { item.mods[Number(d.v)].fr = 1; }); return false; },
  gone: (v) => { advance((it) => it.mods.splice(Number(v), 1)); return false; },
  bone: (v) => { advance((it) => it.mods.push({ m: -1, v: [], un: 1, side: Number(v), ml: /^ancient/.test(L().asking.a.c) ? 40 : undefined })); return false; },
  undo: () => { const h = L().hist.pop(); if (h?.prev) Object.assign(L(), { item: h.prev, spent: h.spent, bases: h.bases, route: h.route, done: false, asking: null }); save(); updateOutlook(); },
  scrap: () => { commit({ c: "rebase" }, E.newItem(gd, L().item.base, L().item.ilvl)); return false; },
  again: () => { const l = L(); Object.assign(l, { item: E.newItem(gd, l.item.base, l.item.ilvl), spent: l.basePrice, bases: 1, hist: [], done: false, asking: null, seed: E.randomSeed(), nonce: 0 }); save(); updateOutlook(); },
  quit: async () => { if (L().hist.length && !L().done && !(await ctx.askConfirm("O progresso e o histórico deste craft serão apagados.", { title: "Encerrar o craft?", okText: "Encerrar", danger: true }))) return false; S.live = null; S.tab = "plan"; save(); },
  opts: () => { L().optsOpen = !L().optsOpen; return "native"; },
  calc: (v) => { calc(v); return false; },
  pf: (v) => { S.pf = v; },
  calcall: async () => { for (const r of pfShown()) { if (S.tab !== "profit" || ctx.state.view !== "craft") break; await calc(r.id); } return false; },
  load: (v) => { loadSpec(profitRows().find((r) => r.id === v)); S.tab = "plan"; },
  del: async (v) => { if (!(await ctx.askConfirm("Apagar este craft salvo?", { okText: "Apagar", danger: true }))) return false; await ctx.api(`/api/crafts/${v}`, { method: "DELETE" }); S.saved = await ctx.api("/api/crafts"); },
};
const loadSaved = () => ctx.api("/api/crafts").then((l) => { S.saved = l; repaintIf("profit"); }).catch((e) => { S.saved = []; ctx.alertBox(e.message); });

export function initCraft(c) {
  ctx = c;
  Object.defineProperty(S, "league", { value: () => ctx.state.league, enumerable: false });
  initSheet({ S, gd: () => gd, eng: () => eng, esc, money, pct, icon, prices, divine, ask, api: (...a) => ctx.api(...a), save, stopWorker, start: startOwn, marketMod, keptMod, repaint: () => { if (ctx.state.view === "craft" && S.tab === "live") paint(); } });
  document.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-cf]");
    if (!t || t.disabled) return;
    try {
      const r = await ACT[t.dataset.cf]?.(t.dataset.v, t.dataset);
      if (r !== false && r !== "native") paint();
    } catch (err) {
      ctx.alertBox(err.message);
    }
  });
  document.addEventListener("input", (e) => {
    const k = e.target.dataset?.cfi;
    if (!k || !gd) return;
    const v = e.target.value;
    if (k === "q") { S.q = v; document.getElementById("cf-pool").innerHTML = poolHtml(); }
    else if (k === "addQ") { S.addQ = v; const tmp = document.createElement("div"); tmp.innerHTML = askHtml(); document.getElementById("cf-ask").innerHTML = tmp.querySelector("#cf-ask").innerHTML; }
    else if (k === "learnQ") { S.learnQ = v; const tmp = document.createElement("div"); tmp.innerHTML = learnHtml(); document.getElementById("cf-learn").innerHTML = tmp.querySelector("#cf-learn").innerHTML; document.querySelector(".learn-q .seg").innerHTML = tmp.querySelector(".learn-q .seg").innerHTML; }
    else if (k === "pq") { S.picker.q = v; const tmp = document.createElement("div"); tmp.innerHTML = pickerHtml(); document.getElementById("cf-bases").innerHTML = tmp.querySelector("#cf-bases").innerHTML; }
  });
  document.addEventListener("change", (e) => {
    const k = e.target.dataset?.cfi;
    if (!["ilvl", "basePrice", "budget"].includes(k) || !gd) return;
    const v = Number(e.target.value);
    if (k === "ilvl") S.ilvl = Math.min(100, Math.max(1, Math.round(v) || 1));
    else S[k] = Math.max(0, v || 0);
    if (k === "budget") save();
    else touch();
    later(paint);
  });
  document.addEventListener("paste", (e) => {
    const text = e.clipboardData?.getData("text") ?? "";
    if (!/^Item Class:|Rarity:/m.test(text)) return;
    if (pasteItem(text)) e.preventDefault();
  });
}
let painted = false;
function paint() {
  if (ctx.state.view !== "craft") return;
  const c = document.getElementById("content");
  const html = { plan: planHtml, live: liveHtml, profit: profitHtml, learn: learnHtml }[S.tab]();
  // guarda a rolagem das listas internas: trocar um tier não pode jogar a lista pro topo
  const keep = [...c.querySelectorAll(".fam-list,.ask-list,.rec-row")].map((x) => [x.scrollTop, x.scrollLeft]);
  keepFocus(c, ["cfi"], () => (c.innerHTML = `<div class="craft">${html}</div>`));
  c.querySelectorAll(".fam-list,.ask-list,.rec-row").forEach((x, i) => keep[i] && ([x.scrollTop, x.scrollLeft] = keep[i]));
  painted = true;
}
export async function renderCraft() {
  if (!gd || !ctx.state.economy) {
    if (!painted) document.getElementById("content").innerHTML = '<div class="empty panel"><span class="spinner"></span> carregando os mods do jogo…</div>';
    try {
      await ensure();
    } catch (e) {
      document.getElementById("content").innerHTML = `<div class="empty panel">${esc(e.message)}</div>`;
      return;
    }
  }
  if (S.tab === "profit" && !S.saved) loadSaved();
  if (S.tab === "live" && S.live && !S.live.outlook) updateOutlook();
  paint();
}
export const craftLive = () => !!(S.live && !S.live.done && S.tab === "live" && ctx.state.view === "craft");

// ---------- overlay do aplicativo ----------
export const craftReady = async () => { await ensure(); if (S.live && !S.sheet && !S.live.outlook) updateOutlook(); };
export const craftPotential = async (text, wants) => { await ensure(); return potential(gd, text, { wants }); };
export const craftBusy = () => !!(L() && !L().done && !L().stopped && L().hist.length);
export { sheetWants as craftWants };
let taking = false;
export const craftOpening = () => { taking = true; };
let craftKey = "Ctrl+F3";
export const setCraftKey = (k) => { craftKey = k ?? ""; };
/** Atalho ou botão: abre a ficha deste item. */
export async function craftTake(text, wants) { try { await ensure(); openSheet(text, wants); } finally { taking = false; } S.tab = "live"; save(); if (ctx.state.view === "craft") paint(); return S.sheet; }
// Continua o item que a pessoa já tem: acha a rota a partir dele e abre o passo a passo.
export async function craftFromItem(pot, onProgress) {
  await ensure();
  const conds = condsOf(pot);
  const item = pot.item;
  const { results } = await ask({ type: "search", req: { base: item.base, ilvl: item.ilvl, target: { conds }, prices: prices(), start: item, maxMs: 6000, finalRuns: 300, finalMs: 1200 } }, onProgress);
  if (!results.length) throw new Error("Esse alvo é raro demais. Tire um dos mods e tente de novo.");
  const fresh = await ask({ type: "outlook", item: E.newItem(gd, item.base, item.ilvl), target: { conds }, params: results.slice(0, 4).map((r) => r.params), prices: prices(), runs: 260 });
  const restart = Math.min(...fresh.list.filter((x) => !x.missing.length).map((x) => x.expected), Infinity) + S.basePrice;
  Object.assign(S, { base: item.base, ilvl: item.ilvl, conds, results: null, err: null, stale: false, tab: "live" });
  S.live = { version: gd.version, title: `${pot.base} · ${conds.length} mods`, conds, item: E.cloneItem(item), routes: results.slice(0, 4).map((r) => r.params), route: 0, restart: Number.isFinite(restart) ? restart : null, budget: S.budget, basePrice: S.basePrice, spent: 0, bases: 1, hist: [], outlook: null, asking: null, done: false, seed: E.randomSeed(), nonce: 0, unknown: unknownConds(conds, item.base).map((x) => x.norm) };
  save();
  if (ctx.state.view === "craft") paint();
  updateOutlook();
}
const condName = (c) => (c.any ? `Mais um ${c.side === "prefix" ? "prefixo" : "sufixo"}: ${c.any.map((x) => nm(x.norm).replace(/^[+#%\s]+(increased |to )?/, "")).slice(0, 4).join(", ")}${c.any.length > 4 ? "…" : ""}` : nm(c.norm));
const condTier = (c) => (c.any ? "" : c.minTier === 1 ? "T1" : `T${c.minTier}+`);
// cada mod do item só conta pra um alvo: dois "mais um prefixo" pedem dois mods diferentes
function goalState(l = L()) {
  const open = new Set(assign(gd, l.item, liveInfos()).unmet.map((u) => u.cond));
  return l.conds.map((c) => ({ c, ok: !open.has(c) }));
}
const goalsHtml = (l) => `<div class="ov-goals">${goalState(l).map(({ c, ok }) => `<div class="goal ${ok ? "ok" : ""}"><i>${ok ? "✓" : ""}</i><span>${condName(c)}</span><small>${condTier(c)}</small></div>`).join("")}</div>`;
function stepHtml(next) {
  const l = L(), c = eng.byId.get(next.c), x = explain(next.c, c.name), mark = next.p !== undefined && c.interactiveMod ? l.item.mods[next.p] : null;
  const cost = [c.name, ...(next.o ?? []).map((o) => E.OMEN_BY_ID.get(o).name)].reduce((t, n) => t + (E.priceOf(prices(), n) ?? 0), 0), risk = l.own ? E.riskOf(gd, l.item, liveInfos(), next) : 0;
  return `${(next.o ?? []).map((i) => E.OMEN_BY_ID.get(i)).map((om) => `<div class="ov-step">${icon(om.name)}<div><b>Ative antes: ${esc(om.name)}</b><p>${esc(omenWhy(om.id))}</p></div></div>`).join("")}
    <div class="ov-step main">${icon(next.c === "rebase" ? "Fresh base" : c.name, "xl")}<div><b>${next.c === "rebase" ? "Descarte e pegue outra base" : next.c === "reforge" ? "Reforje na bancada do Varric" : next.c === "reveal" ? "Revele no Poço das Almas" : `Use ${esc(c.name)}`}</b><p>${esc(x.what)}${l.own && cost ? ` Este passo custa ${money(cost, { small: true })}` : ""}</p></div></div>
    ${mark ? `<p class="ov-sub"><b>Marque este mod:</b> ${esc(E.modLines(gd, mark).join(" / "))}</p>` : ""}${next.c === "reveal" ? `<p class="ov-sub"><b>Escolha, se aparecer:</b> ${flat(goalState(l).filter((g) => !g.ok).map((g) => g.c)).map((c2) => nm(c2.norm)).join(", ")}</p>` : ""}${risk ? `<div class="warn-box">${pct(risk)} de chance de tirar um mod bom.</div>` : ""}`;
}
function ownHtml() {
  const l = L(), o = l.outlook, left = l.budget - l.spent;
  const bar = `<div class="own-b"><div><i style="width:${Math.min(100, (l.spent / l.budget) * 100)}%" class="${l.spent / l.budget >= 0.75 ? "hot" : ""}"></i></div><span>Gasto <b>${money(l.spent, { small: true })}</b></span><span>de <b>${money(l.budget, { small: true })}</b></span>${l.done || l.stopped ? "" : `<em title="Usou outra moeda ou pagou outro preço? Acerte aqui.">acertar <button type="button" data-cf="ownspent" data-v="-1" aria-label="Gastei 1 div a menos">−</button><button type="button" data-cf="ownspent" data-v="1" aria-label="Gastei 1 div a mais">+</button></em>`}</div>`;
  const head = `<div class="sh-h"><h3 class="r-${l.item.rarity}">${esc(l.name ?? gd.bases[l.item.base].n)}</h3><p class="ov-sub">${esc(l.goal)}${l.value ? ` · pronto, pedem ${money(l.value, { small: true })}` : ""}</p></div>${bar}`;
  const sell = window.codexApp?.overlay ? '<button type="button" class="btn small" data-cf="ownprice">Ver quanto pedem nele agora</button>' : "";
  if (l.done) return `${head}<div class="verdict ok"><b>Meta alcançada!</b> Pare aqui e venda, ou suba a meta com o que sobrou.</div>${goalsHtml(l)}<div class="gate-b">${sell}<button type="button" class="btn small gold" data-cf="ownagain">Melhorar mais</button></div><button type="button" class="linkish sh-x" data-cf="ownend">Encerrar</button>`;
  if (l.stopped) return `${head}<div class="verdict mid"><b>Você parou aqui.</b> Sobraram ${money(Math.max(0, left), { small: true })} do que separou.</div>${goalsHtml(l)}<div class="gate-b">${sell}<button type="button" class="btn small ghost" data-cf="ownresume">Voltar ao craft</button></div><button type="button" class="linkish sh-x" data-cf="ownend">Encerrar</button>`;
  const next = nextOf(), g = !l.recalc && gate(l);
  const stats = o && !o.error ? `<div class="ov-cost three ${l.recalc ? "calc" : ""}"><span>Chance com o que sobra<b>${o.chance > 0.99 ? "&gt;99%" : pct(o.chance)}</b></span><span>Falta gastar, em média<b>${money(o.avg, { small: true })}</b></span></div>` : o?.error ? `<div class="warn-box">Não consegui recalcular: ${esc(o.error)}</div>` : '<p class="ov-sub"><span class="spinner"></span> calculando a partir do item atual…</p>';
  const lost = l.lostMods.length ? `<p class="own-lost">Saiu do item: ${l.lostMods.map(nm).join(", ")}</p>` : "";
  if (g) return `${head}${lost}${stats}${gateHtml(g)}${l.risky && g.why === "dead" ? `<p class="ov-tip">Sem arriscar, acabou. Aceitando risco ainda há ${pct(l.risky.chance)} de chance, com ${pct(l.risky.lose)} de perder um mod bom.</p><button type="button" class="btn small" data-cf="ownrisk">Arriscar</button>` : ""}${goalsHtml(l)}`;
  return `${head}${lost}${next && o ? stepHtml(next) : ""}${stats}${goalsHtml(l)}<p class="ov-tip">Usou? Aperte <kbd>Ctrl</kbd>+<kbd>C</kbd> no item: o próximo passo aparece aqui.</p><div class="gate-b"><button type="button" class="btn small ghost" data-cf="ownstop">Parar aqui</button>${l.hist.at(-1)?.prev ? '<button type="button" class="btn small ghost" data-cf="undo">Desfazer leitura</button>' : ""}</div>`;
}
export function craftOverlay() {
  const l = L();
  if (taking) return '<p class="ov-empty"><span class="spinner"></span> lendo o item…</p>';
  if (S.sheet) return sheetHtml();
  if (l?.own) return ownHtml();
  if (!l) return '<p class="ov-empty">Nenhum craft em andamento. Achou um item bom? Passe o mouse nele, aperte <kbd>Ctrl</kbd>+<kbd>C</kbd> e depois ' + (craftKey ? craftKey.split("+").map((k) => `<kbd>${esc(k)}</kbd>`).join("+") : "<b>Craftar este item</b>") + '. Pra fazer do zero, use Craft → Planejar no Codex.</p>';
  const next = l.done ? null : nextOf();
  const good = goodSet();
  const goals = goalsHtml(l);
  const head = `<p class="ov-sub">${esc(gd.bases[l.item.base].n)} · ${good.size} de ${l.conds.length} no item · gasto ${money(l.spent, { small: true })}</p>`;
  if (l.done) return `${head}<div class="verdict ok"><b>Item pronto!</b> Todos os mods do alvo estão nele.</div>${goals}`;
  if (!next) return `${head}<div class="verdict bad"><b>Não dá mais pra terminar este item.</b><button class="btn small" data-cf="scrap">Descartar e recomeçar</button></div>${goals}`;
  const c = eng.byId.get(next.c);
  const x = explain(next.c, c.name);
  const mark = next.p !== undefined && c.interactiveMod ? l.item.mods[next.p] : null;
  const o = l.outlook;
  const brick = o && !o.error && !o.none && !l.recalc && l.restart && o.expected > l.restart * 1.05 && l.item.rarity !== "normal" && next.c !== "rebase";
  const cost = o && Number.isFinite(o.expected) ? `<div class="ov-cost ${l.recalc ? "calc" : ""}"><span>Falta gastar, em média<b>${money(o.expected, { small: true })}</b></span>${l.restart ? `<span>Fazer do zero<b>${money(l.restart, { small: true })}</b></span>` : ""}</div>${l.unknown?.length ? `<p class="ov-tip">Ninguém mediu a chance de ${l.unknown.map(nm).join(" nem de ")}: o custo é uma aproximação.</p>` : ""}` : "";
  return `${head}${(next.o ?? []).map((i) => E.OMEN_BY_ID.get(i)).map((om) => `<div class="ov-step">${icon(om.name)}<div><b>Ative antes: ${esc(om.name)}</b><p>${esc(omenWhy(om.id))}</p></div></div>`).join("")}
    <div class="ov-step main">${icon(next.c === "rebase" ? "Fresh base" : c.name, "xl")}<div><b>${next.c === "rebase" ? "Descarte e pegue outra base" : next.c === "reforge" ? "Reforje na bancada do Varric" : next.c === "reveal" ? "Revele no Poço das Almas" : `Use ${esc(c.name)}`}</b><p>${esc(x.what)}</p></div></div>
    ${mark ? `<p class="ov-sub"><b>Marque este mod:</b> ${esc(E.modLines(gd, mark).join(" / "))}</p>` : ""}
    ${brick ? '<div class="verdict bad"><b>Este item já é brick.</b> Terminar daqui custa mais que recomeçar.<button class="btn small" data-cf="scrap">Descartar e recomeçar</button></div>' : ""}
    ${cost}${goals}<p class="ov-tip">Usou? Aperte <kbd>Ctrl</kbd>+<kbd>C</kbd> no item: o próximo passo aparece aqui.</p>`;
}
export async function craftAct(d) {
  if ((await ACT[d.cf]?.(d.v, d)) !== false) paint();
}
