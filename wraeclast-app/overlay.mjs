// Overlay: uma janela pequena por cima do jogo. O conteúdo vem pronto da janela principal, que guarda todo o estado.
// Nada aqui manda tecla ou clique pro jogo: os atalhos só abrem e fecham a janela.
import { BrowserWindow, globalShortcut, screen } from "electron";
import { join } from "node:path";
import { anchorOf, around, boxFor, holds, overlaps } from "./lugar.mjs";
import { watchFront } from "./frente.mjs";
import { setupPrices } from "./precos.mjs";

export const KINDS = ["item", "craft", "temple", "genesis", "search", "build", "farm"];
export const KEYS = { last: "Shift+F1", item: "Shift+F2", craft: "Shift+F3", temple: "Shift+F4", genesis: "Shift+F6", search: "Shift+F7", build: "Shift+F8", farm: "Shift+F9", prices: "Shift+F10", take: "Ctrl+F3", map: "Ctrl+F9" };
const WIDTH = { item: 400, craft: 420, temple: 600, genesis: 560, search: 480, build: 420, farm: 400 };
const ACCEL = /^(?:(?:Ctrl|Shift|Alt)\+){0,3}(?:F(?:[1-9]|1[0-9]|2[0-4])|[A-Z0-9]|num[0-9]|Insert|Delete|Home|End|PageUp|PageDown)$/;
// letra ou número sozinho travaria o teclado do PC inteiro
export const validKey = (k) => ACCEL.test(k) && (/F\d+$/.test(k) || /^(Ctrl|Alt)\+/.test(k));

