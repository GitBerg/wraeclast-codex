// Etiquetas de preço por cima do jogo. Um aperto do atalho = uma foto = estas etiquetas, paradas até sumirem.
import { countMarks } from "./scan.js";
import { UNITS, byMarks, hasTiers, tagOf } from "./price-tag.js";
const app = window.overlay, $ = (id) => document.getElementById(id);
const worker = new Worker("/scan-worker.js", { type: "module" });
let info = null, data = null, hits = [], shot = 0, state = "";
const bar = () => { const r = $("bar").getBoundingClientRect(); app.send("prices-bar", { x: r.x, y: r.y, width: r.width, height: r.height }); };
function say(h) { $("msg").innerHTML = h; bar(); }
// Exalted, Greater e Perfect têm o mesmo desenho: o que muda é o numeral no canto, e ele se lê na foto original.
let marks = null;
async function readTiers(list, id) {
  const todo = list.filter((q) => hasTiers(q.items));
  if (!todo.length) return;
  const got = await new Promise((ok) => { marks = ok; setTimeout(() => ok(null), 1500); app.send("prices-marks", { id, cells: todo.map(({ x, y, c }) => ({ x, y, c })) }); });
  got?.forEach((m, i) => { if (m && m.w >= 45) todo[i].items = byMarks(todo[i].items, countMarks(new Uint8Array(m.img), m.w, m.h)); });
}
app.on("prices-marks", (m) => { if (m.id === shot) marks?.(m.list); });
function paint() {
  const have = data?.rates ?? {}, unit = have[info.unit] ? info.unit : "exalted", [, short, art] = UNITS[unit];
  $("unit").innerHTML = Object.entries(UNITS).filter(([k]) => have[k]).map(([k, [l]]) => `<button data-u="${k}" class="${k === unit ? "on" : ""}">${l}</button>`).join("");
  $("save").hidden = $("unit").hidden = state !== "done";
  $("tags").innerHTML = hits.map((q) => {
    const t = tagOf(q.items, have[unit]), cls = t.multi ? "multi" : t.top >= (have.divine ?? 1e9) ? "high" : t.top < 1 ? "low" : "";
    // a etiqueta não passa da célula: vários valores ficam sem a moedinha e com letra menor
    const bare = t.multi || q.c < 40, n = t.text.join("/").length, room = q.c - (q.c < 40 ? 4 : 8), font = Math.min((q.c / 70) * 15, 22, room / (n * 0.5 + (bare ? 0 : 1.3)));
    return `<div class="t ${cls}${q.c < 40 ? " tiny" : ""}" style="left:${q.x + q.c / 2}px;top:${q.y + q.c + 2}px;--f:${Math.max(q.c < 40 ? 8.5 : 9.5, font).toFixed(1)}px">${t.text.join("<i>/</i>")}${bare ? "" : `<img src="/art/craft/${art}" alt="${short}">`}</div>`;
  }).join("");
  if (state !== "done") return;
  const tiers = hits.some((q) => tagOf(q.items, 1).tiers);
  say(hits.length ? `<em>${hits.length}</em> ${hits.length === 1 ? "item" : "itens"}, preço de uma unidade${tiers ? ". Três valores: normal / Greater / Perfect" : ""}` : "Não reconheci nenhum item com preço. Abra o baú ou o inventário e aperte de novo.");
}
app.on("prices-info", (i) => { info = i; if (state === "done") paint(); });
app.on("prices-shot", async (s) => {
  const first = !s.more;
  if (first) { shot = s.id; hits = []; state = "read"; info = s.info; $("tags").innerHTML = ""; paint(); say('Lendo a tela…'); }
  else if (s.id !== shot) return;
  try {
    if (first) data = await fetch(`/api/scan/icons?league=${encodeURIComponent(info.league)}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error("sem resposta"))));
    if (!data.icons.length) throw new Error("sem preços desta liga");
    const by = new Map(data.icons.map((x) => [x.src, x.items]));
    const r = await new Promise((ok, no) => { worker.onmessage = ({ data: m }) => { if (m.id === s.id) m.error ? no(new Error(m.error)) : ok(m); }; worker.onerror = (e) => no(new Error(e.message)); worker.postMessage({ id: s.id, icons: data.icons, img: s.img, w: s.w, h: s.h }); });
    if (s.id !== shot) return;
    // da foto pra tela: s.scale = pixels da foto por pixel desta janela
    const now = r.hits.map((q) => ({ x: s.x + q.x / s.scale, y: s.y + q.y / s.scale, c: r.cell / s.scale, items: [q.id, ...q.tied].flatMap((id) => by.get(id) ?? []) })).filter((q) => q.items.length);
    // o baú é de célula pequena: o que parecia item grande ali era engano
    const left = (q) => q.x < innerWidth * 0.4;
    if (!first && now.length > 2 * hits.filter(left).length) hits = hits.filter((q) => !left(q));
    await readTiers(now, s.id);
    if (s.id !== shot) return;
    hits.push(...now.filter((q) => !hits.some((o) => Math.abs(o.x + o.c / 2 - q.x - q.c / 2) < o.c / 2 && Math.abs(o.y + o.c / 2 - q.y - q.c / 2) < o.c / 2)));
    state = "done";
    paint();
    // quase nada no lado do baú: pode ser aba quádrupla, com células na metade do tamanho
    if (first && hits.filter(left).length < 5) app.send("prices-quad", s.id);
    app.send("prices-done", hits.length);
  } catch (e) {
    if (s.id !== shot) return;
    state = "fail";
    say(`Não deu pra ler os preços: ${String(e.message).replace(/[<&]/g, "")}.`);
    app.send("prices-done", -1);
  }
});
document.addEventListener("click", (e) => {
  const u = e.target.closest("[data-u]");
  if (u) app.send("prices-unit", u.dataset.u);
  else if (e.target.closest("#save")) app.send("prices-save");
  else if (e.target.closest("#x")) app.send("prices-close");
});
app.on("prices-say", (t) => say(String(t).replace(/[<&]/g, "")));
app.send("prices-ready");
