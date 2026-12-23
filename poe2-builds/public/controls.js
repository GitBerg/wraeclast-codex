const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const chevron = (up) => `<svg viewBox="0 0 10 6" width="9" height="6"><path d="${up ? "M1 5l4-4 4 4" : "M1 1l4 4 4-4"}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;

function bump(input, dir) {
  if (input.disabled || input.readOnly) return;
  const step = Number(input.step) || 1;
  const min = input.min === "" ? -Infinity : Number(input.min);
  const max = input.max === "" ? Infinity : Number(input.max);
  const cur = input.value === "" ? (dir > 0 ? Math.max(0, min === -Infinity ? 0 : min - step) : 0) : Number(input.value);
  const next = Math.min(max, Math.max(min, Math.round((cur + dir * step) * 1e6) / 1e6));
  if (String(next) === input.value) return;
  input.value = String(next);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function enhanceNumber(input) {
  input.dataset.enhanced = "1";
  const wrap = document.createElement("span");
  wrap.className = "cnum";
  if (input.style.width) {
    wrap.style.width = input.style.width;
    input.style.width = "";
  }
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  const steps = document.createElement("span");
  steps.className = "cnum-steps";
  steps.innerHTML = `<button type="button" tabindex="-1" data-d="1" aria-label="Aumentar">${chevron(true)}</button><button type="button" tabindex="-1" data-d="-1" aria-label="Diminuir">${chevron(false)}</button>`;
  wrap.appendChild(steps);
  let timer = null;
  const stop = () => {
    clearTimeout(timer);
    clearInterval(timer);
    timer = null;
  };
  steps.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    e.preventDefault();
    const d = Number(b.dataset.d);
    bump(input, d);
    input.focus({ preventScroll: true });
    timer = setTimeout(() => (timer = setInterval(() => bump(input, d), 60)), 380);
  });
  steps.addEventListener("pointerup", stop);
  steps.addEventListener("pointerleave", stop);
  input.addEventListener("wheel", (e) => {
    if (document.activeElement !== input) return;
    e.preventDefault();
    bump(input, e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
}

export function enhanceNumbers(root = document) {
  root.querySelectorAll('input[type="number"]:not([data-enhanced])').forEach(enhanceNumber);
}

let hint = null;
let hintFor = null;
let hintSize = { w: 0, h: 0 };
let hintRaf = 0;

function placeHint(x, y) {
  const { w, h } = hintSize;
  let left = x + 14;
  if (left + w > innerWidth - 8) left = x - w - 14;
  let top = y + 18;
  if (top + h > innerHeight - 8) top = y - h - 12;
  hint.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
}

function showHint(el, x, y) {
  if (!hint) {
    hint = document.createElement("div");
    hint.className = "hint-tip hidden";
    document.body.appendChild(hint);
  }
  hint.innerHTML = esc(el.dataset.tip).replace(/\n/g, "<br>");
  hint.classList.remove("hidden");
  hintSize = { w: hint.offsetWidth, h: hint.offsetHeight };
  placeHint(x, y);
}

const hideHint = () => {
  hint?.classList.add("hidden");
  hintFor = null;
};

export function startHints() {
  document.addEventListener("mouseover", (e) => {
    const el = e.target.closest("[title],[data-tip]");
    if (!el) return;
    if (el.hasAttribute("title")) {
      const t = el.getAttribute("title");
      el.removeAttribute("title");
      if (t) el.dataset.tip = t;
    }
    if (!el.dataset.tip) return;
    if (hintFor === el) return;
    hintFor = el;
    showHint(el, e.clientX, e.clientY);
  });
  document.addEventListener("mousemove", (e) => {
    if (!hintFor || hintRaf) return;
    const x = e.clientX;
    const y = e.clientY;
    hintRaf = requestAnimationFrame(() => {
      hintRaf = 0;
      if (hintFor) placeHint(x, y);
    });
  }, { passive: true });
  document.addEventListener("mouseout", (e) => {
    if (hintFor && !hintFor.contains(e.relatedTarget)) hideHint();
  });
  addEventListener("scroll", hideHint, { passive: true, capture: true });
  document.addEventListener("click", hideHint);
}

function dialog({ title, message, input, okText = "Confirmar", cancelText = "Cancelar", danger = false }) {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "dialog-ov";
    ov.innerHTML = `<div class="dialog panel" role="dialog" aria-modal="true">
      ${title ? `<h3>${esc(title)}</h3>` : ""}${message ? `<p>${esc(message)}</p>` : ""}
      ${input !== undefined ? `<input class="dialog-input" type="text" value="${esc(input)}">` : ""}
      <div class="dialog-actions"><button class="btn ghost" data-r="0">${esc(cancelText)}</button><button class="btn ${danger ? "danger solid" : "gold"}" data-r="1">${esc(okText)}</button></div></div>`;
    document.body.appendChild(ov);
    const field = ov.querySelector(".dialog-input");
    const done = (ok) => {
      ov.remove();
      document.removeEventListener("keydown", onKey, true);
      resolve(input !== undefined ? (ok ? field.value : null) : ok);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        done(false);
      } else if (e.key === "Enter" && !(document.activeElement?.dataset?.r === "0" && ov.contains(document.activeElement))) {
        e.preventDefault();
        done(true);
      }
    };
    document.addEventListener("keydown", onKey, true);
    ov.addEventListener("click", (e) => {
      if (e.target === ov) return done(false);
      const b = e.target.closest("[data-r]");
      if (b) done(b.dataset.r === "1");
    });
    requestAnimationFrame(() => {
      if (field) {
        field.focus();
        field.select();
      } else ov.querySelector('[data-r="1"]').focus();
    });
  });
}

export const askConfirm = (message, opts = {}) => dialog({ title: opts.title ?? "Confirmar", message, okText: opts.okText, danger: opts.danger });
export const askText = (title, value = "", opts = {}) => dialog({ title, message: opts.message, input: value, okText: opts.okText ?? "Salvar" });

export function startNumbers() {
  enhanceNumbers();
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      enhanceNumbers();
    });
  }).observe(document.body, { childList: true, subtree: true });
}
