export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "style" && typeof value === "object") {
      for (const [prop, v] of Object.entries(value)) {
        if (prop.startsWith("--")) el.style.setProperty(prop, v);
        else el.style[prop] = v;
      }
    }
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "dataset") Object.assign(el.dataset, value);
    else el.setAttribute(key, value === true ? "" : value);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function chips(items, cls = "") {
  return h("ul", { class: `chips ${cls}` }, items.map((t) => h("li", {}, t)));
}

export function spriteIcon(sheet, rect, size, cls = "") {
  if (!sheet || !rect) return null;
  const [x, y, w] = rect;
  const k = size / w;
  return h("span", {
    class: `pas-ic ${cls}`,
    style: { "--s": `${size}px`, backgroundImage: `url('${sheet.url}')`, backgroundSize: `${(sheet.w * k).toFixed(1)}px ${(sheet.h * k).toFixed(1)}px`, backgroundPosition: `-${(x * k).toFixed(1)}px -${(y * k).toFixed(1)}px` },
  });
}

export function pad2(n) {
  return String(n).padStart(2, "0");
}

// Troca de página com fade pro preto (o loader da próxima página faz o fade de volta).
export function leaveTo(url) {
  const veil = document.getElementById("veil");
  if (!veil) return void (location.href = url);
  veil.classList.add("on", "slow");
  setTimeout(() => (location.href = url), 380);
}
