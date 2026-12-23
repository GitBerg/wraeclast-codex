import * as THREE from "three";
import { Section } from "../section.js";
import { h, spriteIcon } from "../dom.js";
import { prepareFallback, classStart, growPath } from "../tree-data.js";
import { clamp, lerp, damp, smooth, easeInOutCubic } from "../math.js";

const PAN_KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], a: [-1, 0], d: [1, 0], w: [0, 1], s: [0, -1] };

const KIND_SCALE = { s: 0.0034, a: 0.003, n: 0.0062, k: 0.0088, j: 0.0055 };
const KIND_LABEL = { s: "Passiva pequena", a: "Atributo", n: "Notável", k: "Keystone", j: "Encaixe de joia" };
const MIN_ZOOM = 0.9;
const MAX_ZOOM = 16;

export class TreeSection extends Section {
  build() {
    const { build, palette, store } = this.ctx;
    const c = palette.color;
    this.panel.classList.replace("side-right", "side-left");
    this.panel.classList.add("scrollable");
    this.tree = this.ctx.tree || prepareFallback(build);
    const tree = this.tree;
    this.nf = 1 / tree.maxAbs;

    this.start = classStart(tree, build.class?.name) ?? tree.list[0].id;
    this.core = growPath(tree, [this.start], build.tree?.core || []);
    this.coreSet = new Set([this.start, ...this.core.order]);
    this.branchPaths = {};
    for (const b of build.branches || []) this.branchPaths[b.id] = growPath(tree, this.core.all, b.nodes || []);
    this.wsPaths = {};
    const weaponSet = build.tree?.weaponSet || [];
    for (const b of build.branches || []) this.wsPaths[b.id] = weaponSet.length ? growPath(tree, [...this.core.all, ...this.branchPaths[b.id].all], weaponSet) : { order: [], edges: [], missing: [], all: new Set() };
    this.stagePoints = build.tree?.stagePoints || [16, 42, 75];
    this.stageLimit = Infinity;

    this.root = new THREE.Group();
    this.inner = new THREE.Group();
    this.root.add(this.inner);
    // véu escuro atrás da árvore: o fundo animado do portal competia com os nós
    this.veil = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color("#03060c"), toneMapped: false, transparent: true, opacity: 0, depthWrite: false }));
    this.veil.position.z = -0.01;
    this.veilAmt = 0;
    this.content.add(this.veil);
    this.content.add(this.root);

    const geo = new THREE.CircleGeometry(1, 14);
    const baseMat = this.track(new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 1 }));
    const list = tree.list;
    const mesh = new THREE.InstancedMesh(geo, baseMat, list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const dim = new THREE.Color("#8a91a6").multiplyScalar(0.26);
    const notable = new THREE.Color("#c3c7d4").multiplyScalar(0.34);
    const keystone = new THREE.Color("#c3c7d4").multiplyScalar(0.44);
    const jewel = new THREE.Color("#c3c7d4").multiplyScalar(0.3);
    list.forEach((n, i) => {
      p.set(n.x * this.nf, -n.y * this.nf, 0);
      s.setScalar(KIND_SCALE[n.k] || 0.0034);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, n.k === "n" ? notable : n.k === "k" ? keystone : n.k === "j" ? jewel : dim);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    this.inner.add(mesh);
    this.buildIcons();

    const edgePos = new Float32Array(tree.edges.length * 6);
    tree.edges.forEach(([a, b], i) => {
      const na = tree.nodes.get(a);
      const nb = tree.nodes.get(b);
      edgePos.set([na.x * this.nf, -na.y * this.nf, -0.001, nb.x * this.nf, -nb.y * this.nf, -0.001], i * 6);
    });
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute("position", new THREE.BufferAttribute(edgePos, 3));
    const edgeMat = this.track(new THREE.LineBasicMaterial({ color: new THREE.Color("#8a90a8").multiplyScalar(0.34), transparent: true, opacity: 0.3, toneMapped: false }));
    const edges = new THREE.LineSegments(edgeGeo, edgeMat);
    edges.frustumCulled = false;
    this.inner.add(edges);

    const maxBranch = Math.max(0, ...Object.keys(this.branchPaths).map((id) => this.branchPaths[id].order.length + (this.wsPaths[id]?.order.length || 0)));
    this.capacity = this.core.order.length + maxBranch + 1;
    this.pathMat = this.track(new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 1 }));
    this.pathMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), this.pathMat, this.capacity);
    this.pathMesh.frustumCulled = false;
    this.pathMesh.count = 0;
    this.inner.add(this.pathMesh);

    this.pathEdgePos = new Float32Array(this.capacity * 6);
    this.pathEdgeCol = new Float32Array(this.capacity * 6);
    const pathEdgeGeo = new THREE.BufferGeometry();
    pathEdgeGeo.setAttribute("position", new THREE.BufferAttribute(this.pathEdgePos, 3));
    pathEdgeGeo.setAttribute("color", new THREE.BufferAttribute(this.pathEdgeCol, 3));
    this.pathEdgeMat = this.track(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, toneMapped: false }));
    this.pathEdges = new THREE.LineSegments(pathEdgeGeo, this.pathEdgeMat);
    this.pathEdges.frustumCulled = false;
    this.inner.add(this.pathEdges);

    this.markers = new THREE.Group();
    this.inner.add(this.markers);
    this.markerMat = this.track(new THREE.MeshBasicMaterial({ color: c.secondary.clone(), toneMapped: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    this.markerGeo = new THREE.RingGeometry(0.0105, 0.0122, 40);

    this.spark = new THREE.Mesh(new THREE.CircleGeometry(0.0075, 24), this.track(new THREE.MeshBasicMaterial({ color: c.secondary.clone().multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 1 })));
    this.spark.position.z = 0.003;
    this.inner.add(this.spark);

    this.hoverRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.25, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffffff"), toneMapped: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    this.hoverRing.visible = false;
    this.inner.add(this.hoverRing);

    const startNode = tree.nodes.get(this.start);
    this.startPos = new THREE.Vector2(startNode.x * this.nf, -startNode.y * this.nf);
    const startRing = new THREE.Mesh(new THREE.RingGeometry(0.016, 0.019, 48), this.track(new THREE.MeshBasicMaterial({ color: c.primary.clone().multiplyScalar(1.3), toneMapped: false, transparent: true, opacity: 1, side: THREE.DoubleSide })));
    startRing.position.set(this.startPos.x, this.startPos.y, 0.002);
    this.inner.add(startRing);
    this.startRing = startRing;
    this.addLabel(startRing, `Início · ${build.class?.label || build.class?.name}`, { cls: "start", dy: -26 });

    const focusIds = [this.start, ...this.core.order, ...Object.values(this.branchPaths).flatMap((r) => r.order)];
    const box = new THREE.Box2();
    for (const id of focusIds) {
      const n = tree.nodes.get(id);
      box.expandByPoint(new THREE.Vector2(n.x * this.nf, -n.y * this.nf));
    }
    this.focusBox = box;
    this.focusCenter = box.getCenter(new THREE.Vector2());

    this.view = { S: 1, cx: 0, cy: 0, ox: 0, oy: 0 };
    this.target = { S: 1, cx: 0, cy: 0 };
    this.exploring = false;
    this.blend = 1;
    this.targetLabels = [];

    document.documentElement.style.setProperty("--contrast", `#${this.branchColor().getHexString()}`);
    this.buildPanel();
    this.buildExploreUi();
    this.applyBranch(store.get("branch"));
    store.on((key, value) => key === "branch" && this.applyBranch(value));
  }

  buildIcons() {
    const { icons, sheet } = this.tree;
    if (!icons || !sheet) return;
    const list = this.tree.list.filter((n) => n.icon != null && icons[n.icon]);
    const count = list.length;
    const rects = new Float32Array(count * 4);
    const states = new Float32Array(count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const geo = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: { uTex: { value: null }, uOpacity: { value: 0 } },
      vertexShader: `
        attribute vec4 aRect;
        attribute float aState;
        varying vec2 vUv;
        varying vec2 vAtlas;
        varying float vState;
        void main() {
          vUv = uv;
          vAtlas = aRect.xy + vec2(uv.x, 1.0 - uv.y) * aRect.zw;
          vState = aState;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec2 vAtlas;
        varying float vState;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float mask = 1.0 - smoothstep(0.86, 1.0, d);
          vec4 tex = texture2D(uTex, vAtlas);
          float grey = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          vec3 col = vState > 0.5 ? tex.rgb * 1.08 : mix(vec3(grey), tex.rgb, 0.25) * 0.5;
          gl_FragColor = vec4(col, mask * uOpacity * (vState > 0.5 ? 1.0 : 0.85));
          #include <colorspace_fragment>
        }
      `,
    });
    const mesh = new THREE.InstancedMesh(geo, material, count);
    list.forEach((n, i) => {
      const [x, y, w, hgt] = icons[n.icon];
      rects.set([x / sheet.w, y / sheet.h, w / sheet.w, hgt / sheet.h], i * 4);
      p.set(n.x * this.nf, -n.y * this.nf, 0.0015);
      s.setScalar(KIND_SCALE[n.k] || 0.0034);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    });
    geo.setAttribute("aRect", new THREE.InstancedBufferAttribute(rects, 4));
    geo.setAttribute("aState", new THREE.InstancedBufferAttribute(states, 1));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.inner.add(mesh);
    new THREE.TextureLoader().load(sheet.url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false;
      tex.anisotropy = 4;
      material.uniforms.uTex.value = tex;
      this.iconsReady = true;
    });
    this.iconMesh = mesh;
    this.iconList = list;
    this.iconStates = states;
  }

  updateIconStates() {
    if (!this.iconMesh) return;
    const inBuild = new Set([this.start, ...this.coreSet, ...this.branchSet, ...(this.wsSet || [])]);
    this.iconList.forEach((n, i) => (this.iconStates[i] = inBuild.has(n.id) ? 1 : 0));
    this.iconMesh.geometry.attributes.aState.needsUpdate = true;
  }

  buildPanel() {
    const { build } = this.ctx;
    this.branchTitle = h("h3", {}, "");
    this.branchChips = h("div");
    this.stats = h("p", { class: "stats" });
    const coreChips = this.passiveChips(build.tree?.core || []);
    [...coreChips.children].forEach((li) => {
      if (this.core.missing.includes(li.textContent)) {
        li.classList.add("missing");
        li.title = "não encontrado na árvore atual";
      }
    });
    this.legend = h("ul", { class: "legend" });
    this.wsTitle = h("div", { class: "ws-explain" },
      h("h3", {}, h("i", { class: "dot ws-both" }), "Pontos de set de arma"),
      h("p", {}, "Algumas missões dão pontos passivos extras que pertencem a um set de armas: valem só com aquele set na mão. No jogo, os do set I ficam vermelhos e os do II, verdes. Esta build usa uma arma só, então pegue os mesmos pontos nos dois sets: aí eles valem sempre."));
    this.wsChips = h("div");
    this.stageButtons = [];
    const stageRow = () => {
      const row = h("div", { class: "stage-row" }, h("span", { class: "stage-label" }, "Pontos até"));
      const stops = [...this.stagePoints.map((p, i) => [["nv 15", "nv 35", "nv 60"][i] || `${p} pts`, p]), ["tudo", Infinity]];
      for (const [label, limit] of stops) {
        const btn = h("button", { type: "button", class: `stage-btn ${limit === Infinity ? "on" : ""}`, onClick: () => this.setStage(limit) }, label);
        btn.dataset.limit = String(limit);
        this.stageButtons.push(btn);
        row.append(btn);
      }
      return row;
    };
    this.stageRow = stageRow;
    this.mount(
      this.eyebrow("Passivas"),
      h("h2", {}, "Árvore passiva"),
      h("p", { class: "lead" }, build.tree?.summary || ""),
      this.stats,
      stageRow(),
      this.legend,
      h("button", { class: "btn explore-btn", type: "button", onClick: () => this.enterExplore() }, "Explorar a árvore"),
      h("p", { class: "note" }, "Ou clique na árvore. Roda = zoom, arrastar (ou setas) = mover, mouse em cima = detalhes."),
      h("h3", {}, "Notáveis do caminho principal"),
      coreChips,
      this.branchTitle,
      this.branchChips,
      build.tree?.weaponSet?.length ? [this.wsTitle, this.wsChips] : null,
      this.tree.fallback ? h("p", { class: "note" }, "Árvore real não encontrada: constelação ilustrativa. Aponte codexDir no config.json.") : null,
    );
  }

  setStage(limit) {
    this.stageLimit = limit;
    for (const b of this.stageButtons) b.classList.toggle("on", b.dataset.limit === String(limit));
    if (limit !== Infinity && !this.exploring) this.enterExplore();
  }

  branchColor() {
    if (this.contrast) return this.contrast;
    const c = this.ctx.palette.color;
    const dist = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
    const candidates = [c.accent, c.secondary, c.cool, new THREE.Color("#ffb35c")];
    this.contrast = candidates.reduce((best, col) => (dist(col, c.primary) > dist(best, c.primary) ? col : best));
    return this.contrast;
  }

  legendItems(branch) {
    const { palette } = this.ctx;
    const hex = (col) => `#${col.getHexString()}`;
    const item = (dot, title, sub) => h("li", { class: "lg-item" }, dot, h("span", { class: "lg-text" }, h("b", {}, title), sub ? h("small", {}, sub) : null));
    return [
      item(h("i", { class: "dot", style: { background: hex(palette.color.primary) } }), "Caminho principal", "pegue sempre, qualquer que seja a variante"),
      item(h("i", { class: "dot", style: { background: hex(this.branchColor(branch?.id)) } }), branch ? `Variante ${branch.label}` : "Variante", "a escolha do fim do guia: dá pra trocar por outra"),
      this.ctx.build.tree?.weaponSet?.length ? item(h("i", { class: "dot ws-both" }), "Set de arma I e II", "pontos extras do jogo; ponha os mesmos nos dois sets") : null,
      h("li", {}, h("i", { class: "ring", style: { borderColor: hex(palette.color.primary) } }), "Início da classe"),
      h("li", {}, h("i", { class: "ring small", style: { borderColor: hex(palette.color.secondary) } }), "Notável escolhido"),
      h("li", {}, h("i", { class: "dot dim" }), "Fora da build (cinza)"),
    ].filter(Boolean);
  }

  buildExploreUi() {
    const btn = (label, onClick, cls = "") => h("button", { type: "button", class: `tool ${cls}`, onClick }, label);
    this.uiLegend = h("ul", { class: "legend" });
    this.tip = h("div", { class: "tree-tip" });
    this.ui = h(
      "div",
      { class: "tree-ui" },
      h("div", { class: "tree-card" }, h("p", { class: "eyebrow" }, "Árvore passiva"), h("p", { class: "tree-card-title" }, this.ctx.build.title), this.uiLegend),
      h(
        "div",
        { class: "tree-controls" },
        btn("−", () => this.zoomBy(1 / 1.5), "square"),
        btn("+", () => this.zoomBy(1.5), "square"),
        btn("Ver caminho", () => this.frame("path")),
        btn("Árvore inteira", () => this.frame("all")),
        btn("Voltar ao guia · Esc", () => this.exitExplore(), "primary"),
      ),
      h("div", { class: "tree-stages" }, this.stageRow()),
      h("p", { class: "tree-help" }, "roda = zoom · arrastar ou setas = mover · mouse em cima = detalhes do nó"),
    );
    document.body.append(this.ui, this.tip);

    const canvas = this.ctx.stage.canvas;
    let down = null;
    canvas.addEventListener("pointerdown", (e) => {
      // Explorando: arrastar vale sempre. Fora: só com a seção em foco (clique entra no modo explorar).
      if (!this.exploring && (!this.active || this.labelFade < 0.6)) return;
      if (e.button !== 0 && e.button !== 1) return;
      down = { x: e.clientX, y: e.clientY, moved: false };
      if (this.exploring) {
        e.preventDefault();
        canvas.setPointerCapture?.(e.pointerId);
      }
    });
    window.addEventListener("pointermove", (e) => {
      if (!this.exploring) return;
      if (down && (down.moved || Math.abs(e.clientX - down.x) > 3 || Math.abs(e.clientY - down.y) > 3)) {
        const k = this.worldPerPixel() / (this.F * this.view.S);
        this.view.cx -= (e.clientX - down.x) * k;
        this.view.cy += (e.clientY - down.y) * k;
        this.target.cx = this.view.cx;
        this.target.cy = this.view.cy;
        down.x = e.clientX;
        down.y = e.clientY;
        down.moved = true;
        this.setHover(null);
        canvas.classList.add("grabbing");
        return;
      }
      this.hoverAt(e.clientX, e.clientY);
    });
    window.addEventListener("pointercancel", () => {
      down = null;
      canvas.classList.remove("grabbing");
    });
    window.addEventListener("pointerup", () => {
      if (down && !down.moved && !this.exploring && this.active && this.labelFade > 0.6) this.enterExplore();
      down = null;
      canvas.classList.remove("grabbing");
    });
    window.addEventListener(
      "wheel",
      (e) => {
        if (!this.exploring) return;
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1;
        this.zoomAt(e.clientX, e.clientY, Math.exp(-clamp(e.deltaY * unit, -300, 300) * 0.0018));
      },
      { passive: false },
    );
    canvas.addEventListener("dblclick", (e) => this.exploring && this.zoomAt(e.clientX, e.clientY, 2, true));
    window.addEventListener("keydown", (e) => {
      if (!this.exploring) return;
      if (e.key === "Escape") this.exitExplore();
      else if (e.key === "+" || e.key === "=") this.zoomBy(1.4);
      else if (e.key === "-") this.zoomBy(1 / 1.4);
      else if (PAN_KEYS[e.key]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const [dx, dy] = PAN_KEYS[e.key];
        const k = (this.worldPerPixel() / (this.F * this.view.S)) * 120;
        this.target.cx += dx * k;
        this.target.cy += dy * k;
      }
    });
  }

  worldPerPixel() {
    return this.ctx.stage.viewSize(0).h / window.innerHeight;
  }

  screenToTree(x, y) {
    const wpp = this.worldPerPixel();
    const wx = (x - window.innerWidth / 2) * wpp;
    const wy = -(y - window.innerHeight / 2) * wpp;
    const k = this.F * this.view.S;
    return new THREE.Vector2((wx - this.view.ox) / k + this.view.cx, (wy - this.view.oy) / k + this.view.cy);
  }

  zoomAt(x, y, factor, animate = false) {
    const tp = this.screenToTree(x, y);
    const S = this.view.S;
    const S2 = clamp(S * factor, MIN_ZOOM, MAX_ZOOM);
    const cx = tp.x - ((tp.x - this.view.cx) * S) / S2;
    const cy = tp.y - ((tp.y - this.view.cy) * S) / S2;
    Object.assign(this.target, { S: S2, cx, cy });
    if (!animate) Object.assign(this.view, { S: S2, cx, cy });
  }

  zoomBy(factor) {
    const wpp = this.worldPerPixel();
    this.zoomAt(window.innerWidth / 2 + this.view.ox / wpp, window.innerHeight / 2 - this.view.oy / wpp, factor, true);
  }

  fitBox(box, areaW, areaH) {
    const size = box.getSize(new THREE.Vector2());
    return clamp(Math.min(areaW / (size.x * this.F + 1e-6), areaH / (size.y * this.F + 1e-6)), MIN_ZOOM, 10);
  }

  frame(what) {
    if (what === "all") Object.assign(this.target, { S: 1, cx: 0, cy: 0 });
    else Object.assign(this.target, { S: this.fitBox(this.focusBox, this.viewSize.w * 0.7, this.viewSize.h * 0.72), cx: this.focusCenter.x, cy: this.focusCenter.y });
  }

  enterExplore() {
    if (this.exploring) return;
    // Centraliza o guia nesta seção antes de travar a rolagem (o encaixe às vezes para fora do meio).
    this.ctx.timeline.goTo(this.index);
    this.exploring = true;
    this.ctx.timeline.locked = true;
    this.ctx.stage.cameraLocked = true;
    Object.assign(this.target, { S: this.view.S, cx: this.view.cx, cy: this.view.cy });
    document.body.classList.add("exploring");
    this.uiLegend.replaceChildren(...this.legendItems(this.currentBranch));
  }

  exitExplore() {
    if (!this.exploring) return;
    this.exploring = false;
    this.ctx.timeline.locked = false;
    this.ctx.stage.cameraLocked = false;
    document.body.classList.remove("exploring");
    this.setHover(null);
    this.blendFrom = { ...this.view };
    this.blend = 0;
  }

  hoverAt(x, y) {
    if (document.elementFromPoint(x, y) !== this.ctx.stage.canvas) return this.setHover(null);
    const tp = this.screenToTree(x, y);
    const pickR = Math.max(0.004, (14 * this.worldPerPixel()) / (this.F * this.view.S));
    let best = null;
    let bestD = pickR * pickR;
    for (const n of this.tree.list) {
      const dx = n.x * this.nf - tp.x;
      const dy = -n.y * this.nf - tp.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    this.setHover(best, x, y);
  }

  setHover(node, x, y) {
    if (!node) {
      this.hoverRing.visible = false;
      this.tip.classList.remove("on");
      this.hovered = null;
      return;
    }
    this.hoverRing.position.set(node.x * this.nf, -node.y * this.nf, 0.004);
    this.hoverRing.scale.setScalar((KIND_SCALE[node.k] || 0.0034) * 1.9);
    this.hoverRing.visible = true;
    if (this.hovered !== node) {
      this.hovered = node;
      let status = "Fora da build";
      let cls = "out";
      if (node.id === this.start) [status, cls] = ["Início da classe", "core"];
      else if (this.coreSet.has(node.id)) [status, cls] = ["No caminho principal", "core"];
      else if (this.branchSet?.has(node.id)) [status, cls] = [`Na variante ${this.currentBranch?.label || ""}`, "branch"];
      else if (this.wsSet?.has(node.id)) [status, cls] = ["Set de arma I e II: pegue nos dois sets", "ws"];
      const stats = (node.stats || []).flatMap((s) => String(s).split("\n")).filter(Boolean);
      const icon = node.icon != null ? spriteIcon(this.tree.sheet, this.tree.icons?.[node.icon], node.k === "k" ? 56 : node.k === "n" ? 48 : 40, `pas-${node.k} ${cls}`) : null;
      this.tip.replaceChildren(
        ...[
          h("p", { class: `tip-status ${cls}` }, status),
          h("div", { class: "tip-head" }, icon, h("div", {}, h("p", { class: "tip-name" }, node.name || KIND_LABEL[node.k] || "Passiva"), h("p", { class: "tip-kind" }, KIND_LABEL[node.k] || ""))),
          stats.length ? h("ul", {}, stats.map((s) => h("li", {}, s))) : null,
        ].filter(Boolean),
      );
    }
    const tw = this.tip.offsetWidth || 260;
    const th = this.tip.offsetHeight || 120;
    const left = x + 18 + tw > window.innerWidth ? x - tw - 18 : x + 18;
    const top = clamp(y - th / 2, 12, window.innerHeight - th - 12);
    this.tip.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    this.tip.classList.add("on");
  }

  applyBranch(branchId) {
    const { build, palette } = this.ctx;
    const c = palette.color;
    const branch = (build.branches || []).find((b) => b.id === branchId);
    this.currentBranch = branch;
    const extra = this.branchPaths[branchId] || { order: [], edges: [], missing: [] };
    this.branchSet = new Set(extra.order);
    this.updateIconStates();
    const coreColor = c.primary.clone().multiplyScalar(1.35);
    const branchColor = this.branchColor(branchId).clone().multiplyScalar(1.35);
    const wsColor = new THREE.Color("#ff4a3a");
    const ws = this.wsPaths[branchId] || { order: [], edges: [], missing: [] };
    this.wsSet = new Set(ws.order);
    const nCore = this.core.order.length;
    const nBranch = extra.order.length;

    const order = [...this.core.order, ...extra.order, ...ws.order];
    const edges = [...this.core.edges, ...extra.edges, ...ws.edges];
    const nCoreE = this.core.edges.length;
    const nBranchE = extra.edges.length;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    order.forEach((id, i) => {
      const n = this.tree.nodes.get(id);
      p.set(n.x * this.nf, -n.y * this.nf, 0.001);
      s.setScalar((KIND_SCALE[n.k] || 0.0034) * 1.35);
      m.compose(p, q, s);
      this.pathMesh.setMatrixAt(i, m);
      this.pathMesh.setColorAt(i, i < nCore ? coreColor : i < nCore + nBranch ? branchColor : wsColor);
    });
    this.pathMesh.instanceMatrix.needsUpdate = true;
    if (this.pathMesh.instanceColor) this.pathMesh.instanceColor.needsUpdate = true;

    edges.forEach(([a, b], i) => {
      const na = this.tree.nodes.get(a);
      const nb = this.tree.nodes.get(b);
      this.pathEdgePos.set([na.x * this.nf, -na.y * this.nf, 0.0005, nb.x * this.nf, -nb.y * this.nf, 0.0005], i * 6);
      const col = i < nCoreE ? coreColor : i < nCoreE + nBranchE ? branchColor : wsColor;
      this.pathEdgeCol.set([col.r, col.g, col.b, col.r, col.g, col.b], i * 6);
    });
    this.pathEdges.geometry.attributes.position.needsUpdate = true;
    this.pathEdges.geometry.attributes.color.needsUpdate = true;
    this.order = order;
    this.total = order.length;

    this.markers.clear();
    for (const l of this.targetLabels) this.removeLabel(l);
    this.targetLabels = [];
    const coreNames = new Set(build.tree?.core || []);
    const branchNames = new Set(branch?.nodes || []);
    order.forEach((id, index) => {
      const n = this.tree.nodes.get(id);
      const isCore = coreNames.has(n.name);
      if (!isCore && !branchNames.has(n.name)) return;
      const ring = new THREE.Mesh(this.markerGeo, this.markerMat);
      ring.position.set(n.x * this.nf, -n.y * this.nf, 0.002);
      ring.userData.index = index;
      this.markers.add(ring);
      const label = this.addLabel(ring, n.name, { dy: 22, cls: isCore ? "node core" : "node branch" });
      label.index = index;
      this.targetLabels.push(label);
    });

    this.branchTitle.textContent = branch ? `Variante: ${branch.label}` : "Variante";
    const bc = this.passiveChips(branch?.nodes || [], "branch");
    [...bc.children].forEach((li) => {
      if (extra.missing.includes(li.textContent)) {
        li.classList.add("missing");
        li.title = "não encontrado na árvore atual";
      }
    });
    this.branchChips.replaceChildren(bc);
    if (this.ctx.build.tree?.weaponSet?.length) this.wsChips.replaceChildren(this.passiveChips(this.ctx.build.tree.weaponSet, "ws"));
    this.stats.textContent = `${nCore} pontos no caminho principal · ${nBranch} na variante${ws.order.length ? ` · ${ws.order.length} de set de arma` : ""}`;
    this.legend.replaceChildren(...this.legendItems(branch));
    if (this.exploring) this.uiLegend.replaceChildren(...this.legendItems(branch));
  }

  onLayout() {
    const { w, h: vh } = this.ctx.stage.viewSize(0);
    this.viewSize = { w, h: vh };
    this.F = Math.min(w, vh) * 0.5 * 0.96;
    this.root.scale.setScalar(this.F);
    this.autoOx = this.narrow ? 0 : w * 0.17;
    this.autoOy = this.narrow ? vh * 0.2 : 0;
    this.focusS = this.fitBox(this.focusBox, this.narrow ? w * 0.9 : w * 0.56, this.narrow ? vh * 0.42 : vh * 0.8);
  }

  autoView(hold) {
    const z = easeInOutCubic(clamp(hold / 0.22));
    return { S: lerp(1, this.focusS, z), cx: lerp(0, this.focusCenter.x, z), cy: lerp(0, this.focusCenter.y, z), ox: lerp(0, this.autoOx, z), oy: lerp(0, this.autoOy, z) };
  }

  onUpdate(hold, { time, dt }) {
    let reveal;
    if (this.exploring) {
      this.view.S = damp(this.view.S, this.target.S, 9, dt);
      this.view.cx = damp(this.view.cx, this.target.cx, 9, dt);
      this.view.cy = damp(this.view.cy, this.target.cy, 9, dt);
      reveal = this.total;
    } else {
      const auto = this.autoView(hold);
      if (this.blend < 1) {
        this.blend = Math.min(1, this.blend + dt / 0.7);
        const t = easeInOutCubic(this.blend);
        for (const k of ["S", "cx", "cy", "ox", "oy"]) this.view[k] = lerp(this.blendFrom[k] ?? 0, auto[k], t);
      } else Object.assign(this.view, auto);
      reveal = clamp((hold - 0.14) / 0.36) * this.total;
    }

    reveal = Math.min(reveal, this.stageLimit);
    const { S, cx, cy, ox, oy } = this.view;
    this.content.position.set(ox, oy, 0);
    // véu: leve na apresentação, mais fechado explorando (aí é só a árvore que importa)
    this.veilAmt = damp(this.veilAmt, this.exploring ? 0.86 : 0.6, 6, dt);
    const vs = this.viewSize ?? { w: 1920, h: 1080 };
    this.veil.scale.setScalar(Math.hypot(vs.w, vs.h) * 1.5);
    this.veil.position.set(-ox, -oy, -0.01);
    this.veil.material.opacity = this.veilAmt * Math.max(0, this.lastFade);
    this.veil.visible = this.veil.material.opacity > 0.01;
    this.inner.scale.setScalar(S);
    this.inner.position.set(-cx * S, -cy * S, 0);
    if (this.iconMesh) {
      const a = this.iconsReady ? Math.max(0, this.lastFade) * smooth(1.8, 3.2, S) : 0;
      this.iconMesh.material.uniforms.uOpacity.value = a;
      this.iconMesh.visible = a > 0.01;
    }

    this.pathMesh.count = Math.min(this.total, Math.ceil(reveal));
    this.pathEdges.geometry.setDrawRange(0, Math.floor(reveal) * 2);
    const lastIdx = Math.max(0, Math.min(this.total - 1, Math.floor(reveal)));
    const lastNode = this.tree.nodes.get(this.order[lastIdx] ?? this.start);
    this.spark.position.set(lastNode.x * this.nf, -lastNode.y * this.nf, 0.003);
    this.spark.scale.setScalar(1 + Math.sin(time * 6) * 0.2);
    this.spark.visible = reveal > 0 && reveal < this.total;
    this.startRing.scale.setScalar(1 + Math.sin(time * 2.5) * 0.08);

    for (const ring of this.markers.children) ring.visible = reveal >= ring.userData.index + 1;
    for (const l of this.targetLabels) l.show = reveal >= l.index + 1;
  }
}
