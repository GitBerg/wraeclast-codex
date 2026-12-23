// Reconhece itens numa foto da tela pelo ícone. Contas puras: roda no worker da tela e nos testes.
// Duas passadas: uma grossa, que compara cada pedaço da tela com todos os ícones, e uma fina, que confere os melhores.
export const FINE = 24; // lado da célula, em pixels, na foto que chega aqui
const RATIO = 3, G = 4, B = FINE / RATIO / G; // grossa: célula de 8 px em 4×4 blocos
const DIM = G * G * 3;
const SKIP = 6; // os dois primeiros blocos ficam embaixo do número da pilha
const BACKS = [[15, 13, 12], [12, 12, 56]]; // fundos de célula: vazio e azulado
export const CELL = 70.2 / 1440; // lado da célula no jogo, por altura da tela (medido em 1440p)

/** Reduz uma imagem RGBA pela média da área. */
export function shrink(src, w, h, W, H) {
  const out = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = (x * w) / W, x1 = ((x + 1) * w) / W, y0 = (y * h) / H, y1 = ((y + 1) * h) / H;
    let r = 0, g = 0, b = 0, a = 0, t = 0;
    for (let j = Math.floor(y0); j < Math.min(h, Math.ceil(y1)); j++) for (let i = Math.floor(x0); i < Math.min(w, Math.ceil(x1)); i++) {
      const k = (Math.min(i + 1, x1) - Math.max(i, x0)) * (Math.min(j + 1, y1) - Math.max(j, y0)), p = (j * w + i) * 4, al = (src[p + 3] / 255) * k;
      r += src[p] * al; g += src[p + 1] * al; b += src[p + 2] * al; a += al; t += k;
    }
    const o = (y * W + x) * 4;
    if (a > 0) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; }
    out[o + 3] = a / t;
  }
  return out;
}

/** Prepara um ícone (RGBA) pra ser procurado. */
export function template(id, rgba, w, h) {
  const f = shrink(rgba, w, h, FINE, FINE);
  // o número da pilha cobre o canto de cima à esquerda: ali vale pouco
  const wt = new Float32Array(FINE * FINE);
  let sw = 0;
  for (let y = 0; y < FINE; y++) for (let x = 0; x < FINE; x++) { const i = y * FINE + x; wt[i] = f[i * 4 + 3] < 0.5 ? 0 : f[i * 4 + 3] * (x < FINE * 0.5 && y < FINE * 0.36 ? 0.08 : 1); sw += wt[i]; }
  if (sw < FINE * FINE * 0.08) return null;
  const v = new Float32Array(FINE * FINE * 3);
  let mean = 0;
  for (let i = 0; i < wt.length; i++) for (let c = 0; c < 3; c++) mean += wt[i] * f[i * 4 + c];
  mean /= sw * 3;
  let n = 0;
  for (let i = 0; i < wt.length; i++) for (let c = 0; c < 3; c++) { const d = f[i * 4 + c] - mean; v[i * 3 + c] = d; n += wt[i] * d * d; }
  const sd = Math.sqrt(n / (sw * 3));
  if (sd < 6) return null;
  // versão grossa, já com o fundo do baú atrás
  const side = FINE / G, coarse = BACKS.map((back) => {
    const c = new Float32Array(DIM);
    for (let y = 0; y < FINE; y++) for (let x = 0; x < FINE; x++) { const i = (y * FINE + x) * 4, a = f[i + 3], o = (Math.floor(y / side) * G + Math.floor(x / side)) * 3; for (let k = 0; k < 3; k++) c[o + k] += (f[i + k] * a + back[k] * (1 - a)) / (side * side); }
    let cm = 0, cn = 0;
    for (let k = SKIP; k < DIM; k++) cm += c[k] / (DIM - SKIP);
    for (let k = 0; k < DIM; k++) { c[k] = k < SKIP ? 0 : c[k] - cm; cn += c[k] * c[k]; }
    cn = Math.sqrt(cn);
    return c.map((q) => q / cn);
  });
  // média e contraste só dos pixels da conferência rápida (um a cada dois)
  let qw = 0, qm = 0, qn = 0;
  for (let y = 0; y < FINE; y += 2) for (let x = 0; x < FINE; x += 2) { const i = y * FINE + x; qw += wt[i]; for (let k = 0; k < 3; k++) { qm += wt[i] * v[i * 3 + k]; qn += wt[i] * v[i * 3 + k] ** 2; } }
  qm /= qw * 3;
  return { id, wt, v, sw, sd, qm, qsd: Math.sqrt(qn / (qw * 3) - qm * qm), coarse };
}

