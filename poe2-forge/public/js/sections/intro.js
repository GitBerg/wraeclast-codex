import { Section } from "../section.js";
import { h, chips } from "../dom.js";

export class IntroSection extends Section {
  static flat = true;

  build() {
    const { build, palette } = this.ctx;
    const meta = [
      ["Classe", build.class?.label || build.class?.name],
      ["Ascendência", build.class?.ascendancy],
      ["Arma", build.weapon?.label || build.weapon?.type],
      ["Elemento", palette.theme?.label],
    ];
    this.mount(
      this.eyebrow(build.source === "exemplo" ? "Build de exemplo" : "Build gerada"),
      h("h1", { class: "title" }, build.title),
      h("p", { class: "lead" }, build.subtitle),
      h("dl", { class: "meta" }, meta.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v || "—")))),
      chips(build.intent?.tags || [], "tags"),
      h(
        "div",
        { class: "intents" },
        h("p", {}, h("b", {}, "Limpeza"), build.intent?.clear),
        h("p", {}, h("b", {}, "Boss"), build.intent?.boss),
      ),
      build.warnings?.length ? h("ul", { class: "warnings" }, build.warnings.map((w) => h("li", {}, w))) : null,
    );
  }

  onLayout() {
    this.fitTitle();
  }

  fitTitle() {
    const title = this.panel.querySelector(".title");
    if (!title) return;
    title.style.fontSize = "";
    const prevVisibility = this.panel.style.visibility;
    this.panel.style.visibility = "hidden";
    this.panel.style.display = "block";
    let size = parseFloat(getComputedStyle(title).fontSize);
    for (let i = 0; i < 30 && title.scrollWidth > title.clientWidth + 1 && size > 28; i++) {
      size -= 4;
      title.style.fontSize = `${size}px`;
    }
    this.panel.style.visibility = prevVisibility;
  }
}
