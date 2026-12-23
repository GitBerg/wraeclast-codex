import { Section } from "../section.js";
import { h } from "../dom.js";

export class OutroSection extends Section {
  static flat = true;

  build() {
    const { build, store } = this.ctx;
    this.summary = h("dl", { class: "meta summary" });
    this.mount(
      this.eyebrow("Levar pro jogo"),
      h("h2", {}, build.title),
      h("p", { class: "lead" }, build.subtitle),
      this.summary,
      h(
        "div",
        { class: "actions" },
        h("button", { class: "btn", type: "button", onClick: () => (this.ctx.timeline?.travel ? this.ctx.timeline.travel(0) : this.ctx.timeline?.goTo(0)) }, "Recomeçar"),
        (this.followBtn = h("button", { class: "btn follow-btn", type: "button", title: "Coloca esta build (com a variante escolhida) no Wraeclast Codex e marca como a build que você segue na Temporada.", onClick: () => this.follow() }, build.codex ? "Seguindo no Codex · atualizar" : "Seguir esta build")),
        (this.exportBtn = h("button", { class: "btn ghost", type: "button", title: "Copia o código da build (árvore com a variante escolhida, gemas e itens de referência). No PoB2: Import/Export Build → colar.", onClick: () => this.exportPob() }, "Exportar pro PoB")),
      ),
            (this.exportNote = h("p", { class: "note export-note" })),
      h("p", { class: "note" }, "Fim do guia. \"Recomeçar\" volta pro início."),
    );
    this.renderSummary(store.get("branch"));
    store.on((key, value) => key === "branch" && this.renderSummary(value));
  }

  async follow() {
    const { build, store } = this.ctx;
    const btn = this.followBtn;
    const branch = store.get("branch") || "mista";
    btn.disabled = true;
    btn.textContent = "Mandando pro Codex…";
    try {
      const r = await fetch(`api/builds/${build.id}/follow`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ branch }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || r.status);
      build.codex = { id: data.codexId, branch };
      btn.textContent = "Seguindo no Codex ✓";
      const label = (build.branches || []).find((b) => b.id === branch)?.label || branch;
      this.exportNote.replaceChildren(`Agora é a build que você segue (variante ${label}). `, h("a", { href: data.codexUrl, class: "follow-open" }, "Abrir a Temporada no Codex →"));
    } catch (err) {
      btn.textContent = "Seguir esta build";
      this.exportNote.textContent = `Não deu pra seguir: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  }

  async exportPob() {
    const { build, store } = this.ctx;
    const branch = store.get("branch") || "mista";
    const btn = this.exportBtn;
    btn.disabled = true;
    btn.textContent = "Gerando código…";
    try {
      const r = await fetch(`api/builds/${build.id}/pob?branch=${encodeURIComponent(branch)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || r.status);
      let copied = false;
      try {
        await navigator.clipboard.writeText(data.code);
        copied = true;
      } catch {}
      btn.textContent = copied ? "Copiado! Cole no PoB2" : "Código pronto";
      this.exportNote.replaceChildren(
        copied ? "No Path of Building 2: Import/Export Build → Import from website or code → colar." : "Não deu pra copiar sozinho: selecione o código abaixo e copie.",
        copied ? null : h("textarea", { class: "pob-code", readonly: true, rows: 3, onFocus: (e) => e.target.select() }, data.code),
      );
    } catch (err) {
      btn.textContent = "Exportar pro PoB";
      this.exportNote.textContent = `Não deu pra exportar: ${err.message}`;
    } finally {
      btn.disabled = false;
      setTimeout(() => (btn.textContent = "Exportar pro PoB"), 4000);
    }
  }

  renderSummary(branchId) {
    const { build } = this.ctx;
    const branch = (build.branches || []).find((b) => b.id === branchId);
    const rows = [
      ["Classe", `${build.class?.label || build.class?.name} · ${build.class?.ascendancy || ""}`],
      ["Arma", build.weapon?.label || build.weapon?.type],
      ["Limpeza", build.skills?.clear?.name],
      ["Boss", build.skills?.boss?.name],
      ["Variante", branch?.label || "—"],
    ];
    this.summary.replaceChildren(...rows.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v || "—"))));
  }
}
