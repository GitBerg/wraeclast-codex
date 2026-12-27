import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ownCopy, watchFront } from "../frente.mjs";
const exe = process.env.CODEX_LUAJIT ?? "/root/ext/engine27/luajit/luajit";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Windows de mentira: uma lista de títulos, um por leitura ("" = nenhuma janela ativa)
const fake = (titles) => `package.preload.ffi = function() local L = {${titles.map((t) => JSON.stringify(t)).join(",")}}; local i = 0; local C = { Sleep = function() os.execute("sleep 0.02"); if i >= #L then os.exit(0) end end }; return { cdef = function() end, C = C, new = function() return {} end, load = function() return { GetForegroundWindow = function() i = i + 1; if L[i] == "" then return nil end; return i end, GetWindowTextA = function() return #L[i] end } end, string = function() return L[i] end } end\n`;
test("só o jogo na frente conta; navegador com o nome do jogo, não", { skip: !existsSync(exe) }, async () => {
  const got = [];
  const w = watchFront({ exe: () => exe, log: () => {}, onChange: (v) => got.push(v), prelude: fake(["Área de trabalho", "Path of Exile 2 - Trade - Google Chrome", "Path of Exile 2", "", "Codex overlay fundo", "Path of Exile 2", "Wraeclast Codex"]) });
  w.set(true);
  await wait(280);
  w.set(false);
  assert.deepEqual(got.slice(0, 3), [false, true, false]);
});
test("sem o programa, cai pra lista de processos", async () => {
  const got = [];
  const w = watchFront({ exe: () => "/nao/existe", log: () => {}, onChange: (v) => got.push(v), poll: async () => true, every: 50 });
  w.set(true);
  await wait(1300);
  w.set(false);
  assert.deepEqual(got, [true]);
});
test("a cópia só é refeita quando muda", () => {
  const a = mkdtempSync(join(tmpdir(), "ja-")), b = join(a, "copia");
  writeFileSync(join(a, "luajit.exe"), "um"); writeFileSync(join(a, "lua51.dll"), "x");
  ownCopy(a, b);
  writeFileSync(join(a, "luajit.exe"), "outro");
  assert.equal(readFileSync(ownCopy(a, b), "utf8"), "outro");
});
test("copiar de novo avisa, sem mexer no aviso de jogo na frente", { skip: !existsSync(exe) }, async () => {
  const got = []; let copies = 0;
  const list = Array(12).fill("Path of Exile 2");
  const w = watchFront({ exe: () => exe, log: () => {}, onChange: (v) => got.push(v), onCopy: () => copies++, prelude: fake(list).replace("GetWindowTextA =", "GetClipboardSequenceNumber = function() return i < 4 and 7 or i < 8 and 8 or 10 end, GetWindowTextA =") });
  w.set(true);
  await wait(260);
  w.set(false);
  assert.equal(copies % 2, 0);
  assert.ok(copies >= 2);
  assert.equal(got[0], true);
});
test("sem a janela ativa, avisa que é só um palpite", async () => {
  const got = [];
  const w = watchFront({ exe: () => { throw new Error("sem motor"); }, log: () => {}, onChange: (v, sure) => got.push([v, sure]), poll: async () => true });
  w.set(true);
  await wait(60);
  w.set(false);
  assert.deepEqual(got, [[true, false]]);
});
