// Wraeclast Codex: a janela. O servidor do Codex (com a Forja) roda num processo à parte e só atende este PC.
import { app, BrowserWindow, Menu, Tray, net, clipboard, dialog, ipcMain, safeStorage, screen, session, shell, utilityProcess } from "electron";
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { setPriority } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bringData, findOldData } from "./migrate.mjs";
import { actNinja, closeNinja, openNinja, placeNinja } from "./poeninja.mjs";
import { setupOverlay } from "./overlay.mjs";
import { ownCopy } from "./frente.mjs";
import { setupUpdate } from "./update.mjs";
import { readyFile, smallUpdate } from "./pequena.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKED = app.isPackaged;
const PROGRAM = PACKED ? process.resourcesPath : join(HERE, "..");
const CODEX = join(PROGRAM, "poe2-builds");
if (process.env.CODEX_APP_HOME) app.setPath("userData", process.env.CODEX_APP_HOME);
const HOME = app.getPath("userData");
const FILES = { window: join(HOME, "janela.json"), session: join(HOME, "sessao.bin"), prefs: join(HOME, "aplicativo.json"), log: join(HOME, "codex.log") };
const PORT = 4980; // os favoritos "Mandar pro Codex" apontam pra esta porta
const BG = "#0b0806";

let win = null;
let server = null;
let base = null;
let quitting = false;
let tray = null;
let restarts = 0;

const readJson = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    return d;
  }
};
mkdirSync(HOME, { recursive: true });
const prefs = { clipboard: true, onTop: false, tray: true, trayTold: false, askedImport: false, autoUpdate: true, seen: "", ...readJson(FILES.prefs, {}) };
const savePrefs = () => writeFileSync(FILES.prefs, JSON.stringify(prefs, null, 2));
const log = (t) => {
  try {
    if (existsSync(FILES.log) && statSync(FILES.log).size > 1e6) rmSync(FILES.log);
    appendFileSync(FILES.log, `[${new Date().toISOString()}] ${String(t).trimEnd()}\n`);
  } catch {}
};

// ---------- sessão do trade: cifrada pelo Windows, só esta conta de usuário abre ----------
const readSession = async () => {
  if (!existsSync(FILES.session)) return "";
  try {
    const raw = readFileSync(FILES.session);
    const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(raw);
    if (shouldReEncrypt) await writeSession(result);
    return result;
  } catch (e) {
    log(`sessão ilegível, vai precisar colar de novo: ${e.message}`);
    return "";
  }
};
const writeSession = async (v) => {
  if (!v) return rmSync(FILES.session, { force: true });
  if (!(await safeStorage.isAsyncEncryptionAvailable())) return log("sem cofre do sistema: a sessão vale só até fechar");
  writeFileSync(FILES.session, await safeStorage.encryptStringAsync(v));
};

