// Janela do poe.ninja: mostra a página do personagem e lê o código do Path of Building que ela oferece
// (o campo "Import code for Path of Building"). Só lê com a janela aberta na frente da pessoa.
import { BrowserWindow, WebContentsView, ipcMain, session, shell } from "electron";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const BAR = 74;
const BUILDS = "https://poe.ninja/poe2/builds";
const RE_BUILD = /^https:\/\/poe\.ninja\/poe2\/builds\/[^/]+\/character\/([^/?#]+)\/([^/?#]+)/i;
const RE_PROFILE = /^https:\/\/poe\.ninja\/poe2\/profile\/([^/?#]+)\/[^/]+\/character\/([^/?#]+)/i;
export const charOf = (url) => {
  const m = RE_BUILD.exec(url ?? "") ?? RE_PROFILE.exec(url ?? "");
  if (!m) return null;
  const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  return { key: `${dec(m[1])}/${dec(m[2])}`.toLowerCase(), name: dec(m[2]), url: m[0] };
};
export const isCode = (v) => typeof v === "string" && v.length < 400000 && /^[A-Za-z0-9_\-+/]{200,}={0,2}$/.test(v);

const READ = `(()=>{const ok=v=>/^[A-Za-z0-9_\\-+/]{200,}={0,2}$/.test(v||"");const f=[...document.querySelectorAll("input[readonly],textarea[readonly],input,textarea")].find(x=>ok(x.value));
const m=/LAST FETCHED\\s*\\n+\\s*([^\\n]{1,40})/i.exec(document.body?.innerText||"");return{code:f?f.value:"",seen:m?m[1].trim():""}})()`;

let nw = null;

// deliver(input, from) manda pro Codex e devolve { ok, text }
export function openNinja({ parent, url, icon, deliver, log }) {
  const start = charOf(url)?.url ?? BUILDS;
  let linked = charOf(url)?.key ?? null;
  if (nw) {
    nw.go(start, linked);
    nw.win.show();
    nw.win.focus();
    return;
  }
  const b = parent.getBounds();
  const w = Math.min(1360, b.width), h = Math.min(900, b.height);
  const win = new BrowserWindow({ parent, width: w, height: h, x: b.x + Math.round((b.width - w) / 2), y: b.y + Math.round((b.height - h) / 2), minWidth: 720, minHeight: 480, show: false, backgroundColor: "#0b0806", title: "Meu personagem no poe.ninja", icon, autoHideMenuBar: true, webPreferences: { preload: join(HERE, "poeninja-barra.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.removeMenu();
  const ses = session.fromPartition("persist:poeninja");
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(perm === "clipboard-sanitized-write"));
  const view = new WebContentsView({ webPreferences: { session: ses, contextIsolation: true, sandbox: true, nodeIntegration: false } });
  const site = view.webContents;
  win.contentView.addChildView(view);
  const fit = () => { const [cw, ch] = win.getContentSize(); view.setBounds({ x: 0, y: BAR, width: cw, height: Math.max(0, ch - BAR) }); };
  fit();
  win.on("resize", fit);

  let sent = "";      // último código entregue
  let sentKey = "";
  let state = { kind: "loading" };
  let busy = false;
  let miss = { key: "", n: 0 }; // leituras seguidas sem achar o código
  let now = null;     // { ch, code, seen }
  const show = (s) => {
    if (JSON.stringify(s) === JSON.stringify(state)) return;
    state = s;
    if (!win.isDestroyed()) win.webContents.send("state", s);
  };
  const bring = async () => {
    if (!now?.code || busy) return;
    busy = true;
    const { ch, code, seen } = now;
    show({ kind: "sending", name: ch.name });
    const r = await deliver(code, ch.url).catch((e) => ({ ok: false, text: e.message }));
    busy = false;
    sent = code;
    sentKey = ch.key;
    if (r.ok) linked = ch.key;
    show({ kind: r.ok ? "done" : "failed", name: ch.name, text: r.text, seen });
  };
  const tick = async () => {
    if (busy || win.isDestroyed() || site.isDestroyed()) return;
    const ch = charOf(site.getURL());
    if (!ch) { now = null; return show({ kind: "find" }); }
    let r = null;
    try { r = await site.executeJavaScriptInIsolatedWorld(999, [{ code: READ }]); } catch {}
    if (busy || win.isDestroyed() || charOf(site.getURL())?.key !== ch.key) return;
    if (!isCode(r?.code)) { now = null; if (miss.key !== ch.key) miss = { key: ch.key, n: 0 }; return show({ kind: ++miss.n > 12 ? "nocode" : "loading", name: ch.name }); }
    miss = { key: "", n: 0 };
    now = { ch, code: r.code, seen: String(r.seen ?? "").slice(0, 40) };
    if (sentKey === ch.key && sent === r.code) { if (state.kind === "done" || state.kind === "failed") return; return show({ kind: "done", name: ch.name, text: "", seen: now.seen }); }
    // o personagem já ligado entra sozinho; outro qualquer só com o clique
    if (ch.key === linked) return bring();
    show({ kind: "ready", name: ch.name, seen: now.seen });
  };
  const timer = setInterval(tick, 1200);

  const allowed = (u) => /^https:\/\//i.test(u);
  site.setWindowOpenHandler(({ url: u }) => {
    if (/^https:\/\/([\w-]+\.)?(poe\.ninja|pathofexile\.com)\//i.test(u)) site.loadURL(u);
    else if (allowed(u)) shell.openExternal(u);
    return { action: "deny" };
  });
  site.on("will-navigate", (e, u) => { if (!allowed(u)) e.preventDefault(); });
  site.on("did-fail-load", (e, code, desc, u, main) => { if (main && code !== -3) { log(`poe.ninja: ${desc}`); show({ kind: "offline", text: desc }); } });

  const on = (name, fn) => {
    const f = (e) => { if (e.sender === win.webContents) fn(); };
    ipcMain.on(name, f);
    win.on("closed", () => ipcMain.removeListener(name, f));
  };
  on("ninja-bring", bring);
  on("ninja-back", () => site.navigationHistory.canGoBack() && site.navigationHistory.goBack());
  on("ninja-reload", () => { state = {}; sent = ""; show({ kind: "loading" }); site.reload(); });
  on("ninja-close", () => win.close());
  on("ninja-hello", () => win.webContents.send("state", state));
  win.on("closed", () => { clearInterval(timer); nw = null; if (!site.isDestroyed()) site.close(); parent.isDestroyed() || parent.focus(); });
  nw = { win, site, go: (u, k) => { linked = k; sent = ""; sentKey = ""; site.loadURL(u).catch(() => {}); } };
  win.loadFile(join(HERE, "poeninja.html"));
  win.once("ready-to-show", () => win.show());
  site.loadURL(start).catch(() => {});
}