// recorta a célula em (X, Y), que pode cair entre dois pixels
function patch(img, W, H, X, Y, out) {
  if (X < 0 || Y < 0 || X + FINE + 1 > W || Y + FINE + 1 > H) return false;
  const x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
  const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
  for (let y = 0, o = 0; y < FINE; y++) for (let x = 0, p = ((y0 + y) * W + x0) * 4, q = p + W * 4; x < FINE; x++, p += 4, q += 4) for (let k = 0; k < 3; k++) out[o++] = a * img[p + k] + b * img[p + 4 + k] + c * img[q + k] + d * img[q + 4 + k];
  return true;
}
// parecença do recorte com o ícone: correlação só onde o ícone tem desenho
function match(P, t, k = 1) {
  let m = 0, cov = 0, sq = 0, tw = 0;
  for (let y = 0; y < FINE; y += k) for (let x = 0; x < FINE; x += k) {
    const i = y * FINE + x, j = i * 3, w = t.wt[i];
    if (!w) continue;
    const r = P[j], g = P[j + 1], b = P[j + 2];
    tw += w;
    m += w * (r + g + b);
    sq += w * (r * r + g * g + b * b);
    cov += w * (r * t.v[j] + g * t.v[j + 1] + b * t.v[j + 2]);
  }
  const n = tw * 3, mean = m / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
  const tm = k > 1 ? t.qm : 0, ts = k > 1 ? t.qsd : t.sd;
  return !(sd >= 1) ? [-1, 0] : [(cov / n - mean * tm) / (sd * ts), sd / ts];
}

/**
 * Procura os ícones na foto (RGBA, célula com FINE px de lado).
 * Volta [{x, y, id, score, tied}] com x e y do canto da célula; tied = outros ícones que ficaram colados no primeiro.
 */
