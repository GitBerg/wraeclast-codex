import { rulesOf, SETS, isHand, setOf, inSet, alignSets } from "./variants.mjs";
// Conferência do item copiado no jogo (Ctrl+C): preço de moeda ou quanto a peça muda o seu personagem.
import { findBase, parseItemText } from "./pob.mjs";
import { game } from "./gamedata.mjs";
import { buildToXml } from "./pobxml.mjs";
import { engineStatus, trySlots, calcXml } from "./engine.mjs";
import { dpsOf, gainOf, pickStage } from "./doctor.mjs";
import { coverage, gearOf } from "./progression.mjs";

const SEP = /^-{4,}$/;
const TAG = /\s*\((?:added )?(implicit|enchant|rune|fractured|desecrated|crafted)\)\s*$/i;
const PROPS = [[/^Armour: (\d+)/, "Armour"], [/^Evasion(?: Rating)?: (\d+)/, "Evasion"], [/^Energy Shield: (\d+)/, "Energy Shield"], [/^Spirit: (\d+)/, "Spirit"], [/^Charm Slots: (\d+)/, "Charm Slots"], [/^Radius: (.+)$/, "Radius"]];
// linhas soltas que não são mod
const STATE = /^(Corrupted|Mirrored|Unidentified(?: \(Tier \d+\))?|Split|Sanctified|Twice Corrupted|Unmodifiable|Fractured Item)$/i;