export function setupOverlay({ prefs, save, main, url, dir, icon, log, luajit, pictures, onCopy, readItem }) {
  const P = (prefs.overlay = { on: true, auto: true, autoPrice: true, opacity: 100, size: 100, pos: null, bar: "game", shade: true, ...(prefs.overlay ?? {}) });
  // 95 era o padrão antigo e deixava o jogo vazar por trás do texto
  if (!P.solid) { if (P.opacity === 95) P.opacity = 100; P.solid = true; }
  const had = P.keys;
  P.keys = { ...KEYS, ...(P.keys ?? {}) };
  // na 1.6.0 era Ctrl+X, mas o jogo lê o X mesmo assim e troca de arma: quem ficou com ele passa pro novo, uma vez só
  if (!P.takeMoved) { P.takeMoved = true; if (P.keys.take === "Ctrl+X") { P.keys.take = KEYS.take; delete had?.take; } }
  if (had && !("take" in had) && Object.entries(had).some(([, v]) => v === KEYS.take)) P.keys.take = "";
  // atalho novo não rouba a tecla que a pessoa já deu pra outra coisa
  if (!P.unit) { P.unit = "exalted"; if (Object.entries(P.keys).some(([k, v]) => k !== "prices" && v === P.keys.prices)) P.keys.prices = ""; }
  // quais abas fazem sentido na parte do jogo em que a pessoa está
  P.kinds = KINDS.filter((k) => (P.kinds ?? KINDS).includes(k));
  P.prices ??= true;
  // abas que a pessoa escondeu nos Ajustes. Conferir item fica sempre: é nela que o Ctrl+C abre.
  P.hide = KINDS.filter((k) => k !== "item" && (P.hide ?? []).includes(k));
  const shown = () => P.kinds.filter((k) => !P.hide.includes(k));
  let dark = null, darkReady = null;
  // game: o jogo está na frente. held: o overlay ficou aberto, guardado até o jogo voltar
  let game = false, fore = false, held = false, bar = false, pill = { w: 150, h: 34 }, set = null;
  let win = null, ready = null, kind = null, last = "item", height = 200, back = null, late = null, failed = [], frozen = false;
  const tell = (ch, v) => main()?.webContents.send(ch, v);
  // com o fundo escurecido, a conferência é sempre sólida: só o jogo fica apagado
  const see = () => (kind === "item" && P.shade ? 1 : P.opacity / 100);
  const width = () => Math.round((WIDTH[kind] ?? 420) * (P.size / 100));

  const tags = setupPrices({ P, url, dir, icon, log, pictures, save,
    conceal: () => { const l = [win, dark].filter((w) => w?.isVisible()); for (const w of l) w.setOpacity(0); return l.length > 0; },
    reveal: () => { win?.setOpacity(see()); dark?.setOpacity(0.55); } });
  function open() {
    if (win) return ready;
    win = new BrowserWindow({ width: 420, height: 200, show: false, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, alwaysOnTop: true, title: "Codex overlay", icon, webPreferences: { preload: join(dir, "overlay-ponte.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
    win.setAlwaysOnTop(true, "screen-saver");
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.webContents.on("render-process-gone", (e, d) => { log(`overlay caiu: ${d.reason}`); win?.destroy(); });
    // só guarda o lugar quando foi a pessoa que arrastou
    win.on("moved", () => {
      const b = win.getBounds();
      if (set && Math.abs(b.x - set.x) < 3 && Math.abs(b.y - set.y) < 3) return;
      P.pos = anchorOf(b, screen.getDisplayMatching(b).workArea);
      set = b;
      save();
      shade();
    });
    win.on("closed", () => { win = ready = null; bar = false; if (kind) { kind = null; shade(); tell("overlay-state", null); } });
    ready = win.loadURL(url());
    return ready;
  }
  function place() {
    // lugar guardado num monitor que sumiu não vale: volta pro canto direito do monitor do mouse, que é o do jogo
    const home = P.pos && screen.getAllDisplays().find((d) => holds(P.pos, d.workArea));
    const { workArea } = home ?? screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const k = P.size / 100;
    set = boxFor(home ? P.pos : null, kind ? width() : Math.ceil(pill.w * k), kind ? height : Math.ceil(pill.h * k), workArea);
    win.setBounds(set);
    if (kind === "item" && dark?.isVisible()) cut();
  }
  const info = () => ({ kind, last, kinds: shown(), bar: P.bar !== "off", keys: P.keys, size: P.size, opacity: P.opacity, max: win ? screen.getDisplayMatching(win.getBounds()).workArea.height - 20 : 900 });
  async function show(k, { auto = false } = {}) {
    clearTimeout(late);
    // abriu sozinho por causa de um item: depois volta pro que estava na tela
    back = auto && kind !== "item" ? kind : auto ? back : null;
    if (!shown().includes(k)) return;
    await open();
    if (!win) return;
    bar = held = false;
    kind = k;
    if (!auto) last = k;
    win.webContents.send("info", info());
    tell("overlay-state", k);
    place();
    win.setOpacity(see());
    if (k === "item") await shade(); else shade();
    if (kind !== k || !win) return;
    win.showInactive();
    win.moveTop();
    if (auto) countdown();
  }
  // a posição real do mouse: a janela muda de tamanho embaixo dele e os avisos de entrar e sair falham
  const mouseIn = () => { const p = screen.getCursorScreenPoint(); return !!win && overlaps({ ...p, width: 1, height: 1 }, win.getBounds()); };
  // Atrás da conferência o jogo escurece, e um clique em qualquer lugar do fundo recolhe.
  // Só nela: as outras abas são usadas enquanto se joga, e o fundo seguraria os cliques.
  function cut() {
    const d = screen.getDisplayMatching(set).bounds;
    dark.setBounds(d);
    // No Windows o recorte aparece branco, e a ordem das janelas já basta. Fora dele (testes sem gerenciador de janelas), o recorte segura a ordem.
    if (process.platform !== "win32") dark.setShape(around(d, set));
  }
  async function shade() {
    const want = () => P.on && P.shade && kind === "item" && !!win && !held;
    if (!want()) return void dark?.hide();
    if (!dark) {
      dark = new BrowserWindow({ width: 100, height: 100, show: false, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, roundedCorners: false, thickFrame: false, alwaysOnTop: true, backgroundColor: "#050302", opacity: 0.55, title: "Codex overlay fundo", webPreferences: { preload: join(dir, "overlay-ponte.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false } });
      dark.setAlwaysOnTop(true, "screen-saver");
      dark.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      dark.webContents.on("will-navigate", (e) => e.preventDefault());
      dark.on("closed", () => { dark = null; });
      // sem a página, o fundo não receberia o clique: melhor não mostrar
      darkReady = dark.loadURL(url().replace("overlay.html", "overlay-fundo.html")).then(() => true, (e) => (log(`fundo: ${e.message}`), false));
    }
    const ok = await darkReady;
    if (!dark) return;
    if (!ok) return dark.destroy();
    if (!want()) return dark.hide();
    cut();
    if (!dark.isVisible()) dark.showInactive();
    // a conferência fica sempre na frente do fundo, mesmo que o sistema demore a mostrar um dos dois
    for (const ms of [0, 60, 250]) setTimeout(() => { if (win && kind && !held) win.moveTop(); }, ms);
  }
  function countdown() {
    clearTimeout(late);
    late = setTimeout(() => { if (held || mouseIn()) return countdown(); if (back) show(back); else hide(); }, 15000);
  }
  function hide() {
    clearTimeout(late);
    back = kind = null;
    shade();
    bar = held = false;
    tell("overlay-state", null);
    return rest();
  }
  // Recolhido: em vez de sumir, vira a barrinha. Ela sai da frente quando a janela do Codex está por cima do mesmo lugar.
  async function rest() {
    if (kind) return;
    const m = main();
    let want = P.on && P.bar !== "off" && !!url() && (P.bar === "always" || game);
    if (want) await open();
    if (kind || !win) return;
    if (want) {
      const was = bar;
      if (!was) { win.webContents.send("info", info()); win.setOpacity(see()); place(); }
      if (m?.isVisible() && !m.isMinimized() && m.isFocused() && overlaps(m.getBounds(), set)) want = false;
      else if (!was) { win.showInactive(); win.moveTop(); }
    }
    if (!want && win.isVisible()) win.hide();
    bar = want;
  }
  // saiu do jogo (Alt+Tab, área de trabalho): some tudo. Voltou: reaparece como estava.
  function front(v, sure) {
    game = v;
    // sem certeza da janela (só sabemos que o jogo está aberto), não toma o Ctrl+X dos outros programas
    if (fore !== (v && !!sure)) { fore = v && !!sure; takeKey(); }
    if (P.bar === "always") return;
    if (!v) tags.hide();
    if (kind && win && !v && win.isVisible()) { held = true; shade(); win.hide(); }
    else if (kind && win && v && held) { held = false; place(); win.showInactive(); win.moveTop(); shade(); }
    rest();
  }
  const eye = watchFront({ exe: luajit, log, onChange: front, onCopy, prelude: process.platform === "win32" ? "" : process.env.CODEX_FRONT_STUB ?? "" });
  function look() {
    eye.set(P.on);
    if (P.bar === "always" && held && win) { held = false; win.showInactive(); shade(); }
  }
  const say = (t) => { if (win && (kind || bar)) win.webContents.send("toast", t); };
  const toggle = (k) => {
    if (k === "prices") return P.prices ? tags.shoot() : say("Trade e preços começam no Ato 4.");
    if (k !== "last" && !shown().includes(k)) return say(P.hide.includes(k) ? "Você escondeu essa aba nos Ajustes." : "Essa aba fica no modo Endgame.");
    const w = k === "last" ? kind ?? (shown().includes(last) ? last : "item") : k; if (kind === w && !held) hide(); else show(w); };
  function register() {
    globalShortcut.unregisterAll();
    failed = [];
    if (!P.on || frozen) return;
    for (const [k, key] of Object.entries(P.keys)) {
      if (!key || P.hide.includes(k)) continue;
      if (k === "take") { if (!takeKey()) failed.push(k); continue; }
      let ok = false;
      try { ok = globalShortcut.register(key.replace("Ctrl", "Control"), () => (k === "map" ? tell("overlay-do", { ov: "map" }) : toggle(k))); } catch (e) { log(e.message); }
      if (!ok) failed.push(k);
    }
  }
  // Ctrl com letra é atalho do Windows inteiro (recortar, colar): só existe enquanto o jogo está na frente. Tecla F vale sempre.
  function takeKey() {
    const key = P.keys.take?.replace("Ctrl", "Control");
    if (!key) return true;
    const own = !/^Ctrl\+[A-Z\d]$/.test(P.keys.take);
    try {
      if (globalShortcut.isRegistered(key)) globalShortcut.unregister(key);
      if (!P.on || frozen || !(own || fore) || !shown().includes("craft")) return true;
      if (globalShortcut.register(key, () => readItem().then((text) => tell("overlay-do", { ov: "take", text })))) return true;
      log(`atalho de craft ocupado: ${P.keys.take}`);
    } catch (e) { log(e.message); }
    return false;
  }
  return {
    register, show, hide, toggle, rest,
    start: () => { register(); look(); rest(); },
    stop: () => { eye.set(false); globalShortcut.unregisterAll(); dark?.destroy(); tags.stop(); win?.destroy(); },
    reads: () => P.on && P.auto,
    state: () => ({ ...P, failed, kind, held, barNow: bar, defaults: KEYS }),
    paint: (d) => { if (win && d?.kind === kind) win.webContents.send("paint", { kind, html: String(d.html ?? "") }); },
    toast: (t) => win?.webContents.send("toast", String(t).slice(0, 200)),
    freeze: (on) => { frozen = !!on; register(); },
    set(patch) {
      for (const k of ["on", "auto", "autoPrice", "shade"]) if (k in patch) P[k] = !!patch[k];
      if (["game", "always", "off"].includes(patch.bar)) P.bar = patch.bar;
      if ("opacity" in patch) P.opacity = Math.max(40, Math.min(100, Number(patch.opacity) || 100));
      if ("size" in patch) P.size = Math.max(80, Math.min(140, Number(patch.size) || 100));
      if (Array.isArray(patch.kinds)) { P.kinds = KINDS.filter((k) => patch.kinds.includes(k)); if (!P.kinds.length) P.kinds = [...KINDS]; if (!P.kinds.includes(last)) last = "item"; if (kind && !P.kinds.includes(kind)) hide(); }
      if (Array.isArray(patch.hide)) { P.hide = KINDS.filter((k) => k !== "item" && patch.hide.includes(k)); if (!shown().includes(last)) last = "item"; if (kind && !shown().includes(kind)) hide(); }
      if ("prices" in patch) { P.prices = !!patch.prices; if (!P.prices) tags.hide(); }
      if (["exalted", "divine", "chaos"].includes(patch.unit)) P.unit = patch.unit;
      if (typeof patch.league === "string") P.league = patch.league.slice(0, 80);
      if ("unit" in patch || "league" in patch) tags.changed();
      if (patch.resetPos) P.pos = null;
      if (patch.resetKeys) P.keys = { ...KEYS };
      if (patch.key && patch.key in KEYS) {
        const v = String(patch.value ?? "");
        if (v && !validKey(v)) throw new Error("Use uma tecla F, ou uma combinação com Ctrl ou Alt.");
        const other = v && Object.entries(P.keys).find(([k, x]) => x === v && k !== patch.key);
        if (other) P.keys[other[0]] = ""; // a tecla muda de dono
        P.keys[patch.key] = v;
      }
      save();
      register();
      look();
      if (!P.on) { tags.hide(); hide(); }
      else if (win && (kind || bar)) { win.webContents.send("info", info()); win.setOpacity(see()); place(); }
      shade();
      rest();
      return this.state();
    },
    // pedidos que vêm da própria janela do overlay
    from(e, name, v) {
      if (name === "outside") { if (dark && e.sender === dark.webContents && kind === "item") back ? show(back) : hide(); return; }
      if (tags.from(e, name, v)) return;
      if (!win || e.sender !== win.webContents) return;
      if (name === "size") { height = Math.max(60, Number(v) || 60); if (kind) place(); }
      else if (name === "pill") { pill = { w: Math.max(40, Math.min(600, Number(v?.w) || 150)), h: Math.max(24, Math.min(80, Number(v?.h) || 34)) }; if (!kind && bar) place(); }
      else if (name === "open") toggle("last");
      else if (name === "close") hide();
      else if (name === "kind") show(v);
      else if (name === "do") { clearTimeout(late); back = null; tell("overlay-do", v); }
    },
  };
}
