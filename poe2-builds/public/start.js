// Abas Começo (etapas com medição) e Meta (ranking das mecânicas com relato e o seu número).
import { HABITS, STAGES, START_SRC } from "./start-data.js";
import { CHECKED, STRATS, TIER_PT } from "./juice-data.js";
let x = null; // { S, esc, n1, save, paint, ctx, summarize, pic, priceOf, money, measured, tabsHtml }
let H = null, asked = 0;
export const initStart = (o) => (x = o);
const WEEK = 7 * 864e5;
export const startStale = () => { H = null; asked = 0; };
function character() {
  if (!asked) { asked = 1; x.ctx.api("/api/history").then((r) => (H = r.list ?? [])).catch(() => (H = [])).finally(() => { if (x.S.tab === "start") x.paint(); }); }
  return H?.at(-1) ?? null;
}
const deathsOf = (l) => { const k = l.filter((s) => s.deaths != null); const maps = k.reduce((t, s) => t + s.maps, 0); return { maps, n: k.reduce((t, s) => t + s.deaths, 0) }; };
/** Tudo que dá pra medir sem perguntar: do personagem e das sessões de farm. */
export function measureAll({ farm, hist, active, now = Date.now(), summarize }) {
  const me = hist?.at(-1) ?? null, [fire, cold, light, chaos] = me?.res ?? [];
  const all = farm.length ? summarize(farm) : null;
  const by = new Map();
  for (const s of farm) by.set(s.strategy, [...(by.get(s.strategy) ?? []), s]);
  const top = [...by].map(([id, l]) => [id, summarize(l)]).sort((a, b) => b[1].maps - a[1].maps)[0] ?? null;
  const act = active && by.has(active) ? summarize(by.get(active)) : null;
  const timed = farm.filter((s) => s.minutes > 0), hours = timed.reduce((t, s) => t + s.minutes, 0) / 60;
  const d = deathsOf(farm), d15 = deathsOf(farm.filter((s) => s.tier >= 15));
  const same = (hist ?? []).filter((h) => h.skill === me?.skill && h.engine === me?.engine && h.dps);
  const old = same.filter((h) => now - Date.parse(h.at) >= WEEK).at(-1) ?? same[0];
  const grow = me && old && old !== me && now - Date.parse(me.at) < WEEK ? { dps: (me.dps - old.dps) / old.dps, ehp: old.ehp ? (me.ehp - old.ehp) / old.ehp : 0 } : null;
  const roi = all?.cost > 0 ? all.gain / all.cost : null;
  const per10 = (v) => (v.maps ? (v.n / v.maps) * 10 : null);
  const res = (v) => ({ ok: v == null ? null : v >= 75, v: v == null ? "sem personagem" : `${v}%` });
  const maps = (n) => ({ ok: !act ? (active ? false : null) : act.maps >= n, v: `${act?.maps ?? 0} de ${n}` });
  const safe = (v) => ({ ok: v.maps < 10 ? null : per10(v) <= 1, v: v.maps < 10 ? `${v.maps} de 10 mapas` : `${per10(v).toFixed(1).replace(".", ",")} a cada 10` });
  return {
    checks: {
      fire: res(fire), cold: res(cold), light: res(light), chaos: { ok: chaos == null ? null : chaos > 0, v: chaos == null ? "sem personagem" : `${chaos}%` },
      deaths10: safe(d), t15: safe(d15), active: { ok: !!active, v: "" }, maps10: maps(10), maps30: maps(30),
      profit: { ok: act ? act.net > 0 : null, v: act ? "" : "sem medição" }, roi: { ok: roi == null ? null : roi >= 2, v: roi == null ? "sem gasto lançado" : `volta ${roi.toFixed(1).replace(".", ",")}` },
      two: { ok: by.size >= 2, v: `${by.size} de 2` }, power: { ok: grow ? grow.dps > 0.005 || grow.ehp > 0.005 : null, v: grow ? "" : "sem dado da semana" },
    },
    nums: { mapsHour: hours ? timed.reduce((t, s) => t + s.maps, 0) / hours : null, deaths: per10(d), power: grow?.dps ?? null, focus: top && all ? { id: top[0], maps: top[1].maps, share: top[1].maps / Math.max(1, all.maps) } : null, roi },
  };
}
const stateOf = (c, m, marks) => (c.auto ? m.checks[c.auto] : { ok: marks[c.id] ? true : false, v: "" });
export const stageNow = (m, marks) => { const i = STAGES.findIndex((s) => s.checks.some((c) => stateOf(c, m, marks).ok !== true)); return i < 0 ? STAGES.length - 1 : i; };
const go = (g) => `<button type="button" class="linkish" data-jc="goto" data-v="${x.esc(JSON.stringify(g))}">${x.esc(g.label)}</button>`;

