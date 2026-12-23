import { Stage } from "./stage.js";
import { Timeline } from "./timeline.js";
import { createStory } from "./story.js";
import { createStore } from "./store.js";
import { getPalette, applyCssPalette } from "./palette.js";
import { prepareTree } from "./tree-data.js";
import { h, leaveTo } from "./dom.js";
import { bindGemHover } from "./gemcard.js";
import { mountPicker } from "./picker.js";
import { createChapters } from "./chapters.js";

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

async function fetchTree() {
  try {
    return prepareTree(await fetchJson("api/game/tree"));
  } catch (err) {
    console.warn("árvore indisponível, usando constelação procedural", err);
    return null;
  }
}

function fillPicker(list, currentId) {
  mountPicker(document.getElementById("build-picker"), list, currentId);
}

// Ir pra uma seção: vizinha desliza; longe, o véu escurece, troca e clareia (sem atravessar o guia inteiro).
let veilBusy = false;
function travel(timeline, i) {
  if (Math.abs(i - timeline.activeIndex) <= 1) return timeline.goTo(i);
  if (veilBusy) return;
  veilBusy = true;
  const veil = document.getElementById("veil");
  veil.classList.add("on");
  setTimeout(() => {
    timeline.jumpTo(i);
    setTimeout(() => {
      veil.classList.remove("on");
      veilBusy = false;
    }, 120);
  }, 320);
}

function createRail(sections, timeline) {
  const rail = document.getElementById("rail");
  const buttons = sections.map((s, i) =>
    h("button", { type: "button", title: s.label, onClick: () => travel(timeline, i) }, h("span", { class: "rail-label" }, s.label)),
  );
  rail.replaceChildren(...buttons);
  let last = -1;
  return () => {
    const idx = timeline.activeIndex;
    if (idx === last) return;
    last = idx;
    buttons.forEach((b, i) => b.classList.toggle("active", i === idx));
  };
}

function showError(err) {
  const loader = document.getElementById("loader");
  loader.classList.add("error");
  loader.querySelector("p").textContent = `a forja falhou: ${err.message}`;
  console.error(err);
}

function codexLink() {
  fetch("api/env")
    .then((r) => r.json())
    .then((env) => {
      const a = document.getElementById("codex-link");
      a.href = env.codexUrl;
      a.hidden = false;
    })
    .catch(() => {});
}

async function boot() {
  codexLink();
  const list = await fetchJson("api/builds");
  const wanted = new URLSearchParams(location.search).get("build");
  const id = list.some((b) => b.id === wanted) ? wanted : null;
  fillPicker(list, id);
  document.querySelector(".new-build")?.addEventListener("click", (e) => {
    e.preventDefault();
    leaveTo("./");
  });
  if (!id) {
    const { showEntry } = await import("./entry.js");
    await showEntry();
    document.getElementById("loader").classList.add("done");
    return;
  }

  const [build, tree] = await Promise.all([fetchJson(`api/builds/${id}`), fetchTree()]);
  document.title = `${build.title} · Forja`;
  const badge = document.getElementById("badge");
  badge.hidden = false;
  const setBadge = () => {
    if (build.calc) badge.textContent = `${build.source === "gerada" ? "gerada" : "exemplo"} · números do PoB2 ${build.calc.version || ""} · nível ${build.calc.level}`.replace(/\s+·/g, " ·");
    else badge.textContent = build.source === "gerada" ? "gerada · sem cálculo do PoB ainda" : "valores ilustrativos";
  };
  setBadge();

  const palette = getPalette(build.palette);
  applyCssPalette(palette);

  const stage = new Stage(document.getElementById("gl"));
  stage.setPalette(palette);

  const defaultBranch = (build.branches || []).find((b) => b.id === "mista")?.id || build.branches?.[0]?.id || null;
  const store = createStore({ branch: defaultBranch });
  const ctx = { stage, build, palette, store, tree, overlay: document.getElementById("overlay"), labels: document.getElementById("labels") };

  const sections = createStory(ctx);
  bindGemHover(ctx.overlay, (name) => build.art?.gems?.[name] || null);
  const timeline = new Timeline(sections.length);
  ctx.timeline = timeline;
  timeline.travel = (i) => travel(timeline, i);
  timeline.bind(window);
  timeline.onInteract(() => document.getElementById("hint").classList.add("gone"));
  const updateRail = createRail(sections, timeline);
  const updateChapters = createChapters(sections, timeline);

  stage.onResize = () => sections.forEach((s) => s.layout());

  // Build gerada sem número: pede o cálculo ao PoB2 (via Codex) e atualiza as ramificações quando chegar.
  if (build.source === "gerada" && !build.calc) {
    badge.textContent = "calculando no PoB2…";
    fetch(`api/builds/${id}/calc`, { method: "POST" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || r.status);
        build.calc = data.calc;
        for (const b of build.branches || []) Object.assign(b, (data.branches || []).find((x) => x.id === b.id) || {});
        setBadge();
        store.set("calc", data.calc.at);
      })
      .catch((err) => {
        badge.textContent = "gerada · PoB2 indisponível";
        badge.title = err.message;
      });
  }
  window.forja = { timeline, sections, store, stage };

  const L = sections.length;
  let lastTime = performance.now();
  let first = true;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const time = now / 1000;
    timeline.update(dt);
    stage.updateCamera(dt);
    const pos = timeline.position;
    const actives = [];
    for (const s of sections) {
      const d = pos - s.index;
      s.update(d, dt, time);
      if (s.active) actives.push([d, s]);
    }
    actives.sort((a, b) => b[0] - a[0]);
    stage.layers = actives.map(([, s]) => s.scene);
    updateRail();
    updateChapters();
    stage.render(dt, time);
    if (first) {
      first = false;
      document.getElementById("loader").classList.add("done");
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

boot().catch(showError);
