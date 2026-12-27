import { inflateSync } from "node:zlib";
import { parseXml, child, children } from "./xml.mjs";
import { game } from "./gamedata.mjs";

const SITES = [
  { site: "Maxroll", re: /maxroll\.gg\/poe2\/pob\/([^\s?#]+)/, raw: (id) => `https://maxroll.gg/poe2/api/pob/${id}` },
  { site: "pob.codes", re: /pob\.codes\/b\/([\w-]+)/, raw: (id) => `https://api.pob.codes/${id}/raw` },
  { site: "pobb.in", re: /pobb\.in\/([^\s?#/]+)/, raw: (id) => `https://pobb.in/pob/${id}` },
  { site: "poe.ninja", re: /poe2?\.ninja\/(?:poe2\/)?pob\/(?:raw\/)?([^\s?#/]+)/, raw: (id) => `https://poe.ninja/poe2/pob/raw/${id}` },
  { site: "poe2db", re: /poe2db\.tw\/pob\/([^\s?#/]+)/, raw: (id) => `https://poe2db.tw/pob/${id}/raw` },
  { site: "Pastebin", re: /pastebin\.com\/(?:raw\/)?(\w+)/, raw: (id) => `https://pastebin.com/raw/${id}` },
  { site: "Rentry", re: /rentry\.co\/(\w+)/, raw: (id) => `https://rentry.co/paste/${id}/raw` },
];

export function identifyLink(input) {
  const s = input.trim();
  if (!/^https?:\/\//i.test(s) && !/^[\w.-]+\.\w{2,}\//.test(s)) return null;
  for (const st of SITES) {
    const m = st.re.exec(s);
    if (m) return { site: st.site, link: s, raw: st.raw(m[1]) };
  }
  return { site: "desconhecido", link: s, raw: null };
}

export function decodeCode(code) {
  const s = code.trim();
  if (s.startsWith("<")) return s;
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  return inflateSync(Buffer.from(b64, "base64")).toString("utf8");
}

const stripColors = (s) => s.replace(/\^x[0-9a-fA-F]{6}/g, "").replace(/\^\d/g, "");

const resolveRanges = (text, range) => text.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, b) => {
  const lo = Number(a);
  const hi = Number(b);
  const r = range ?? 0.5;
  const v = lo + (hi - lo) * r;
  return String(Number.isInteger(lo) && Number.isInteger(hi) ? Math.round(v) : Math.round(v * 100) / 100);
});

const META = /^(Unique ID|Item Level|Quality|Sockets|LevelReq|Implicits|Variant|Version|Selected Version|Selected Variant Group|Allow Duplicate Variants|Base Type Id|Random|Selected Variant|Selected Alt Variant(?: \w+)?|Has Alt Variant(?: \w+)?|League|Source|Requires|Prefix|Suffix|Crafted|Radius|Limited to|Catalyst|CatalystQuality|Armour|Evasion|Energy Shield|Ward|ArmourBasePercentile|EvasionBasePercentile|EnergyShieldBasePercentile|Spirit|Rune|Charm Slots|Talisman Tier|Cluster Jewel Skill|Cluster Jewel Node Count|Shaper Item|Elder Item|Item Class|Rarity)\s*:/i;

export const findBase = (line) => {
  const bases = game().bases;
  if (bases[line]) return line;
  let best = null;
  for (const b of Object.keys(bases)) if (line.includes(b) && (!best || b.length > best.length)) best = b;
  return best;
};

export function parseItemText(raw) {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const item = { rarity: "NORMAL", name: "", base: "", ilvl: 0, levelReq: 0, quality: 0, implicits: [], explicits: [], runes: [], enchants: [], corrupted: false, sockets: 0 };
  let i = 0;
  if (/^Rarity:/i.test(lines[0] ?? "")) item.rarity = lines[i++].split(":")[1].trim().toUpperCase();
  const first = lines[i++] ?? "";
  if (item.rarity === "RARE" || item.rarity === "UNIQUE" || item.rarity === "RELIC") {
    item.name = first;
    const next = lines[i] ?? "";
    if (!META.test(next) && !next.startsWith("{")) item.base = lines[i++];
  } else {
    item.name = first;
    item.base = findBase(first) ?? first;
  }
  let variant = null;
  const alts = []; // Morior Invictus e parecidos: cada mod sorteado é uma variante a mais
  let version = null, versions = 0;
  let variantCount = 0;
  let implicitCount = null;
  const mods = [];
  for (; i < lines.length; i++) {
    const l = lines[i];
    const meta = /^([^:{]+):\s*(.*)$/.exec(l);
    if (meta && META.test(l)) {
      const [, k, v] = meta;
      const key = k.toLowerCase();
      if (key === "item level") item.ilvl = Number(v) || 0;
      else if (key === "levelreq") item.levelReq = Number(v) || 0;
      else if (key === "quality") item.quality = Number(v) || 0;
      else if (key === "implicits") implicitCount = Number(v) || 0;
      else if (key === "selected variant") variant = v.trim();
      else if (/^selected alt variant/.test(key)) alts.push(v.trim());
      else if (key === "selected variant group") alts.push(...v.split(",").map((x) => x.split("=")[1]?.trim()).filter(Boolean));
      else if (key === "version") { versions++; if (/^current$/i.test(v)) version = String(versions); }
      else if (key === "selected version") version = v.trim();
      else if (key === "rune") { if (v.trim() && !/^none$/i.test(v)) (item.runeNames ??= []).push(v.trim()); }
      else if (key === "variant") variantCount++;
      else if (key === "sockets") item.sockets = (v.match(/S/gi) ?? []).length;
      else if (key === "requires") {
        const m = /Level (\d+)/i.exec(v);
        if (m) item.levelReq = Number(m[1]);
      }
      continue;
    }
    const rq = /^Requires Level (\d+)/i.exec(l);
    if (rq) {
      item.levelReq = Number(rq[1]);
      continue;
    }
    if (l === "Corrupted") {
      item.corrupted = true;
      continue;
    }
    if (/^(Mirrored|Split|Unidentified(?: \(Tier \d+\))?|Sanctified|Fractured Item|Synthesised Item)$/i.test(l)) continue;
    mods.push(l);
  }
  if (!variant && !alts.length && variantCount) variant = String(variantCount);
  if (!version && versions) version = String(versions);
  const chosen = [variant, ...alts].filter(Boolean);
  mods.forEach((l, idx) => {
    const flags = [...l.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);
    let text = l.replace(/\{[^}]*\}/g, "").trim();
    const vflag = flags.find((f) => f.startsWith("variant:"));
    if (vflag && chosen.length && !vflag.slice(8).split(",").some((x) => chosen.includes(x))) return;
    const wflag = flags.find((f) => f.startsWith("version:"));
    if (wflag && version && !wflag.slice(8).split(",").includes(version)) return;
    const rflag = flags.find((f) => f.startsWith("range:"));
    text = resolveRanges(text, rflag ? Number(rflag.slice(6)) : undefined);
    if (!text) return;
    const isImplicit = implicitCount !== null ? idx < implicitCount : flags.includes("implicit");
    if (flags.includes("rune")) item.runes.push(text);
    else if (flags.includes("enchant")) item.enchants.push(text);
    else if (isImplicit) item.implicits.push(text);
    else item.explicits.push({ text, crafted: flags.includes("crafted"), fractured: flags.includes("fractured"), desecrated: flags.includes("desecrated") });
  });
  const b = game().bases[item.base];
  if (b) {
    item.itemType = b.type;
    item.defence = b.sub ?? null;
    if (!item.levelReq) item.levelReq = b.lvl;
  }
  return item;
}

const num = (v) => (v === undefined ? undefined : Number(v));

export function parseBuildXml(xmlText) {
  const root = parseXml(xmlText);
  const build = child(root, "Build");
  if (!build) throw new Error("XML do PoB sem <Build>");
  const stats = {};
  for (const ps of children(build, "PlayerStat")) stats[ps.attrs.stat] = Number(ps.attrs.value);

  const treeEl = child(root, "Tree");
  const specs = children(treeEl, "Spec").map((s) => ({
    title: s.attrs.title || "",
    nodes: (s.attrs.nodes ?? "").split(",").filter(Boolean).map(Number).filter((n) => !game().tree.quest?.includes(n)), // bônus da campanha não é ponto de passiva
    treeVersion: s.attrs.treeVersion ?? "",
    ascendClassId: num(s.attrs.ascendClassId),
    url: child(s, "URL")?.text.trim() ?? "",
    sockets: children(child(s, "Sockets"), "Socket").map((k) => ({ node: Number(k.attrs.nodeId), item: Number(k.attrs.itemId) })).filter((k) => k.item),
    // pontos de set de arma: só valem com aquele set equipado (no jogo: I vermelho, II verde)
    ws: Object.fromEntries([1, 2, 3].map((n) => [n, (child(s, `WeaponSet${n}`)?.attrs.nodes ?? "").split(",").filter(Boolean).map(Number)])),
  }));
  const activeSpec = Math.max(0, (num(treeEl?.attrs.activeSpec) ?? 1) - 1);

  const itemsEl = child(root, "Items");
  const items = {};
  for (const it of children(itemsEl, "Item")) {
    const text = it.text;
    items[it.attrs.id] = parseItemText(text);
  }
  const itemSets = children(itemsEl, "ItemSet").map((s) => ({
    title: s.attrs.title || "",
    slots: Object.fromEntries(children(s, "Slot").filter((sl) => Number(sl.attrs.itemId) > 0).map((sl) => [sl.attrs.name, Number(sl.attrs.itemId)])),
    // Martial Artist: runas tatuadas no corpo
    ...((r) => (r.length ? { bodyRunes: r } : {}))(children(s, "RuneSlot").filter((x) => x.attrs.runeName && x.attrs.runeName !== "None").map((x) => ({ slot: x.attrs.slotName, name: x.attrs.runeName }))),
  }));
  if (!itemSets.length) {
    itemSets.push({ title: "", slots: Object.fromEntries(children(itemsEl, "Slot").filter((sl) => Number(sl.attrs.itemId) > 0).map((sl) => [sl.attrs.name, Number(sl.attrs.itemId)])) });
  }
  const activeItemSet = Math.max(0, itemSets.findIndex((_, idx) => String(idx + 1) === String(itemsEl?.attrs.activeItemSet ?? "1")));

  const skillsEl = child(root, "Skills");
  const gemsDb = game().gems;
  const parseGroups = (parent) => children(parent, "Skill").map((sk) => ({
    label: sk.attrs.label ?? "",
    slot: sk.attrs.slot ?? "",
    enabled: sk.attrs.enabled !== "false",
    gems: children(sk, "Gem").map((g) => {
      const name = g.attrs.nameSpec || g.attrs.name || "";
      const info = gemsDb[name] ?? gemsDb[name.replace(/ Support$/, "")] ?? null;
      return { name, level: num(g.attrs.level) ?? 1, quality: num(g.attrs.quality) ?? 0, enabled: g.attrs.enabled !== "false", support: info ? info.type === "Support" : /support/i.test(g.attrs.skillId ?? "") || / Support$/.test(name), type: info?.type ?? "", tags: info?.tags ?? [] };
    }),
  }));
  let skillSets = children(skillsEl, "SkillSet").map((s) => ({ title: s.attrs.title || "", groups: parseGroups(s) }));
  if (!skillSets.length) skillSets = [{ title: "", groups: parseGroups(skillsEl) }];
  const activeSkillSet = Math.max(0, (num(skillsEl?.attrs.activeSkillSet) ?? 1) - 1);

  const mainIdx = Math.max(0, (num(build.attrs.mainSocketGroup) ?? 1) - 1);
  const groups = skillSets[Math.min(activeSkillSet, skillSets.length - 1)]?.groups ?? [];
  const mainGroup = groups[mainIdx] ?? groups.find((g) => g.gems.some((x) => !x.support));
  const ACTIVE = ["Attack", "Spell", "Minion", "Totem", "Trap", "Warcry", "Channelling", "Shapeshift", "Command", "Mark", "Banner"];
  const pickMain = (g) => g?.gems.find((x) => !x.support && x.enabled && ACTIVE.includes(x.type));
  let mainGem = pickMain(mainGroup);
  if (!mainGem) {
    for (const g of groups) {
      mainGem = pickMain(g);
      if (mainGem) break;
    }
  }
  const mainSkill = mainGem?.name ?? mainGroup?.gems.find((g) => !g.support && g.enabled)?.name ?? mainGroup?.label ?? "";

  const notesRaw = child(root, "Notes")?.text ?? "";
  return {
    level: num(build.attrs.level) ?? 1,
    className: build.attrs.className ?? "",
    ascendancy: build.attrs.ascendClassName && build.attrs.ascendClassName !== "None" ? build.attrs.ascendClassName : "",
    mainSkill,
    mainSkillTags: mainGem?.tags ?? [],
    mainSkillType: mainGem?.type ?? "",
    stats,
    notes: stripColors(notesRaw).trim(),
    specs,
    activeSpec: Math.min(activeSpec, Math.max(0, specs.length - 1)),
    items,
    itemSets,
    activeItemSet: Math.min(activeItemSet, itemSets.length - 1),
    skillSets,
    activeSkillSet: Math.min(activeSkillSet, skillSets.length - 1),
  };
}

export async function loadBuild(input, fetchText) {
  const s = input.trim();
  const link = identifyLink(s);
  let code = s;
  let source = { site: "código colado", link: "" };
  if (link) {
    if (!link.raw) throw new Error("Site não reconhecido. Aceitos: Maxroll (/poe2/pob/), poe.ninja (/poe2/pob/), pobb.in, pob.codes, poe2db, pastebin, rentry — ou cole o código do PoB.");
    code = (await fetchText(link.raw)).trim();
    source = { site: link.site, link: link.link };
  }
  const xml = decodeCode(code);
  const parsed = parseBuildXml(xml);
  return { ...parsed, source, code: code.startsWith("<") ? "" : code };
}
