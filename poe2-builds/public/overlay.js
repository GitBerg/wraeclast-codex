// Página do overlay: mostra o que a janela principal manda e devolve os cliques.
const KINDS = { item: "Item", craft: "Craft", temple: "Templo", genesis: "Genesis", search: "Baú", build: "Build", farm: "Farm" };
const FULL = { item: "Conferir item", craft: "Craft passo a passo", temple: "Templo", genesis: "Genesis Tree", search: "Baú", build: "Minha build", farm: "Meu farm" };
const $ = (id) => document.getElementById(id);
const app = window.overlay;
let size = 1, kind = null;
let said = "";
// recolhido só existe a barrinha; aberto, só a caixa
const measure = () => kind ? app?.send("size", Math.ceil($("box").offsetHeight * size) + 2) : app?.send("pill", { w: $("pill").offsetWidth + 2, h: $("pill").offsetHeight + 2 });
const pillText = () => { $("pt").textContent = said || "Codex"; $("pill").classList.toggle("say", !!said); if (!kind) measure(); };
app?.on("info", (i) => {
  if (i.kind !== kind) $("in").scrollTop = 0;
  kind = i.kind;
  $("box").hidden = !kind;
  $("pill").hidden = !!kind;
  $("pk").textContent = i.keys.last || "";
  $("pk").hidden = !i.keys.last;
  $("open").title = `Abrir: ${FULL[i.last] ?? "overlay"}`;
  $("x").textContent = i.bar ? "▴" : "✕";
  $("x").setAttribute("aria-label", i.bar ? "Recolher" : "Fechar");
  $("x").title = i.bar ? "Recolher" : "Fechar";
  if (!kind) $("in").innerHTML = "";
  size = i.size / 100;
  document.body.style.zoom = size;
  $("box").style.maxHeight = `${Math.floor(i.max / size) - 4}px`;
  $("name").textContent = FULL[i.kind] ?? "";
  $("key").textContent = i.keys[i.kind] || i.keys.last || "";
  $("key").hidden = !$("key").textContent;
  $("tabs").innerHTML = Object.entries(KINDS).filter(([k]) => !i.kinds || i.kinds.includes(k)).map(([k, l]) => `<button data-kind="${k}" class="${k === i.kind ? "on" : ""}">${l}</button>`).join("");
  measure();
});
app?.on("paint", (d) => {
  const y = $("in").scrollTop;
  $("in").innerHTML = d.html;
  $("in").scrollTop = y;
  measure();
});
let off = 0;
app?.on("toast", (t) => {
  said = t.length > 60 ? `${t.slice(0, 58)}…` : t;
  $("toast").textContent = t;
  $("toast").hidden = false;
  pillText();
  clearTimeout(off);
  off = setTimeout(() => { said = ""; $("toast").hidden = true; pillText(); }, 2500);
});
const eye = new ResizeObserver(measure);
eye.observe($("box"));
eye.observe($("pill"));
document.addEventListener("click", (e) => {
  const k = e.target.closest("[data-kind]");
  if (k) return app.send("kind", k.dataset.kind);
  if (e.target.closest("#open")) return app.send("open");
  if (e.target.closest("#x")) return app.send("close");
  const b = e.target.closest("[data-jc],[data-cf],[data-ov]");
  if (b && !b.disabled) app.send("do", { ...b.dataset });
});
