// Tela inicial: medalhão forjado com as ascendências do PoE2, fundo com a mesma arte desfocada e brasas subindo.
import { h, leaveTo } from "./dom.js";

const RUNES = "✦ FORÇA · DESTREZA · INTELIGÊNCIA ✦ WRAECLAST ✦ FOGO · GELO · RAIO · CAOS ✦ FORJA DE BUILDS ✦ PATH OF EXILE II ";
const SVGNS = "http://www.w3.org/2000/svg";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}


const ICON = {
  edit: "M4 20h4L19 9l-4-4L4 16v4Z M13.5 6.5l4 4",
  trash: "M5 7h14 M10 7V4.5h4V7 M7 7l1 13h8l1-13 M10.5 11v6 M13.5 11v6",
};
const icon = (d) => svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d }));

function cropStyle(art, size) {
  const k = size / art.s;
  return { backgroundImage: `url('${art.url}')`, backgroundSize: `${(art.w * k).toFixed(1)}px ${(art.h * k).toFixed(1)}px`, backgroundPosition: `-${(art.x * k).toFixed(1)}px -${(art.y * k).toFixed(1)}px` };
}

function apply(el, style) {
  for (const [k, v] of Object.entries(style)) el.style[k] = v;
}

// Anel com a inscrição girando, marcas de grau e o aro duplo.
function ring() {
  const path = svg("path", { id: "hero-rune-path", d: "M 200,200 m -176,0 a 176,176 0 1,1 352,0 a 176,176 0 1,1 -352,0", fill: "none" });
  const text = svg("text", { class: "rune-text" }, svg("textPath", { href: "#hero-rune-path", startOffset: "0" }, RUNES.repeat(2)));
  const ticks = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r1 = i % 6 === 0 ? 190 : 194;
    ticks.push(svg("line", { x1: 200 + Math.cos(a) * r1, y1: 200 + Math.sin(a) * r1, x2: 200 + Math.cos(a) * 198, y2: 200 + Math.sin(a) * 198 }));
  }
  const gems = [0, 90, 180, 270].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return svg("rect", { x: 200 + Math.cos(a) * 160 - 5, y: 200 + Math.sin(a) * 160 - 5, width: 10, height: 10, transform: `rotate(45 ${200 + Math.cos(a) * 160} ${200 + Math.sin(a) * 160})`, class: "rune-gem" });
  });
  return {
    spin: svg("svg", { class: "med-ring spin", viewBox: "0 0 400 400", "aria-hidden": "true" }, svg("defs", {}, path), text, svg("g", { class: "ticks" }, ...ticks)),
    still: svg(
      "svg",
      { class: "med-ring", viewBox: "0 0 400 400", "aria-hidden": "true" },
      svg("defs", {}, svg("linearGradient", { id: "hero-gold", x1: "0", y1: "0", x2: "0", y2: "1" }, svg("stop", { offset: "0", "stop-color": "#fff1c9" }), svg("stop", { offset: "0.45", "stop-color": "#d9b067" }), svg("stop", { offset: "0.7", "stop-color": "#7d5a22" }), svg("stop", { offset: "1", "stop-color": "#e8cd8a" }))),
      svg("circle", { cx: 200, cy: 200, r: 199, class: "rim thin" }),
      svg("circle", { cx: 200, cy: 200, r: 160, class: "rim thick" }),
      svg("circle", { cx: 200, cy: 200, r: 152, class: "rim thin" }),
      ...gems,
    ),
  };
}

function divider() {
  return svg(
    "svg",
    { class: "hero-divider", viewBox: "0 0 420 24", "aria-hidden": "true" },
    svg("path", { d: "M0 12 H168 M252 12 H420", class: "line" }),
    svg("path", { d: "M176 12 L188 4 L200 12 L188 20 Z M220 12 L232 4 L244 12 L232 20 Z", class: "orn" }),
    svg("rect", { x: 204, y: 6, width: 12, height: 12, transform: "rotate(45 210 12)", class: "gem" }),
  );
}

