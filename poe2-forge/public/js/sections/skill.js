import { Section } from "../section.js";
import { h, chips } from "../dom.js";
import { clamp } from "../math.js";
import { TAG_PT, youtubeUrl } from "../gemcard.js";

export class SkillSection extends Section {
  static flat = true;

  build() {
    const { build } = this.ctx;
    const kind = this.arg;
    const skill = build.skills?.[kind] || { name: "—", supports: [] };
    const title = kind === "boss" ? "Skill de boss" : "Skill de limpeza";
    this.items = (skill.supports || []).map((s) => h("li", {}, this.gemSlot(s.name, "md"), h("span", { class: "name" }, s.name), h("span", { class: "why" }, s.why)));
    this.mount(
      this.eyebrow(title),
      h("div", { class: "skill-head" }, this.gemSlot(skill.name, "lg"), h("div", {}, h("h2", { class: "skill-name" }, skill.name), h("p", { class: "role" }, skill.role || ""), h("a", { class: "yt-link", href: youtubeUrl(skill.name), target: "_blank", rel: "noopener" }, "▶ vídeos no YouTube"))),
      h("p", { class: "lead" }, skill.text || ""),
      skill.gameText ? h("p", { class: "game-text" }, h("span", {}, "Texto do jogo"), skill.gameText) : null,
      chips((skill.tags || []).map((t) => TAG_PT[t] || t), "tags small"),
      h("h3", {}, "Gemas de suporte"),
      h("ol", { class: "steps gems" }, this.items),
    );
  }

  onUpdate(hold) {
    revealSteps(this.items, hold);
  }
}

export function revealSteps(items, hold) {
  const n = items.length;
  if (!n) return;
  const reveal = clamp((hold - 0.05) / 0.4) * n;
  const current = Math.min(n - 1, Math.floor(reveal));
  items.forEach((li, i) => {
    li.classList.toggle("on", i < reveal + 0.5);
    li.classList.toggle("current", i === current);
  });
}
