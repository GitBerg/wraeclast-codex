// Modo campanha: o que mudar no seu nível, com as gemas da etapa. A página Temporada e o overlay usam a mesma conta.
const who = (s) => `${s?.me?.source?.character ?? s?.me?.className ?? ""}`;
/** Nível de agora: o do personagem lido, ou o que a pessoa acertou depois disso. */
export const levelOf = (s) => { const real = s?.me?.level ?? 1; let v = null; try { v = JSON.parse(localStorage.getItem("codexNivel")); } catch {} return v?.k === who(s) && v.n > real ? v.n : real; };
export const setLevel = (s, n) => { try { localStorage.setItem("codexNivel", JSON.stringify({ k: who(s), n: Math.max(1, Math.min(100, n)) })); } catch {} };
const groupsAt = (build, i) => (build.skillSets[Math.min(i, build.skillSets.length - 1)]?.groups ?? []).filter((g) => g.enabled !== false).map((g) => ({ a: g.gems.filter((x) => !x.support && x.enabled !== false).map((x) => x.name), s: g.gems.filter((x) => x.support && x.enabled !== false).map((x) => x.name) })).filter((g) => g.a.length);
export function stageDiff(now, next) {
  const by = (l) => new Map(l.map((g) => [g.a.join(" + "), g.s]));
  const A = by(now), B = by(next), out = { add: [], drop: [], sup: [] };
  for (const [k, s] of B) {
    if (!A.has(k)) { out.add.push({ k, s }); continue; }
    const p = A.get(k), plus = s.filter((x) => !p.includes(x)), minus = p.filter((x) => !s.includes(x));
    if (plus.length || minus.length) out.sup.push({ k, plus, minus });
  }
  for (const k of A.keys()) if (!B.has(k)) out.drop.push(k);
  return out;
}
export function campaignData(s, build, lv) {
  const st = s.stages;
  const i = Math.max(0, st.findLastIndex((x) => x.from <= lv));
  const now = groupsAt(build, st[i]?.idx ?? 0);
  // a próxima etapa que muda alguma coisa de verdade
  let j = i + 1, d = null;
  for (; j < st.length; j++) { d = stageDiff(now, groupsAt(build, st[j].idx)); if (d.add.length || d.drop.length || d.sup.length) break; d = null; }
  const plan = build.levelPlan?.find((x) => x.from <= lv && lv <= x.to);
  return { staged: st.length > 1 && build.skillSets.length > 1, stage: st[i], now, next: d && { ...st[j], diff: d }, plan, uniq: (plan?.unlocks ?? []).filter((x) => x.item.rarity === "UNIQUE" && x.item.levelReq > lv - 5).slice(0, 2) };
}
export const stepHtml = (attr, lv) => `<div class="cp-lv"><span>Seu nível</span><button class="btn icon" ${attr}="lv" data-v="-1" aria-label="Um nível a menos">−</button><b>${lv}</b><button class="btn icon" ${attr}="lv" data-v="1" aria-label="Um nível a mais">+</button></div>`;
export const nextHtml = (d, lv, esc) => d.next ? `<div class="cp-next"><h4>${d.next.from > lv + 1 ? `No nível ${d.next.from}` : "Já dá pra fazer"}</h4><ul>${d.next.diff.add.map((x) => `<li><i class="p">+</i><span>Pegue <b>${esc(x.k)}</b>${x.s.length ? ` com ${esc(x.s.join(", "))}` : ""}</span></li>`).join("")}${d.next.diff.sup.map((x) => `<li><i class="m">↻</i><span><b>${esc(x.k)}</b>: ${[x.minus.length ? `tire ${esc(x.minus.join(", "))}` : "", x.plus.length ? `ponha ${esc(x.plus.join(", "))}` : ""].filter(Boolean).join(", ")}</span></li>`).join("")}${d.next.diff.drop.map((k) => `<li><i class="n">−</i><span>Pode largar ${esc(k)}</span></li>`).join("")}</ul></div>` : "";
export const gemsHtml = (d, esc) => `<div class="ov-gems">${d.now.map((g) => `<div class="cp-g"><b>${g.a.map(esc).join(" + ")}</b><p>${g.s.length ? esc(g.s.join(", ")) : "sem suportes"}</p></div>`).join("")}</div>`;
const span = (s) => (s ? `nível ${s.from}${s.to > s.from ? ` a ${s.to}` : ""}` : "");
export { span };