// ---------- servidor ----------
const portFree = (port) => new Promise((ok) => {
  const s = createServer().once("error", () => ok(false)).once("listening", () => s.close(() => ok(true)));
  s.listen(port, "127.0.0.1");
});
async function pickPort() {
  for (let p = PORT; p < PORT + 20; p++) if (await portFree(p)) return p;
  throw new Error("Nenhuma porta livre entre 4980 e 4999.");
}
async function startServer() {
  const port = base ? Number(new URL(base).port) : await pickPort();
  const home = PACKED || process.env.CODEX_APP_HOME;
  const env = {
    ...process.env,
    PORT: String(port),
    CODEX_SESSION: await readSession(),
    ...(home ? { CODEX_HOME: HOME, CODEX_ENGINE_HOME: join(HOME, "motor"), FORJA_DATA: join(HOME, "forja") } : {}),
  };
  delete env.CODEX_DATA;
  return new Promise((resolve, reject) => {
    const p = utilityProcess.fork(join(CODEX, "server.mjs"), [], { cwd: CODEX, env, stdio: "pipe", serviceName: "Codex" });
    server = p;
    p.stdout?.on("data", (d) => log(d));
    p.stderr?.on("data", (d) => log(d));
    const late = setTimeout(() => reject(new Error("O servidor do Codex não respondeu em 30 segundos.")), 30000);
    p.on("message", (m) => {
      if (m?.type === "ready") {
        clearTimeout(late);
        base = `http://localhost:${m.port}`;
        resolve(m.port);
      } else if (m?.type === "open") openFromBrowser(String(m.hash ?? ""));
      else if (m?.type === "session") writeSession(m.value).catch((e) => log(e.message));
      else if (m?.type === "failed") {
        clearTimeout(late);
        reject(new Error(m.message));
      }
    });
    p.on("exit", async (code) => {
      if (server === p) server = null;
      log(`servidor saiu (${code})`);
      clearTimeout(late);
      reject(new Error(`O servidor do Codex fechou (código ${code}).`));
      if (quitting || !base || server) return;
      // caiu no meio do uso: sobe de novo sem a pessoa perceber; insistindo, avisa
      if (restarts++ < 3) {
        await startServer().then(() => win?.reload()).catch(fatal);
        setTimeout(() => (restarts = 0), 60000);
      } else fatal(new Error("O servidor do Codex caiu várias vezes seguidas."));
    });
  });
}
function fatal(e) {
  log(e.stack ?? e.message);
  const pick = dialog.showMessageBoxSync({ type: "error", title: "Wraeclast Codex", message: "O Codex não conseguiu abrir.", detail: `${e.message}\n\nO registro fica em:\n${FILES.log}`, buttons: ["Tentar de novo", "Abrir o registro", "Fechar"], defaultId: 0, cancelId: 2 });
  if (pick === 1) shell.showItemInFolder(FILES.log);
  if (pick === 0) app.relaunch();
  quitting = true;
  app.exit(pick === 0 ? 0 : 1);
}

// ---------- janela ----------
function placeWindow() {
  const s = readJson(FILES.window, null);
  const area = screen.getPrimaryDisplay().workAreaSize;
  const d = { width: Math.min(1520, area.width), height: Math.min(940, area.height) };
  if (!s) return { ...d, max: area.width < 1500 };
  // monitor desligado desde a última vez: volta pro principal
  const seen = screen.getAllDisplays().some(({ workArea: w }) => s.x < w.x + w.width - 80 && s.x + s.width > w.x + 80 && s.y >= w.y - 10 && s.y < w.y + w.height - 80);
  return seen ? s : { width: s.width, height: s.height, max: s.max };
}
const ours = (url) => base && url.startsWith(`${base}/`);
const outside = (url) => {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
};
function createWindow() {
  const { max, ...box } = placeWindow();
  win = new BrowserWindow({
    ...box,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: BG,
    title: "Wraeclast Codex",
    icon: join(HERE, "assets", "icon.ico"),
    autoHideMenuBar: true,
    webPreferences: { preload: join(HERE, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false },
  });
  if (max) win.maximize();
  win.setAlwaysOnTop(prefs.onTop);
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (ours(url)) win.loadURL(url);
    else outside(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (ours(url)) return;
    e.preventDefault();
    outside(url);
  });
  // a tela recarregou: o painel dela sumiu, a página do poe.ninja vai junto
  win.webContents.on("did-start-navigation", (d) => { if (d.isMainFrame && !d.isSameDocument) closeNinja(); });
  win.webContents.on("render-process-gone", (e, d) => {
    log(`tela caiu: ${d.reason}`);
    if (!quitting && d.reason !== "clean-exit") win?.reload();
  });
  const keep = () => {
    if (!win || win.isMinimized()) return;
    const b = win.getNormalBounds();
    writeFileSync(FILES.window, JSON.stringify({ ...b, max: win.isMaximized() }));
  };
  win.on("close", (e) => {
    keep();
    if (quitting || !prefs.tray || !tray) return;
    e.preventDefault();
    win.hide();
    if (!prefs.trayTold) {
      prefs.trayTold = true;
      savePrefs();
      tray.displayBalloon?.({ title: "O Codex continua aberto", content: "Ele está na bandeja, ao lado do relógio. Clique no ícone pra voltar. Dá pra mudar isso em Ajustes, Aplicativo.", iconType: "info" });
    }
  });
  // desligar o PC não pode ficar preso na bandeja
  win.on("query-session-end", () => { quitting = true; });
  const seen = () => { win?.webContents.send("seen", win.isVisible() && !win.isMinimized()); overlay.rest(); };
  for (const ev of ["show", "hide", "minimize", "restore", "focus", "blur"]) win.on(ev, seen);
  win.on("closed", () => { win = null; overlay.stop(); });
  win.loadFile(join(HERE, "abrindo.html"));
}