export function startHtml() {
  const { S, esc, n1, pic } = x;
  character();
  const marks = (S.marks ??= {}), m = measureAll({ farm: S.farm ?? [], hist: H, active: S.active, summarize: x.summarize });
  const now = stageNow(m, marks), at = STAGES.findIndex((s) => s.id === S.stage) >= 0 ? STAGES.findIndex((s) => s.id === S.stage) : now, st = STAGES[at];
  const count = (s) => s.checks.filter((c) => stateOf(c, m, marks).ok === true).length;
  const row = (c) => {
    const r = stateOf(c, m, marks);
    const mark = r.ok === true ? "✓" : r.ok === false && c.auto ? "✕" : "";
    const body = `<i>${mark}</i><span>${esc(c.t)}${c.codex ? '<em title="Critério do Codex, não de um guia">critério nosso</em>' : ""}</span>`;
    return `<li class="${r.ok === true ? "ok" : c.auto && r.ok === false ? "no" : ""}">${c.auto ? `<div class="ck">${body}</div>` : `<button type="button" class="ck" data-jc="mark" data-v="${c.id}" aria-pressed="${!!marks[c.id]}">${body}</button>`}<b>${esc(r.v)}</b>${c.go && r.ok !== true ? go(c.go) : ""}</li>`;
  };
  const N = m.nums, rec = st.strat ? STRATS.find((s) => s.id === st.strat) : null;
  const val = { mapsHour: N.mapsHour == null ? null : n1(N.mapsHour), deaths: N.deaths == null ? null : n1(N.deaths), power: N.power == null ? null : `${N.power >= 0 ? "+" : "−"}${n1(Math.abs(N.power) * 100, 0)}%`, focus: N.focus ? `${n1(N.focus.maps, 0)} <small>${n1(N.focus.share * 100, 0)}% do total</small>` : null, roi: N.roi == null ? null : n1(N.roi) };
  return `${x.tabsHtml()}<section class="stage panel sg-top"><div class="sg-head"><div><h2>Do primeiro mapa ao farm de verdade</h2><p>Seis etapas. Você passa pra próxima quando os números mostram que dá, não quando o vídeo manda.</p></div><button class="btn gold" data-jc="session" data-v="${S.active ?? st.strat ?? "expedicao"}">${S.session ? "Ver a medição aberta" : "Medir meus próximos mapas"}</button></div>
    <ol class="sg-line">${STAGES.map((s, i) => `<li class="${i < now ? "done" : i === now ? "now" : ""} ${i === at ? "on" : ""}"><button type="button" data-jc="stage" data-v="${s.id}" aria-current="${i === at}"><i>${i < now ? "✓" : i + 1}</i><b>${esc(s.name)}</b><small>${esc(s.tier)} · ${count(s)} de ${s.checks.length}</small></button></li>`).join("")}</ol></section>
    <div class="sg-grid"><section class="stage panel"><div class="section-title">${esc(st.name)}${at === now ? ' <span class="sg-here">você está aqui</span>' : ""}</div><p class="lead">${esc(st.goal)}</p>
      <h4>Pronto quando</h4><ul class="sg-ck">${st.checks.map(row).join("")}</ul>
      ${H && !H.length && st.checks.some((c) => ["fire", "chaos"].includes(c.auto)) ? '<p class="muted small">Importe seu personagem no alto da tela e as resistências se conferem sozinhas.</p>' : ""}</section>
    <section class="stage panel"><div class="section-title">O que fazer</div><ol class="how">${st.todo.map((t) => `<li>${esc(t)}</li>`).join("")}</ol><h4 class="bad-txt">Evite</h4><ul class="errs">${st.avoid.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      ${rec ? `<button type="button" class="sg-rec" data-jc="openstrat" data-v="${rec.id}">${pic(rec.icon)}<span><small>Farm que combina com esta etapa</small><b>${esc(rec.name)}</b></span><em>Abrir</em></button>` : ""}</section></div>
    <section class="stage panel"><div class="section-title">O que faz alguém como o Fubgun enriquecer, e o seu número</div><p class="muted small">Cada hábito tem uma medida. Os seus números saem das sessões do Meu farm e da evolução do personagem.</p>
      <div class="hb">${HABITS.map((h) => `<div class="hb-r"><div><b>${esc(h.t)}</b><p>${esc(h.how)}</p></div><div class="hb-m"><small>${esc(h.m)}</small><b>${val[h.k] ?? "—"}</b>${val[h.k] == null ? `<small>${h.k === "power" ? "atualize o personagem durante a semana" : h.k === "roi" ? "lance o gasto na sessão" : "meça uma sessão"}</small>` : ""}</div></div>`).join("")}</div></section>
    <div class="srcs"><b>Fontes</b> conferidas em ${CHECKED}: ${START_SRC.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join(" · ")}. O que está marcado “critério nosso” é régua do Codex pra você saber a hora de avançar.</div>`;
}