function embers(canvas) {
  const ctx = canvas.getContext("2d");
  let w = 0;
  let hgt = 0;
  let dpr = 1;
  const parts = [];
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = canvas.clientWidth;
    hgt = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
  };
  const spawn = (initial) => ({
    x: Math.random() * w,
    y: initial ? Math.random() * hgt : hgt + 10,
    r: 0.6 + Math.random() * 1.9,
    vy: 18 + Math.random() * 46,
    sway: 10 + Math.random() * 26,
    ph: Math.random() * Math.PI * 2,
    life: 0,
    max: 5 + Math.random() * 7,
    hue: 18 + Math.random() * 24,
  });
  resize();
  addEventListener("resize", resize);
  const count = () => Math.round(Math.min(110, w / 14));
  for (let i = 0; i < count(); i++) parts.push(spawn(true));
  let last = performance.now();
  let running = true;
  const frame = (now) => {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (canvas.isConnected && canvas.offsetParent !== null) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, hgt);
      ctx.globalCompositeOperation = "lighter";
      while (parts.length < count()) parts.push(spawn(false));
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        p.y -= p.vy * dt;
        const x = p.x + Math.sin(p.ph + p.life * 1.3) * p.sway;
        const t = p.life / p.max;
        if (t >= 1 || p.y < -20) {
          parts[i] = spawn(false);
          continue;
        }
        const a = Math.sin(Math.PI * t) * (0.55 + 0.45 * Math.sin(p.life * 9 + p.ph));
        const g = ctx.createRadialGradient(x, p.y, 0, x, p.y, p.r * 5);
        g.addColorStop(0, `hsla(${p.hue + 20}, 100%, 78%, ${a})`);
        g.addColorStop(0.25, `hsla(${p.hue}, 100%, 55%, ${a * 0.6})`);
        g.addColorStop(1, `hsla(${p.hue}, 100%, 40%, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, p.y, p.r * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    requestAnimationFrame(frame);
  };
  if (!reduced()) requestAnimationFrame(frame);
  const stop = () => {
    running = false;
    removeEventListener("resize", resize);
  };
  stop.pause = () => (running = false);
  stop.resume = () => {
    if (running || reduced()) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };
  return stop;
}

export function createHero({ opts, onStart, builds, onRename, onRemove }) {
  const ascs = opts.classes.flatMap((c) => (c.ascendancies || []).filter((a) => a.art).map((a) => ({ name: a.name, cls: c.label, art: a.art, clsArt: c.art || a.art })));
  const portraitOf = (b) => {
    const cls = opts.classes.find((c) => c.name === b.class?.name);
    const asc = cls?.ascendancies?.find((a) => a.name === b.class?.ascendancy);
    return asc?.art || cls?.art || null;
  };

  const bgA = h("div", { class: "hero-bg-img" });
  const bgB = h("div", { class: "hero-bg-img" });
  const artA = h("div", { class: "med-art" });
  const artB = h("div", { class: "med-art" });
  const capName = h("span", { class: "med-name" });
  const capCls = h("span", { class: "med-cls" });
  const caption = h("p", { class: "med-caption" }, capName, capCls);
  const rings = ring();
  const medal = h("div", { class: "medallion" }, rings.spin, h("div", { class: "med-frame" }, artA, artB, h("div", { class: "med-glass" })), rings.still, caption);
  const canvas = h("canvas", { class: "hero-embers", "aria-hidden": "true" });

  const card = (b, editable) => {
    const art = portraitOf(b);
    const href = `./?build=${encodeURIComponent(b.id)}`;
    return h(
      "li",
      { class: `bcard ${editable ? "own" : ""}` },
      h(
        "a",
        { href, title: b.title, onClick: (e) => (e.preventDefault(), leaveTo(href)) },
        h("span", { class: "bcard-portrait", style: art ? cropStyle(art.sm ? { ...art, url: art.sm } : art, editable ? 64 : 48) : {} }),
        h("span", { class: "bcard-text" }, h("span", { class: "bcard-title" }, b.title), h("span", { class: "bcard-sub" }, h("span", {}, b.class?.label || b.class?.name || ""), b.class?.ascendancy ? h("span", {}, b.class.ascendancy) : null)),
      ),
      editable
        ? h(
            "span",
            { class: "bcard-actions" },
            h("button", { type: "button", class: "bcard-icon", title: "Renomear", "aria-label": "Renomear", onClick: () => onRename(b) }, icon(ICON.edit)),
            h("button", { type: "button", class: "bcard-icon danger", title: "Apagar", "aria-label": "Apagar", onClick: () => onRemove(b) }, icon(ICON.trash)),
          )
        : null,
    );
  };
  // só as builds da pessoa (as de exemplo saíram); elas ficam numa gaveta que sobe de baixo
  const mine = builds.filter((b) => b.source === "gerada");
  const closeDrawer = () => hero.classList.remove("drawer-open");
  const openDrawer = () => {
    hero.classList.add("drawer-open");
    drawer.querySelector("a")?.focus({ preventScroll: true });
  };
  const drawer = h(
    "section",
    { class: "hero-drawer", "aria-label": "Suas builds" },
    h("div", { class: "drawer-head" },
      h("h3", { class: "shelf-title" }, h("span", {}, `Suas builds (${mine.length})`), h("i")),
      h("button", { type: "button", class: "drawer-close", "aria-label": "Fechar", title: "Fechar (Esc)", onClick: closeDrawer }, "✕"),
    ),
    mine.length ? h("ul", { class: "bcards" }, mine.map((b) => card(b, true))) : h("p", { class: "shelf-empty" }, "Nenhuma ainda. A primeira sai da bigorna daqui a pouco."),
  );
  const scrim = h("div", { class: "drawer-scrim", onClick: closeDrawer });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && hero.classList.contains("drawer-open")) closeDrawer();
  });

  const hero = h(
    "div",
    { class: "hero" },
    h("div", { class: "hero-bg" }, bgA, bgB),
    h("div", { class: "hero-fog" }),
    canvas,
    h("div", { class: "hero-vignette" }),
    h(
      "div",
      { class: "hero-grid" },
      h(
        "div",
        { class: "hero-copy" },
        h("p", { class: "hero-eyebrow" }, "Path of Exile 2 · guia de builds"),
        h("h1", { class: "hero-title" }, "Forja"),
        divider(),
        h("p", { class: "hero-tag" }, "Forje sua build"),
        h("p", { class: "hero-lead" }, "Classe, ascendência, arma e estilo. A Forja monta skills, suportes, árvore, itens e leveling com os dados do patch atual, e testa cada escolha no Path of Building 2."),
        h(
          "div",
          { class: "hero-actions" },
          h("button", { type: "button", class: "poe-btn", onClick: onStart }, h("span", {}, "Forjar nova build")),
          mine.length ? h("button", { type: "button", class: "hero-more", onClick: () => (hero.classList.contains("drawer-open") ? closeDrawer() : openDrawer()) }, `Suas builds (${mine.length}) ↑`) : null,
        ),
      ),
      medal,
    ),
    scrim,
    drawer,
  );

  // Ciclo das ascendências: troca a arte do medalhão e do fundo com fade cruzado.
  // Começa numa classe aleatória (no começo das ascendências dela).
  const starts = ascs.map((a, k) => (k === 0 || ascs[k - 1].cls !== a.cls ? k : -1)).filter((k) => k >= 0);
  let i = starts[Math.floor(Math.random() * Math.max(1, starts.length))] || 0;
  let lastCls = null;
  let front = 0;
  const loaded = new Map();
  const load = (url) => {
    if (!loaded.has(url)) loaded.set(url, new Promise((res) => {
      const img = new Image();
      img.onload = img.onerror = () => res();
      img.src = url;
    }));
    return loaded.get(url);
  };
  const show = async () => {
    if (!ascs.length) return;
    const a = ascs[i % ascs.length];
    await load(a.art.url);
    load(ascs[(i + 1) % ascs.length].art.url);
    const size = medal.querySelector(".med-frame").clientWidth || 520;
    const [art, artOld] = front ? [artA, artB] : [artB, artA];
    apply(art, cropStyle(a.art, size));
    // Fundo: a arte da classe, quase nítida, só troca quando muda a classe.
    if (a.cls !== lastCls) {
      const bgArt = a.clsArt.bg ? { ...a.clsArt, url: a.clsArt.bg } : a.clsArt;
      await load(bgArt.url);
      const [bg, bgOld] = bgA.classList.contains("on") ? [bgB, bgA] : [bgA, bgB];
      const S = Math.round(Math.max(innerWidth, innerHeight) * 1.08);
      apply(bg, { ...cropStyle(bgArt, S), width: `${S}px`, height: `${S}px` });
      bg.classList.add("on");
      bgOld.classList.remove("on");
      lastCls = a.cls;
    }
    art.classList.remove("on");
    void art.offsetWidth;
    art.classList.add("on");
    artOld.classList.remove("on");
    caption.classList.remove("on");
    setTimeout(() => {
      capName.textContent = a.name;
      capCls.textContent = a.cls;
      caption.classList.add("on");
    }, 450);
    front ^= 1;
    i++;
  };
  let timer = null;
  const stopEmbers = { fn: null };
  return {
    el: hero,
    start() {
      requestAnimationFrame(show);
      if (!reduced()) timer = setInterval(show, 7000);
      stopEmbers.fn = embers(canvas);
    },
    // fora da tela nada disso precisa rodar: brasas, anel girando e troca de arte disputavam a placa com a próxima tela
    pause() {
      hero.classList.add("asleep");
      clearInterval(timer);
      timer = null;
      stopEmbers.fn?.pause();
    },
    resume() {
      hero.classList.remove("asleep");
      if (!timer && !reduced()) timer = setInterval(show, 7000);
      stopEmbers.fn?.resume();
    },
    stop() {
      clearInterval(timer);
      stopEmbers.fn?.();
    },
  };
}
