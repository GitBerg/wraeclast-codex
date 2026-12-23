// Contas do overlay sem Electron: onde a janela fica e se o jogo está aberto.
import { execFile } from "node:child_process";
import { join } from "node:path";

// A âncora é o canto que não sai do lugar: a barrinha e a janela aberta crescem a partir dele.
// right: true = x é a borda direita (metade direita do monitor), pra abrir pra dentro da tela.
export function anchorOf(b, area) {
  const right = b.x + b.width / 2 > area.x + area.width / 2;
  return { x: right ? b.x + b.width : b.x, y: b.y, right };
}
export const holds = (a, { x, y, width, height }) => !!a && a.x >= x - 5 && a.x <= x + width + 5 && a.y >= y - 5 && a.y <= y + height - 30 && (a.right ? a.x - x > 60 : x + width - a.x > 60);
export function boxFor(anchor, w, h, area) {
  const a = anchor ?? { x: area.x + area.width - 24, y: area.y + 90, right: true };
  const height = Math.min(h, area.height - 20);
  const x = a.right ? a.x - w : a.x;
  return { x: Math.round(Math.max(area.x, Math.min(x, area.x + area.width - w))), y: Math.round(Math.max(area.y, Math.min(a.y, area.y + area.height - height))), width: Math.round(w), height: Math.round(height) };
}
export const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// O monitor inteiro menos a janela aberta, em até quatro faixas. A folga esconde os cantos arredondados.
export function around(screen, hole, slack = 4) {
  const l = hole.x - screen.x + slack, t = hole.y - screen.y + slack, r = l + hole.width - 2 * slack, b = t + hole.height - 2 * slack;
  return [
    { x: 0, y: 0, width: screen.width, height: t },
    { x: 0, y: b, width: screen.width, height: screen.height - b },
    { x: 0, y: t, width: l, height: b - t },
    { x: r, y: t, width: screen.width - r, height: b - t },
  ].filter((q) => q.width > 0 && q.height > 0);
}

// PathOfExile.exe, PathOfExileSteam.exe, PathOfExile_x64.exe…
export const hasGame = (csv) => /^"PathOfExile[^"]*\.exe"/im.test(csv);
/** Lista os processos do Windows (só o nome). Sem resposta, considera aberto: melhor sobrar a barrinha do que faltar. */
export const gameOpen = () => new Promise((ok) => {
  if (process.env.CODEX_FAKE_GAME) return ok(process.env.CODEX_FAKE_GAME === "1");
  if (process.platform !== "win32") return ok(true);
  execFile(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tasklist.exe"), ["/FO", "CSV", "/NH"], { windowsHide: true, timeout: 8000, maxBuffer: 4e6 }, (e, out) => ok(e ? true : hasGame(out)));
});
