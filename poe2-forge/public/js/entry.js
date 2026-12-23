import { h } from "./dom.js";
import { getPalette, applyCssPalette } from "./palette.js";
import { gemIcon, renderGemCard, TAG_PT } from "./gemcard.js";
import { createHero } from "./hero.js";

const TAG_PALETTE = { fogo: "fire", gelo: "cold", raio: "lightning", caos: "chaos", veneno: "chaos", fisico: "physical", sangramento: "physical" };
const ATTR_PT = { str: "Força", dex: "Destreza", int: "Inteligência" };
const GROUPS = [
  ["elem", "Elemento"],
  ["status", "Status e crítico"],
  ["mech", "Mecânica"],
];
const STEPS = ["Início", "Classe", "Ascendência", "Arma", "Estilo", "Skill", "Forjar"];

async function fetchJson(url, opts) {
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}

function crop(art, size) {
  if (!art) return {};
  const k = size / art.s;
  const url = art.sm && size * (devicePixelRatio || 1) <= 380 ? art.sm : art.url;
  return { width: `${size}px`, height: `${size}px`, backgroundImage: `url('${url}')`, backgroundSize: `${(art.w * k).toFixed(1)}px ${(art.h * k).toFixed(1)}px`, backgroundPosition: `-${(art.x * k).toFixed(1)}px -${(art.y * k).toFixed(1)}px` };
}

function topAttrs(attrs) {
  const sorted = Object.entries(attrs || {}).sort((a, b) => b[1] - a[1]);
  return sorted.filter(([, v]) => v === sorted[0][1]).map(([k]) => ATTR_PT[k]).join(" · ");
}

