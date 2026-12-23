// Redesenhar no meio de um clique engole o clique (o botão some entre apertar e soltar) e tira o foco do campo novo.
// `later` espera o clique terminar e o foco chegar ao destino.
let down = false;
const queue = new Set();
const flush = () => setTimeout(() => {
  if (down) return;
  const list = [...queue];
  queue.clear();
  list.forEach((f) => f());
}, 0);
addEventListener("pointerdown", () => (down = true), true);
for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => { down = false; flush(); }, true);
addEventListener("blur", () => { down = false; flush(); });
export const later = (f) => { queue.add(f); if (!down) flush(); };
// guarda foco e cursor em volta de um redesenho
export function keepFocus(root, attrs, draw) {
  const a = document.activeElement;
  const at = root.contains(a) ? attrs.find((k) => a.dataset?.[k] !== undefined) : null;
  const sel = at ? `[data-${at}="${CSS.escape(a.dataset[at])}"]` : null;
  let pos = null;
  try { pos = at ? [a.selectionStart, a.selectionEnd] : null; } catch {}
  draw();
  if (!sel) return;
  const n = root.querySelector(sel);
  n?.focus({ preventScroll: true });
  try { if (pos && pos[0] != null) n.setSelectionRange(...pos); } catch {}
}