const HEAD = /^\{ (.+?) \}$/;
const headKind = (h) => (/implicit/i.test(h) ? "implicit" : /enchant/i.test(h) ? "enchant" : /\brune\b|augment|bonded/i.test(h) ? "rune" : /modifier/i.test(h) ? "explicit" : null);
export function readGameItem(raw) {
  // Com Alt o jogo escreve “{ Prefix Modifier … }” antes de cada mod e a faixa entre parênteses; o implícito
  // só se reconhece por esse cabeçalho. Sem Alt, implícito, runa e encantamento vêm com etiqueta no fim da linha.
  const lines = String(raw).replace(/\r/g, "").split("\n").map((l) => l.trim());
  if (!/^Item Class: /.test(lines[0] ?? "")) return null;
  const advanced = lines.some((l) => HEAD.test(l) && /Modifier/.test(l));
  const sections = [[]];
  let kind = null, flag = "";
  for (const l of lines) {
    if (SEP.test(l)) { sections.push([]); kind = null; flag = ""; continue; }
    if (!l) continue;
    const h = HEAD.exec(l);
    if (h) { kind = headKind(h[1]); flag = /^Fractured/i.test(h[1]) ? "fractured" : /^Desecrated/i.test(h[1]) ? "desecrated" : ""; continue; }
    sections.at(-1).push({ t: l.replace(/(\d)\(-?[\d.]+-+-?[\d.]+\)/g, "$1").replace(/\(\.\.\.\)/g, "").replace(/\s*\((?:augmented|unmet)\)/g, "").replace(/\s+— Unscalable Value$/, "").replace(/^\((.*)\)$/, "").trim(), kind, flag });
  }
  const head = sections.shift().map((x) => x.t);
  const out = { cls: head[0].slice(12), rarity: (/^Rarity: (.+)$/.exec(head[1] ?? "")?.[1] ?? "Normal").toUpperCase(), names: head.slice(2), ilvl: 0, level: 0, quality: 0, sockets: 0, props: [], text: lines, enchants: [], runes: [], implicits: [], explicits: [], corrupted: false, unidentified: false, stack: 1 };
  let pastLevel = false, done = false;
  for (const s of sections) {
    const rest = [];
    for (const x of s) {
      const l = x.t;
      if (!l) continue;
      let m;
      if (x.kind) rest.push(x);
      else if ((m = /^Item Level: (\d+)/.exec(l))) { out.ilvl = Number(m[1]); pastLevel = true; }
      else if ((m = /^Stack Size: ([\d.,]+)/.exec(l))) out.stack = Number(m[1].replace(/[.,]/g, "")) || 1;
      else if ((m = /^Quality.*: \+?(\d+)%/.exec(l))) out.quality = Number(m[1]);
      else if ((m = /^Sockets: (.+)$/.exec(l))) out.sockets = (m[1].match(/S/g) ?? []).length;
      else if ((m = /^(?:Requires: )?Level:? (\d+)/.exec(l))) out.level = Number(m[1]);
      else if (PROPS.some(([re, k]) => (m = re.exec(l)) && out.props.push(`${k}: ${m[1]}`))) continue;
      else if (STATE.test(l)) { if (/corrupted/i.test(l)) out.corrupted = true; if (/^Unid/i.test(l)) { out.unidentified = true; out.unidTier = Number(/Tier (\d+)/i.exec(l)?.[1]) || 0; } }
      else if (/^(Requirements|Requires|Note|Str|Dex|Int|Strength|Dexterity|Intelligence|Physical Damage|Elemental Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Critical Hit Chance|Attacks per Second|Reload Time|Block chance|Weapon Range)\b.*:/i.test(l)) continue;
      else if (pastLevel) rest.push(x);
    }
    let took = false;
    for (const x of rest) {
      const tag = TAG.exec(x.t)?.[1]?.toLowerCase();
      const t = x.t.replace(TAG, "");
      const k = ["implicit", "enchant", "rune"].includes(tag) ? tag : /^Grants Skill:/.test(t) ? "implicit" : /^Bonded:/.test(t) ? "rune" : x.kind;
      if (k === "implicit") out.implicits.push(t);
      else if (k === "enchant") out.enchants.push(t);
      else if (k === "rune") out.runes.push(t);
      // sem Alt: o primeiro bloco sem etiqueta são os mods; depois vem texto de história ou de uso
      else if (out.rarity !== "NORMAL" && (k === "explicit" || (!advanced && !done))) { out.explicits.push({ text: t, flag: x.flag || (["fractured", "desecrated"].includes(tag) ? tag : "") }); took = true; }
    }
    if (took) done = true;
  }
  out.base = findBase(out.names.at(-1)?.replace(/^(Superior|Exceptional) /, "") ?? "");
  return out;
}
export function gameToPob(g) {
  // sem identificar, raro e único vêm só com a base: ela vale também como nome
  const rare = ["RARE", "UNIQUE"].includes(g.rarity) && (g.names.length > 1 || (g.unidentified && !!g.base));
  const l = [`Rarity: ${g.rarity[0]}${g.rarity.slice(1).toLowerCase()}`, ...(rare ? [g.names[0], g.base] : [g.names.at(-1)]), ...g.props.filter((p) => !p.startsWith("Radius") || game().bases[g.base]?.type === "Jewel"), ...(g.ilvl ? [`Item Level: ${g.ilvl}`] : [])];
  if (g.quality) l.push(`Quality: ${g.quality}`);
  if (g.sockets) l.push(`Sockets: ${Array(g.sockets).fill("S").join(" ")}`);
  if (g.level) l.push(`LevelReq: ${g.level}`);
  l.push(`Implicits: ${g.enchants.length + g.runes.length + g.implicits.length}`, ...g.enchants.map((m) => `{enchant}${m}`), ...g.runes.map((m) => `{enchant}{rune}${m}`), ...g.implicits, ...g.explicits.map((m) => (m.flag ? `{${m.flag}}` : "") + m.text));
  if (g.corrupted) l.push("Corrupted");
  return l.join("\n");
}
const OFF = new Set(["Shield", "Focus", "Quiver"]);
const ONE = /^(One Hand|Claw|Dagger|Flail|Spear)/; // só arma de ataque vai na segunda mão
const HANDS = SETS.flatMap((x) => [`Weapon 1${x}`, `Weapon 2${x}`]);
const typeOf = (it) => { const b = it && game().bases[it.base]; return b ? (b.type === "Staff" ? b.sub ?? "Staff" : b.type) : null; };
// gear: as peças do conjunto de armas em uso · rules: o que a ascendência e as keystones liberam
export function slotsFor(type, gear = {}, rules = {}) {
  if (type === "Ring") return ["Ring 1", "Ring 2", ...(gear["Ring 3"] || rules.ring3 ? ["Ring 3"] : [])];
  if (["Amulet", "Belt", "Helmet", "Body Armour", "Gloves", "Boots"].includes(type)) return [type];
  if (type === "Prospero's Coin") return rules.coins || gear["Prospero's Coin 1"] ? ["Prospero's Coin 1", "Prospero's Coin 2"] : [];
  if (OFF.has(type)) return ["Weapon 2"];
  if (["Charm", "Flask", "Jewel", "Trap", "Transcendent Limb", undefined].includes(type)) return [];
  const main = gear["Weapon 1"]?.itemType;
  if ((type === "Wand" && main === "Bow" && rules.bowWand) || (type === "Sceptre" && main === "Talisman" && rules.talismanSceptre)) return ["Weapon 2"];
  if (/^Two Hand/.test(type) && rules.giants && gear["Weapon 2"] && !OFF.has(gear["Weapon 2"].itemType)) return ["Weapon 1", "Weapon 2"];
  // duas armas: a peça pode entrar em qualquer uma das mãos
  return ONE.test(type) && gear["Weapon 2"] && ONE.test(gear["Weapon 2"].itemType ?? "") ? ["Weapon 1", "Weapon 2"] : ["Weapon 1"];
}

