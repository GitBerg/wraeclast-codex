import { Section } from "../section.js";
import { h } from "../dom.js";
import { revealSteps } from "./skill.js";

// Kit de skills: combos (preparo/finalizador), utilitárias e o orçamento de spirit.
export class KitSection extends Section {
  static flat = true;

  build() {
    const { build } = this.ctx;
    const combo = build.skills?.combo || [];
    const utility = build.skills?.utility || [];
    const spirit = build.skills?.spirit || null;
    const row = (name, tag, why, extra = null) => h("li", {}, this.gemSlot(name, "md"), h("span", { class: "name" }, name, tag ? h("span", { class: "kit-role" }, tag) : null), h("span", { class: "why" }, why), extra);
    this.items = [
      ...combo.map((c) => row(c.name, c.role, c.why)),
      ...utility.map((u) => row(u.name, "Utilidade", u.why)),
    ];
    // Spirit: um cartão por gema persistente, com os suportes de aura nos encaixes.
    const SEG = ["#5fb8ff", "#9b8cff", "#4fd7c8", "#ffb36b", "#ff7fa8", "#c9e46b"];
    const segs = [];
    const spCards = (spirit?.gems || []).map((g, gi) => {
      segs.push({ name: g.name, cost: g.cost, color: SEG[segs.length % SEG.length] });
      const sockets = (g.supports || []).map((sup) => {
        const color = SEG[segs.length % SEG.length];
        segs.push({ name: sup.name, cost: sup.cost, color });
        return h("div", { class: "sp-socket", title: sup.why, style: { "--seg": color } }, this.gemSlot(sup.name, "sm"), h("span", { class: "sp-socket-name" }, sup.name), h("span", { class: "sp-socket-why" }, sup.why), h("span", { class: "sp-cost" }, `${sup.cost}`));
      });
      return h(
        "article",
        { class: "sp-card" },
        h("div", { class: "sp-head", style: { "--seg": segs[segs.length - 1 - sockets.length].color } }, this.gemSlot(g.name, "md"), h("div", { class: "sp-title" }, h("b", {}, g.name), h("small", {}, g.why)), h("span", { class: "sp-cost big" }, `${g.cost}`)),
        sockets.length ? h("div", { class: "sp-sockets" }, h("p", { class: "sp-sockets-label" }, "Suportes de aura nesta gema"), sockets) : null,
      );
    });
    const pct = spirit ? Math.min(100, Math.round((spirit.used / spirit.budget) * 100)) : 0;
    this.mount(
      this.eyebrow("Kit de skills"),
      h("h2", {}, "O que vai na barra"),
      h("p", { class: "lead" }, `${build.skills?.clear?.name} e ${build.skills?.boss?.name} são o dano. O resto prepara, finaliza e protege.`),
      combo.length || utility.length ? h("h3", {}, "Combos e utilitárias") : null,
      h("ul", { class: "steps gems" }, this.items.slice(0, combo.length + utility.length)),
      spirit?.gems?.length
        ? [
            h("h3", {}, "Spirit"),
            h(
              "div",
              { class: "sp-bar", title: `${spirit.used} de ${spirit.budget} spirit` },
              segs.map((x) => h("i", { style: { width: `${(x.cost / spirit.budget) * 100}%`, background: x.color }, title: `${x.name}: ${x.cost}` })),
            ),
            h("div", { class: "sp-legend" }, h("b", {}, `${spirit.used}`), ` de ${spirit.budget} spirit em uso`),
            h("div", { class: "sp-cards" }, spCards),
            h("p", { class: "note" }, "Gemas persistentes ficam ligadas o tempo todo e reservam spirit. Cada suporte de aura encaixado também reserva."),
          ]
        : null,
    );
  }

  onUpdate(hold) {
    revealSteps(this.items, hold);
  }
}
