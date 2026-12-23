const SPRITE = 48;

function makeSprite(hue) {
  const c = document.createElement("canvas");
  c.width = c.height = SPRITE;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(SPRITE / 2, SPRITE / 2, 0, SPRITE / 2, SPRITE / 2, SPRITE / 2);
  grad.addColorStop(0, `hsla(${hue}, 100%, 72%, 1)`);
  grad.addColorStop(0.35, `hsla(${hue}, 100%, 55%, .55)`);
  grad.addColorStop(1, `hsla(${hue}, 100%, 40%, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, SPRITE, SPRITE);
  return c;
}

export function startEmbers(canvas) {
  const ctx = canvas.getContext("2d");
  const sprites = [18, 24, 30, 36].map(makeSprite);
  let w = 0;
  let h = 0;
  const resize = () => {
    w = canvas.width = innerWidth;
    h = canvas.height = innerHeight;
  };
  resize();
  addEventListener("resize", resize);
  const spawn = (y) => ({ x: Math.random() * w, y: y ?? h + 10, r: Math.random() * 1.8 + 0.4, vy: -(Math.random() * 36 + 15), vx: (Math.random() - 0.5) * 18, life: Math.random() * 0.6 + 0.4, phase: Math.random() * Math.PI * 2, s: sprites[Math.floor(Math.random() * sprites.length)] });
  const parts = Array.from({ length: 70 }, () => spawn(Math.random() * h));
  let last = performance.now();
  const tick = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.x += (p.vx + Math.sin(t / 900 + p.phase) * 15) * dt;
      p.y += p.vy * dt;
      if (p.y < -10) {
        parts[i] = spawn();
        continue;
      }
      const fade = Math.min(1, p.y / h + 0.15) * p.life;
      const size = p.r * 10;
      ctx.globalAlpha = Math.max(0, 0.9 * fade);
      ctx.drawImage(p.s, p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    if (on) requestAnimationFrame(tick);
  };
  let on = true;
  requestAnimationFrame(tick);
  // na bandeja ou minimizado, a brasa não gasta placa de vídeo
  return (v) => { if (v === on) return; on = v; if (on) { last = performance.now(); requestAnimationFrame(tick); } };
}