// o mesmo item que a pessoa já usa: nome, base e nível iguais e nenhum mod de valor diferente
// o poe.ninja troca letra com trema/acento (Maelström vira Maelstrom)
const plain = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const sameItem = (a, b) => !!b && plain(a.name) === plain(b.name) && a.base === b.base && (!a.ilvl || !b.ilvl || a.ilvl === b.ilvl) && a.rarity === b.rarity && (a.rarity !== "UNIQUE" || a.explicits.filter((m) => b.explicits.some((n) => n.text === m.text)).length >= Math.min(a.explicits.length, b.explicits.length) * 0.6);

/** Encaixes de joia que a pessoa abriu na árvore, com a joia de cada um e um notável perto pra achar o lugar. */
export function jewelSockets(me) {
  const spec = me?.specs?.[me.activeSpec], tree = game().tree?.nodes ?? {};
  if (!spec) return [];
  const inIt = new Map((spec.sockets ?? []).map((s) => [Number(s.node), me.items?.[s.item] ?? null]));
  const mine = new Set([...(spec.nodes ?? []), ...Object.values(spec.ws ?? {}).flat()].map(Number));
  const spots = Object.values(tree).filter((n) => n.k === "n" && !n.asc && n.x != null);
  return [...new Set([...inIt.keys(), ...mine])].filter((id) => tree[id]?.k === "j" && (inIt.get(id) || (mine.has(id) && tree[id].n === "Jewel Socket"))).map((id) => {
    const at = tree[id];
    let near = null, d = Infinity;
    for (const n of spots) { const q = (n.x - at.x) ** 2 + (n.y - at.y) ** 2; if (q < d) { d = q; near = n.n; } }
    return { slot: `Jewel ${id}`, item: inIt.get(id) ?? null, near };
  });
}

