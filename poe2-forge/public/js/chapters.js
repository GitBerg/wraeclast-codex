// Capítulos: índice do guia (botão no topo ou tecla M). Clicou, vai direto pra seção.
import { h } from "./dom.js";

const GROUPS = [
  ["Começo", (k) => k === "intro"],
  ["Skills", (k) => k.startsWith("skill-") || k === "kit"],
  ["Build", (k) => ["ascendancy", "tree"].includes(k)],
  ["Leveling", (k) => k.startsWith("level-")],
  ["Endgame", (k) => ["fork", "items", "boss", "outro"].includes(k)],
];
const HINT = {
  intro: "o que é a build",
  "skill-clear": "limpar o mapa",
  "skill-boss": "matar boss",
  kit: "combos, utilitárias e spirit",
  ascendancy: "ordem dos pontos",
  tree: "árvore passiva",
  fork: "defensiva × ofensiva",
  items: "equipamento e preços",
  boss: "o que usar e em que ordem",
  outro: "resumo, exportar e seguir",
};

export function createChapters(sections, timeline) {
  const button = h("button", { type: "button", class: "chapters-btn", title: "Capítulos do guia (M)" }, h("span", { class: "ch-icon" }, h("i"), h("i"), h("i")), "Capítulos");
  const items = sections.map((s, i) =>
    h(
      "button",
      { type: "button", class: "ch-item", dataset: { i: String(i) } },
      h("span", { class: "ch-num" }, String(i + 1).padStart(2, "0")),
      h("span", { class: "ch-text" }, h("b", {}, s.label), HINT[s.key] || s.key.startsWith("level-") ? h("small", {}, HINT[s.key] || "skills, suportes e passivas da faixa") : null),
    ),
  );
  const groups = GROUPS.map(([title, test]) => {
    const list = items.filter((_, i) => test(sections[i].key));
    return list.length ? h("div", { class: "ch-group" }, h("p", { class: "ch-title" }, title), list) : null;
  });
  const panel = h("div", { class: "ch-panel", role: "dialog", "aria-label": "Capítulos do guia" }, h("div", { class: "ch-grid" }, groups));

  // Lateral esquerda: os mesmos capítulos, sempre à vista.
  const sideItems = sections.map((s, i) =>
    h("button", { type: "button", class: "chs-item", dataset: { i: String(i) }, title: HINT[s.key] || s.label }, h("span", { class: "chs-num" }, String(i + 1).padStart(2, "0")), h("span", { class: "chs-label" }, s.label)),
  );
  const side = h(
    "nav",
    { class: "ch-side", "aria-label": "Capítulos" },
    GROUPS.map(([title, test]) => {
      const list = sideItems.filter((_, i) => test(sections[i].key));
      return list.length ? h("div", { class: "chs-group" }, h("p", { class: "chs-title" }, title), list) : null;
    }),
  );
  side.addEventListener("click", (e) => {
    const b = e.target.closest(".chs-item");
    if (!b) return;
    const i = Number(b.dataset.i);
    if (i === timeline.activeIndex) return;
    timeline.travel ? timeline.travel(i) : timeline.goTo(i);
  });
  document.body.append(side);
  const veil = h("div", { class: "ch-veil" });
  document.body.append(veil, panel);
  document.querySelector(".hud-right")?.prepend(button);

  const isOpen = () => panel.classList.contains("open");
  const open = (v) => {
    panel.classList.toggle("open", v);
    veil.classList.toggle("open", v);
    button.classList.toggle("on", v);
    timeline.locked = v || document.body.classList.contains("exploring");
    if (v) {
      const cur = timeline.activeIndex;
      items.forEach((b, i) => b.classList.toggle("current", i === cur));
      items[cur]?.focus({ preventScroll: true });
    }
  };
  button.addEventListener("click", () => open(!isOpen()));
  veil.addEventListener("click", () => open(false));
  panel.addEventListener("click", (e) => {
    const b = e.target.closest(".ch-item");
    if (!b) return;
    open(false);
    timeline.travel ? timeline.travel(Number(b.dataset.i)) : timeline.goTo(Number(b.dataset.i));
  });
  panel.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });
  let last = -1;
  const update = () => {
    const cur = timeline.activeIndex;
    if (cur === last) return;
    last = cur;
    sideItems.forEach((b, i) => {
      b.classList.toggle("current", i === cur);
      b.classList.toggle("past", i < cur);
    });
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.target.closest?.("input, textarea, select") || document.body.classList.contains("exploring")) return;
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        open(!isOpen());
      } else if (isOpen() && e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        open(false);
      } else if (isOpen() && ["ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const at = items.indexOf(document.activeElement);
        items[Math.max(0, Math.min(items.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
      }
    },
    true,
  );
  return update;
}
