import { Section } from "../section.js";
import { h } from "../dom.js";

export function branchColor(palette, id, index) {
  const c = palette.color;
  const map = { defensiva: c.cool, ofensiva: c.primary, mista: c.secondary, exotica: c.accent };
  return (map[id] || [c.primary, c.secondary, c.cool, c.accent][index % 4]).clone();
}

const br = (v) => v.toFixed(1).replace(".", ",").replace(",0", "");
const fmt = (n) => (n >= 1e6 ? `${br(n / 1e6)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${br(n / 1e3)}k` : String(Math.round(n)));

function abs(b) {
  if (!b.calc) return null;
  const c = b.calc;
  return h("span", { class: "card-abs" }, `Boss ${fmt(c.boss)} · Limpeza ${fmt(c.clear)} · EHP ${fmt(c.ehp)}`);
}

function bar(label, value) {
  if (value == null) return h("div", { class: "bar pending" }, h("span", { class: "bar-label" }, label), h("span", { class: "bar-value" }, "cálculo pendente"));
  const width = Math.min(50, Math.abs(value));
  return h(
    "div",
    { class: `bar ${value >= 0 ? "up" : "down"}` },
    h("span", { class: "bar-label" }, label),
    h("span", { class: "bar-track" }, h("i", { style: { width: `${width}%`, [value >= 0 ? "left" : "right"]: "50%" } })),
    h("span", { class: "bar-value" }, `${value > 0 ? "+" : ""}${value}%`),
  );
}

export class ForkSection extends Section {
  static flat = true;

  build() {
    const { build, palette, store } = this.ctx;
    const branches = build.branches || [];
    this.branches = branches;
    this.cards = branches.map((b, i) =>
      h(
        "button",
        { class: "card", type: "button", style: { "--branch": `#${branchColor(palette, b.id, i).getHexString()}` }, onClick: () => store.set("branch", b.id) },
        h("span", { class: "card-label" }, b.label),
        h("span", { class: "card-tone" }, b.tone),
        h("span", { class: "card-bars" }, bar("DPS", b.dps), bar("EHP", b.ehp)),
        abs(b),
      ),
    );
    this.note = h("p", { class: "note" });
    this.warn = h("ul", { class: "warnings" });
    this.renderNote();
    this.mount(
      this.eyebrow("Variantes"),
      h("h2", {}, "Escolha o caminho"),
      h("p", { class: "lead" }, "O caminho principal é o mesmo. A variante muda o fim da árvore, os itens e as prioridades. Clique num caminho pra escolher."),
      h("div", { class: "cards" }, this.cards),
      this.note,
      this.warn,
    );
    this.select(store.get("branch"));
    store.on((key, value) => {
      if (key === "branch") this.select(value);
      if (key === "calc") this.refresh();
    });
  }

  renderNote() {
    const { build } = this.ctx;
    const c = build.calc;
    this.note.textContent = c
      ? `DPS de boss e EHP contra a mista, calculados no PoB2 ${c.version || ""} com o personagem no nível ${c.level} e itens de referência (mods da Forja com valores médios).`
      : build.source === "gerada"
        ? "Calculando no PoB2…"
        : "Diferenças estimadas contra a build mista (valores ilustrativos).";
    this.warn.replaceChildren(...(c?.warnings || []).map((w) => h("li", {}, w)));
  }

  refresh() {
    this.branches.forEach((b, i) => {
      const card = this.cards[i];
      card.querySelector(".card-bars").replaceChildren(bar("DPS", b.dps), bar("EHP", b.ehp));
      card.querySelector(".card-abs")?.remove();
      const a = abs(b);
      if (a) card.append(a);
    });
    this.renderNote();
  }

  select(id) {
    this.cards.forEach((card, i) => card.classList.toggle("selected", this.branches[i]?.id === id));
  }
}
