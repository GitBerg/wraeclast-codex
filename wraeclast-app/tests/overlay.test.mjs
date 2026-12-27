import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// as regras de tecla são puras; o resto do módulo precisa do Electron
const src = readFileSync(new URL("../overlay.mjs", import.meta.url), "utf8");
const pick = (n) => new RegExp(`^(?:export )?const ${n} = (.+);$`, "m").exec(src)[1];
const ACCEL = eval(pick("ACCEL")); // eslint-disable-line no-eval
const validKey = new Function("ACCEL", `return ${pick("validKey")}`)(ACCEL);
const KEYS = new Function(`return ${pick("KEYS")}`)();
test("atalhos de fábrica são válidos e não se repetem", () => {
  const l = Object.values(KEYS);
  assert.equal(new Set(l).size, l.length);
  for (const k of l) assert.ok(validKey(k), k);
});
test("letra sozinha é recusada; com Ctrl ou Alt passa", () => {
  for (const k of ["A", "Shift+A", "5", "", "Ctrl+", "Enter", "Ctrl+C+D"]) assert.ok(!validKey(k), k);
  for (const k of ["Ctrl+D", "Alt+1", "F9", "Ctrl+Shift+F2", "Ctrl+num1"]) assert.ok(validKey(k), k);
});
test("nenhum atalho de fábrica usa letra: o jogo lê a letra mesmo com Ctrl", () => {
  for (const k of Object.values(KEYS)) assert.match(k, /F\d+$/);
});
test("Ctrl com letra só é tomado com certeza de que o jogo está na frente", () => {
  assert.match(/function takeKey\(\) \{[\s\S]*?\n  \}/.exec(src)[0], /!\(own \|\| fore\)/);
  assert.match(src, /fore = v && !!sure/);
});
