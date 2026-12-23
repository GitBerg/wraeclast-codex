export function parseLuaTable(src) {
  let i = 0;
  const n = src.length;

  const ws = () => {
    while (i < n) {
      const c = src[i];
      if (c === " " || c === "\t" || c === "\n" || c === "\r") i++;
      else if (c === "-" && src[i + 1] === "-") {
        if (src[i + 2] === "[" && src[i + 3] === "[") {
          const end = src.indexOf("]]", i + 4);
          i = end < 0 ? n : end + 2;
        } else {
          while (i < n && src[i] !== "\n") i++;
        }
      } else break;
    }
  };

  const str = () => {
    const q = src[i++];
    let out = "";
    while (i < n) {
      const c = src[i++];
      if (c === q) return out;
      if (c === "\\") {
        const e = src[i++];
        if (e === "n") out += "\n";
        else if (e === "t") out += "\t";
        else if (e === "r") out += "\r";
        else if (/[0-9]/.test(e)) {
          let d = e;
          while (d.length < 3 && /[0-9]/.test(src[i])) d += src[i++];
          out += String.fromCharCode(parseInt(d, 10));
        } else out += e;
      } else out += c;
    }
    throw new Error("string sem fim");
  };

  const longStr = () => {
    const m = /^\[(=*)\[/.exec(src.slice(i, i + 20));
    const close = "]" + m[1] + "]";
    const start = i + m[0].length;
    const end = src.indexOf(close, start);
    i = end + close.length;
    return src.slice(start, end).replace(/^\r?\n/, "");
  };

  const num = () => {
    const m = /^-?(0x[0-9a-fA-F]+|\d*\.?\d+(?:[eE][-+]?\d+)?)/.exec(src.slice(i, i + 40));
    if (!m) throw new Error("número inválido em " + i);
    i += m[0].length;
    return Number(m[0]);
  };

  const ident = () => {
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i, i + 200));
    if (!m) throw new Error("identificador inválido em " + i + ": " + src.slice(i, i + 30));
    i += m[0].length;
    return m[0];
  };

  const value = () => {
    ws();
    const c = src[i];
    if (c === "{") return table();
    if (c === '"' || c === "'") return str();
    if (c === "[" && (src[i + 1] === "[" || src[i + 1] === "=")) return longStr();
    if (c === "-" || c === "." || (c >= "0" && c <= "9")) return num();
    const id = ident();
    if (id === "true") return true;
    if (id === "false") return false;
    if (id === "nil") return null;
    throw new Error("valor inesperado " + id + " em " + i);
  };

  const table = () => {
    i++;
    const entries = [];
    let auto = 1;
    for (;;) {
      ws();
      if (src[i] === "}") {
        i++;
        break;
      }
      let key;
      if (src[i] === "[" && src[i + 1] !== "[" && src[i + 1] !== "=") {
        i++;
        key = value();
        ws();
        i++;
        ws();
        i++;
      } else {
        const save = i;
        const m = /^[A-Za-z_][A-Za-z0-9_]*\s*=(?!=)/.exec(src.slice(i, i + 200));
        if (m) {
          key = ident();
          ws();
          i++;
        } else i = save;
      }
      const v = value();
      if (key === undefined) key = auto++;
      entries.push([key, v]);
      ws();
      if (src[i] === "," || src[i] === ";") i++;
    }
    const isArray = entries.every(([k]) => typeof k === "number" && Number.isInteger(k) && k >= 1 && k <= entries.length);
    if (isArray) {
      const arr = new Array(entries.length);
      for (const [k, v] of entries) arr[k - 1] = v;
      return arr;
    }
    const obj = {};
    for (const [k, v] of entries) obj[k] = v;
    return obj;
  };

  ws();
  if (src.startsWith("return", i)) i += 6;
  return value();
}
