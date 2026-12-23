import { inflateRawSync } from "node:zlib";

// Leitor mínimo de .zip (sem dependências): só o que os sites de guia exportam (stored/deflate).
export function readZip(buf, filter = () => true) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (b.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw Object.assign(new Error("Arquivo .zip inválido."), { status: 400 });
  const count = b.readUInt16LE(eocd + 10);
  let p = b.readUInt32LE(eocd + 16);
  const out = [];
  for (let n = 0; n < count && p + 46 <= b.length; n++) {
    if (b.readUInt32LE(p) !== 0x02014b50) break;
    const flags = b.readUInt16LE(p + 8);
    const method = b.readUInt16LE(p + 10);
    const csize = b.readUInt32LE(p + 20);
    const nameLen = b.readUInt16LE(p + 28);
    const extraLen = b.readUInt16LE(p + 30);
    const commentLen = b.readUInt16LE(p + 32);
    const local = b.readUInt32LE(p + 42);
    const name = b.subarray(p + 46, p + 46 + nameLen).toString(flags & 0x800 ? "utf8" : "utf8");
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/") || !filter(name)) continue;
    if (b.readUInt32LE(local) !== 0x04034b50) continue;
    const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const raw = b.subarray(start, start + csize);
    let data;
    if (method === 0) data = raw;
    else if (method === 8) data = inflateRawSync(raw);
    else continue;
    out.push({ name: name.split("/").pop(), data });
  }
  return out;
}

export const buildEntriesOfZip = (buf) => readZip(buf, (n) => /\.build$/i.test(n)).map((e) => ({ name: e.name, text: e.data.toString("utf8").replace(/^\uFEFF/, "") }));
