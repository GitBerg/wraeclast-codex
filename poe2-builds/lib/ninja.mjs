import { request } from "./net.mjs";
import { game } from "./gamedata.mjs";

const NINJA = "https://poe.ninja/poe2/api";

export async function usage() {
  const d = await request(`${NINJA}/data/build-index-state`, { ttl: 30 * 60 * 1000 });
  const { ascToClass, tree } = game();
  const classNames = new Set(tree.classes.map((c) => c.name));
  return (d.leagueBuilds ?? []).map((l) => {
    const byAsc = {};
    const byClass = {};
    for (const s of l.statistics ?? []) {
      const name = s.class;
      const cls = ascToClass[name] ?? (classNames.has(name) ? name : null);
      if (!cls) continue;
      byClass[cls] = (byClass[cls] ?? 0) + s.percentage;
      if (ascToClass[name]) byAsc[name] = { pct: s.percentage, trend: s.trend ?? 0 };
    }
    return { league: l.leagueName, slug: l.leagueUrl, total: l.total ?? 0, byClass, byAsc };
  });
}

export async function currency(league) {
  const d = await request(`${NINJA}/economy/exchange/current/overview?league=${encodeURIComponent(league)}&type=Currency`, { ttl: 30 * 60 * 1000 });
  const core = d.core ?? {};
  const rates = core.rates ?? {};
  const primary = core.primary ?? "divine";
  const valueIn = (id) => {
    const line = (d.lines ?? []).find((l) => l.id === id);
    return line?.primaryValue ?? null;
  };
  const exInPrimary = primary === "exalted" ? 1 : valueIn("exalted") ?? (rates.exalted ? 1 / rates.exalted : null);
  const divInPrimary = primary === "divine" ? 1 : valueIn("divine") ?? (rates.divine ? 1 / rates.divine : null);
  const chaosInPrimary = primary === "chaos" ? 1 : valueIn("chaos") ?? (rates.chaos ? 1 / rates.chaos : null);
  const toEx = (v) => (v && exInPrimary ? v / exInPrimary : null);
  return {
    divine: toEx(divInPrimary),
    chaos: toEx(chaosInPrimary),
    exalted: 1,
  };
}

// Personagem do poe.ninja pelo link da página dele: /poe2/builds/<liga>/character/<conta>/<nome>
// dois formatos: /poe2/builds/<liga>/character/<conta>/<nome>  e  /poe2/profile/<conta>/<liga>/character/<nome>
const CHAR_RE = /poe\.ninja\/poe2\/builds\/([\w-]+)\/character\/([^/?#\s]+)\/([^/?#\s]+)/i;
const PROFILE_RE = /poe\.ninja\/poe2\/profile\/([^/?#\s]+)\/([\w-]+)\/character\/([^/?#\s]+)/i;
export const ninjaCharLink = (s) => {
  const t = String(s ?? "");
  let m = CHAR_RE.exec(t);
  if (m) return { leagueUrl: m[1], account: decodeURIComponent(m[2]), name: decodeURIComponent(m[3]), url: `https://poe.ninja/poe2/builds/${m[1]}/character/${m[2]}/${m[3]}` };
  m = PROFILE_RE.exec(t);
  if (m) return { leagueUrl: m[2], account: decodeURIComponent(m[1]), name: decodeURIComponent(m[3]), url: `https://poe.ninja/poe2/profile/${m[1]}/${m[2]}/character/${m[3]}` };
  return null;
};

export async function ninjaCharacter(link) {
  const l = typeof link === "string" ? ninjaCharLink(link) : link;
  if (!l) throw Object.assign(new Error("Link do poe.ninja sem conta/personagem."), { status: 400 });
  const idx = await request(`${NINJA}/data/build-index-state`, { ttl: 30 * 60 * 1000 }).catch(() => null);
  const lg = (idx?.leagueBuilds ?? []).find((x) => x.leagueUrl === l.leagueUrl);
  const overview = (lg?.leagueName ?? l.leagueUrl).toLowerCase().replace(/\s+/g, "-");
  const q = new URLSearchParams({ account: l.account, name: l.name, overview, timeMachine: "" });
  const d = await request(`https://poe.ninja/api/protected/characters/poe2/builds/0/character?${q}`);
  if (!d?.pathOfBuildingExport) throw Object.assign(new Error(`O poe.ninja não devolveu o personagem ${l.name} (perfil privado ou fora da liga?).`), { status: 404 });
  return { code: d.pathOfBuildingExport, league: lg?.leagueName ?? d.league ?? "", level: d.level, seenAt: d.lastSeenUtc ?? null, updatedAt: d.updatedUtc ?? null, link: l };
}
