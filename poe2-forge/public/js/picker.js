// Seletor de build próprio da Forja (substitui o <select> do navegador).
import { h, leaveTo } from "./dom.js";

const CHEVRON = '<svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function mountPicker(root, list, currentId) {
  const current = list.find((b) => b.id === currentId) || null;
  const label = (b) => (b ? b.title : "Nova build…");
  const sub = (b) => [b.class?.label || b.class?.name, b.class?.ascendancy].filter(Boolean).join(" · ");

  const value = h("span", { class: "pk-value" }, h("b", {}, label(current)), current ? h("small", {}, sub(current)) : null);
  const arrow = h("span", { class: "pk-arrow" });
  arrow.innerHTML = CHEVRON;
  const button = h("button", { type: "button", class: "pk-button", "aria-haspopup": "listbox", "aria-expanded": "false" }, h("span", { class: "pk-label" }, "Build"), value, arrow);

  const option = (b, i) =>
    h(
      "li",
      { role: "option", class: `pk-opt ${b?.id === currentId || (!b && !currentId) ? "on" : ""}`, tabindex: "-1", dataset: { i: String(i) }, "aria-selected": String(b?.id === currentId) },
      h("span", { class: "pk-gem" }),
      h("span", { class: "pk-text" }, h("b", {}, label(b)), b ? h("small", {}, sub(b)) : h("small", {}, "abrir o assistente")),
    );
  const generated = list.filter((b) => b.source === "gerada");
  const examples = list.filter((b) => b.source !== "gerada");
  const flat = [null, ...generated, ...examples];
  let k = 0;
  const panel = h(
    "div",
    { class: "pk-panel", role: "listbox" },
    h("ul", {}, option(null, k++)),
    generated.length ? [h("p", { class: "pk-group" }, "Suas builds"), h("ul", {}, generated.map((b) => option(b, k++)))] : null,
    examples.length ? [h("p", { class: "pk-group" }, "Exemplos"), h("ul", {}, examples.map((b) => option(b, k++)))] : null,
  );
  const wrap = h("div", { class: "pk" }, button, panel);
  root.replaceChildren(wrap);

  const opts = () => [...panel.querySelectorAll(".pk-opt")];
  const open = (v) => {
    wrap.classList.toggle("open", v);
    button.setAttribute("aria-expanded", String(v));
    if (v) (panel.querySelector(".pk-opt.on") || opts()[0])?.focus();
  };
  const choose = (i) => {
    const b = flat[i];
    open(false);
    if ((b?.id || null) === (currentId || null)) return;
    leaveTo(b ? `./?build=${encodeURIComponent(b.id)}` : "./");
  };
  button.addEventListener("click", () => open(!wrap.classList.contains("open")));
  panel.addEventListener("click", (e) => {
    const li = e.target.closest(".pk-opt");
    if (li) choose(Number(li.dataset.i));
  });
  panel.addEventListener("keydown", (e) => {
    const list = opts();
    const at = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown") list[Math.min(list.length - 1, at + 1)]?.focus();
    else if (e.key === "ArrowUp") list[Math.max(0, at - 1)]?.focus();
    else if (e.key === "Enter" || e.key === " ") at >= 0 && choose(Number(list[at].dataset.i));
    else if (e.key === "Escape") {
      open(false);
      button.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  // A roda rola só a lista: não chega na rolagem do guia (que escuta a página inteira).
  panel.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });
  document.addEventListener("pointerdown", (e) => !wrap.contains(e.target) && open(false));
}