function showMain() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
// ---------- bandeja ----------
function trayMenu() {
  if (!tray) return;
  const o = overlay.state();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Abrir o Codex", click: showMain },
    { type: "separator" },
    { label: "Barrinha no jogo", type: "checkbox", checked: o.on && o.bar !== "off", enabled: o.on, click: (i) => { overlay.set({ bar: i.checked ? "game" : "off" }); trayMenu(); } },
    { label: "Abrir o overlay", enabled: o.on, click: () => overlay.toggle("last") },
    { type: "separator" },
    { label: "Sair do Codex", click: () => app.quit() },
  ]));
}
function createTray() {
  try {
    tray = new Tray(join(HERE, "assets", process.platform === "win32" ? "icon.ico" : "bandeja.png"));
    tray.setToolTip("Wraeclast Codex");
    tray.on("click", showMain);
    trayMenu();
  } catch (e) { tray = null; log(`sem bandeja: ${e.message}`); }
}

// ---------- o que a tela pode pedir ----------
const fromUs = (e) => ours(e.senderFrame?.url ?? "");
const handle = (name, fn) => ipcMain.handle(name, (e, ...a) => {
  if (!fromUs(e)) throw new Error("pedido recusado");
  return fn(...a);
});
handle("info", () => ({ version: app.getVersion(), home: HOME, prefs }));
handle("pref", (k, v) => {
  if (!["clipboard", "onTop", "tray", "autoUpdate"].includes(k)) return prefs;
  prefs[k] = !!v;
  savePrefs();
  if (k === "onTop") win?.setAlwaysOnTop(prefs.onTop);
  if (k === "autoUpdate" && prefs.autoUpdate) lookForUpdate();
  return prefs;
});
handle("open-home", () => shell.openPath(HOME));
handle("import", async () => {
  const r = await dialog.showOpenDialog(win, { title: "Escolha a pasta do Codex antigo (poe2-builds)", properties: ["openDirectory"] });
  return r.canceled ? null : importFrom(r.filePaths[0]);
});
// ---------- versão nova do aplicativo ----------
const WIN = process.platform === "win32";
const { CODEX_HAVE, CODEX_REPO_API, ...cleanEnv } = process.env; // só dos testes: a versão reaberta não herda
const setup = (f, args) => { const p = spawn(f, ["/S", ...args], { env: cleanEnv, detached: true, stdio: "ignore", cwd: app.getPath("temp"), windowsHide: true }); p.unref(); return p; };
// extrai a versão nova ao lado da atual, em prioridade baixa pra não pesar no jogo
const prepare = (f) => !WIN || !PACKED ? Promise.resolve() : new Promise((ok, no) => {
  const p = setup(f, ["/PREPARAR"]);
  const late = setTimeout(() => no(new Error("demorou demais")), 15 * 60000);
  try { setPriority(p.pid, 10); } catch {}
  p.once("error", (e) => { clearTimeout(late); no(e); });
  p.once("exit", (code) => { clearTimeout(late); code ? no(new Error(`código ${code}`)) : ok(); });
});
const ROOT = dirname(process.execPath);
const update = setupUpdate({ repo: process.env.CODEX_REPO || readJson(join(HERE, "package.json"), {}).codexRepo, api: process.env.CODEX_REPO_API || undefined, have: process.env.CODEX_HAVE || app.getVersion(), dir: join(HOME, "atualizacao"), fetcher: (u, o) => net.fetch(u, o), log, prepare,
  small: WIN && PACKED ? (found, step) => smallUpdate({ root: ROOT, dir: join(HOME, "atualizacao"), small: found.small, version: found.version, full: found.size, fetcher: (u, o) => net.fetch(u, o), step }) : null,
  staged: (v) => existsSync(readyFile(ROOT, v)) });
