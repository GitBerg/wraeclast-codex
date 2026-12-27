// Prova do instalador num Windows de verdade: instala, abre, usa o overlay por cima de uma janela com nome de jogo e desinstala.
// Uso: node instalado.mjs <instalador.exe> <pasta das fotos>
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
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
  check("programa no lugar", existsSync(exe) && (existsSync(join(dir, "resources", "app", "main.mjs")) || existsSync(join(dir, "resources", "app.asar"))));
  check("desinstalador no lugar", existsSync(join(dir, "Desinstalar.exe")));

  spawn(exe, ["--remote-debugging-port=9333"], { detached: true, stdio: "ignore" }).unref();
  const m = await page(/^http:\/\/localhost:\d+\/$/);
  // a primeira abertura numa máquina lenta passa fácil de 4 s
  let cards = 0;
  const tA = Date.now();
  for (let i = 0; i < 30 && cards !== 2; i++) { await wait(1000); cards = await m("document.querySelectorAll('.phc').length").catch(() => 0); }
  check("tela de escolha aparece", cards === 2, `${cards} em ${((Date.now() - tA) / 1000).toFixed(1)} s`);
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

  // ---------- atualização sem instalador ----------
  const V = /([\d.]+)\.exe$/.exec(setup)[1], bytes = readFileSync(setup);
  check("o programa sabe a própria versão", (await m("codexApp.info()")).version === V, V);
  // peças da atualização pequena, quando esta versão já tem
  const parts = [`Wraeclast-Codex-arquivos-${V}.json.gz`, `Wraeclast-Codex-arquivos-${V}.bin`, `Wraeclast-Codex-Trocador-${V}.exe`].filter((f) => existsSync(join(dirname(setup), f)));
  const piece = new Map(parts.map((f) => [f, readFileSync(join(dirname(setup), f))]));
  let lite = false, sent = 0;
  const api = createServer((q, a) => {
    const p = piece.get(q.url.slice(1)), g = /bytes=(\d+)-(\d+)/.exec(q.headers.range ?? "");
    if (p) { const b = g ? p.subarray(+g[1], +g[2] + 1) : p; if (g) a.statusCode = 206; sent += b.length; return a.end(b); }
    if (q.url.endsWith(".exe")) { sent += bytes.length; return a.end(bytes); }
    a.end(JSON.stringify({ tag_name: `v${V}`, body: "teste", assets: [{ name: `Wraeclast-Codex-Setup-${V}.exe`, size: bytes.length, digest: `sha256:${createHash("sha256").update(bytes).digest("hex")}`, browser_download_url: `http://127.0.0.1:9444/a.exe` }, ...(lite ? [...piece].map(([name, b]) => ({ name, size: b.length, digest: `sha256:${createHash("sha256").update(b).digest("hex")}`, browser_download_url: `http://127.0.0.1:9444/${name}` })) : [])] }));
  }).listen(9444, "127.0.0.1");
  const kill = async () => { spawnSync("taskkill", ["/IM", "Wraeclast Codex.exe", "/F"]); await wait(2500); };
  await kill();
  writeFileSync(join(dir, "meu-arquivo.txt"), "meu");
  writeFileSync(join(dir, "resources", "velho.txt"), "velho");
  const env = { ...process.env, CODEX_HAVE: "1.0.0", CODEX_REPO_API: "http://127.0.0.1:9444" };
  spawn(exe, ["--remote-debugging-port=9333"], { detached: true, stdio: "ignore", env }).unref();
  const u = await page(/^http:\/\/localhost:\d+\/$/);
  let s2 = null;
  const t0 = Date.now();
  for (let i = 0; i < 240; i++) { s2 = await u("codexApp.update.state()"); if (s2.state === "ready" || s2.error) break; await wait(1000); }
  check("baixa e se prepara sozinho", s2.state === "ready", `${JSON.stringify(s2)} em ${Math.round((Date.now() - t0) / 1000)} s`);
  check("versão nova pronta ao lado", existsSync(join(`${dir}-novo`, `pronto-${V}.txt`)));
  await wait(1500);
  check("convite pra reiniciar", /pronto/.test(await u("document.querySelector('.job')?.innerText ?? ''")));
  act("foto", join(OUT, "7-pronto.png"));
  const t1 = Date.now();
  u("codexApp.update.run()").catch(() => {});
  await wait(1200);
  let back = 0;
  for (let i = 0; i < 300 && !back; i++) { await wait(200); if (!(await targets()).length && await fetch("http://localhost:4980/api/engine").then((x) => x.ok).catch(() => false)) back = Date.now() - t1; }
  check("fecha e volta sozinho", back > 0, `${(back / 1000).toFixed(1)} s`);
  await wait(6000);
  act("foto", join(OUT, "8-voltou.png"));
  check("trocou a pasta inteira", !existsSync(join(dir, "resources", "velho.txt")) && existsSync(exe) && existsSync(join(dir, "Desinstalar.exe")));
  check("arquivo da pessoa continua lá", existsSync(join(dir, "meu-arquivo.txt")));
  check("sem sobra da troca", !existsSync(`${dir}-novo`) && !existsSync(`${dir}-antigo`));
  await kill();
  const prefsFile = join(data, "aplicativo.json");
  writeFileSync(prefsFile, JSON.stringify({ ...JSON.parse(readFileSync(prefsFile, "utf8")), seen: "1.4.6" }));
  spawn(exe, ["--remote-debugging-port=9333"], { detached: true, stdio: "ignore" }).unref();
  const w = await page(/^http:\/\/localhost:\d+\/$/);
  let news = 0, t2 = Date.now();
  for (let i = 0; i < 60 && news <= 3; i++) { await wait(500); news = await w("document.querySelectorAll('.nw-i').length").catch(() => 0); }
  check("novidades aparecem depois de atualizar", news > 3, `${news} itens em ${((Date.now() - t2) / 1000).toFixed(1)} s`);
  act("foto", join(OUT, "9-novidades.png"));
  check("motor novo responde", await w("fetch('/api/engine/test',{method:'POST'}).then(r=>r.json()).then(x=>!!x.ok)"));
  note("motor", await w("fetch('/api/engine').then(r=>r.json()).then(x=>x.version)"));
  await w("fetch('/api/engine/install',{method:'POST'}).then(r=>r.status)");
  let e = null;
  for (let i = 0; i < 120; i++) { await wait(1000); e = await w("fetch('/api/engine').then(r=>r.json())"); if (!e.installing) break; }
  check("procurar motor novo termina com resultado", !!e.last && (e.last.ok || /403|429/.test(e.last.error)), JSON.stringify(e.last));
  // ---------- atualização pequena ----------
  if (piece.size === 3) {
    await kill();
    const changed = join(dir, "resources", "poe2-builds", "public", "news-data.js"), gone = join(dir, "resources", "app", "lugar.mjs"), right = readFileSync(changed, "utf8"), before = readFileSync(gone, "utf8");
    writeFileSync(changed, right.replace("export const NEWS", "// de antes\nexport const NEWS"));
    writeFileSync(gone, `${before}\n// de antes`);
    writeFileSync(join(dir, "resources", "velho.txt"), "velho");
    lite = true; sent = 0;
    spawn(exe, ["--remote-debugging-port=9333"], { detached: true, stdio: "ignore", env }).unref();
    const z = await page(/^http:\/\/localhost:\d+\/$/);
    let s3 = null, t3 = Date.now();
    for (let i = 0; i < 240; i++) { s3 = await z("codexApp.update.state()"); if (s3.state === "ready" || s3.error) break; await wait(500); }
    check("atualização pequena se prepara", s3.state === "ready" && sent < 3e6, `${Math.round(sent / 1024)} KB em ${((Date.now() - t3) / 1000).toFixed(1)} s, contra ${Math.round(bytes.length / 1048576)} MB da completa`);
    const t4 = Date.now();
    z("codexApp.update.run()").catch(() => {});
    await wait(1200);
    let up = 0;
    for (let i = 0; i < 300 && !up; i++) { await wait(200); if (!(await targets()).length && await fetch("http://localhost:4980/api/engine").then((x) => x.ok).catch(() => false)) up = Date.now() - t4; }
    check("pequena: fecha e volta sozinho", up > 0, `${(up / 1000).toFixed(1)} s`);
    await wait(6000);
    check("pequena: arquivos novos no lugar", readFileSync(changed, "utf8") === right && readFileSync(gone, "utf8") === before && !existsSync(join(dir, "resources", "velho.txt")) && existsSync(join(dir, "Desinstalar.exe")) && existsSync(join(dir, "meu-arquivo.txt")));
    check("pequena: sem sobra da troca", !existsSync(`${dir}-novo`) && !existsSync(`${dir}-antigo`));
    check("pequena: motor continua funcionando", await fetch("http://localhost:4980/api/engine/test", { method: "POST" }).then((r) => r.json()).then((x) => !!x.ok).catch((e) => String(e)));
  } else note("atualização pequena", "esta versão não tem as peças");
  // com a versão pronta e o Codex fechado: a próxima abertura já troca
  await kill();
  spawn(exe, ["--remote-debugging-port=9333"], { detached: true, stdio: "ignore", env }).unref();
  const y = await page(/^http:\/\/localhost:\d+\/$/);
  for (let i = 0; i < 240; i++) { if ((await y("codexApp.update.state()")).state === "ready") break; await wait(1000); }
  await kill();
  writeFileSync(join(dir, "resources", "velho.txt"), "velho");
  spawn(exe, [], { detached: true, stdio: "ignore" , env }).unref();
  let ok2 = false;
  for (let i = 0; i < 60 && !ok2; i++) { await wait(1000); ok2 = !existsSync(join(dir, "resources", "velho.txt")) && await fetch("http://localhost:4980/api/engine").then((x) => x.ok).catch(() => false); }
  check("deixou pra depois: entra na próxima abertura", ok2);
  await wait(3000);
  api.close();
  await kill();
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
