import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { request } from "./net.mjs";
import { DATA, USER_DATA } from "./paths.mjs";

const NINJA = "https://poe.ninja/poe2/api/economy/exchange/current/overview";
const TYPES = ["Currency", "Fragments", "Abyss", "Essences", "Ritual", "Expedition", "Delirium", "Breach", "Verisium", "Forgemarks"];
const LAST = join(USER_DATA, "economy-last.json");
const SNAPSHOT = join(DATA, "craft", "prices-snapshot.json");
const TTL = 30 * 60 * 1000;

const read = (f) => {
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    return null;
  }
};

export function parseOverview(d, type, items, ids) {
  const ex = d.core?.rates?.exalted ?? (d.core?.primary === "exalted" ? 1 : null);
  if (!ex) return 0;
  const names = new Map([...(d.core?.items ?? []), ...(d.items ?? [])].map((i) => [i.id, i]));
  let n = 0;
  for (const l of d.lines ?? []) {
    const it = names.get(l.id);
    if (!it?.name || !(l.primaryValue > 0)) continue;
    items[it.name] = { ex: Number((l.primaryValue * ex).toPrecision(4)), change: Math.round(l.sparkline?.totalChange ?? 0), type, img: /^https:\/\/assets\.poe\.ninja\//.test(it.image ?? "") ? it.image : "" };
    ids[l.id] = it.name;
    n++;
  }
  return n;
}

// Preços de tudo que a economia do poe.ninja lista, em Exalted.
// Sem internet: última leitura boa desta liga; sem ela, o retrato que vem com o app (com a data na tela).
export async function economy(league) {
  const items = {};
  const ids = {};
  const got = await Promise.allSettled(TYPES.map((t) => request(`${NINJA}?league=${encodeURIComponent(league)}&type=${t}`, { ttl: TTL })));
  const failed = [];
  got.forEach((r, i) => {
    if (r.status !== "fulfilled" || !parseOverview(r.value, TYPES[i], items, ids)) failed.push(TYPES[i]);
  });
  if (items["Divine Orb"]) {
    items["Exalted Orb"] = { ...(items["Exalted Orb"] ?? { change: 0, type: "Currency", img: "" }), ex: 1 };
    const out = { league, updated: new Date().toISOString(), source: "poe.ninja", live: true, failed, items, ids };
    if (!failed.length) {
      try {
        writeFileSync(LAST, JSON.stringify(out));
      } catch {}
    }
    return out;
  }
  const last = existsSync(LAST) ? read(LAST) : null;
  if (last?.league === league) return { ...last, live: false };
  const snap = read(SNAPSHOT);
  return { ...snap, ids: {}, live: false, snapshot: true, otherLeague: snap.league !== league, askedLeague: league };
}