const tell = (x) => win?.webContents.send("update", x);
const getUpdate = () => update.download(tell);
const swap = (f) => { setup(f, ["/TROCAR", "/REABRIR"]); quitting = true; setTimeout(() => app.quit(), 300); return true; };
async function lookForUpdate() {
  const x = await update.check();
  if (!x.new) return;
  tell(x);
  if (prefs.autoUpdate) getUpdate();
}
handle("update-state", () => update.state());
handle("update-check", () => update.check());
handle("update-get", getUpdate);
handle("update-run", () => { const f = update.file(); return f && WIN ? swap(f) : false; });
handle("news-seen", (v) => { prefs.seen = String(v ?? "").slice(0, 20); savePrefs(); });
// personagem lido na janela do poe.ninja: quem importa é a tela, que devolve se deu certo
let turn = 0;
const waiting = new Map();
const deliver = (input, from) => new Promise((ok) => {
  if (!win) return ok({ ok: false, text: "A janela do Codex fechou." });
  const id = ++turn;
  const late = setTimeout(() => { waiting.delete(id); ok({ ok: false, text: "O Codex demorou demais pra responder." }); }, 60000);
  waiting.set(id, (r) => { clearTimeout(late); waiting.delete(id); ok(r); });
  win.webContents.send("character", { id, input, from });
});
handle("character-done", (id, r) => waiting.get(id)?.({ ok: !!r?.ok, text: String(r?.text ?? "").slice(0, 300) }));
handle("ninja-open", (url, box) => win && openNinja({ win, url: String(url ?? ""), box, deliver, send: (x) => win?.webContents.send("ninja", x), log }));
handle("ninja-place", (box) => placeNinja(box));
handle("ninja-act", (a) => actNinja(String(a)));
handle("ninja-close", () => closeNinja());
// favorito clicado no navegador: quem abre é o aplicativo, não outra cópia do Codex no navegador
function openFromBrowser(hash) {
  if (!win || !/^#(me|add)=/.test(hash)) return;
  showMain();
  win.webContents.send("open", hash);
}
// ---------- overlay ----------
let again = false, lastAt = 0; // copiou de novo o mesmo item: lê de novo
const overlay = setupOverlay({ prefs, save: savePrefs, main: () => win, url: () => base && `${base}/overlay.html`, dir: HERE, icon: join(HERE, "assets", "icon.ico"), log, pictures: () => app.getPath("pictures"), readItem: async () => { const t = await readClip(); if (/^Item Class: /.test(t) && t.length < 8000) { last = t; lastAt = Date.now(); again = false; return t; } return ""; }, onCopy: () => { if (Date.now() - lastAt > 900) again = true; }, luajit: () => { const d = join(process.env.CODEX_ENGINE || join(CODEX, "engine"), "luajit"); return process.platform === "win32" ? ownCopy(d, join(HOME, "janela-ativa")) : join(d, "luajit"); } });
ipcMain.on("overlay", (e, name, v) => { if (fromUs(e)) overlay.from(e, name, v); });
handle("overlay-state", () => overlay.state());
handle("overlay-set", (patch) => { const r = overlay.set(patch ?? {}); trayMenu(); return r; });
handle("overlay-show", (kind, o) => overlay.show(kind, o));
handle("overlay-hide", () => overlay.hide());
handle("overlay-paint", (d) => overlay.paint(d));
handle("overlay-toast", (t) => overlay.toast(t));
handle("overlay-freeze", (on) => overlay.freeze(on));
handle("copy", (t) => clipboard.writeText(String(t).slice(0, 2000)));
handle("focus", showMain);
let watching = false;
let last = "";
const readClip = () => clipboard.readText().catch(() => "");
handle("watch", (on) => {
  watching = !!on;
});
// Só com o overlay ligado, ou quando a tela pede (craft ou conferência abertos), e só texto de item do jogo sai daqui.
let reading = false;
setInterval(async () => {
  const want = prefs.clipboard && !!win && (watching || overlay.reads());
  if (want !== reading) {
    // o que já estava copiado antes de ligar não conta
    if (want) last = await readClip();
    reading = want;
    return;
  }
  if (!want) return;
  const t = await readClip();
  const twice = again;
  again = false;
  if (!t || (t === last && !twice) || !win) return;
  last = t;
  lastAt = Date.now();
  if (/^Item Class: /.test(t) && t.length < 8000) win.webContents.send("item", t);
}, 600);

// ---------- dados de antes do aplicativo ----------
async function restartServer() {
  const old = server;
  server = null;
  const port = base;
  base = null;
  if (old) await new Promise((ok) => (old.once("exit", ok), old.kill()));
  base = port;
  await startServer();
}
async function importFrom(dir) {
  const r = bringData(dir, { home: HOME, forja: join(HOME, "forja") });
  if (!r) throw new Error("Não achei dados do Codex nessa pasta. Escolha a pasta poe2-builds (a que tem “data” dentro).");
  if (r.session && !(await readSession())) await writeSession(r.session);
  delete r.session;
  await restartServer();
  setTimeout(() => win?.loadURL(`${base}/`), 50);
  return r;
}
async function offerImport() {
  if (prefs.askedImport || !(PACKED || process.env.CODEX_APP_HOME)) return;
  prefs.askedImport = true;
  savePrefs();
  const old = findOldData({ local: process.env.LOCALAPPDATA, downloads: app.getPath("downloads"), documents: app.getPath("documents") });
  if (!old) return;
  const { response } = await dialog.showMessageBox(win, { type: "question", title: "Wraeclast Codex", message: "Achei os dados do seu Codex antigo. Trazer pro aplicativo?", detail: `${old.dir}\n\nCopia suas builds (${old.builds}), personagem, build seguida e a sessão do trade, que passa a ficar cifrada. A pasta antiga não muda.`, buttons: ["Trazer meus dados", "Começar do zero"], defaultId: 0, cancelId: 1 });
  if (response === 0) await importFrom(old.dir).catch((e) => dialog.showErrorBox("Wraeclast Codex", e.message));
}

// ---------- vida do aplicativo ----------
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    showMain();
  });
  app.setAppUserModelId("br.wraeclast.codex");
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "Codex", submenu: [
      { label: "Recarregar", accelerator: "F5", click: () => win?.reload() },
      { label: "Voltar", accelerator: "Alt+Left", click: () => win?.webContents.navigationHistory.goBack() },
      { label: "Tela cheia", accelerator: "F11", click: () => win?.setFullScreen(!win.isFullScreen()) },
      { type: "separator" },
      { role: "zoomIn", accelerator: "CommandOrControl+=", label: "Aumentar" },
      { role: "zoomIn", accelerator: "CommandOrControl+Plus", visible: false, label: "Aumentar" },
      { role: "zoomOut", label: "Diminuir" },
      { role: "resetZoom", label: "Tamanho normal" },
      { type: "separator" },
      { role: "toggleDevTools", label: "Ferramentas de desenvolvedor" },
      { role: "quit", label: "Sair" },
    ] },
    { label: "Editar", submenu: [{ role: "undo", label: "Desfazer" }, { role: "redo", label: "Refazer" }, { role: "cut", label: "Recortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Colar" }, { role: "selectAll", label: "Selecionar tudo" }] },
  ]));
  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb, d) => cb(["clipboard-read", "clipboard-sanitized-write", "fullscreen"].includes(perm) && ours(d.requestingUrl ?? wc.getURL())));
    // ficou uma versão pronta da última vez: troca agora e abre já atualizado
    const next = WIN && PACKED ? await update.pending().catch(() => null) : null;
    if (next) { log("trocando pela versão nova"); return swap(next); }
    createWindow();
    try {
      await startServer();
    } catch (e) {
      return fatal(e);
    }
    await win?.loadURL(`${base}/`);
    createTray();
    overlay.start();
    offerImport();
    setTimeout(lookForUpdate, 5000);
    setInterval(lookForUpdate, 4 * 3600000).unref?.();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", () => {
    quitting = true;
    overlay.stop();
    tray?.destroy();
    server?.kill();
  });
}
