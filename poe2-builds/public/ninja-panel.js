// Página do poe.ninja encaixada dentro do Codex. A página é de verdade, aberta na frente da pessoa; o Codex só lê o que ela mostra.
// O poe.ninja pede que aplicativos não acionem a atualização por conta própria: por isso o clique em "Refresh character" é da pessoa.
let c = null, box = null, st = { kind: "loading" }, onDone = null, timer = 0;
export const initNinja = (x) => { c = x; c.desk.onNinja((s) => { st = s; paint(); }); };
export const ninjaIsOpen = () => !!box;

// "3 hours ago" → minutos
export function seenMin(t) {
  const s = String(t ?? "").trim().toLowerCase();
  if (/^(just now|now|a few seconds ago|\d+ seconds? ago)$/.test(s)) return 0;
  const m = /^(an?|\d+) (minute|hour|day|week|month)s? ago$/.exec(s);
  return m ? (/^an?$/.test(m[1]) ? 1 : Number(m[1])) * { minute: 1, hour: 60, day: 1440, week: 10080, month: 43200 }[m[2]] : null;
}
export const seenPt = (t) => {
  const n = seenMin(t);
  if (n == null) return "";
  if (n < 1) return "agora";
  const [v, u] = n < 60 ? [n, "minuto"] : n < 1440 ? [Math.round(n / 60), "hora"] : [Math.round(n / 1440), "dia"];
  return `há ${v} ${u}${v > 1 ? "s" : ""}`;
};
const FRESH = 10;
const VIEW = {
  loading: (s) => [0, s.name ? `Lendo ${s.name}…` : "Abrindo o poe.ninja…", "Se a página pedir alguma confirmação, faça aqui mesmo."],
  find: () => [0, "Abra a página do seu personagem", "Busque o nome dele na página abaixo. É só na primeira vez: depois o Codex já abre nele."],
  ready: (s) => [0, `É este o seu personagem? ${s.name}`, "Confirme uma vez. Depois ele entra sozinho.", ["bring", `É este: trazer ${s.name}`]],
  sending: (s) => [1, `Trazendo ${s.name}…`, "Itens, árvore e gemas."],
  done: (s) => {
    const n = seenMin(s.seen);
    return n != null && n <= FRESH ? [2, `${s.name} atualizado`, `O poe.ninja leu o jogo ${seenPt(s.seen)}.`] : [1, "Quer a leitura mais nova? Clique em Refresh character na página", `${n == null ? "Já trouxe o que o poe.ninja tem." : `O poe.ninja leu o jogo ${seenPt(s.seen)}, e isso já está no Codex.`} Clicando lá, a versão nova entra sozinha e esta tela fecha.`, ["close", n == null ? "Ficar com esta" : `Ficar com a leitura de ${seenPt(s.seen).replace("há ", "")} atrás`]];
  },
  failed: (s) => [1, "Não deu pra trazer", s.text || "", ["bring", "Tentar de novo"]],
  nocode: (s) => [0, "A página ainda não mostrou o personagem", `Se estiver carregando, espere um pouco. Perfil privado não aparece. Se não, recarregue ou procure ${s.name} na busca de builds.`],
  offline: (s) => [0, "O poe.ninja não abriu", `Confira a internet e recarregue. ${s.text ?? ""}`],
};
function paint() {
  if (!box) return;
  const [at, title, text, act] = (VIEW[st.kind] ?? VIEW.loading)(st);
  box.querySelector(".nj-steps").innerHTML = ["Abrir a página", "Ler o personagem", "Pronto"].map((s, i) => `<li class="${i < at || (at === 2 && i === 2) ? "done" : i === at ? "now" : ""}">${s}</li>`).join("");
  const say = box.querySelector(".nj-say");
  say.className = `nj-say ${["failed", "nocode", "offline"].includes(st.kind) ? "bad" : at === 2 ? "ok" : ""}`;
  say.innerHTML = `<b>${c.esc(title)}</b><p>${c.esc(text)}</p>`;
  box.querySelector(".nj-act").innerHTML = act ? `<button type="button" class="btn ${act[0] === "close" ? "ghost" : "gold"}" data-nj="${act[0]}">${c.esc(act[1])}</button>` : "";
  clearTimeout(timer);
  if (at === 2) timer = setTimeout(() => closeNinja(), 1300);
}
const place = () => { const r = box?.querySelector(".nj-hole").getBoundingClientRect(); if (r) c.desk.ninja.place({ x: r.x, y: r.y, width: r.width, height: r.height }); };
export function openNinjaPanel(url, done) {
  if (box) return;
  onDone = done;
  st = { kind: "loading" };
  box = document.createElement("div");
  box.className = "nj";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Atualizar pelo poe.ninja");
  box.innerHTML = `<div class="nj-in"><header><ol class="nj-steps"></ol><button type="button" class="btn small ghost" data-nj="back" title="Página anterior">←</button><button type="button" class="btn small ghost" data-nj="reload">Recarregar</button><button type="button" class="btn small ghost" data-nj="close">Fechar</button></header><div class="nj-top"><div class="nj-say" role="status" aria-live="polite"></div><div class="nj-act"></div></div><div class="nj-hole"></div></div>`;
  box.addEventListener("click", (e) => {
    const a = e.target.closest("[data-nj]")?.dataset.nj;
    if (a === "close" || e.target === box) closeNinja();
    else if (a) c.desk.ninja.act(a);
  });
  document.body.append(box);
  paint();
  addEventListener("resize", place);
  addEventListener("keydown", key);
  const r = box.querySelector(".nj-hole").getBoundingClientRect();
  c.desk.ninja.open(url, { x: r.x, y: r.y, width: r.width, height: r.height });
}
const key = (e) => { if (e.key === "Escape") closeNinja(); };
export function closeNinja() {
  if (!box) return;
  clearTimeout(timer);
  removeEventListener("resize", place);
  removeEventListener("keydown", key);
  c.desk.ninja.close();
  box.remove();
  box = null;
  const f = onDone;
  onDone = null;
  f?.();
}
