import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, ICONS_FILE as FILE } from "./paths.mjs";

const ART_FILE = join(ROOT, "data", "game", "item-art.json");
let learned = null;
let art = null;
let timer = null;

const load = () => {
  if (!learned) learned = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
  if (!art) art = existsSync(ART_FILE) ? JSON.parse(readFileSync(ART_FILE, "utf8")) : { bases: {}, uniques: {} };
};

export function learnIcon(key, url) {
  if (!key || !url || !/^https:\/\/web\.poecdn\.com\//.test(url)) return;
  load();
  if (learned[key] === url) return;
  learned[key] = url;
  clearTimeout(timer);
  timer = setTimeout(() => writeFileSync(FILE, JSON.stringify(learned)), 2000);
}

export function itemArt(item, extraIcon = null) {
  if (!item) return null;
  load();
  const unique = item.rarity === "UNIQUE";
  const uname = String(item.name ?? "").replace(/\s*\([^)]*\)\s*$/, "");
  const ua = unique ? art.uniques[item.name] ?? art.uniques[uname] ?? null : null;
  const ba = art.bases[item.base] ?? null;
  // única: a arte da própria única vem antes do ícone genérico da base
  const uIcon = unique ? learned[`u:${item.name}`] ?? learned[`u:${uname}`] ?? null : null;
  const icon = uIcon ?? (ua ? null : learned[`b:${item.base}`] ?? null) ?? (!ua && !ba ? extraIcon : null);
  const a = ua ?? ba;
  return { icon, path: a?.a ?? null, w: a?.w ?? 1, h: a?.h ?? 1, alt: extraIcon && extraIcon !== icon ? extraIcon : null };
}

export function withArt(items, extraIcons = {}) {
  const out = {};
  const ex = (it) => extraIcons[it.name] ?? extraIcons[String(it.name ?? "").replace(/\s*\([^)]*\)\s*$/, "")] ?? extraIcons[it.base] ?? null;
  for (const [id, it] of Object.entries(items ?? {})) out[id] = { ...it, art: itemArt(it, ex(it)) };
  return out;
}
