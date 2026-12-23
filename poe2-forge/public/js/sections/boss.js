import { Section } from "../section.js";
import { h } from "../dom.js";
import { revealSteps } from "./skill.js";

export class BossSection extends Section {
  static flat = true;

  build() {
    const { build } = this.ctx;
    const boss = build.boss || { title: "Luta de boss", steps: [] };
    const utility = build.skills?.combo || build.skills?.spirit ? [] : build.skills?.utility || [];
    this.items = (boss.steps || []).map((s) => h("li", {}, h("span", { class: "name" }, s)));
    this.mount(
      this.eyebrow("Luta de boss"),
      h("h2", {}, boss.title || "Rotação"),
      h("p", { class: "lead" }, `${build.skills?.boss?.name || "Skill de boss"} no centro da rotação.`),
      h("ol", { class: "steps numbered" }, this.items),
      utility.length ? h("h3", {}, "Utilitárias") : null,
      utility.length ? h("ul", { class: "steps gems" }, utility.map((u) => h("li", { class: "on" }, this.gemSlot(u.name, "md"), h("span", { class: "name" }, u.name), h("span", { class: "why" }, u.why)))) : null,
    );
  }

  onUpdate(hold) {
    revealSteps(this.items, hold);
  }
}
