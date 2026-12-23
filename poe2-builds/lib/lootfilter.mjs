import { baseSlot } from "./variants.mjs";
// Filtro de loot da build: destaca moeda acima de um valor, os únicos e as bases que a build usa.
// Só tem blocos “Show” e entra por cima do filtro que a pessoa já usa: nunca esconde nada por conta própria.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { plannerDir } from "./folders.mjs";
import { game } from "./gamedata.mjs";
import { coverage, gearOf } from "./progression.mjs";
import { DATA } from "./paths.mjs";

const PREFIX = "Codex - ";
export const filterDir = () => process.env.CODEX_FILTER_DIR || dirname(plannerDir());
let names = null;
// um nome que o jogo não conhece derruba o filtro inteiro: só passa o que existe no client
const known = (n) => (names ??= new Set(JSON.parse(readFileSync(join(DATA, "game", "item-names.json"), "utf8")))).has(n);

export function listFilters() {
  const dir = filterDir();
  if (!existsSync(dir)) return { dir, exists: false, files: [] };
  const files = readdirSync(dir).filter((f) => /\.filter$/i.test(f)).map((f) => ({ name: f, mtime: statSync(join(dir, f)).mtimeMs, mine: f.startsWith(PREFIX) }));
  return { dir, exists: true, files: files.sort((a, b) => b.mtime - a.mtime) };
}

const q = (l) => l.map((n) => `"${n}"`).join(" ");
const block = (title, conds, style) => [`Show # Codex: ${title}`, ...conds, ...style].map((l, i) => (i ? `\t${l}` : l)).join("\n");
const STYLE = {
  top: ["SetFontSize 45", "SetTextColor 60 20 0 255", "SetBorderColor 255 120 30 255", "SetBackgroundColor 255 222 140 255", "PlayAlertSound 6 300", "PlayEffect Orange", "MinimapIcon 0 Orange Star"],
  high: ["SetFontSize 45", "SetTextColor 255 226 150 255", "SetBorderColor 255 170 60 255", "SetBackgroundColor 96 44 8 255", "PlayAlertSound 1 300", "PlayEffect Orange", "MinimapIcon 0 Orange Circle"],
  mid: ["SetFontSize 42", "SetTextColor 255 226 150 255", "SetBorderColor 190 130 60 255", "SetBackgroundColor 50 26 8 240", "PlayAlertSound 2 250", "MinimapIcon 1 Orange Circle"],
  unique: ["SetFontSize 45", "SetTextColor 255 255 255 255", "SetBorderColor 80 230 255 255", "SetBackgroundColor 150 72 20 255", "PlayAlertSound 3 300", "PlayEffect Cyan", "MinimapIcon 0 Cyan Star"],
  base: ["SetFontSize 44", "SetTextColor 130 240 255 255", "SetBorderColor 80 230 255 255", "SetBackgroundColor 8 48 60 245", "PlayEffect Cyan Temp", "MinimapIcon 1 Cyan Diamond"],
  family: ["SetFontSize 39", "SetBorderColor 80 200 225 255", "SetBackgroundColor 10 34 42 230"],
  way: ["SetFontSize 45", "SetTextColor 255 255 255 255", "SetBorderColor 190 140 255 255", "SetBackgroundColor 60 26 100 245", "PlayAlertSound 4 250", "MinimapIcon 1 Purple Square"],
};
const PT = { "Weapon 1": "arma", "Weapon 2": "mão secundária", Helmet: "elmo", "Body Armour": "peitoral", Gloves: "luvas", Boots: "botas", Amulet: "amuleto", "Ring 1": "anel", "Ring 2": "anel", "Ring 3": "anel", Belt: "cinto" };

