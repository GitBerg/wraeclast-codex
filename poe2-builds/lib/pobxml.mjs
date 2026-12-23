import { game } from "./gamedata.mjs";
import { gemIdByName } from "./gems.mjs";
import { decodeCode } from "./pob.mjs";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const RARITY = { NORMAL: "NORMAL", MAGIC: "MAGIC", RARE: "RARE", UNIQUE: "UNIQUE", RELIC: "RELIC" };

export function itemText(it) {
  if (!it) return null;
  const rarity = RARITY[String(it.rarity ?? "").toUpperCase()] ?? (it.base ? "RARE" : "NORMAL");
  const base = it.base || (rarity === "NORMAL" || rarity === "MAGIC" ? it.name : "");
  if (!base) return null;
  const lines = [`Rarity: ${rarity}`];
  if (rarity === "RARE" || rarity === "UNIQUE" || rarity === "RELIC") lines.push(it.name || base, base);
  else lines.push(it.name || base);
  if (it.ilvl) lines.push(`Item Level: ${it.ilvl}`);
  if (it.quality) lines.push(`Quality: ${it.quality}`);
  if (it.levelReq) lines.push(`LevelReq: ${it.levelReq}`);
  const implicits = (it.implicits ?? []).map((m) => (typeof m === "string" ? m : m.text));
  lines.push(`Implicits: ${implicits.length}`);
  lines.push(...implicits);
  for (const e of it.enchants ?? []) lines.push(`{enchant}${typeof e === "string" ? e : e.text}`);
  for (const r of it.runes ?? []) lines.push(`{rune}${typeof r === "string" ? r : r.text}`);
  for (const m of it.explicits ?? []) {
    const t = typeof m === "string" ? m : m.text;
    const flags = typeof m === "string" ? "" : `${m.crafted ? "{crafted}" : ""}${m.fractured ? "{fractured}" : ""}${m.desecrated ? "{desecrated}" : ""}`;
    lines.push(flags + t);
  }
  if (it.corrupted) lines.push("Corrupted");
  return lines.join("\n");
}

const ggg = (s) => String(s ?? "").replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1");

const modLine = (m, flag = "") => {
  if (typeof m === "string") return flag + ggg(m);
  const flags = Object.entries(m?.flags ?? {}).filter(([, v]) => v).map(([k]) => `{${k}}`).join("");
  return flag + flags + ggg(m?.description ?? "");
};

export function listingText(raw) {
  if (!raw) return null;
  const prop = (re) => (raw.properties ?? []).find((p) => re.test(ggg(p.name)))?.values?.[0]?.[0];
  const rarity = raw.rarity ? String(raw.rarity) : { 0: "Normal", 1: "Magic", 2: "Rare", 3: "Unique" }[raw.frameType] ?? "Rare";
  const lines = [`Rarity: ${rarity}`];
  if (raw.name) lines.push(ggg(raw.name));
  lines.push(ggg(raw.typeLine ?? raw.baseType));
  const charm = prop(/^Charm Slots$/);
  if (charm) lines.push(`Charm Slots: ${charm}`);
  const spirit = prop(/^Spirit$/);
  if (spirit) lines.push(`Spirit: ${spirit}`);
  const ar = prop(/^Armour$/);
  if (ar) lines.push(`Armour: ${ar}`);
  const ev = prop(/^Evasion Rating$/);
  if (ev) lines.push(`Evasion: ${ev}`);
  const es = prop(/^Energy Shield$/);
  if (es) lines.push(`Energy Shield: ${es}`);
  if (raw.ilvl) lines.push(`Item Level: ${raw.ilvl}`);
  const q = prop(/^Quality$/);
  if (q) lines.push(`Quality: ${String(q).replace(/[^\d]/g, "")}`);
  if (raw.sockets?.length) lines.push(`Sockets: ${raw.sockets.map(() => "S").join(" ")}`);
  const lv = (raw.requirements ?? []).find((r) => ggg(r.name) === "Level")?.values?.[0]?.[0];
  if (lv) lines.push(`LevelReq: ${lv}`);
  const radius = prop(/^Radius$/);
  if (radius) lines.push(`Radius: ${radius}`);
  const ench = raw.enchantMods ?? [];
  const runes = raw.runeMods ?? [];
  const impl = raw.implicitMods ?? [];
  lines.push(`Implicits: ${ench.length + runes.length + impl.length}`);
  for (const m of ench) lines.push(modLine(m, "{enchant}"));
  for (const m of runes) lines.push(modLine(m, "{enchant}{rune}"));
  for (const m of impl) lines.push(modLine(m));
  for (const m of raw.fracturedMods ?? []) lines.push(modLine(m, "{fractured}"));
  for (const m of raw.explicitMods ?? []) lines.push(modLine(m));
  for (const m of raw.desecratedMods ?? []) lines.push(modLine(m, "{desecrated}"));
  for (const m of raw.craftedMods ?? []) lines.push(modLine(m, "{crafted}"));
  if (raw.mirrored) lines.push("Mirrored");
  if (raw.corrupted) lines.push("Corrupted");
  return lines.join("\n");
}

