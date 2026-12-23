// Prova do instalador num Windows de verdade: instala, abre, usa o overlay por cima de uma janela com nome de jogo e desinstala.
// Uso: node instalado.mjs <instalador.exe> <pasta das fotos>
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const setup = resolve(process.argv[2]), OUT = resolve(process.argv[3] ?? "fotos");
mkdirSync(OUT, { recursive: true });
const dir = join(process.env.LOCALAPPDATA, "Programs", "Wraeclast Codex App"), exe = join(dir, "Wraeclast Codex.exe"), data = join(process.env.APPDATA, "Wraeclast Codex");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (...a) => spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-STA", "-File", ...a], { encoding: "utf8", timeout: 60000 });
const act = (a, v) => { const r = ps(join(HERE, "tecla.ps1"), a, String(v)); if (r.status) console.log(r.stderr); };
const bad = [];
const check = (name, ok, extra = "") => { console.log(`${ok ? "ok  " : "ERRO"} ${name}${extra === "" ? "" : `: ${extra}`}`); if (!ok) bad.push(name); };
const note = (name, extra) => console.log(`info ${name}: ${extra}`);

const targets = () => fetch("http://127.0.0.1:9333/json").then((r) => r.json()).catch(() => []);
async function page(re, tries = 60) {
  for (let i = 0; i < tries; i++) {
    const t = (await targets()).find((x) => x.type === "page" && re.test(x.url));
    if (t) {
      const ws = new WebSocket(t.webSocketDebuggerUrl);
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
      let n = 0;
      const on = new Map();
      ws.onmessage = (e) => { const m = JSON.parse(e.data); on.get(m.id)?.(m); };
      return (expression) => new Promise((ok, no) => { const id = ++n; on.set(id, (m) => (m.result?.exceptionDetails ? no(new Error(m.result.exceptionDetails.exception?.description ?? "erro na tela")) : ok(m.result?.result?.value))); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
    }
    await wait(1000);
  }
  throw new Error(`não abriu: ${re}`);
}

let game = null;
try {
  let r = spawnSync(setup, ["/S"], { timeout: 400000 });
  check("instalador termina bem", r.status === 0, r.status);
  check("programa no lugar", existsSync(exe) && existsSync(join(dir, "resources", "app.asar")));
  check("desinstalador no lugar", existsSync(join(dir, "Desinstalar.exe")));

  spawn(exe, ["--remote-debugging-port=9333"], { detached: true, stdio: "ignore" }).unref();
  const m = await page(/^http:\/\/localhost:\d+\/$/);
  await wait(4000);
  check("tela de escolha aparece", (await m("document.querySelectorAll('.phc').length")) === 2);
  act("foto", join(OUT, "1-escolha.png"));
  await m("document.querySelector('.phc[data-v=endgame]').click()");
  await wait(1500);
  check("motor de cálculo presente", await m("fetch('/api/engine').then(r=>r.json()).then(x=>!!x.installed)"));
  const icons = await m("fetch('/api/scan/icons?league='+encodeURIComponent(document.querySelector('#league')?.value||'Standard')).then(r=>r.json()).then(x=>({n:x.icons.length,live:x.live}))");
  check("ícones com preço", icons.n > 100, JSON.stringify(icons));
  const st = await m("codexApp.overlay.state()");
  check("atalhos registrados", st.failed.length === 0, JSON.stringify(st.failed));

  game = spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-STA", "-File", join(HERE, "jogo.ps1"), join(HERE, "bau.png")], { stdio: "ignore" });
  await wait(6000);
  check("percebe o jogo na frente", (await m("codexApp.overlay.state()")).barNow === true);
  act("foto", join(OUT, "2-barrinha.png"));

  act("tecla", 10);
  const p = await page(/overlay-precos/, 20);
  let n = 0;
  for (let i = 0; i < 40 && !n; i++) { await wait(1000); n = await p("document.querySelectorAll('.t').length"); }
  await wait(4000);
  n = await p("document.querySelectorAll('.t').length");
  note("mensagem", await p("document.getElementById('msg').textContent"));
  check("preços na tela", n >= 25, `${n} etiquetas`);
  act("foto", join(OUT, "3-precos.png"));
  act("tecla", 10);
  await wait(1000);
  act("foto", join(OUT, "4-sem-precos.png"));

  const item = join(OUT, "item.txt");
  writeFileSync(item, "Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nRequires: Level 40\n--------\nItem Level: 79\n--------\n+25% to Cold Resistance (implicit)\n--------\n+95 to maximum Life\n+38% to Fire Resistance\n+12% to Lightning Resistance\n");
  act("copiar", item);
  await wait(9000);
  check("Ctrl+C abre a conferência", (await m("codexApp.overlay.state()")).kind === "item");
  act("foto", join(OUT, "5-item.png"));
  const o = await page(/overlay\.html/, 10);
  note("conferência", (await o("document.getElementById('in').innerText")).replace(/\s+/g, " ").slice(0, 400));
  act("tecla", 1);
  await wait(1500);
  check("recolhe", (await m("codexApp.overlay.state()")).kind === null);
  act("copiar", item);
  await wait(4000);
  check("copiar o mesmo item relê", (await m("codexApp.overlay.state()")).kind === "item");
  act("foto", join(OUT, "6-de-novo.png"));
  note("atualização", JSON.stringify(await m("codexApp.update.state()")));

  game.kill();
  await wait(2500);
  check("some fora do jogo", (await m("codexApp.overlay.state()")).held === true);
  r = spawnSync(join(dir, "Desinstalar.exe"), ["/S", `_?=${dir}`], { timeout: 120000, windowsVerbatimArguments: true }); // o NSIS não aceita aspas em _?=
  check("desinstala", !existsSync(exe) && !existsSync(join(dir, "resources")), r.status);
  check("dados ficam guardados", existsSync(data));
} catch (e) { check("sem travar", false, e.stack ?? e.message); act("foto", join(OUT, "erro.png")); } finally { game?.kill(); }
const log = join(data, "codex.log");
if (existsSync(log)) console.log(`--- codex.log\n${readFileSync(log, "utf8").slice(-3000)}`);
// fotos pequenas no registro: dá pra ver o resultado sem baixar nada
for (const f of process.env.FOTOS_NO_REGISTRO ? readdirSync(OUT).filter((x) => x.endsWith(".jpg")) : []) { const b = readFileSync(join(OUT, f)).toString("base64"); for (let i = 0; i < b.length; i += 4000) console.log(`FOTO ${f} ${b.slice(i, i + 4000)}`); }
console.log(bad.length ? `FALHOU: ${bad.join(", ")}` : "TUDO CERTO");
process.exit(bad.length ? 1 : 0);