export async function showEntry() {
  document.body.classList.add("entry-mode");
  const [opts, voices] = await Promise.all([fetchJson("api/forge/options"), fetchJson("api/voices").catch(() => [])]);
  const state = { cls: null, asc: null, weapon: null, tags: new Set(), skill: null, q: "", step: 0 };

  const bg = h("div", { class: "wiz-bg" });
  // fundo da classe: já vem desfocado, pra não pedir um blur de tela cheia a cada quadro
  const setBg = (art) => Object.assign(bg.style, crop(art.bg ? { ...art, url: art.bg, sm: null } : art, Math.round(Math.max(innerWidth, innerHeight) * 1.15)));
  const crumbs = h("nav", { class: "wiz-crumbs" });
  const counter = h("span", { class: "wiz-count" });
  const back = h("button", { type: "button", class: "wiz-back", onClick: () => go(state.step - 1) }, "← voltar");
  const bar = h("header", { class: "wiz-bar" }, back, crumbs, counter);
  const stage = h("div", { class: "wiz-stage" });
  const steps = STEPS.map((_, i) => h("section", { class: "wiz-step", dataset: { i: String(i) } }));
  stage.append(...steps);
  const root = h("div", { class: "wiz" }, bg, bar, stage);
  document.body.append(root);

  const playVoice = (name) => {
    const key = name.toLowerCase();
    const file = voices.find((f) => f.toLowerCase().replace(/\.(mp3|ogg|wav)$/, "") === key) || voices.find((f) => f.toLowerCase().startsWith(key));
    if (!file) return;
    const audio = new Audio(`voices/${encodeURIComponent(file)}`);
    audio.volume = 0.7;
    audio.play().catch(() => {});
  };

  const go = (i) => {
    if (i < 0 || i >= steps.length || i === state.step) return;
    renderStep(i);
    if (i === 0) hero?.resume();
    else hero?.pause();
    steps[i].getBoundingClientRect(); // monta a tela antes de começar a animar
    steps.forEach((s, k) => {
      s.classList.remove("instant");
      s.classList.toggle("left", k < i);
      s.classList.toggle("on", k === i);
    });
    state.step = i;
    document.body.classList.toggle("hero-on", i === 0);
    updateBar();
    steps[i].scrollTop = 0;
  };

  const updateBar = () => {
    bar.classList.toggle("hidden", state.step === 0);
    counter.textContent = `${String(state.step).padStart(2, "0")} / ${String(steps.length - 1).padStart(2, "0")}`;
    const parts = [
      [1, state.cls?.label],
      [2, state.step > 2 ? state.asc || "a Forja escolhe" : null],
      [3, state.step > 3 ? opts.weapons.find((w) => w.id === state.weapon)?.label : null],
      [4, state.step > 4 || state.tags.size ? [...state.tags].map((t) => opts.tags.find((x) => x.id === t)?.label).join(", ") || "livre" : null],
      [5, state.step > 5 ? state.skill || "a Forja escolhe" : null],
    ].filter(([, v]) => v);
    crumbs.replaceChildren(...parts.map(([i, v]) => h("button", { type: "button", class: `crumb ${i === state.step ? "on" : ""}`, onClick: () => go(i) }, h("small", {}, STEPS[i]), v)));
  };

  const setPaletteFromTags = () => {
    const elem = [...state.tags].map((t) => TAG_PALETTE[t]).find(Boolean);
    applyCssPalette(getPalette(elem || "physical"));
  };

  const head = (num, title, sub) => h("header", { class: "ws-head" }, h("p", { class: "ws-num" }, num), h("h2", { class: "ws-title" }, title), sub ? h("p", { class: "ws-sub" }, sub) : null);

  let hero = null;
  const renderIntro = async (el) => {
    const builds = await fetchJson("api/builds").catch(() => []);
    const rename = async (b) => {
      const title = prompt("Novo nome da build", b.title);
      if (!title || title.trim() === b.title) return;
      await fetchJson(`api/builds/${b.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title }) }).catch((e) => alert(e.message));
      renderIntro(el);
    };
    const remove = async (b) => {
      if (!confirm(`Apagar "${b.title}"?`)) return;
      await fetchJson(`api/builds/${b.id}`, { method: "DELETE" }).catch((e) => alert(e.message));
      renderIntro(el);
    };
    hero?.stop();
    hero = createHero({ opts, builds, onStart: () => go(1), onRename: rename, onRemove: remove });
    el.replaceChildren(hero.el);
    hero.start();
  };

  const renderClasses = (el) => {
    const size = Math.max(96, Math.min(170, Math.floor(innerWidth / 9.5)));
    el.replaceChildren(
      head("01", "Escolha a classe"),
      h(
        "div",
        { class: "class-grid" },
        opts.classes.map((c, idx) =>
          h(
            "button",
            {
              type: "button",
              class: `class-tile ${state.cls?.name === c.name ? "on" : ""}`,
              style: { "--d": `${idx * 40}ms` },
              onClick: () => {
                if (state.cls?.name !== c.name) {
                  state.cls = c;
                  state.asc = null;
                  state.weapon = c.weapons[0] || state.weapon;
                }
                if (c.art) setBg(c.art);
                bg.classList.add("on");
                playVoice(c.name);
                go(2);
              },
            },
            h("span", { class: "portrait", style: crop(c.art, size) }),
            h("span", { class: "tile-name" }, c.label),
            h("span", { class: "tile-sub" }, topAttrs(c.attrs)),
          ),
        ),
      ),
    );
  };

  const renderAsc = (el) => {
    const c = state.cls;
    if (!c) return;
    const size = Math.max(150, Math.min(340, Math.floor(Math.min(innerWidth / 4.4, innerHeight / 2.6))));
    const cols = [...c.ascendancies];
    while (cols.length < 3) cols.push(null);
    el.replaceChildren(
      head("02", `${c.label}: escolha a ascendência`, "Cada uma muda o estilo da build. Clique numa coluna."),
      h(
        "div",
        { class: "asc-cols" },
        cols.slice(0, 3).map((a, idx) =>
          a
            ? h(
                "button",
                {
                  type: "button",
                  class: `asc-col ${state.asc === a.name ? "on" : ""}`,
                  style: { "--d": `${idx * 90}ms` },
                  onClick: () => {
                    state.asc = a.name;
                    playVoice(a.name);
                    go(3);
                  },
                },
                h("span", { class: "portrait big", style: crop(a.art, size) }),
                h("span", { class: "asc-name" }, a.name),
                h("ul", { class: "asc-teaser" }, a.teaser.map((t) => h("li", {}, t))),
                h("span", { class: "asc-pick-btn" }, "Escolher"),
              )
            : h("div", { class: "asc-col soon", style: { "--d": `${idx * 90}ms` } }, h("span", { class: "portrait big empty", style: { width: `${size}px`, height: `${size}px` } }, "?"), h("span", { class: "asc-name" }, "Em breve"), h("p", { class: "hint-txt" }, "Ascendência ainda não lançada")),
        ),
      ),
      h(
        "div",
        { class: "ws-foot" },
        h(
          "button",
          {
            type: "button",
            class: `btn ghost ${state.asc === null && state.step > 2 ? "on" : ""}`,
            onClick: () => {
              state.asc = null;
              go(3);
            },
          },
          "Deixa a Forja escolher",
        ),
      ),
    );
  };

  const renderWeapons = (el) => {
    const typical = new Set(state.cls?.weapons || []);
    const list = [...opts.weapons].sort((a, b) => (typical.has(b.id) ? 1 : 0) - (typical.has(a.id) ? 1 : 0));
    el.replaceChildren(
      head("03", "Com que arma?", "As marcadas com ★ são as típicas da classe, mas qualquer uma vale."),
      h(
        "div",
        { class: "weapon-grid" },
        list.map((w, idx) =>
          h(
            "button",
            {
              type: "button",
              class: `weapon-card ${state.weapon === w.id ? "on" : ""} ${typical.has(w.id) ? "typical" : ""}`,
              style: { "--d": `${idx * 25}ms` },
              onClick: () => {
                state.weapon = w.id;
                state.skill = null;
                go(4);
              },
            },
            h("span", { class: "wc-name" }, w.label),
            typical.has(w.id) ? h("span", { class: "wc-tag" }, "★ típica") : null,
          ),
        ),
      ),
    );
  };

  const renderTags = (el) => {
    const toggle = (id, btn) => {
      if (state.tags.has(id)) state.tags.delete(id);
      else state.tags.add(id);
      btn.classList.toggle("on", state.tags.has(id));
      setPaletteFromTags();
      updateBar();
    };
    el.replaceChildren(
      head("04", "Qual o estilo?", "Marque quantos quiser. O elemento muda a cor da build."),
      h(
        "div",
        { class: "tag-groups" },
        GROUPS.map(([g, label]) =>
          h(
            "div",
            { class: "tag-group" },
            h("h3", {}, label),
            h(
              "div",
              { class: `tag-tiles ${g}` },
              opts.tags
                .filter((t) => t.group === g)
                .map((t) => {
                  const btn = h("button", { type: "button", class: `tag-tile t-${t.id} ${state.tags.has(t.id) ? "on" : ""}`, onClick: () => toggle(t.id, btn) }, t.label);
                  return btn;
                }),
            ),
          ),
        ),
      ),
      h("div", { class: "ws-foot" }, h("button", { type: "button", class: "btn cta", onClick: () => go(5) }, "Continuar →")),
    );
  };

  let skillReq = 0;
  const renderSkills = (el) => {
    const grid = h("div", { class: "sk-grid" });
    const detail = h("aside", { class: "sk-detail" });
    const search = h("input", { class: "field", type: "search", placeholder: "Procurar skill pelo nome…", value: state.q });
    let skills = [];
    const showDetail = () => {
      const s = skills.find((x) => x.name === state.skill);
      detail.replaceChildren(s ? renderGemCard(s, { video: true }) : h("div", { class: "sk-auto" }, h("p", { class: "gc-name" }, "A Forja escolhe"), h("p", { class: "gc-pt" }, "Ela pega o melhor par de skill de limpeza + skill de boss pra classe, arma e estilo que você marcou."), h("p", { class: "hint-txt" }, "Ou clique numa skill pra travar ela como principal.")));
    };
    const paint = () => {
      grid.replaceChildren(
        h("button", { type: "button", class: `sk-card auto ${state.skill ? "" : "on"}`, onClick: () => ((state.skill = null), paint()) }, h("span", { class: "skill-ic auto-ic" }, "✦"), h("span", { class: "sk-name" }, "A Forja escolhe"), h("span", { class: "sk-type" }, "melhor par limpeza + boss")),
        ...skills.map((s) =>
          h(
            "button",
            { type: "button", class: `sk-card ${state.skill === s.name ? "on" : ""}`, onClick: () => ((state.skill = state.skill === s.name ? null : s.name), paint()), onMouseenter: () => !state.skill && detail.replaceChildren(renderGemCard(s)) },
            gemIcon(s),
            h("span", { class: "sk-name" }, s.name),
            h("span", { class: "sk-type" }, (s.tags || []).filter((t) => TAG_PT[t]).slice(0, 3).map((t) => TAG_PT[t]).join(" · ")),
          ),
        ),
      );
      showDetail();
    };
    const load = async () => {
      const req = ++skillReq;
      const params = new URLSearchParams({ class: state.cls?.name || "", weapon: state.weapon || "", tags: [...state.tags].join(","), q: state.q });
      const list = await fetchJson(`api/forge/skills?${params}`).catch(() => []);
      if (req !== skillReq) return;
      skills = list;
      paint();
    };
    let t = 0;
    search.addEventListener("input", () => {
      clearTimeout(t);
      t = setTimeout(() => {
        state.q = search.value.trim();
        load();
      }, 220);
    });
    grid.addEventListener("mouseleave", showDetail);
    el.replaceChildren(head("05", "Skill principal", "Opcional. Passe o mouse pra ver o que cada uma faz."), h("div", { class: "sk-layout" }, h("div", { class: "sk-left" }, search, grid), detail), h("div", { class: "ws-foot" }, h("button", { type: "button", class: "btn cta", onClick: () => go(6) }, "Continuar →")));
    load();
  };

  const renderForge = (el) => {
    const clearInput = h("input", { class: "field", type: "text", placeholder: "Ex.: limpar a tela com meteoros de fogo", maxlength: "120" });
    const bossInput = h("input", { class: "field", type: "text", placeholder: "Ex.: combo pra derreter pináculo", maxlength: "120" });
    const status = h("p", { class: "entry-status" });
    const asc = state.cls?.ascendancies.find((a) => a.name === state.asc);
    const submit = h("button", { type: "button", class: "btn forge-btn" }, "Forjar build");
    const forging = h("div", { class: "forging" }, h("div", { class: "forging-ring" }), h("p", {}, "forjando"), h("span", { class: "forging-step" }));
    submit.addEventListener("click", async () => {
      submit.disabled = true;
      forging.classList.add("on");
      status.textContent = "";
      const stepLine = forging.querySelector(".forging-step");
      const poll = setInterval(() => {
        fetchJson("api/forge/status").then((r) => (stepLine.textContent = r.step || ""), () => {});
      }, 500);
      try {
        const { id } = await fetchJson("api/forge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ class: state.cls.name, ascendancy: state.asc, weapon: state.weapon, tags: [...state.tags], skill: state.skill, clear: clearInput.value.trim(), boss: bossInput.value.trim() }),
        });
        clearInterval(poll);
        setTimeout(() => (location.href = `./?build=${encodeURIComponent(id)}`), 700);
      } catch (err) {
        clearInterval(poll);
        forging.classList.remove("on");
        status.textContent = `Não deu pra forjar: ${err.message}`;
        submit.disabled = false;
      }
    });
    const summary = [
      ["Classe", state.cls?.label],
      ["Ascendência", state.asc || "a Forja escolhe"],
      ["Arma", opts.weapons.find((w) => w.id === state.weapon)?.label],
      ["Estilo", [...state.tags].map((t) => opts.tags.find((x) => x.id === t)?.label).join(", ") || "livre"],
      ["Skill principal", state.skill || "a Forja escolhe"],
    ];
    el.replaceChildren(
      head("06", "Última coisa", "Se quiser, diga em poucas palavras o que espera da build."),
      h(
        "div",
        { class: "forge-layout" },
        h("div", { class: "forge-summary" }, h("span", { class: "portrait", style: crop(asc?.art || state.cls?.art, 150) }), h("dl", {}, summary.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v || "—"))))),
        h("div", { class: "forge-form" }, h("label", { class: "field-label" }, "Limpeza", clearInput), h("label", { class: "field-label" }, "Boss", bossInput), h("div", { class: "forge-actions" }, submit, status)),
      ),
      forging,
    );
  };

  const renderers = [renderIntro, renderClasses, renderAsc, renderWeapons, renderTags, renderSkills, renderForge];
  const renderStep = (i) => renderers[i](steps[i]);

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.step > 0 && document.activeElement?.tagName !== "INPUT") go(state.step - 1);
  });

  // retratos já decodificados quando a pessoa chegar neles
  const warm = () => opts.classes.forEach((c) => [c.art, ...c.ascendancies.map((a) => a.art)].forEach((a, k) => { if (a?.sm) { const im = new Image(); im.src = k ? a.url : a.sm; im.decode?.().catch(() => {}); } }));
  (window.requestIdleCallback ?? setTimeout)(warm);

  setPaletteFromTags();
  renderStep(0);
  document.body.classList.add("hero-on");
  steps[0].classList.add("on", "instant");
  updateBar();
}