const rateTxt = (m, n1) => (!m.rate ? null : m.rate[0] === m.rate[1] ? n1(m.rate[0], 0) : `${n1(m.rate[0], 0)} a ${n1(m.rate[1], 0)}`);
export const tierHtml = (t) => `<span class="tier t${t}" title="${TIER_PT[t]}">${t}</span>`;
export const riskHtml = (r) => (r ? `<span class="risk r${r}" title="Risco de morrer: ${r} de 5" aria-label="Risco ${r} de 5">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= r ? "on" : ""}"></i>`).join("")}</span>` : '<span class="muted small">sem nota</span>');
const ORDER = { S: 0, A: 1, B: 2, C: 3 };
export function metaHtml() {
  const { S, esc, n1, pic } = x;
  const div = x.priceOf("Divine Orb");
  const mine = (s) => { const m = x.measured(s.id); return m?.perHour != null && div ? { h: m.perHour / div, maps: m.maps } : m ? { h: null, maps: m.maps } : null; };
  const hi = (s) => s.meta.rate?.[1] ?? -1;
  const how = S.metaSort ?? "tier";
  const by = { tier: (a, b) => ORDER[a.meta.tier] - ORDER[b.meta.tier] || hi(b) - hi(a), risk: (a, b) => (a.meta.risk ?? 9) - (b.meta.risk ?? 9) || hi(b) - hi(a), mine: (a, b) => (mine(b)?.h ?? -1e9) - (mine(a)?.h ?? -1e9) || ORDER[a.meta.tier] - ORDER[b.meta.tier] }[how];
  const max = Math.max(...STRATS.map(hi));
  const list = [...STRATS].sort(by);
  return `${x.tabsHtml()}<section class="stage panel"><div class="sg-head"><div><h2>O que está rendendo agora</h2><p>Todas as mecânicas, com o que os jogadores mediram entre 17 e 24/12 e o que você mediu.</p></div><div class="seg" role="group" aria-label="Ordenar">${[["tier", "Melhor agora"], ["risk", "Menor risco"], ["mine", "O que eu medi"]].map(([k, l]) => `<button type="button" class="${how === k ? "on" : ""}" aria-pressed="${how === k}" data-jc="metasort" data-v="${k}">${l}</button>`).join("")}</div></div>
    <div class="mt"><div class="mt-h"><span></span><span>Mecânica</span><span>Relato, em Divines por hora</span><span>Pra começar</span><span>Risco</span><span>Você</span></div>
    ${list.map((s) => { const m = s.meta, r = rateTxt(m, n1), me = mine(s); return `<button type="button" class="mt-r" data-jc="openstrat" data-v="${s.id}">${tierHtml(m.tier)}<span class="mt-n">${pic(s.icon)}<span><b>${esc(s.name)}${m.up ? `<i class="${m.up > 0 ? "up" : "down"}" title="${m.up > 0 ? "Subindo" : "Caindo"} esta semana">${m.up > 0 ? "▲" : "▼"}</i>` : ""}</b><small>${esc(s.build)}</small></span></span>
      <span class="mt-v">${r ? `<b>${r}</b><i class="mt-b"><u style="left:${(Math.min(m.rate[0], m.rate[1] - 0.8) / max) * 100}%;right:${100 - (m.rate[1] / max) * 100}%"></u></i>` : '<b class="none">sem número por hora</b>'}<small>${m.by ? `${esc(m.by)}, ${esc(m.sample)}, ${esc(m.at)}` : "ninguém publicou medição"}</small></span>
      <span class="mt-c">${esc(m.cost)}</span><span>${riskHtml(m.risk)}</span><span class="mt-me">${me ? `<b>${me.h == null ? "sem tempo" : n1(me.h)}</b><small>${n1(me.maps, 0)} mapas${me.maps < 10 ? ", pouco" : ""}</small>` : "<small>não medi</small>"}</span></button>`; }).join("")}</div>
    <p class="muted small">Relato é de criador com personagem pronto e mapa preparado; o seu começa mais baixo. Serve pra ordenar, não pra prometer. Onde ninguém publicou número ou risco, a tela diz: não estimamos.</p></section>
    <div class="srcs"><b>Fontes</b> conferidas em ${CHECKED}: <a href="https://vtomes.com/poe2/guides/1-0-farming-tier-list/" target="_blank" rel="noopener">VTomes: tier list com medições (25/12)</a> · <a href="https://farmofexile.com/poe2/news/what-to-farm-in-path-of-exile-2" target="_blank" rel="noopener">Farm of Exile: lucro e risco (23/12)</a>.</div>`;
}
/** Bloco do relato dentro da estratégia, ao lado do que a pessoa mediu. */
export function metaBox(s) {
  const { esc, n1 } = x, m = s.meta, r = rateTxt(m, n1), div = x.priceOf("Divine Orb"), me = x.measured(s.id);
  const mine = me?.perHour != null && div ? me.perHour / div : null;
  return `<section class="stage panel mb"><div class="mb-t">${tierHtml(m.tier)}<div><b>${TIER_PT[m.tier]}</b><p>${esc(m.note)}</p></div></div><dl><div><dt>Relato</dt><dd>${r ? `${r} div/h` : m.sample ? esc(m.sample) : "sem número"}</dd><small>${r ? `${esc(m.by)}, ${esc(m.sample)}, ${esc(m.at)}` : m.by ? `${esc(m.by)}, ${esc(m.at)}` : "ninguém publicou"}</small></div><div><dt>Você</dt><dd class="${mine == null ? "" : mine > 0 ? "ok-txt" : "bad-txt"}">${mine == null ? "não medi" : `${n1(mine)} div/h`}</dd><small>${me ? `${n1(me.maps, 0)} mapas` : "abra a medição antes do mapa"}</small></div><div><dt>Pra começar</dt><dd class="sm">${esc(m.cost)}</dd></div><div><dt>Risco</dt><dd>${riskHtml(m.risk)}</dd></div></dl></section>`;
}
