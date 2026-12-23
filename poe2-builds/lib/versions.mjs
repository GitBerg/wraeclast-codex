// O que está instalado e o que já saiu de novo.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DATA } from "./paths.mjs";
import { request } from "./net.mjs";
import { engineStatus } from "./engine.mjs";

const LATEST = process.env.CODEX_POB_LATEST || "https://api.github.com/repos/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest";
const num = (v) => String(v ?? "").replace(/^v/, "").split(".").map((x) => Number(x) || 0);
export const newer = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 4; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };
export async function versions() {
  const e = engineStatus();
  let latest = null;
  try { latest = (await request(LATEST, { ttl: 6 * 3600 * 1000 })).tag_name ?? null; } catch {}
  let client = null;
  try { client = JSON.parse(readFileSync(join(DATA, "juice", "game.json"), "utf8")).version; } catch {}
  return { engine: { installed: e.installed, have: e.version ?? null, latest, old: !!(e.installed && e.version && latest && newer(latest, e.version)) }, client };
}