export async function checkItem(text, { me, build, eco, stage = null }) {
  const g = readGameItem(text);
  if (!g) throw Object.assign(new Error("Isso não parece um item copiado do jogo."), { status: 400 });
  const name = g.names[0] ?? "";
  const price = eco?.items?.[name] ?? eco?.items?.[g.names.at(-1)];
  if (price) return { kind: "price", name: eco.items[name] ? name : g.names.at(-1), ex: price.ex, change: price.change ?? 0, img: price.img ?? "", stack: g.stack, updated: eco.updated, live: eco.live };
  const base = g.base && game().bases[g.base];
  if (!base) return { kind: "other", name, cls: g.cls };
  const pob = gameToPob(g);
  const item = parseItemText(pob);
  const out = { kind: "gear", name, item, cls: g.cls, unidentified: g.unidentified, unidTier: g.unidTier ?? 0, options: [], why: null, tooHigh: me && item.levelReq > (me.level ?? 100) ? item.levelReq : null };
  const all = me ? gearOf(me) : {};
  const rules = me ? rulesOf(me) : {};
  if (base.type === "Body Armour" && rules.normalBody && g.rarity !== "NORMAL") return { ...out, why: "smith" };
  // mede o dano da skill que a build usa, quando você já usa ela; senão, da sua principal
  const hasSkill = !!me && (me.skillSets?.[me.activeSkillSet]?.groups ?? []).some((x) => x.gems.some((y) => y.name === build?.mainSkill && !y.support));
  const engine = !!me && engineStatus().installed;
  const xmlOf = () => buildToXml(hasSkill ? { ...me, mainSkill: build.mainSkill } : me);
  // com mais de um conjunto de armas, o motor diz em qual a sua skill bate mais
  const many = Object.keys(all).some((x) => isHand(x) && setOf(x) > 1);
  const act = many && engine ? (await calcXml(xmlOf()).catch(() => null))?.set ?? 1 : 1;
  const gear = many ? inSet(all, act) : all;
  if (base.type === "Jewel") {
    if (g.unidentified) return { ...out, why: "unid" };
    if (!me) return { ...out, why: "me" };
    if (!engine) return { ...out, why: "engine" };
    const all = jewelSockets(me);
    if (!all.length) return { ...out, why: "socket" };
    const worn = all.find((x) => sameItem(item, x.item));
    if (worn) return { ...out, why: "worn", worn: worn.slot, where: `encaixe perto de ${worn.near}`, tooHigh: null };
    // único repetido não soma: só pode entrar no lugar do que já está lá
    const twin = g.rarity === "UNIQUE" ? all.filter((x) => x.item?.rarity === "UNIQUE" && plain(x.item.name) === plain(name)) : [];
    const list = twin.length ? twin : all;
    const r = await trySlots(xmlOf(), list.map(() => pob), list.map((x) => x.slot));
    list.forEach((x, i) => {
      const next = r.results[i]?.stats;
      if (!next) return void (out.error = r.results[i]?.error ?? "o motor não leu a joia");
      out.options.push({ slot: x.slot, where: `encaixe perto de ${x.near}`, cur: x.item ? { name: x.item.name, rarity: x.item.rarity, base: x.item.base } : null, gain: gainOf(r.base, next), dps: [dpsOf(r.base), dpsOf(next)], ehp: [r.base.TotalEHP ?? 0, next.TotalEHP ?? 0] });
    });
    out.skill = hasSkill ? build.mainSkill : me.mainSkill;
    out.jewel = true;
    // ganho igual: encaixe vazio primeiro, pra não gastar uma joia que já está lá
    out.options.sort((a, b) => b.gain.score - a.gain.score || !!a.cur - !!b.cur);
    return out;
  }
  const slots = slotsFor(base.type, gear, rules);
  if (!slots.length) return { ...out, why: "slot" };
  if (g.unidentified) return { ...out, why: "unid" };
  // Arma que nem você nem a build usam não se compara: o motor somaria o bônus dela num golpe que ela não faz.
  const isWeapon = slots.some((x) => HANDS.includes(x));
  const guideGear = build ? gearOf(build, build.itemSets.length > 1 ? Math.min(pickStage(build, me?.level ?? 100, stage).idx, build.itemSets.length - 1) : build.activeItemSet) : {};
  const uses = isWeapon ? [...new Set(HANDS.flatMap((h) => [typeOf(all[h]), typeOf(guideGear[h])]).filter(Boolean))] : [];
  if (many) out.set = act;
  // a mesma peça, em qualquer conjunto
  const wornAt = isWeapon ? HANDS.find((h) => sameItem(item, all[h])) : null;
  if (isWeapon && uses.length && !uses.includes(typeOf(item))) return { ...out, why: "weapon", type: typeOf(item), uses };
  // o que a build que você segue pede nesse slot
  const wearing = wornAt ? [wornAt] : slots.filter((x) => sameItem(item, gear[x]));
  // tipo de arma que você só usa em outro conjunto: trocar ela não mexe no dano principal
  const inUse = ["Weapon 1", "Weapon 2"].map((h) => typeOf(gear[h]));
  const other = isWeapon && many && !wornAt && !inUse.includes(typeOf(item)) ? HANDS.find((h) => typeOf(all[h]) === typeOf(item)) : null;
  if (build) {
    const st = pickStage(build, me?.level ?? 100, stage);
    const at = build.itemSets.length > 1 ? Math.min(st.idx, build.itemSets.length - 1) : build.activeItemSet;
    const want = gearOf(build, at);
    const back = Object.fromEntries(Object.entries(alignSets(want, all)).map(([guide, my]) => [my, guide])); // slot seu → slot do guia
    const mySlots = wearing.length ? wearing : other ? [other] : slots.map((x) => (isHand(x) && many ? x + SETS[act - 1] : x));
    const rows = mySlots.map((my) => [back[my] ?? my, my]).filter(([s]) => want[s]).map(([s, my]) => ({ slot: my, unique: want[s].rarity === "UNIQUE" ? want[s].name : null, mods: want[s].rarity !== "UNIQUE" && typeOf(want[s]) === typeOf(item) ? want[s].explicits.map((m) => m.text) : [], now: coverage(all[my], want[s]).cov, next: coverage(item, want[s]).cov }));
    if (rows.length) out.guide = { title: build.title, rows };
  }
  if (wearing.length) return { ...out, why: "worn", worn: wearing[0], tooHigh: null };
  if (!me) return { ...out, why: "me" };
  if (!engine) return { ...out, why: "engine" };
  if (other) return { ...out, why: "otherset", other: { set: setOf(other), slot: other, name: all[other].name } };
  const r = await trySlots(xmlOf(), slots.map(() => pob), slots);
  slots.forEach((slot, i) => {
    const next = r.results[i]?.stats;
    if (!next) return void (out.error = r.results[i]?.error ?? "o motor não leu o item");
    out.options.push({ slot, cur: gear[slot] ? { name: gear[slot].name, rarity: gear[slot].rarity, base: gear[slot].base } : null, gain: gainOf(r.base, next), dps: [dpsOf(r.base), dpsOf(next)], ehp: [r.base.TotalEHP ?? 0, next.TotalEHP ?? 0] });
  });
  out.skill = hasSkill ? build.mainSkill : me.mainSkill;
  out.options.sort((a, b) => b.gain.score - a.gain.score);
  return out;
}