export function scan(img, W, H, templates, { min = 0.84, tie = 0.012, dim = 0.5 } = {}) {
  const w = Math.floor(W / RATIO), h = Math.floor(H / RATIO), side = G * B;
  // foto grossa como soma acumulada, pra tirar a média de cada bloco com quatro contas
  const acc = [0, 1, 2].map(() => new Float64Array((w + 1) * (h + 1)));
  for (let y = 0; y < h; y++) { const run = [0, 0, 0]; for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let j = 0; j < RATIO; j++) for (let i = 0; i < RATIO; i++) s += img[((y * RATIO + j) * W + x * RATIO + i) * 4 + c];
    run[c] += s / (RATIO * RATIO);
    acc[c][(y + 1) * (w + 1) + x + 1] = acc[c][y * (w + 1) + x + 1] + run[c];
  } }
  const Z = BACKS.length, N = templates.length * Z, flat = new Float32Array(N * DIM);
  templates.forEach((t, i) => t.coarse.forEach((c, z) => flat.set(c, (i * Z + z) * DIM)));
  const best = new Float32Array(w * h), who = new Map(), d = new Float32Array(DIM), KEEP = 48;
  for (let y = 0; y + side <= h; y++) for (let x = 0; x + side <= w; x++) {
    let mean = 0, n = 0;
    for (let by = 0; by < G; by++) for (let bx = 0; bx < G; bx++) {
      const a = (y + by * B) * (w + 1) + x + bx * B, b = a + B * (w + 1), o = (by * G + bx) * 3;
      for (let c = 0; c < 3; c++) { const v = (acc[c][b + B] - acc[c][b] - acc[c][a + B] + acc[c][a]) / (B * B); d[o + c] = v; if (o + c >= SKIP) mean += v / (DIM - SKIP); }
    }
    for (let k = 0; k < DIM; k++) { d[k] = k < SKIP ? 0 : d[k] - mean; n += d[k] * d[k]; }
    n = Math.sqrt(n);
    if (n < 18) continue; // pedaço liso: não tem item
    let top = 0;
    const list = [];
    for (let i = 0, f = 0; i < N; i++, f += DIM) {
      let s = 0;
      for (let k = 0; k < DIM; k += 4) s += flat[f + k] * d[k] + flat[f + k + 1] * d[k + 1] + flat[f + k + 2] * d[k + 2] + flat[f + k + 3] * d[k + 3];
      s /= n;
      if (s < 0.4) continue;
      if (s > top) top = s;
      if (list.length < KEEP || s > list[list.length - 1][0]) { let j = list.length; while (j && list[j - 1][0] < s) j--; list.splice(j, 0, [s, Math.floor(i / Z)]); if (list.length > KEEP) list.pop(); }
    }
    if (top) { best[y * w + x] = top; who.set(y * w + x, list); }
  }
  const cand = [];
  for (const [p, list] of who) {
    const x = p % w, y = (p - x) / w, s = best[p];
    let peak = true;
    for (let j = Math.max(0, y - 1); peak && j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) if (best[j * w + i] > s) { peak = false; break; }
    if (peak) cand.push({ x, y, s, list });
  }
  cand.sort((a, b) => b.s - a.s);
  const hits = [], P = new Float32Array(FINE * FINE * 3);
  const near = (x, y) => hits.some((o) => o.sure && Math.abs(o.x - x) < FINE * 0.6 && Math.abs(o.y - y) < FINE * 0.6);
  // escolhe o ícone perto de (X0, Y0): conferência rápida nos possíveis, depois aperto fino nos melhores
  function settle(X0, Y0, ids, off) {
    const mid = new Map();
    for (const dx of off) for (const dy of off) {
      if (!patch(img, W, H, X0 + dx, Y0 + dy, P)) continue;
      for (const i of ids) { const [s] = match(P, templates[i], 2), o = mid.get(i); if (!o || s > o[0]) mid.set(i, [s, X0 + dx, Y0 + dy]); }
    }
    const rank = [...mid].sort((a, b) => b[1][0] - a[1][0]);
    if (!rank.length || rank[0][1][0] < 0.5) return;
    const by = new Map(); // ícone → melhor encaixe
    let top = null;
    const at = (x, y, list) => {
      if (!patch(img, W, H, x, y, P)) return false;
      let up = false;
      for (const i of list) {
        const [s, gain] = match(P, templates[i]), old = by.get(i);
        if (!old || s > old.s) by.set(i, { s, gain });
        if (!top || s > top.s) { top = { s, x, y }; up = true; }
      }
      return up;
    };
    const all = rank.slice(0, 14).map((l) => l[0]), few = all.slice(0, 6);
    at(rank[0][1][1], rank[0][1][2], few);
    if (!top) return;
    for (const k of [1, 0.5, 0.25]) for (let step = 0; step < 4; step++) { const { x, y } = top; let up = false; for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) up = at(x + dx, y + dy, few) || up; if (!up) break; }
    const { x, y } = top;
    for (const dx of [-0.25, 0, 0.25]) for (const dy of [-0.25, 0, 0.25]) at(x + dx, y + dy, all);
    const l = [...by].sort((a, b) => b[1].s - a[1].s), [i, r] = l[0];
    if (r.s < min) return;
    hits.push({ x, y, id: templates[i].id, score: r.s, off: r.gain < dim, sure: r.s > 0.93, tied: l.slice(1).filter(([, q]) => r.s - q.s < tie).map(([j]) => templates[j].id) });
  }
  for (const c of cand.slice(0, 4000)) if (!near(c.x * RATIO, c.y * RATIO)) settle(c.x * RATIO, c.y * RATIO, new Set(c.list.map((l) => l[1])), [-1.3, 0, 1.3]);
  // Baú comum e inventário são uma grade: com alguns itens achados, dá pra conferir célula por célula contra todos os ícones.
  const every = templates.map((t, i) => i), seen = new Set(), good = hits.filter((q) => q.sure);
  const cells = (a, b) => { const k = (a - b) / FINE, n = Math.round(k); return Math.abs(k - n) < 0.035 && Math.abs(n) < 24 ? n : null; };
  for (const a of good) {
    if (seen.has(a)) continue;
    const kin = good.map((b) => [b, cells(b.x, a.x), cells(b.y, a.y)]).filter(([, i, j]) => i !== null && j !== null);
    if (kin.length < 5) continue;
    const med = (l) => l.sort((p, q) => p - q)[l.length >> 1];
    const gx = med(kin.map(([b, i]) => b.x - i * FINE)), gy = med(kin.map(([b, , j]) => b.y - j * FINE)), I = kin.map((k) => k[1]), J = kin.map((k) => k[2]);
    for (const [b] of kin) seen.add(b);
    for (let j = Math.min(...J) - 3; j <= Math.max(...J) + 3; j++) for (let i = Math.min(...I) - 3; i <= Math.max(...I) + 3; i++) {
      const x = gx + i * FINE, y = gy + j * FINE;
      if (near(x, y) || !patch(img, W, H, x, y, P)) continue;
      let m = 0, q = 0;
      for (const v of P) { m += v; q += v * v; }
      if (q / P.length - (m / P.length) ** 2 > 60) settle(x, y, every, [0]);
    }
  }
  // dois acertos no mesmo lugar: fica o melhor
  hits.sort((a, b) => b.score - a.score);
  const out = [];
  for (const x of hits) if (!out.some((o) => Math.abs(o.x - x.x) < FINE * 0.6 && Math.abs(o.y - x.y) < FINE * 0.6)) out.push(x);
  return out.filter((o) => !o.off).map(({ x, y, id, score, tied }) => ({ x, y, id, score, tied })); // apagado = vaga vazia da aba de moedas
}

