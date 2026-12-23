import * as THREE from "three";
import { TRANSITION as M } from "./timeline.js";
import { clamp, lerp, smooth, easeInOutCubic, easeInCubic } from "./math.js";
import { createPortal } from "./shapes.js";
import { sectionColors } from "./palette.js";
import { h, pad2, spriteIcon } from "./dom.js";
import { createGem3d } from "./gems3d.js";

const CORNERS = [[-1, 1], [1, -1], [1, 1], [-1, -1], [-1, 0.15], [1, -0.15], [0.35, 1], [-0.35, -1]];
const tmp = new THREE.Vector3();
const ray = new THREE.Vector3();

export class Section {
  constructor(ctx, { index, total, key, label }, arg) {
    this.ctx = ctx;
    this.index = index;
    this.total = total;
    this.key = key;
    this.label = label;
    this.arg = arg;
    this.scene = ctx.stage.createLayerScene();
    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);
    this.colors = sectionColors(ctx.palette, index);
    this.portal = createPortal({ ...this.colors, bg: ctx.palette.color.deep, seed: index * 1.37 + 0.5 });
    this.group.add(this.portal.mesh);
    this.content = new THREE.Group();
    this.group.add(this.content);
    this.corner = CORNERS[(index + 3) % CORNERS.length];
    this.side = index % 2 === 0 ? -1 : 1;
    this.flat = this.constructor.flat === true;
    this.panel = h("section", { class: `panel scrollable ${this.flat ? "centered" : `side-${this.side < 0 ? "left" : "right"}`} panel-${key.replace(/-\d+$/, "")}` });
    ctx.overlay.append(this.panel);
    this.fadeables = [];
    this.labels = [];
    this.gemSlots = [];
    this.active = false;
    this.lastFade = -1;
    this.labelFade = 0;
  }

  build() {}

  mount(...children) {
    this.panel.append(...children.flat().filter((c) => c != null && c !== false));
  }

  eyebrow(text) {
    return h("p", { class: "eyebrow" }, h("span", { class: "num" }, pad2(this.index + 1)), h("span", { class: "rule" }), text);
  }

  gemSlot(name, size = "md") {
    const el = h("span", { class: `gem-slot gem-${size}`, "aria-hidden": "true", dataset: { gem: name } });
    const gem = createGem3d(this.ctx.build.art?.gems?.[name], name);
    gem.setOpacity(0);
    this.scene.add(gem.group);
    this.gemSlots.push({ el, gem, row: undefined, phase: this.gemSlots.length * 1.7 });
    return el;
  }

  gemChips(names, cls = "") {
    return h("ul", { class: `chips gem-chips ${cls}` }, names.map((n) => h("li", {}, this.gemSlot(n, "sm"), h("span", {}, n))));
  }

  passiveIcon(name, size = 22) {
    const art = this.ctx.build.art;
    const p = art?.passives?.[name];
    return p ? spriteIcon(art.sheet, p.ic, size, `pas-${p.k}`) : null;
  }

  passiveChips(names, cls = "") {
    return h("ul", { class: `chips nodes ${cls}` }, names.map((n) => h("li", {}, this.passiveIcon(n), h("span", {}, n))));
  }

  updateGems(op, time) {
    if (!this.gemSlots.length) return;
    if (op < 0.01) {
      for (const s of this.gemSlots) s.gem.setOpacity(0);
      return;
    }
    const cam = this.ctx.stage.camera;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const wpp = this.ctx.stage.viewSize(0).h / H;
    const clip = this.panel.getBoundingClientRect();
    for (const s of this.gemSlots) {
      const r = s.el.getBoundingClientRect();
      if (!r.width || r.top > clip.bottom || r.bottom < clip.top) {
        s.gem.setOpacity(0);
        continue;
      }
      ray.set(((r.left + r.width / 2) / W) * 2 - 1, -((r.top + r.height / 2) / H) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
      tmp.copy(cam.position).addScaledVector(ray, -cam.position.z / ray.z);
      const g = s.gem.group;
      g.position.copy(tmp);
      g.scale.setScalar(r.width * wpp * 0.5);
      g.rotation.set(Math.cos(time * 0.6 + s.phase) * 0.18, Math.sin(time * 0.8 + s.phase) * 0.32, 0);
      if (s.row === undefined) s.row = s.el.closest(".steps li") || null;
      s.gem.setOpacity(op * (s.row && !s.row.classList.contains("on") ? 0.3 : 1));
    }
  }

  track(material) {
    material.transparent = true;
    this.fadeables.push({ material, base: material.opacity });
    return material;
  }

  addLabel(object, text, { cls = "", dx = 0, dy = 0, sub = null } = {}) {
    const el = h("div", { class: `label3d ${cls}` }, h("span", { class: "label-main" }, text), sub ? h("span", { class: "label-sub" }, sub) : null);
    this.ctx.labels.append(el);
    const item = { object, el, dx, dy, show: true, strong: false, isStrong: false, on: false, alpha: 1 };
    this.labels.push(item);
    return item;
  }

  removeLabel(item) {
    item.el.remove();
    this.labels = this.labels.filter((l) => l !== item);
  }

  hideLabels() {
    for (const l of this.labels) {
      if (l.on) {
        l.el.style.opacity = "0";
        l.on = false;
      }
    }
  }

  updateLabels() {
    if (!this.labels.length) return;
    if (this.labelFade < 0.02) return this.hideLabels();
    const cam = this.ctx.stage.camera;
    const W = window.innerWidth;
    const H = window.innerHeight;
    this.group.updateMatrixWorld(true);
    for (const l of this.labels) {
      if (!l.show || !l.object.visible) {
        if (l.on) {
          l.el.style.opacity = "0";
          l.on = false;
        }
        continue;
      }
      l.object.getWorldPosition(tmp);
      tmp.project(cam);
      const x = (tmp.x * 0.5 + 0.5) * W + l.dx;
      const y = (-tmp.y * 0.5 + 0.5) * H + l.dy;
      const inside = tmp.z < 1 && x > -200 && x < W + 200 && y > -100 && y < H + 100;
      l.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      l.el.style.opacity = inside ? (this.labelFade * l.alpha).toFixed(3) : "0";
      if (l.strong !== l.isStrong) {
        l.el.classList.toggle("strong", l.strong);
        l.isStrong = l.strong;
      }
      l.on = true;
    }
  }

  layout() {
    const { w, h: vh } = this.ctx.stage.viewSize(0);
    this.view = { w, h: vh };
    this.portalRadius = (Math.hypot(w, vh) / 2) * 1.05;
    this.portal.mesh.scale.setScalar(this.portalRadius);
    this.narrow = w / vh < 0.95;
    this.focus = new THREE.Vector2(this.narrow ? 0 : -this.side * w * 0.2, this.narrow ? vh * 0.2 : 0);
    this.unit = Math.min(this.narrow ? w * 0.86 : w * 0.42, vh * (this.narrow ? 0.46 : 0.78)) / 2;
    this.content.position.set(this.focus.x, this.focus.y, 0);
    this.onLayout?.();
  }

  setActive(active) {
    this.active = active;
    this.group.visible = active;
    if (!active) {
      this.panel.style.opacity = "0";
      this.panel.style.pointerEvents = "none";
      this.panel.style.visibility = "hidden";
      this.labelFade = 0;
      this.hideLabels();
      for (const s of this.gemSlots) s.gem.setOpacity(0);
    } else {
      this.panel.style.visibility = "visible";
    }
  }

  update(p, dt, time) {
    const active = p > -M && p < 1 + M;
    if (active !== this.active) this.setActive(active);
    if (!active) return;

    const enter = smooth(-M, M, p);
    const exit = smooth(1 - M, 1 + M, p);
    const hold = clamp((p - M) / (1 - 2 * M));
    const e = easeInOutCubic(enter);
    const { w, h: vh } = this.view;

    const cx = this.corner[0] * w * 0.4;
    const cy = this.corner[1] * vh * 0.38;
    const grow = lerp(0.04, 1, Math.pow(e, 1.35));
    const burst = lerp(1, 2.7, easeInCubic(exit));
    this.group.scale.setScalar(grow * burst);
    this.group.position.set(lerp(cx, 0, e), lerp(cy, 0, e), 0);
    this.group.rotation.z = (1 - e) * 0.35 * Math.sign(this.corner[0] || 1);

    const fade = 1 - smooth(0.25, 1, exit);
    const u = this.portal.material.uniforms;
    u.uTime.value = time;
    u.uFade.value = fade;
    u.uRimBoost.value = lerp(1.6, 1, e) * (1 + exit * 0.8);

    const contentFade = smooth(0.0, 0.45, enter) * (1 - smooth(0, 0.5, exit));
    if (Math.abs(contentFade - this.lastFade) > 0.002) {
      for (const f of this.fadeables) f.material.opacity = f.base * contentFade;
      this.content.visible = contentFade > 0.02;
      this.lastFade = contentFade;
    }

    const op = smooth(M * 0.5, M * 1.5, p) * (1 - smooth(1 - M * 1.5, 1 - M * 0.5, p));
    this.panel.style.opacity = op.toFixed(3);
    this.panel.style.setProperty("--shift", `${((1 - op) * (p < 0.5 ? 28 : -28)).toFixed(1)}px`);
    this.panel.style.pointerEvents = op > 0.6 ? "auto" : "none";
    this.labelFade = smooth(M * 0.9, M * 1.6, p) * (1 - smooth(1 - M * 1.6, 1 - M * 0.9, p));

    this.onUpdate?.(hold, { p, enter, exit, fade: contentFade, time, dt });
    this.updateLabels();
    this.updateGems(op, time);
  }
}
