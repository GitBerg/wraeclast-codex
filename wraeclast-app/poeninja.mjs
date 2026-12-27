// Página do poe.ninja encaixada na janela do Codex: lê o código do Path of Building que ela oferece
// (o campo "Import code for Path of Building"). Só lê a página que a pessoa abriu e que está na frente dela.
// Regra do poe.ninja pra aplicativos (poe.ninja/docs/api): não acionar a atualização do personagem nem fazer pedidos que a página não faria.
import { WebContentsView, session, shell } from "electron";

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

// send(estado) avisa a tela do Codex; deliver(input, from) importa e devolve { ok, text }
export function openNinja({ win, url, box, deliver, send, log }) {
  closeNinja();
  const start = charOf(url)?.url ?? BUILDS;
  let linked = charOf(url)?.key ?? null;
  const ses = session.fromPartition("persist:poeninja");
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(perm === "clipboard-sanitized-write"));
  const view = new WebContentsView({ webPreferences: { session: ses, contextIsolation: true, sandbox: true, nodeIntegration: false } });
  view.setBackgroundColor("#0b0806");
  const site = view.webContents;
  win.contentView.addChildView(view);

  let sent = "", sentKey = "", sentSeen = ""; // última entrega
  let state = { kind: "loading" };
  let busy = false, down = false; // down: a página não abriu
  let miss = { key: "", n: 0 }; // leituras seguidas sem achar o código
  let now = null;     // { ch, code, seen }
  const gone = () => nw?.view !== view || win.isDestroyed() || site.isDestroyed();
  const show = (s) => {
    if (JSON.stringify(s) === JSON.stringify(state)) return;
    state = s;
    if (!gone()) send(s);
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
    sentSeen = seen;
    if (r.ok) linked = ch.key;
    show({ kind: r.ok ? "done" : "failed", name: ch.name, text: r.text, seen });
  };
  const tick = async () => {
    if (busy || down || gone()) return;
    const ch = charOf(site.getURL());
    if (!ch) { now = null; return show({ kind: "find" }); }
    let r = null;
    try { r = await site.executeJavaScriptInIsolatedWorld(999, [{ code: READ }]); } catch {}
    if (busy || gone() || charOf(site.getURL())?.key !== ch.key) return;
    if (!isCode(r?.code)) { now = null; if (miss.key !== ch.key) miss = { key: ch.key, n: 0 }; return show({ kind: ++miss.n > 12 ? "nocode" : "loading", name: ch.name }); }
    miss = { key: "", n: 0 };
    now = { ch, code: r.code, seen: String(r.seen ?? "").slice(0, 40) };
    if (sentKey === ch.key && sent === r.code) {
      // o jogo foi relido e nada mudou: ainda assim a leitura é nova
      if (state.kind === "failed" || (state.kind === "done" && now.seen === sentSeen)) return;
      sentSeen = now.seen;
      return show({ kind: "done", name: ch.name, text: "", seen: now.seen });
    }
    // o personagem já ligado entra sozinho; outro qualquer só com o clique
    if (ch.key === linked) return bring();
    show({ kind: "ready", name: ch.name, seen: now.seen });
  };
  const timer = setInterval(tick, 1000);

  const allowed = (u) => /^https:\/\//i.test(u);
  site.setWindowOpenHandler(({ url: u }) => {
    if (/^https:\/\/([\w-]+\.)?(poe\.ninja|pathofexile\.com)\//i.test(u)) site.loadURL(u);
    else if (allowed(u)) shell.openExternal(u);
    return { action: "deny" };
  });
  site.on("will-navigate", (e, u) => { if (!allowed(u)) e.preventDefault(); });
  site.on("did-start-navigation", (d) => { if (d.isMainFrame && down) { down = false; show({ kind: "loading" }); } });
  site.on("did-fail-load", (e, code, desc, u, main) => { if (main && code !== -3) { log(`poe.ninja: ${desc}`); down = true; show({ kind: "offline", text: desc }); } });

  nw = {
    view,
    place(b) { const z = win.webContents.getZoomFactor(), n = (v) => Math.max(0, Math.round((Number(v) || 0) * z)); view.setBounds({ x: n(b?.x), y: n(b?.y), width: n(b?.width), height: n(b?.height) }); },
    act(a) {
      if (a === "bring") return bring();
      if (a === "back" && site.navigationHistory.canGoBack()) site.navigationHistory.goBack();
      if (a === "reload") { state = {}; sent = ""; show({ kind: "loading" }); site.reload(); }
    },
    close() { clearInterval(timer); nw = null; if (!win.isDestroyed()) win.contentView.removeChildView(view); if (!site.isDestroyed()) site.close(); if (!win.isDestroyed()) win.webContents.focus(); },
  };
  nw.place(box);
  site.loadURL(start).catch(() => {});
}
export const placeNinja = (b) => nw?.place(b);
export const actNinja = (a) => nw?.act(a);
export const closeNinja = () => nw?.close();