/**
 * Conta as barras do numeral que o jogo desenha no canto de baixo à direita: nada = normal, II = Greater, III = Perfect.
 * Recebe a célula recortada da foto no tamanho original (RGBA ou BGRA). São barras brancas com contorno preto dos dois lados.
 */
export function countMarks(d, w, h) {
  const lo = (x, y) => { const p = (y * w + x) * 4; return Math.min(d[p], d[p + 1], d[p + 2]); };
  const hi = (x, y) => { const p = (y * w + x) * 4; return Math.max(d[p], d[p + 1], d[p + 2]); };
  const y0 = Math.floor(h * 0.62), y1 = Math.min(h - 1, Math.ceil(h * 0.9)), need = Math.max(4, Math.round(h * 0.11)), wide = Math.max(2, Math.round(w * 0.065));
  let n = 0;
  for (let x = Math.floor(w * 0.6); x < w * 0.95; x++) {
    let run = 0, best = 0, end = x;
    for (let y = y0; y <= y1; y++) {
      let r = x;
      while (r < w - 1 && r - x <= wide && lo(r, y) > 120) r++;
      const bar = r > x && r - x <= wide && Math.max(...Array.from({ length: r - x }, (_, i) => lo(x + i, y))) > 185 && hi(x - 1, y) < 110 && hi(r, y) < 110;
      if (bar) { run++; end = Math.max(end, r); if (run > best) best = run; } else run = 0;
    }
    if (best >= need) { n++; x = end; }
  }
  return n;
}
