import test from "node:test";
import assert from "node:assert/strict";
import { anchorOf, around, boxFor, hasGame, holds, overlaps } from "../lugar.mjs";
const A = { x: 0, y: 0, width: 1920, height: 1040 };
test("abrir e recolher volta pro mesmo lugar, dos dois lados da tela", () => {
  for (const x of [20, 1700]) {
    const pill = { x, y: 90, width: 150, height: 34 }, a = anchorOf(pill, A);
    const big = boxFor(a, 480, 700, A);
    assert.ok(big.x >= 0 && big.x + big.width <= 1920);
    assert.equal(a.right ? big.x + big.width : big.x, a.right ? 1850 : 20);
    assert.deepEqual(boxFor(a, 150, 34, A), pill);
  }
});
test("no pé da tela a janela sobe pra caber e a barrinha não muda de lugar", () => {
  const a = anchorOf({ x: 900, y: 1000, width: 150, height: 34 }, A), big = boxFor(a, 400, 600, A);
  assert.equal(big.y + big.height, 1040);
  assert.equal(boxFor(a, 150, 34, A).y, 1000);
});
test("monitor desligado não segura a barrinha", () => {
  assert.ok(holds({ x: 1900, y: 90, right: true }, A));
  assert.ok(!holds({ x: 3800, y: 90, right: true }, A));
  assert.ok(holds({ x: 500, y: 90 }, A), "lugar guardado por versão antiga");
});
test("acha o jogo na lista de processos", () => {
  assert.ok(hasGame('"System","4","Services","0","1 K"\r\n"PathOfExileSteam.exe","900","Console","1","9.000 K"\r\n'));
  assert.ok(!hasGame('"chrome.exe","900","Console","1","9 K"\r\n"notas PathOfExile.exe","1"'));
  assert.ok(overlaps({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 }));
});
test("o fundo cobre tudo menos a conferência", () => {
  const d = { x: 1920, y: 0, width: 1000, height: 500 }, hole = { x: 2720, y: 90, width: 200, height: 300 };
  const l = around(d, hole, 0), at = (x, y) => l.filter((q) => overlaps({ x, y, width: 1, height: 1 }, q)).length;
  assert.equal(l.reduce((t, q) => t + q.width * q.height, 0), 500000 - 60000);
  assert.deepEqual([at(5, 5), at(799, 200), at(900, 200), at(900, 450)], [1, 1, 0, 1]);
  assert.ok(l.every((q) => q.width > 0 && q.height > 0));
});
