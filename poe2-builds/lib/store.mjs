// Listas pequenas do usuário (crafts salvos e diário de farm), cada uma num JSON em USER_DATA.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { USER_DATA } from "./paths.mjs";

export function createStore(name, clean, max = 2000) {
  const file = join(USER_DATA, `${name}.json`);
  const read = () => {
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      return [];
    }
    // arquivo existe mas está quebrado: melhor avisar do que gravar por cima e perder tudo
    let list;
    try {
      list = JSON.parse(text);
    } catch {
      throw Object.assign(new Error(`O arquivo ${name}.json está corrompido; não vou sobrescrever. Ele fica em ${file}.`), { status: 500 });
    }
    return Array.isArray(list) ? list : [];
  };
  const write = (list) => {
    writeFileSync(`${file}.tmp`, JSON.stringify(list));
    renameSync(`${file}.tmp`, file);
  };
  return {
    list: read,
    save(input) {
      const list = read();
      const i = input.id ? list.findIndex((x) => x.id === input.id) : -1;
      const now = new Date().toISOString();
      const item = { ...clean(input), id: i >= 0 ? list[i].id : randomUUID().slice(0, 12), createdAt: i >= 0 ? list[i].createdAt : now, updatedAt: now };
      if (i >= 0) list[i] = item;
      else list.unshift(item);
      if (list.length > max) throw Object.assign(new Error("Limite de registros atingido."), { status: 400 });
      write(list);
      return item;
    },
    remove(id) {
      const list = read();
      const next = list.filter((x) => x.id !== id);
      if (next.length !== list.length) write(next);
      return { ok: true };
    },
  };
}

const num = (v, max = 1e9) => Math.min(max, Math.max(0, Number(v) || 0));
const str = (v, n = 120) => String(v ?? "").slice(0, n);

export const farm = createStore("farm", (x) => ({
  strategy: str(x.strategy, 40),
  league: str(x.league, 80),
  date: /^\d{4}-\d{2}-\d{2}/.test(x.date ?? "") ? str(x.date, 30) : new Date().toISOString(),
  maps: num(x.maps, 10000),
  ...(x.deaths == null || x.deaths === "" ? {} : { deaths: num(x.deaths, 10000) }),
  ...(num(x.tier, 16) ? { tier: num(x.tier, 16) } : {}),
  minutes: num(x.minutes, 100000),
  costEx: num(x.costEx),
  drops: (Array.isArray(x.drops) ? x.drops : []).slice(0, 80).map((d) => ({ name: str(d.name), qty: num(d.qty, 1e7), ex: num(d.ex) })).filter((d) => d.name && d.qty > 0),
  note: str(x.note, 600),
}));

export const crafts = createStore("crafts", (x) => {
  const plan = x.plan && typeof x.plan === "object" ? x.plan : {};
  if (JSON.stringify(plan).length > 200000) throw Object.assign(new Error("Craft grande demais."), { status: 400 });
  return { title: str(x.title, 100) || "Craft", plan };
}, 300);
