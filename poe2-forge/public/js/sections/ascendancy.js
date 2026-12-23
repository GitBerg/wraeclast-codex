import { Section } from "../section.js";
import { h, spriteIcon } from "../dom.js";
import { revealSteps } from "./skill.js";

const SVG = "http://www.w3.org/2000/svg";

export class AscendancySection extends Section {
  static flat = true;

  build() {
    const { build } = this.ctx;
    const asc = build.ascendancy || { name: build.class?.ascendancy, nodes: [] };
    this.items = asc.nodes.map((node) => h("li", {}, this.passiveIcon(node.name, 36), h("span", { class: "name" }, node.name), h("span", { class: "why" }, node.effect)));
    const tree = this.renderTree(build.art?.ascTree, build.art?.sheet);
    // retrato da ascendência ao lado do título, no mesmo medalhão da tela inicial
    const a = build.art?.ascArt;
    const portrait = a ? h("span", { class: "asc-portrait", style: (() => {
      const S = 96;
      const k = S / a.s;
      return { backgroundImage: `url('${a.url}')`, backgroundSize: `${(a.w * k).toFixed(1)}px ${(a.h * k).toFixed(1)}px`, backgroundPosition: `-${(a.x * k).toFixed(1)}px -${(a.y * k).toFixed(1)}px` };
    })() }) : null;
    this.mount(
      this.eyebrow("Ascendência"),
      h("div", { class: portrait ? "asc-head" : "" }, portrait, h("h2", {}, asc.name || "—")),
      h("p", { class: "lead" }, `Ordem dos pontos de ascendência da ${build.class?.label || build.class?.name}. Cada prova libera o próximo.`),
      h("div", { class: tree ? "asc-layout" : "" }, tree, h("ol", { class: "steps icons" }, this.items)),
    );
  }

  renderTree(data, sheet) {
    if (!data?.nodes?.length) return null;
    const size = 360;
    const pad = 26;
    const xs = data.nodes.map((n) => n.x);
    const ys = data.nodes.map((n) => n.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1);
    const k = (size - pad * 2) / span;
    const offX = (size - (Math.max(...xs) - minX) * k) / 2;
    const offY = (size - (Math.max(...ys) - minY) * k) / 2;
    const pos = new Map(data.nodes.map((n) => [n.id, [(n.x - minX) * k + offX, (n.y - minY) * k + offY]]));
    const lit = new Set(data.nodes.filter((n) => n.lit).map((n) => n.id));
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
    svg.setAttribute("class", "asc-edges");
    for (const [a, b] of data.edges) {
      const [x1, y1] = pos.get(a);
      const [x2, y2] = pos.get(b);
      const line = document.createElementNS(SVG, "line");
      Object.entries({ x1, y1, x2, y2 }).forEach(([key, v]) => line.setAttribute(key, v.toFixed(1)));
      line.setAttribute("class", lit.has(a) && lit.has(b) ? "lit" : "");
      svg.append(line);
    }
    const box = h("div", { class: "asc-tree", style: { width: `${size}px`, height: `${size}px` } }, svg);
    for (const n of data.nodes) {
      const [x, y] = pos.get(n.id);
      const s = n.k === "n" ? 30 : n.k === "as" ? 24 : 16;
      const icon = n.ic ? spriteIcon(sheet, n.ic, s, `pas-${n.k === "n" ? "n" : "s"}`) : h("span", { class: "pas-ic", style: { "--s": `${s}px` } });
      box.append(h("div", { class: `asc-node ${n.lit ? "lit" : ""} k-${n.k}`, style: { left: `${x}px`, top: `${y}px` }, title: n.name || "" }, icon, n.pick ? h("b", { class: "asc-pick" }, String(n.pick)) : null));
    }
    return box;
  }

  onUpdate(hold) {
    revealSteps(this.items, hold);
  }
}
