import test from "node:test";
import assert from "node:assert/strict";
import { countMarks, FINE, scan, template } from "../public/scan.js";
import { brief, byMarks, hasTiers, tagOf } from "../public/price-tag.js";
import { scanIcons } from "../lib/scanicons.mjs";

// ícones inventados: manchas coloridas com fundo transparente
let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function icon() {
  const S = 96, d = new Uint8Array(S * S * 4);
  const blobs = Array.from({ length: 7 }, () => ({ x: 20 + rnd() * 56, y: 20 + rnd() * 56, r: 9 + rnd() * 14, c: [rnd() * 255, rnd() * 255, rnd() * 255] }));
  for (const b of blobs) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if ((x - b.x) ** 2 + (y - b.y) ** 2 < b.r ** 2) { const o = (y * S + x) * 4; d[o] = b.c[0]; d[o + 1] = b.c[1]; d[o + 2] = b.c[2]; d[o + 3] = 255; }
  return d;
}
const icons = Array.from({ length: 40 }, icon);
const T = icons.map((d, i) => template(i, d, 96, 96)).filter(Boolean);
const W = 420, H = 300;
function screen(put) {
  const img = new Uint8Array(W * H * 4).fill(255);
  for (let i = 0; i < W * H; i++) { const n = 10 + rnd() * 12; img[i * 4] = n; img[i * 4 + 1] = n * 0.9; img[i * 4 + 2] = n * 0.8; }
  for (const [id, X, Y, k = 1] of put) for (let y = 0; y < FINE; y++) for (let x = 0; x < FINE; x++) {
    let s = [0, 0, 0, 0];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const p = ((y * 4 + j) * 96 + x * 4 + i) * 4, a = icons[id][p + 3] / 255; s = [s[0] + icons[id][p] * a, s[1] + icons[id][p + 1] * a, s[2] + icons[id][p + 2] * a, s[3] + a]; }
    const o = ((Y + y) * W + X + x) * 4, a = s[3] / 16;
    for (let c = 0; c < 3; c++) img[o + c] = img[o + c] * (1 - a) + (s[c] / 16) * k;
  }
  return img;
}

test("acha os itens na grade e fora dela, e ignora vaga apagada", () => {
  const put = [];
  for (let i = 0; i < 24; i++) put.push([i, 12 + (i % 8) * FINE, 30 + Math.floor(i / 8) * FINE]);
  put.push([30, 301, 41], [31, 347, 77], [32, 310, 171]);
  const dim = [35, 380, 200, 0.25];
  const r = scan(screen([...put, dim]), W, H, T);
  for (const [id, x, y] of put) { const q = r.find((h) => Math.abs(h.x - x) < 2 && Math.abs(h.y - y) < 2); assert.ok(q, `faltou ${id}`); assert.equal(q.id, id); }
  assert.equal(r.length, put.length);
});
test("tela sem item não ganha preço", () => assert.deepEqual(scan(screen([]), W, H, T), []));

test("etiqueta: valor curto, três versões da mesma moeda e desenhos parecidos", () => {
  assert.equal(brief(0.2109), "0,21");
  assert.equal(brief(7.501), "7,5");
  assert.equal(brief(308.3), "308");
  assert.equal(brief(1234), "1,2k");
  assert.equal(brief(62090), "62k");
  assert.equal(brief(0.001), "<0,01");
  const ex = [{ name: "Exalted Orb", ex: 1 }, { name: "Perfect Exalted Orb", ex: 844.7 }, { name: "Greater Exalted Orb", ex: 7.501 }];
  assert.deepEqual(tagOf(ex, 1).text, ["1", "7,5", "845"]);
  assert.deepEqual(tagOf([{ name: "A", ex: 2 }, { name: "B", ex: 9 }], 1).text, ["2–9"]);
  assert.deepEqual(tagOf([{ name: "A", ex: 308.3 }], 308.3).text, ["1"]);
});

test("ícones: usa os que vêm com o Codex, baixa só do poe.ninja e junta desenhos iguais", () => {
  const u = "https://assets.poe.ninja/poe2/items/stackablecurrency/";
  const l = scanIcons({ items: { "Exalted Orb": { ex: 1, img: `${u}currencyaddmodtorare.webp` }, "Greater Exalted Orb": { ex: 7, img: `${u}currencyaddmodtorare.webp` }, "Cryptic Key": { ex: 49, img: `${u}strongboxskeletonkey.webp` }, Falso: { ex: 5, img: "https://outro.site/x.webp" } } });
  assert.equal(l.length, 2);
  assert.equal(l[0].src, "/art/craft/CurrencyAddModToRare.webp");
  assert.deepEqual(l[0].items.map((x) => x.ex), [1, 7]);
  assert.match(l[1].src, /^\/api\/scan\/icon\/[0-9a-f]{20}$/);
});

test("numeral da moeda: II é Greater, III é Perfect, nada é normal", () => {
  // os mesmos pixels do jogo em 1440p: barra branca de 2 px, contorno preto, 6 px entre uma e outra
  const cell = (bars, w = 70) => {
    const d = new Uint8Array(w * w * 4), k = w / 70;
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; d[o] = 150 + ((x * 7 + y * 3) % 90); d[o + 1] = 110 + ((x * 5) % 70); d[o + 2] = 50; }
    for (let b = 0; b < bars; b++) { const x0 = Math.round((58 - b * 6) * k); for (let y = Math.round(45 * k); y < Math.round(59 * k); y++) [[0, 0], [1, 223], [2, 253], [3, 139], [4, 0]].forEach(([i, v]) => { const o = (y * w + Math.round(x0 + i)) * 4; d[o] = d[o + 1] = d[o + 2] = v; }); }
    return countMarks(d, w, w);
  };
  assert.deepEqual([0, 1, 2, 3].map((n) => cell(n)), [0, 1, 2, 3]);
  const ex = [{ name: "Exalted Orb", ex: 1 }, { name: "Greater Exalted Orb", ex: 7.5 }, { name: "Perfect Exalted Orb", ex: 845 }];
  assert.ok(hasTiers(ex));
  assert.deepEqual([0, 2, 3].map((n) => tagOf(byMarks(ex, n), 1).text), [["1"], ["7,5"], ["845"]]);
  assert.equal(byMarks(ex, 1).length, 3, "na dúvida, continua mostrando os três");
});