/** Página Temporada no modo campanha. */
export function campaignPage({ s, build, lv, market, esc, slotPt }) {
  const tool = (t, d, k) => `<button type="button" class="cpg-t panel" data-ph="tool" data-v="${k}"><b>${t}</b><p>${d}</p></button>`;
  const d = build && s.me ? campaignData(s, build, lv) : null;
  const gear = (d?.plan?.leveling ?? []).slice(0, 6);
  const main = !d ? "" : `<div class="cpg-top">${stepHtml("data-ph", lv)}<p class="muted small">Subiu de nível? Ajuste aqui, sem precisar atualizar o personagem.</p></div>
    ${lv >= 65 ? '<div class="note-box cpg-end"><span><b>Terminou a campanha?</b> No modo Endgame aparecem mapas, craft, farm e o resto.</span><button class="btn small gold" data-ph="set" data-v="endgame">Ir pro Endgame</button></div>' : ""}
    <div class="cpg-g"><div><section class="stage panel"><h3>O que mudar</h3>${d.staged ? nextHtml(d, lv, esc) || '<p class="muted">Suas gemas já são as do fim do guia.</p>' : '<p class="muted">Este guia só traz as gemas do fim. Pegue as suas na ordem em que o jogo liberar.</p>'}
      ${d.uniq.length ? `<div class="section-title">Únicos da build que você já pode usar</div>${d.uniq.map((x) => `<div class="cpg-i"><b class="r-unique">${esc(x.item.name)}</b><small>${esc(slotPt(x.slot))}, nível ${x.item.levelReq}</small></div>`).join("")}` : ""}
      ${d.plan?.tips?.length ? `<div class="section-title">${esc(d.plan.title)}</div><ul class="cp-tips">${d.plan.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}</section>
    ${gear.length ? `<section class="stage panel"><h3>O que procurar nas peças</h3><p class="muted small">Vale pro que cair no chão e pro que os vendedores tiverem.</p><div class="cpg-gear">${gear.map((l) => `<div class="cpg-i"><b>${esc(slotPt(l.slot))}</b><small>${esc(l.reasons.join(", ").replace(/(\d+)× dano/, (m, n) => (n === "1" ? "1 mod de dano" : `${n} mods de dano`)))}</small></div>`).join("")}</div></section>` : ""}</div>
    <section class="stage panel"><h3>${d.staged ? `Suas gemas (${span(d.stage)})` : "Gemas da build pronta"}</h3>${gemsHtml(d, esc)}</section></div>`;
  return `${main}<div class="cpg-tools">${market ? tool("Fechar resistências", "Acha peças à venda que somam a resistência que falta.", "resist") : ""}${tool("Regex dos vendedores", "Um texto pra colar na busca da loja e achar só o que presta.", "regex")}${tool("Filtro de loot", "Destaca no chão as bases e as peças que servem pra build.", "filter")}</div>
    ${market ? "" : `<div class="cpg-m panel"><div><h3>Trade começa no Ato 4</h3><p>É lá que o jogo libera a troca de moedas e a sua loja, com a Ange. Até chegar, guarde a moeda e use o que cair. Por isso o Codex esconde preços e compras por enquanto.</p></div><button class="btn" data-ph="market">Já cheguei no Ato 4</button></div>`}`;
}

/** Escolha do começo: aparece até a pessoa dizer onde está. */
export function choiceHtml(guess) {
  const card = (k, t, d, l) => `<button type="button" class="phc panel ${guess === k ? "hint" : ""}" data-ph="set" data-v="${k}"><span class="phc-h"><b>${t}</b>${guess === k ? "<em>pelo seu nível</em>" : ""}</span><p>${d}</p><ul>${l.map((x) => `<li>${x}</li>`).join("")}</ul><span class="btn ${guess === k || !guess ? "gold" : ""}">Entrar em ${t}</span></button>`;
  return `<div class="ph-choice"><h2>Onde você está no jogo?</h2><p>O Codex mostra só as ferramentas dessa parte. Dá pra trocar a qualquer hora, no alto da tela.</p><div class="phc-g">
    ${card("campaign", "Campanha", "Subindo de nível pelos atos.", ["Gemas e trocas pro seu nível", "Busca nos vendedores e filtro de loot", "Conferir se um item do jogo é melhor que o seu"])}
    ${card("endgame", "Endgame", "Rodando mapas e melhorando a build.", ["Diagnóstico, caçador de upgrades e orçamento", "Craft, atlas, templo, Genesis Tree e farm", "Preços do trade e das moedas na tela do jogo"])}
  </div></div>`;
}
