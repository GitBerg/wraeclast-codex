import { h } from "./dom.js";

export const GEM_CSS = { r: "#c0392b", g: "#2f9e4f", b: "#3466d4", w: "#b9b2a4" };
export const TAG_PT = { spell: "spell", attack: "ataque", area: "área", projectile: "projétil", fire: "fogo", cold: "gelo", lightning: "raio", chaos: "caos", physical: "físico", sustained: "contínua", duration: "duração", melee: "corpo a corpo", minion: "minion", channelling: "canalizada", strike: "golpe", slam: "pancada", nova: "nova", storm: "tempestade", chaining: "encadeia", totem: "totem", trap: "armadilha", travel: "movimento", payoff: "finalizador", detonator: "detonador", stages: "estágios", hazard: "perigo no chão", remnant: "remanescente", repeatable: "repetível", grenade: "granada", ammunition: "munição", curse: "maldição", herald: "arauto", buff: "buff", persistent: "persistente", trigger: "gatilho", warcry: "grito", mark: "marca", meta: "meta", conditional: "condicional", support: "suporte" };
const ATTR_LABEL = { strength: "For", dexterity: "Des", intelligence: "Int" };

export function youtubeUrl(name) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`path of exile 2 ${name}`)}`;
}

function initials(name) {
  const words = String(name).replace(/\b(I|II|III|IV)\b/g, "").trim().split(/\s+/);
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

export function gemIcon(info, cls = "") {
  const wrap = h("span", { class: `skill-ic ${cls}`, style: { "--gem": GEM_CSS[info?.c] || GEM_CSS.w } }, h("span", { class: "skill-ic-txt" }, initials(info?.name || "?")));
  if (info?.i) {
    const img = h("img", { src: `api/img/${info.i}.webp`, alt: "", loading: "lazy", onError: () => img.remove(), onLoad: () => wrap.classList.add("has-img") });
    wrap.append(img);
  }
  return wrap;
}

export function renderGemCard(info, { video = false } = {}) {
  if (!info) return h("div", { class: "gem-card" }, h("p", { class: "gc-name" }, "Gema sem dados"));
  const rq = Object.entries(info.rq || {}).filter(([, v]) => v > 0).map(([k, v]) => `${ATTR_LABEL[k]} ${v}`);
  const tags = (info.tags || []).filter((t) => TAG_PT[t] && t !== "support").slice(0, 6);
  return h(
    "div",
    { class: "gem-card", style: { "--gem": GEM_CSS[info.c] || GEM_CSS.w } },
    h("div", { class: "gc-head" }, gemIcon(info, "lg"), h("div", {}, h("p", { class: "gc-name" }, info.name), h("p", { class: "gc-kind" }, [info.k === "support" ? "Suporte" : "Skill", info.tier ? `tier ${info.tier}` : null, ...rq].filter(Boolean).join(" · ")))),
    info.pt ? h("p", { class: "gc-pt" }, info.pt) : null,
    tags.length ? h("ul", { class: "gc-tags" }, tags.map((t) => h("li", {}, TAG_PT[t]))) : null,
    info.game ? h("p", { class: "gc-game" }, h("span", {}, "Texto do jogo"), info.game) : null,
    video && info.video ? h("iframe", { class: "gc-video", src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(info.video)}`, title: info.name, allow: "encrypted-media; picture-in-picture", allowfullscreen: true, loading: "lazy" }) : null,
    h("a", { class: "gc-yt", href: youtubeUrl(info.name), target: "_blank", rel: "noopener" }, "▶ Ver vídeos no YouTube"),
  );
}

export function bindGemHover(root, lookup) {
  const tip = h("div", { class: "gem-tip" });
  document.body.append(tip);
  let current = null;
  let hideTimer = 0;
  const hide = () => {
    hideTimer = setTimeout(() => {
      tip.classList.remove("on");
      current = null;
    }, 180);
  };
  const show = (row) => {
    clearTimeout(hideTimer);
    const name = row.querySelector("[data-gem]")?.dataset.gem;
    if (!name) return;
    if (current !== row) {
      current = row;
      tip.replaceChildren(renderGemCard(lookup(name)));
    }
    const r = row.getBoundingClientRect();
    const tw = tip.offsetWidth || 320;
    const th = tip.offsetHeight || 220;
    const left = r.right + 16 + tw > innerWidth ? Math.max(12, r.left - tw - 16) : r.right + 16;
    const top = Math.min(Math.max(12, r.top + r.height / 2 - th / 2), innerHeight - th - 12);
    tip.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    tip.classList.add("on");
  };
  root.addEventListener("pointerover", (e) => {
    const row = e.target.closest("li, .skill-head");
    if (row && row.querySelector("[data-gem]")) show(row);
  });
  root.addEventListener("pointerout", (e) => {
    const row = e.target.closest("li, .skill-head");
    if (row && !row.contains(e.relatedTarget) && !tip.contains(e.relatedTarget)) hide();
  });
  const hideNow = () => {
    clearTimeout(hideTimer);
    tip.classList.remove("on");
    current = null;
  };
  for (const ev of ["wheel", "keydown", "touchmove"]) window.addEventListener(ev, hideNow, { passive: true });
  tip.addEventListener("pointerenter", () => clearTimeout(hideTimer));
  tip.addEventListener("pointerleave", hide);
}
