// Worker da leitura da tela: abre os ícones uma vez e depois compara cada foto com eles.
import { FINE, scan, template } from "./scan.js";
let sets = null, key = "";
async function pixels(src) {
  const r = await fetch(src);
  if (!r.ok) return null;
  const bmp = await createImageBitmap(await r.blob());
  const cv = new OffscreenCanvas(bmp.width, bmp.height), g = cv.getContext("2d", { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  return { d: g.getImageData(0, 0, bmp.width, bmp.height).data, w: bmp.width, h: bmp.height };
}
async function load(icons) {
  const k = icons.map((x) => x.src).join();
  if (k === key) return;
  const out = [], todo = [...icons];
  let lost = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let x; (x = todo.shift()); ) {
      const p = await pixels(x.src).catch(() => null);
      // moeda ocupa uma célula; arte de item maior não é procurada
      if (p && Math.abs(p.w - p.h) <= p.w * 0.1) { const t = template(x.src, p.d, p.w, p.h); if (t) out.push(t); } else if (!p) lost++;
    }
  }));
  sets = out;
  if (!lost) key = k; // faltou baixar algum: tenta de novo na próxima
}
onmessage = async ({ data: m }) => {
  try {
    if (m.icons) await load(m.icons);
    if (!m.img) return void postMessage({ id: m.id, ready: sets?.length ?? 0 });
    const a = new Uint8Array(m.img);
    // a foto chega do sistema em BGRA
    for (let i = 0; i < a.length; i += 4) { const b = a[i]; a[i] = a[i + 2]; a[i + 2] = b; }
    postMessage({ id: m.id, cell: FINE, hits: scan(a, m.w, m.h, sets) });
  } catch (e) { postMessage({ id: m.id, error: e.message }); }
};
