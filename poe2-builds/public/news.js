// "O que mudou": aparece uma vez depois de cada atualização e fica guardado em Ajustes, Aplicativo.
import { NEWS } from "./news-data.js";
let c = null;
export const initNews = (x) => (c = x);
const num = (v) => String(v).split(".").map(Number);
const after = (a, b) => { const [x, y] = [num(a), num(b)]; for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
/** Versões que a pessoa ainda não viu, até a instalada. */
export const unseen = (seen, have) => NEWS.filter((n) => !after(n.v, have) && (seen ? after(n.v, seen) : n.v === have));
const TAG = { novo: "Novo", melhor: "Melhor", certo: "Corrigido" };
const post = (n, old) => `<article class="nw-post ${old ? "old" : ""}"><header><div class="eyebrow">Versão ${n.v} · ${n.date}</div><h2>${n.title}</h2><p>${n.lead}</p></header>
  <div class="nw-items">${n.items.map((x) => `<section class="nw-i ${x.big ? "big" : ""}"><i class="t-${x.tag}">${TAG[x.tag]}</i><h3>${x.title}</h3><p>${x.text}</p>${x.go ? `<button type="button" class="btn small" data-news-go="${c.esc(JSON.stringify(x.go))}">${x.go.label}</button>` : ""}</section>`).join("")}</div></article>`;
function show(list) {
  c.showModal(`<div class="nw">${list.slice(0, 4).map((n, k) => post(n, k > 0)).join("")}<div class="nw-foot"><span class="muted small">Pra rever depois: Ajustes, Aplicativo, O que mudou.</span><button type="button" class="btn gold" data-news-ok>Entendi</button></div></div>`, "news-modal");
  document.getElementById("modal-body").onclick = (e) => {
    if (e.target.closest("[data-news-ok]")) return c.hideModal();
    const g = e.target.closest("[data-news-go]");
    if (g) { c.hideModal(); c.go(JSON.parse(g.dataset.newsGo)); }
  };
}
export async function openNews() {
  const have = (await c.desk?.info?.())?.version ?? NEWS[0].v;
  show(NEWS.filter((n) => !after(n.v, have)));
}
/** Ao abrir: se a versão mudou desde a última vez, mostra o post. Quem acabou de instalar não vê. */
export async function newsOnStart(firstTime) {
  const i = await c.desk?.info?.();
  if (!i || i.prefs.seen === i.version) return;
  const list = firstTime ? [] : unseen(i.prefs.seen, i.version);
  // já tem algo aberto na tela: espera a vez
  for (let k = 0; list.length && k < 1200 && c.modalOpen(); k++) await new Promise((r) => setTimeout(r, 500));
  if (list.length) show(list);
  await c.desk.update.seen(i.version);
}
