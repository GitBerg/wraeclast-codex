// Evolução do personagem: um retrato a cada vez que ele muda (nível, equipamento, árvore ou gemas).
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { USER_DATA } from "./paths.mjs";
import { buildToXml } from "./pobxml.mjs";
import { calcXml, engineStatus } from "./engine.mjs";
import { dpsOf } from "./doctor.mjs";
import { gearOf } from "./progression.mjs";

const FILE = join(USER_DATA, "history.json");
const read = () => { try { return existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {}; } catch { return {}; } };
export const charKey = (me) => String(me.source?.character ?? me.source?.ninja?.name ?? `${me.ascendancy || me.className}`);
const gearSig = (g) => Object.fromEntries(Object.entries(g).filter(([s]) => !/Swap$/.test(s) || Object.keys(g).some((x) => / Set 3$/.test(x))).map(([s, it]) => [s, { n: it.name, r: it.rarity, h: createHash("sha1").update(JSON.stringify([it.base, it.explicits?.map((m) => m.text), it.runes])).digest("hex").slice(0, 8) }]));

let working = null;
export async function history(me) {
  if (!me) return { list: [] };
  working = (working ?? Promise.resolve()).catch(() => {}).then(() => add(me));
  return working;
}
async function add(me) {
  const all = read();
  const key = charKey(me);
  const list = (all[key] ??= []);
  const gear = gearSig(gearOf(me));
  const eng = engineStatus();
  const spec = me.specs?.[me.activeSpec];
  const groups = me.skillSets?.[me.activeSkillSet]?.groups ?? [];
  const sig = createHash("sha1").update(JSON.stringify([me.level, gear, spec?.nodes, groups.map((g) => g.gems.map((x) => [x.name, x.level, x.quality, x.enabled])), me.mainSkill])).digest("hex");
  const last = list.at(-1);
  if (last?.sig !== sig) {
    let s = me.stats ?? {}, engine = null;
    if (eng.installed) try { s = (await calcXml(buildToXml(me))).stats; engine = eng.version ?? null; } catch {}
    const n = (v) => (Number.isFinite(v) ? Math.round(v) : null);
    list.push({ at: me.refreshedAt ?? me.source?.fetchedAt ?? me.updatedAt ?? new Date().toISOString(), sig, level: me.level, skill: me.mainSkill, engine, dps: n(dpsOf(s)), ehp: n(s.TotalEHP), life: n(s.Life), es: n(s.EnergyShield), res: ["Fire", "Cold", "Lightning", "Chaos"].map((k) => n(s[`${k}Resist`])), nodes: spec?.nodes?.length ?? 0, gear });
    if (list.length > 200) list.splice(1, list.length - 200);
    writeFileSync(FILE, JSON.stringify(all));
  }
  return { name: key, list: list.map((x, i) => ({ ...x, sig: undefined, gear: undefined, changed: i ? changes(list[i - 1], x) : [] })) };
}
const changes = (a, b) => [...new Set([...Object.keys(a.gear), ...Object.keys(b.gear)])].filter((s) => a.gear[s]?.h !== b.gear[s]?.h).map((s) => ({ slot: s, from: a.gear[s]?.n ?? null, to: b.gear[s]?.n ?? null }));
