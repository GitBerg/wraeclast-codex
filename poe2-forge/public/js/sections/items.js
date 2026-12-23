import { Section } from "../section.js";
import { h } from "../dom.js";

export class ItemsSection extends Section {
  static flat = true;

  build() {
    const { build, store } = this.ctx;
    this.list = build.items || [];
    this.branchLine = h("p", { class: "branch-line" });
    this.grid = h("div", { class: "item-grid" });
    this.prices = {};
    this.priceBtn = h("button", { class: "btn ghost price-btn", type: "button", onClick: () => this.loadPrices() }, "Ver preços no trade");
    this.priceNote = h("span", { class: "price-note" });
    this.mount(
      this.eyebrow("Itens"),
      h("h2", {}, "Equipamento de endgame"),
      this.branchLine,
      h("div", { class: "price-bar" }, this.priceBtn, this.priceNote),
      build.tree?.weaponSet?.length ? h("p", { class: "ws-items-note" }, h("i", { class: "dot ws-both" }), h("span", {}, h("b", {}, "Set de armas: "), "a build usa uma arma só, então o set II é a mesma arma do set I (não precisa comprar outra). Os pontos de set de arma da árvore você pega iguais nos dois sets.")) : null,
      this.grid,
    );
    this.render(store.get("branch"));
    store.on((key, value) => key === "branch" && this.render(value));
  }

  async loadPrices() {
    const { build, store } = this.ctx;
    const branch = store.get("branch") || "mista";
    this.priceBtn.disabled = true;
    this.prices = {};
    let league = null;
    for (const item of this.list) {
      this.priceNote.textContent = `Consultando ${item.label}…`;
      this.prices[item.slot] = { loading: true };
      this.render(branch);
      try {
        const r = await fetch(`api/builds/${build.id}/price?slot=${encodeURIComponent(item.slot)}&branch=${encodeURIComponent(branch)}`);
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || r.status);
        league = data.league;
        this.prices[item.slot] = data;
      } catch (err) {
        this.prices[item.slot] = { error: err.message };
      }
      this.render(branch);
    }
    this.priceNote.textContent = league ? `Liga ${league} · preços pedidos (não negociados), mais baratos primeiro` : "";
    this.priceBtn.disabled = false;
    this.priceBtn.textContent = "Atualizar preços";
  }

  priceLine(item) {
    const p = this.prices[item.slot];
    if (!p) return null;
    if (p.loading) return h("p", { class: "item-price loading" }, "consultando o trade…");
    if (p.error) return h("p", { class: "item-price error", title: p.error }, "trade indisponível");
    const cur = { exalted: "ex", divine: "div", chaos: "c" }[p.currency] || p.currency || "";
    const n = (v) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
    const range = p.min == null ? "sem preço listado" : p.min === p.max ? `${n(p.min)} ${cur}` : `${n(p.min)}–${n(p.max)} ${cur}`;
    const what = p.kind === "unique" ? p.name : p.kind === "rare" ? (p.strategy === "count" ? "raro com metade dos mods" : "raro com esses mods") : "só a base (nenhum raro com esses mods à venda)";
    return h(
      "p",
      { class: "item-price", title: [p.note, p.unmatched?.length ? `Mods que o trade não reconheceu: ${p.unmatched.join(", ")}` : null].filter(Boolean).join("\n") },
      h("b", {}, range),
      ` · ${what} · ${p.total} à venda `,
      p.url ? h("a", { href: p.url, target: "_blank", rel: "noopener" }, "abrir no trade") : null,
    );
  }

  render(id) {
    const branch = (this.ctx.build.branches || []).find((b) => b.id === id);
    this.branchLine.replaceChildren(h("b", {}, branch ? branch.label : "Prioridades"), branch ? branch.gear : "");
    this.grid.replaceChildren(
      ...this.list.map((item) => {
        const mods = item.branch?.[id] || item.mods || [];
        const art = item.base && this.ctx.build.art?.bases?.[item.base];
        return h(
          "article",
          { class: "item-card" },
          art ? h("img", { class: `item-art h${art.h}`, src: `api/img/${art.a}.webp`, alt: "", loading: "lazy", onError: (e) => e.target.remove() }) : null,
          h("h3", { class: "item-slot" }, item.label),
          h("p", { class: "item-base" }, item.base || "Base livre"),
          item.why ? h("p", { class: "item-why" }, item.why) : null,
          h("ol", { class: "item-mods" }, mods.map((m) => h("li", { title: item.refs?.[m] ? `Modelo do trade: ${m}` : null }, item.refs?.[m] || m))),
          item.unique ? h("div", { class: "item-unique", title: item.unique.mods.join("\n") }, h("span", { class: "iu-label" }, "Único que combina"), h("span", { class: "iu-name" }, item.unique.name), h("span", { class: "iu-mod" }, item.unique.mods[0] || "")) : null,
          this.priceLine(item),
        );
      }),
    );
  }
}
