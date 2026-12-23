// Gera o aplicativo de Windows. Uso: node build.mjs [pasta do motor]
// Resultado em saida/: a pasta do programa e, com makensis no PATH (ou MAKENSIS=...), o instalador.
import { packager } from "@electron/packager";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const TOP = join(HERE, "..");
const OUT = join(HERE, "saida");
const STAGE = join(OUT, "recursos");
const { version } = JSON.parse(readFileSync(join(HERE, "package.json")));
const engine = process.argv[2] || join(TOP, "poe2-builds", "engine");
if (!existsSync(join(engine, "luajit", "luajit.exe")) || !existsSync(join(engine, "pob2", ".version"))) throw new Error(`Motor não encontrado em ${engine}. Rode antes: npm run setup-engine na pasta poe2-builds.`);

// Lista do que ENTRA. Dados pessoais (config, personagem, builds, sessão, caches) ficam de fora por não estarem aqui.
const CODEX = ["server.mjs", "package.json", "lib", "public", "scripts", "vendor", "data/game", "data/craft", "data/juice", "data/icons.json"];
const FORJA = ["server.mjs", "package.json", "config.json", "lib", "public", "scripts"];
const NOT = /^(public\/wallpapers\/.+)/;
rmSync(STAGE, { recursive: true, force: true });
for (const [name, list] of [["poe2-builds", CODEX], ["poe2-forge", FORJA]]) for (const f of list) {
  const src = join(TOP, name, f);
  if (existsSync(src)) cpSync(src, join(STAGE, name, f), { recursive: true, filter: (s) => !NOT.test(relative(join(TOP, name), s).split(sep).join("/")) });
}
cpSync(engine, join(STAGE, "poe2-builds", "engine"), { recursive: true });
const all = readdirSync(STAGE, { recursive: true }).map(String);
const leak = all.filter((f) => /(^|[\\/])(me|season|farm|crafts|sessao)\.(json|bin)$/.test(f) || /poe2-builds[\\/]data[\\/](config\.json|builds|cache)/.test(f) || /poe2-forge[\\/]data/.test(f));
if (leak.length) throw new Error(`Dado pessoal no pacote: ${leak.slice(0, 5).join(", ")}`);

const [dir] = await packager({
  dir: HERE,
  out: OUT,
  name: "Wraeclast Codex",
  platform: "win32",
  arch: "x64",
  overwrite: true,
  asar: true,
  icon: join(HERE, "assets", "icon.ico"),
  appVersion: version,
  appCopyright: "Projeto de fã, sem vínculo com a Grinding Gear Games",
  win32metadata: { CompanyName: "Wraeclast Codex", FileDescription: "Wraeclast Codex", ProductName: "Wraeclast Codex", InternalName: "Wraeclast Codex", OriginalFilename: "Wraeclast Codex.exe" },
  extraResource: [join(STAGE, "poe2-builds"), join(STAGE, "poe2-forge")],
  ignore: [/^\/saida/, /^\/tests/, /^\/build\.mjs/, /^\/instalador\.nsi/, /^\/node_modules/, /^\/package-lock/, /^\/LEIA-ME/],
  prune: false,
});
for (const f of readdirSync(join(dir, "locales"))) if (!/^(pt-BR|en-US)\.pak$/.test(f)) rmSync(join(dir, "locales", f));
cpSync(join(HERE, "LEIA-ME.txt"), join(dir, "LEIA-ME.txt"));
rmSync(STAGE, { recursive: true, force: true });
console.log(`Programa em ${dir}`);

const nsis = process.env.MAKENSIS || "makensis";
const r = spawnSync(nsis, ["-V2", "-INPUTCHARSET", "UTF8", `-DAPP=${dir}`, `-DVERSAO=${version}`, `-DSAIDA=${join(OUT, `Wraeclast-Codex-Setup-${version}.exe`)}`, join(HERE, "instalador.nsi")], { stdio: "inherit" });
console.log(r.error ? "Instalador não gerado: makensis não encontrado." : r.status ? "makensis falhou." : "Instalador pronto.");
process.exitCode = r.status ?? 0;
