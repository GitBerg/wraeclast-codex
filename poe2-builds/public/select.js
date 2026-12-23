let open = null;

const caret = `<svg class="caret" viewBox="0 0 12 8" width="11" height="8"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const optHtml = (o) => `${o.dataset.icon ? `<img class="cselect-ic" src="${esc(o.dataset.icon)}" alt="">` : ""}${esc(o.textContent)}${o.dataset.badge ? ` <span class="cselect-badge">${esc(o.dataset.badge)}</span>` : ""}`;

function close() {
  if (!open) return;
  open.menu.remove();
  open.wrap.classList.remove("open");
  open = null;
}

function refresh(wrap) {
  const sel = wrap.querySelector("select");
  const o = sel.options[sel.selectedIndex];
  const pre = sel.dataset.prefix ? `<span class="pre">${esc(sel.dataset.prefix)}</span>` : "";
  wrap.querySelector(".cselect-btn").innerHTML = `${pre}<span class="val">${o ? optHtml(o) : "—"}</span>${caret}`;
}

function choose(wrap, idx) {
  const sel = wrap.querySelector("select");
  if (sel.selectedIndex !== idx) {
    sel.selectedIndex = idx;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }
  if (wrap.isConnected) refresh(wrap);
  close();
}

function openMenu(wrap) {
  close();
  const sel = wrap.querySelector("select");
  const btn = wrap.querySelector(".cselect-btn");
  const r = btn.getBoundingClientRect();
  const menu = document.createElement("div");
  menu.className = "cselect-menu";
  let grp = null;
  menu.innerHTML = [...sel.options].map((o, i) => {
    const g = o.parentElement?.tagName === "OPTGROUP" ? o.parentElement : null;
    const head = g && g !== grp ? `<div class="cselect-group">${esc(g.label)}</div>` : "";
    grp = g;
    return `${head}<div class="cselect-opt ${i === sel.selectedIndex ? "sel" : ""}" data-i="${i}">${optHtml(o)}</div>`;
  }).join("");
  document.body.appendChild(menu);
  const below = innerHeight - r.bottom;
  const h = Math.min(menu.scrollHeight, 340);
  menu.style.minWidth = r.width + "px";
  menu.style.left = Math.min(r.left, innerWidth - menu.offsetWidth - 8) + "px";
  menu.style.top = (below < h + 12 && r.top > below ? r.top - h - 6 : r.bottom + 6) + "px";
  wrap.classList.add("open");
  open = { wrap, menu, focus: sel.selectedIndex };
  menu.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
  menu.addEventListener("mousedown", (e) => e.preventDefault());
  menu.addEventListener("click", (e) => {
    const opt = e.target.closest(".cselect-opt");
    if (opt) choose(wrap, Number(opt.dataset.i));
  });
}

function focusMove(d) {
  const opts = [...open.menu.querySelectorAll(".cselect-opt")];
  open.focus = Math.max(0, Math.min(opts.length - 1, open.focus + d));
  opts.forEach((o, i) => o.classList.toggle("focus", i === open.focus));
  opts[open.focus]?.scrollIntoView({ block: "nearest" });
}

function enhance(sel) {
  sel.dataset.enhanced = "1";
  const wrap = document.createElement("div");
  wrap.className = "cselect";
  if (sel.style.width) wrap.style.width = sel.style.width;
  sel.parentNode.insertBefore(wrap, sel);
  wrap.appendChild(sel);
  sel.classList.add("cselect-native");
  sel.tabIndex = -1;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "cselect-btn";
  wrap.appendChild(btn);
  refresh(wrap);
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (open?.wrap === wrap) close();
    else openMenu(wrap);
  });
  btn.addEventListener("keydown", (e) => {
    if (!open || open.wrap !== wrap) {
      if (["ArrowDown", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu(wrap);
      }
      return;
    }
    if (e.key === "ArrowDown") focusMove(1);
    else if (e.key === "ArrowUp") focusMove(-1);
    else if (e.key === "Enter" || e.key === " ") choose(wrap, open.focus);
    else if (e.key === "Escape") close();
    else return;
    e.preventDefault();
  });
  sel.addEventListener("change", () => wrap.isConnected && refresh(wrap));
}

export function enhanceSelects(root = document) {
  root.querySelectorAll("select:not([data-enhanced])").forEach(enhance);
}

export function startSelects() {
  enhanceSelects();
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      enhanceSelects();
      document.querySelectorAll(".cselect").forEach((w) => {
        const sel = w.querySelector("select");
        if (sel) {
          const o = sel.options[sel.selectedIndex];
          const val = w.querySelector(".val");
          if (o && val && val.dataset.v !== o.value) {
            val.dataset.v = o.value;
            refresh(w);
            w.querySelector(".val").dataset.v = o.value;
          }
        }
      });
    });
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("click", (e) => {
    if (open && !e.target.closest(".cselect-menu")) close();
  });
  addEventListener("resize", close);
  addEventListener("scroll", (e) => {
    if (open && !open.menu.contains(e.target)) close();
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
}
