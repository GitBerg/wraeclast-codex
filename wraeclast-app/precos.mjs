// Preços na tela do jogo: um aperto do atalho tira UMA foto do monitor, reconhece os itens pelo ícone e mostra as etiquetas.
// Não fica olhando a tela, não manda nada pro jogo, e a foto não sai deste computador nem é gravada (só se a pessoa pedir).
import { BrowserWindow, desktopCapturer, screen } from "electron";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CELL = 70.2 / 1440, FINE = 24; // iguais aos de public/scan.js: célula do jogo por altura da tela, e o tamanho dela na foto reduzida
const UNITS = ["exalted", "divine", "chaos"];
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

export function setupPrices({ P, url, dir, icon, log, pictures, save, conceal, reveal }) {
  let win = null, ready = null, up = null, img = null, bounds = null, bar = null, id = 0, busy = false, off = 0, eye = 0, solid = false;
  const info = () => ({ unit: UNITS.includes(P.unit) ? P.unit : "exalted", league: P.league || "Standard", key: P.keys.prices });
  function open() {
    if (win) return ready;
    win = new BrowserWindow({ width: 800, height: 600, show: false, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, roundedCorners: false, thickFrame: false, alwaysOnTop: true, enableLargerThanScreen: true, title: "Codex overlay preços", icon, webPreferences: { preload: join(dir, "overlay-ponte.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
    win.setAlwaysOnTop(true, "screen-saver");
    win.setIgnoreMouseEvents(true);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.webContents.on("render-process-gone", (e, d) => { log(`preços: ${d.reason}`); win?.destroy(); });
    win.on("closed", () => { win = ready = null; stop(); });
    ready = new Promise((r) => (up = r));
    win.loadURL(url().replace("overlay.html", "overlay-precos.html")).catch((e) => { log(`preços: ${e.message}`); win?.destroy(); up(); });
    return ready;
  }
  const stop = () => { clearTimeout(off); clearInterval(eye); img = null; };
  function hide() {
    id++;
    stop();
    if (win?.isVisible()) win.hide();
  }
  // Os cliques passam direto pro jogo. Só a barra do topo recebe o mouse, enquanto ele está em cima dela.
  function watch() {
    clearInterval(eye);
    eye = setInterval(() => {
      if (!win || !bar) return;
      const p = screen.getCursorScreenPoint(), on = p.x >= bounds.x + bar.x && p.x <= bounds.x + bar.x + bar.width && p.y >= bounds.y + bar.y && p.y <= bounds.y + bar.y + bar.height;
      if (on !== solid) { solid = on; win.setIgnoreMouseEvents(!on); }
      if (on) rearm();
    }, 80);
  }
  // o baú muda e as etiquetas ficariam mentindo
  const rearm = () => { clearTimeout(off); off = setTimeout(hide, 30000); };
  function send(area, scale, more) {
    const { width: W, height: H } = img.getSize(), s = (FINE / (CELL * H)) * scale;
    const cut = area < 1 ? img.crop({ x: 0, y: 0, width: Math.round(W * area), height: H }) : img;
    const small = cut.resize({ width: Math.round(cut.getSize().width * s), quality: "best" }), z = small.getSize(1);
    win.webContents.send("prices-shot", { id, more, info: info(), img: small.toBitmap(), w: z.width, h: z.height, x: 0, y: 0, scale: z.width / (bounds.width * (cut.getSize().width / W)) });
  }
  async function shoot() {
    if (busy) return;
    if (win?.isVisible()) return hide();
    busy = true;
    try {
      await open();
      if (!win) return;
      const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      bounds = d.bounds;
      // o nosso próprio overlay não pode sair na foto
      if (conceal()) await nap(120);
      const size = { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
      let list;
      try { list = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: size }); } finally { reveal(); }
      img = (list.find((x) => x.display_id === String(d.id)) ?? (list.length === 1 ? list[0] : null))?.thumbnail;
      id++;
      win.setBounds(bounds);
      if (!img || img.isEmpty()) { log("preços: a foto da tela veio vazia"); img = null; win.webContents.send("prices-say", "O Windows não deixou ler a tela. Deixe o jogo em Windowed Fullscreen e tente de novo."); }
      else send(1, 1, false);
      win.showInactive();
      win.moveTop();
      solid = false;
      win.setIgnoreMouseEvents(true);
      watch();
      rearm();
    } catch (e) { log(`preços: ${e.stack ?? e.message}`); } finally { busy = false; }
  }
  return {
    shoot, hide,
    stop: () => { stop(); win?.destroy(); },
    changed: () => win?.webContents.send("prices-info", info()),
    from(e, name, v) {
      if (!win || e.sender !== win.webContents) return false;
      if (name === "prices-ready") up();
      else if (name === "prices-bar") bar = v && Object.fromEntries(["x", "y", "width", "height"].map((k) => [k, Number(v[k]) || 0]));
      else if (name === "prices-marks") {
        if (v?.id !== id || !img || !Array.isArray(v.cells)) return true;
        const { width: W, height: H } = img.getSize(), k = W / bounds.width;
        const list = v.cells.slice(0, 80).map((q) => {
          const c = Math.round(q.c * k), x = Math.round(q.x * k), y = Math.round(q.y * k);
          if (!(c > 8) || x < 0 || y < 0 || x + c > W || y + c > H) return null;
          return { img: img.crop({ x, y, width: c, height: c }).toBitmap(), w: c, h: c };
        });
        win.webContents.send("prices-marks", { id, list });
      }
      else if (name === "prices-quad") { if (v === id && img) send(0.42, 2, true); }
      else if (name === "prices-unit") { if (UNITS.includes(v)) { P.unit = v; save(); this.changed(); } }
      else if (name === "prices-close") hide();
      else if (name === "prices-save" && img) {
        try {
          const to = join(pictures(), "Wraeclast Codex");
          mkdirSync(to, { recursive: true });
          writeFileSync(join(to, `tela-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}.png`), img.toPNG());
          win.webContents.send("prices-say", "Foto salva em Imagens, pasta Wraeclast Codex.");
        } catch (err) { log(err.message); win.webContents.send("prices-say", "Não deu pra salvar a foto."); }
      }
      return true;
    },
  };
}