export function makeFilter({ build, me, eco, min = 5, bases = true, family = true, way = 0, below = "" }) {
  const out = [], info = [];
  const money = Object.entries(eco?.items ?? {}).filter(([n, x]) => x.ex >= min && known(n)).sort((a, b) => b[1].ex - a[1].ex);
  const tiers = [["top", (v) => v >= Math.max(100, min), "moeda de 100 ex ou mais"], ["high", (v) => v >= Math.max(20, min) && v < Math.max(100, min), "moeda de 20 ex ou mais"], ["mid", (v) => v < Math.max(20, min), `moeda de ${min} ex ou mais`]];
  for (const [st, ok, title] of tiers) {
    const l = money.filter(([, x]) => ok(x.ex)).map(([n]) => n);
    if (l.length) out.push(block(title, [`BaseType == ${q(l)}`], STYLE[st]));
    if (l.length) info.push({ k: "money", style: st, title, items: l });
  }
  if (build) {
    const mine = me ? gearOf(me) : {};
    const want = Object.entries(gearOf(build)).filter(([s]) => PT[baseSlot(s)] || /^(Flask|Charm)/.test(s));
    const missing = want.filter(([s, it]) => !me || coverage(mine[s], it).cov < 0.95);
    const uniq = [...new Set(missing.filter(([, it]) => it.rarity === "UNIQUE" && known(it.base)).map(([, it]) => it.base))];
    if (uniq.length) {
      out.push(block("pode ser um único da sua build", ["Rarity Unique", `BaseType == ${q(uniq)}`], STYLE.unique));
      info.push({ k: "unique", style: "unique", title: "Únicos que a build usa e você ainda não tem", items: missing.filter(([, it]) => it.rarity === "UNIQUE" && uniq.includes(it.base)).map(([, it]) => `${it.name} (${it.base})`) });
    }
    const gear = missing.filter(([s, it]) => PT[baseSlot(s)] && it.rarity !== "UNIQUE");
    const exact = [...new Set(gear.map(([, it]) => it.base).filter(known))];
    const end = !me || (me.level ?? 1) >= 65;
    if (bases && exact.length) {
      out.push(block("base igual à da sua build", ["Rarity Normal Magic Rare", ...(end ? ["ItemLevel >= 75"] : []), `BaseType == ${q(exact)}`], STYLE.base));
      info.push({ k: "base", style: "base", title: `Bases iguais às da build${end ? ", nível de item 75+" : ""}`, items: exact });
    }
    if (family && gear.length) {
      const all = game().bases;
      const lv = me?.level ?? 90;
      const fam = new Set();
      for (const [, it] of gear) {
        const b = all[it.base];
        if (!b) continue;
        for (const [n, x] of Object.entries(all)) if (x.type === b.type && (x.sub ?? "") === (b.sub ?? "") && x.lvl <= lv && x.lvl >= Math.min(lv - 25, 55) && !exact.includes(n) && known(n)) fam.add(n);
      }
      if (fam.size) {
        out.push(block("raro do tipo que a sua build usa", ["Rarity Rare", `BaseType == ${q([...fam])}`], STYLE.family));
        info.push({ k: "family", style: "family", title: "Raros do mesmo tipo de peça que falta melhorar", items: [...new Set(gear.map(([s]) => PT[baseSlot(s)]))] });
      }
    }
  }
  if (way) {
    out.push(block(`waystone tier ${way} ou mais`, [`WaystoneTier >= ${way}`, 'Class == "Waystones"'], STYLE.way));
    info.push({ k: "way", style: "way", title: `Waystones tier ${way} ou mais`, items: [] });
  }
  const head = ["#===== Wraeclast Codex =====", `# ${build ? build.title.replace(/[\r\n#]/g, " ") : "sem build"} · preços ${eco?.league ?? ""} ${String(eco?.updated ?? "").slice(0, 10)}`, "# Os blocos do Codex só destacam. O que vem depois é o seu filtro de sempre.", "#==========================="].join("\r\n");
  const text = `${head}\r\n\r\n${out.join("\n\n").replace(/\n/g, "\r\n")}\r\n\r\n${below ? `#===== daqui pra baixo: filtro original =====\r\n${below}` : ""}`;
  return { text, info };
}

export function writeFilter(o, { base = "" } = {}) {
  const { dir, exists, files } = listFilters();
  if (!exists) throw Object.assign(new Error("Não achei a pasta do Path of Exile 2 em Documentos. Abra o jogo uma vez neste PC e tente de novo."), { status: 409 });
  // só um arquivo que está na lista, e nunca um nosso em cima de outro nosso
  const under = base ? files.find((f) => f.name === base && !f.mine) : null;
  if (base && !under) throw Object.assign(new Error("Esse filtro não está mais na pasta."), { status: 404 });
  const r = makeFilter({ ...o, below: under ? readFileSync(join(dir, under.name), "utf8") : "" });
  const name = `${PREFIX}${under ? basename(under.name, ".filter").slice(0, 60) : "so destaques"}.filter`;
  writeFileSync(join(dir, name), r.text);
  return { name, dir, info: r.info, blocks: r.info.length };
}
