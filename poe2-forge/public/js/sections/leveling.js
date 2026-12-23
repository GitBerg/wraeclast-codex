import { Section } from "../section.js";
import { h } from "../dom.js";
import { clamp, easeInOutCubic } from "../math.js";

export class LevelSection extends Section {
  static flat = true;

  build() {
    const { build, store } = this.ctx;
    const list = build.leveling || [];
    const lv = list[this.arg];
    this.lv = lv;
    const prev = list[this.arg - 1];
    const prevSkills = new Set(prev?.skills || []);
    this.isLast = this.arg === list.length - 1;
    const newSkills = (lv.skills || []).filter((s) => !prevSkills.has(s));

    const [from, to] = lv.range;
    this.fill = h("i", { class: "lvbar-fill", style: { left: `${from}%`, width: "0%" } });
    const bar = h(
      "div",
      { class: "lvbar" },
      h("div", { class: "lvbar-track" }, h("i", { class: "lvbar-done", style: { width: `${from}%` } }), this.fill),
      h("div", { class: "lvbar-marks" }, h("span", { style: { left: `${from}%` } }, `nv ${from}`), h("span", { class: "end", style: { left: `${to}%` } }, `nv ${to}`)),
    );

    this.nodesBox = h("div");
    const skills = lv.skills || [];
    const skillChips = this.gemChips(skills, "skills");
    [...skillChips.children].forEach((li) => newSkills.includes(li.textContent) && li.classList.add("new"));

    // Suportes por skill: clicar numa skill mostra os suportes dela (builds antigas só têm os da principal).
    const per = lv.skillSupports || { [skills[0]]: lv.supports || [] };
    this.supTitle = h("h3", {});
    this.supBoxes = new Map(Object.entries(per).map(([name, list]) => [name, this.gemChips(list, "small")]));
    this.supWrap = h("div", { class: "sup-wrap" }, [...this.supBoxes.values()]);
    this.skillLis = [...skillChips.children];
    this.skillLis.forEach((li, i) => {
      if (!this.supBoxes.has(skills[i])) return;
      li.classList.add("pickable");
      li.title = "Ver os suportes desta skill";
      li.addEventListener("click", () => this.selectSkill(skills[i]));
    });
    this.selectSkill(skills.find((n) => this.supBoxes.has(n)));
    this.mount(
      h("div", { class: "bignum" }, String(to)),
      this.eyebrow(`Leveling · ${this.arg + 1} de ${list.length}`),
      h("h2", {}, lv.title),
      h("p", { class: "range" }, `Nível ${from} → ${to}`),
      bar,
      h("h3", {}, "Skills"),
      skillChips,
      this.supTitle,
      this.supWrap,
      h("h3", {}, "Passivas"),
      this.nodesBox,
      h("p", { class: "gear" }, h("b", {}, "Equipamento"), lv.gear),
      h("p", { class: "tip" }, lv.tip),
    );
    this.renderNodes(store.get("branch"));
    if (this.isLast) store.on((key, value) => key === "branch" && this.renderNodes(value));
    this.lastFill = -1;
  }

  selectSkill(name) {
    const skills = this.lv.skills || [];
    for (const [n, box] of this.supBoxes) box.style.display = n === name ? "" : "none";
    this.skillLis.forEach((li, i) => li.classList.toggle("sel", skills[i] === name && this.supBoxes.size > 1));
    this.supTitle.replaceChildren(...["Suportes", this.supBoxes.size > 1 && name ? h("span", { class: "sup-of" }, ` · ${name}`) : null].filter(Boolean));
  }

  renderNodes(branchId) {
    const { build } = this.ctx;
    let nodes = this.lv.nodes || [];
    if (this.isLast) {
      const branch = (build.branches || []).find((b) => b.id === branchId);
      if (branch) nodes = [`${branch.label}:`, ...branch.nodes];
    }
    this.nodesBox.replaceChildren(this.passiveChips(nodes));
  }

  onUpdate(hold) {
    const [from, to] = this.lv.range;
    const w = ((to - from) * easeInOutCubic(clamp((hold - 0.02) / 0.4))).toFixed(1);
    if (w === this.lastFill) return;
    this.lastFill = w;
    this.fill.style.width = `${w}%`;
  }
}