const normGemId = (id) => (id ? String(id).replace(/\/Gem\//i, "/Gems/") : null);

const ascInfo = (b) => {
  for (const cl of game().tree.classes) {
    if (cl.name !== b.className && !cl.ascendancies.some((a) => a.name === b.ascendancy)) continue;
    const a = cl.ascendancies.find((x) => x.name === b.ascendancy);
    return { className: cl.name, classId: cl.id, ascName: a?.name ?? "", ascIid: a?.iid ?? "" };
  }
  return null;
};

export function buildToXml(b, stage = null) {
  if (b.xml || b.code) {
    const xml = b.xml || decodeCode(b.code);
    if (stage === null) return xml;
    const pick = (arr) => Math.min(stage, Math.max(0, arr.length - 1)) + 1;
    return xml
      .replace(/(<Tree\b[^>]*\bactiveSpec=")\d+"/, `$1${pick(b.specs)}"`)
      .replace(/(<Items\b[^>]*\bactiveItemSet=")\d+"/, `$1${pick(b.itemSets)}"`)
      .replace(/(<Skills\b[^>]*\bactiveSkillSet=")\d+"/, `$1${pick(b.skillSets)}"`)
      .replace(/(<Build\b[^>]*\blevel=")\d+"/, (m, p) => (b.stageLevel ? `${p}${b.stageLevel}"` : m));
  }
  const si = (arr, active) => (stage === null ? active : Math.min(stage, arr.length - 1));
  const specIdx = si(b.specs, b.activeSpec);
  const setIdx = si(b.itemSets, b.activeItemSet);
  const skillIdx = si(b.skillSets, b.activeSkillSet);
  const spec = b.specs[specIdx] ?? { nodes: [], sockets: [] };
  const set = b.itemSets[setIdx] ?? { slots: {} };
  const ss = b.skillSets[skillIdx] ?? { groups: [] };
  const who = ascInfo(b);
  if (!who) throw Object.assign(new Error("Classe da build não reconhecida para o cálculo."), { status: 400 });
  const tree = game().tree;
  const items = [];
  const itemXml = [];
  const addItem = (it) => {
    const text = itemText(it);
    if (!text) return 0;
    const id = items.length + 1;
    items.push(text);
    itemXml.push(`<Item id="${id}">${esc(text)}</Item>`);
    return id;
  };
  const slotXml = [];
  for (const [slot, itemId] of Object.entries(set.slots ?? {})) {
    const id = addItem(b.items[itemId]);
    if (id) slotXml.push(`<Slot name="${esc(slot)}" itemId="${id}"/>`);
  }
  const socketXml = [];
  for (const s of spec.sockets ?? []) {
    const id = addItem(b.items[s.item]);
    if (id) socketXml.push(`<Socket nodeId="${s.node}" itemId="${id}"/>`);
  }
  const nodes = (spec.nodes ?? []).filter((n) => tree.nodes[n]);
  const groupsXml = [];
  let mainGroup = 1;
  (ss.groups ?? []).forEach((g, i) => {
    const gems = (g.gems ?? []).map((x) => {
      const gid = normGemId(gemIdByName(x.name));
      return `<Gem nameSpec="${esc(x.name)}"${gid ? ` gemId="${esc(gid)}"` : ""} level="${Math.max(1, Number(x.level) || (x.support ? 1 : 20))}" quality="${Number(x.quality) || 0}" enabled="${x.enabled === false ? "false" : "true"}"/>`;
    });
    if (!gems.length) return;
    if (g.gems.some((x) => x.name === b.mainSkill && !x.support)) mainGroup = groupsXml.length + 1;
    groupsXml.push(`<Skill enabled="${g.enabled === false ? "false" : "true"}" mainActiveSkill="1" label="${esc(g.label ?? "")}"${g.slot ? ` slot="${esc(g.slot)}"` : ""}>${gems.join("")}</Skill>`);
  });
  const level = Math.max(1, Math.min(100, Number(b.stageLevel ?? b.level) || 1));
  return `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
<Build level="${level}" targetVersion="0_1" className="${esc(who.className)}" ascendClassName="${esc(who.ascName || "None")}" mainSocketGroup="${mainGroup}" viewMode="TREE"/>
<Tree activeSpec="1"><Spec title="" treeVersion="${esc(tree.version)}" classInternalId="${who.classId}" ascendancyInternalId="${esc(who.ascIid)}" secondaryAscendClassId="0" nodes="${nodes.join(",")}" masteryEffects=""><Sockets>${socketXml.join("")}</Sockets>${[1, 2, 3].map((n) => (spec.ws?.[n] ?? []).filter((x) => tree.nodes[x])).map((ids, i) => (ids.length ? `<WeaponSet${i + 1} nodes="${ids.join(",")}"/>` : "")).join("")}</Spec></Tree>
<Skills activeSkillSet="1" sortGemsByDPS="true" defaultGemLevel="normalMaximum" defaultGemQuality="0"><SkillSet id="1">${groupsXml.join("")}</SkillSet></Skills>
<Items activeItemSet="1">${itemXml.join("")}<ItemSet id="1" weaponSet="1">${slotXml.join("")}${(set.bodyRunes ?? []).map((r) => `<RuneSlot slotName="${esc(r.slot)}" runeName="${esc(r.name)}"/>`).join("")}</ItemSet></Items>
<Config/>
</PathOfBuilding2>`;
}
