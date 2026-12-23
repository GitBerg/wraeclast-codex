import { clamp, damp, mod, easeInOutCubic } from "./math.js";

export const TRANSITION = 0.22;

export class Timeline {
  constructor(length) {
    this.length = length;
    this.current = 0.5;
    this.target = 0.5;
    this.dir = 1;
    this.idle = 0;
    this.touched = false;
    this.listeners = new Set();
    this.locked = false;
  }

  get position() {
    return mod(this.current, this.length);
  }

  get activeIndex() {
    return Math.floor(mod(this.current, this.length));
  }

  onInteract(fn) {
    this.listeners.add(fn);
  }

  clampTarget() {
    this.target = clamp(this.target, 0.5, this.length - 0.5);
  }

  nudge(amount) {
    if (this.locked) return;
    // Roda/toque no meio de uma transição: assume de onde está.
    if (amount !== 0 && this.tween) {
      this.target = this.current;
      this.tween = null;
    }
    this.target += amount;
    this.clampTarget();
    if (amount !== 0) this.dir = Math.sign(amount);
    this.idle = 0;
    if (!this.touched) {
      this.touched = true;
      for (const fn of this.listeners) fn();
    }
  }

  goTo(index) {
    if (this.locked) return;
    // Clique (trilho, botões, teclado): transição com aceleração e freio, não o salto amortecido da roda.
    const to = clamp(index, 0, this.length - 1) + 0.5;
    if (Math.abs(to - this.current) < 0.02) return;
    this.tween = { from: this.current, to, t: 0, dur: clamp(0.95 + Math.abs(to - this.current) * 0.2, 0.95, 1.5) };
    this.target = to;
    this.idle = 0;
    this.nudge(0);
  }

  // Salto direto (sem passar pelas seções do meio): usado com o véu de transição.
  jumpTo(index) {
    if (this.locked) return;
    this.target = clamp(index, 0, this.length - 1) + 0.5;
    this.current = this.target;
    this.tween = null;
    this.idle = 0;
    this.nudge(0);
  }

  step(dir) {
    if (this.locked) return;
    this.goTo(Math.floor(this.tween ? this.tween.to : this.target) + dir);
  }

  bind(el) {
    el.addEventListener(
      "wheel",
      (e) => {
        if (e.target.closest?.("select")) return;
        const box = e.target.closest?.(".scrollable");
        if (box && (e.deltaY > 0 ? box.scrollTop + box.clientHeight < box.scrollHeight - 1 : box.scrollTop > 0)) return;
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1;
        const dy = clamp(e.deltaY * unit, -240, 240);
        this.nudge(dy * 0.0009);
      },
      { passive: false },
    );

    let lastY = null;
    el.addEventListener("touchstart", (e) => {
      lastY = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener("touchmove", (e) => {
      if (lastY == null) return;
      const y = e.touches[0].clientY;
      this.nudge((lastY - y) * 0.0032);
      lastY = y;
    }, { passive: true });
    el.addEventListener("touchend", () => {
      lastY = null;
    });

    window.addEventListener("keydown", (e) => {
      if (e.target.closest?.("input, select, textarea")) return;
      if (["ArrowDown", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        this.step(1);
      } else if (["ArrowUp", "PageUp"].includes(e.key)) {
        e.preventDefault();
        this.step(-1);
      } else if (e.key === "Home") {
        this.goTo(0);
      }
    });
  }

  update(dt) {
    if (this.tween) {
      const tw = this.tween;
      tw.t += dt;
      const k = easeInOutCubic(Math.min(1, tw.t / tw.dur));
      this.current = tw.from + (tw.to - tw.from) * k;
      this.target = tw.to;
      if (tw.t >= tw.dur) this.tween = null;
      this.idle = 0;
      return;
    }
    this.idle += dt;
    if (this.idle > 0.3) {
      const k = Math.round(this.target);
      const off = this.target - k;
      if (Math.abs(off) < TRANSITION) {
        const goal = this.dir >= 0 ? k + TRANSITION + 0.03 : k - TRANSITION - 0.03;
        this.target = damp(this.target, goal, 3, dt);
      }
    }
    this.clampTarget();
    this.current = damp(this.current, this.target, 5.5, dt);
  }
}
