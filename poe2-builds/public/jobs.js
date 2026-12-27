// Cartão de progresso: diz o que está acontecendo, em que etapa está e como terminou.
// Um lugar só na tela (canto de baixo), usado pelo motor de cálculo, pelo personagem e pela versão nova do aplicativo.
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const open = new Map();
export const jobOpen = (id) => open.get(id)?.state === "run";

export function job(id, { title, steps = [] }) {
  open.get(id)?.close();
  const el = document.createElement("section");
  el.className = "job";
  el.dataset.job = id;
  document.getElementById("alerts").prepend(el);
  const j = { state: "run", at: 0, pct: null, text: "", title };
  let timer = 0;
  const paint = () => {
    const bar = j.state === "run" ? `<div class="job-bar ${j.pct == null ? "wait" : ""}" role="progressbar" aria-label="${esc(title)}" ${j.pct == null ? "" : `aria-valuenow="${Math.round(j.pct)}" aria-valuemin="0" aria-valuemax="100"`}><i style="width:${j.pct == null ? 35 : Math.max(2, Math.min(100, j.pct))}%"></i></div>` : "";
    el.className = `job ${j.state}`;
    el.innerHTML = `<header><span class="job-i" aria-hidden="true">${{ run: '<i class="spinner"></i>', ok: "✓", bad: "!", ask: "↻" }[j.state]}</span><b>${esc(j.title)}</b>${j.state === "run" ? "" : '<button type="button" class="x" data-job-x aria-label="Fechar aviso">✕</button>'}</header>
      ${j.state === "run" && steps.length > 1 ? `<ol>${steps.map((s, i) => `<li class="${i < j.at ? "done" : i === j.at ? "now" : ""}">${esc(s)}</li>`).join("")}</ol>` : ""}${bar}
      <div class="job-t" role="status" aria-live="polite">${j.html ?? esc(j.text)}</div>${j.actions?.length ? `<div class="row">${j.actions.map((a, i) => `<button type="button" class="btn small ${i ? "ghost" : "gold"}" data-job-a="${i}">${esc(a.label)}</button>`).join("")}</div>` : ""}`;
  };
  const end = (state, title2, html, { actions = [], ms = 0 } = {}) => {
    clearTimeout(timer);
    Object.assign(j, { state, title: title2, html, actions });
    paint();
    // com o mouse em cima ninguém tira o aviso da frente da pessoa
    if (ms) { const go = () => (el.matches(":hover") ? (timer = setTimeout(go, 1500)) : api.close()); timer = setTimeout(go, ms); }
  };
  const api = {
    el,
    step(at, { pct = null, text = "" } = {}) {
      if (j.state !== "run") return;
      if (at === j.at && text === j.text && pct != null && j.pct != null) { // só a barra andou: não redesenha
        j.pct = pct;
        const i = el.querySelector(".job-bar i");
        if (i) { i.style.width = `${Math.max(2, Math.min(100, pct))}%`; i.parentElement.setAttribute("aria-valuenow", Math.round(pct)); return; }
      }
      Object.assign(j, { at, pct, text });
      paint();
    },
    done: (t, html = "", o) => end("ok", t, html, { ms: 9000, ...o }),
    ask: (t, html, o) => end("ask", t, html, o),
    fail: (t, html, o) => end("bad", t, html, o),
    close() { clearTimeout(timer); el.remove(); if (open.get(id) === api) open.delete(id); },
    get state() { return j.state; },
  };
  el.addEventListener("click", (e) => {
    if (e.target.closest("[data-job-x]")) return api.close();
    const a = e.target.closest("[data-job-a]");
    if (a) { const act = j.actions[Number(a.dataset.jobA)]; if (act.close !== false) api.close(); act.run?.(); }
  });
  open.set(id, api);
  paint();
  return api;
}
