import { BODY_RUNES } from "./variants.mjs";
// Personagem direto da conta, com a sessão do site (POESESSID) — sem Path of Building.
// Endpoints do site (não oficiais, os mesmos que a página de personagens usa):
//   /character-window/get-characters?accountName=&realm=poe2
//   /character-window/get-items?accountName=&character=&realm=poe2
//   /character-window/get-passive-skills?accountName=&character=&realm=poe2
// O resultado vira XML do Path of Building, lido pelo mesmo parseBuildXml (e usável pelo motor).
import { request, HttpError } from "./net.mjs";
import { listingText } from "./pobxml.mjs";
import { game } from "./gamedata.mjs";

const BASE = process.env.CODEX_TRADE_BASE || "https://www.pathofexile.com";
const REALM = "poe2";

const explain = (e, what) => {
  if (e instanceof HttpError && (e.status === 401 || e.status === 403)) return Object.assign(new Error(`O site recusou ${what}: sessão expirada/POESESSID errado, ou o nome da conta não é o seu (perfil privado). Confira em Ajustes → Trade e dados.`), { status: 401 });
  if (e instanceof HttpError && e.status === 404) return Object.assign(new Error(`O site não achou ${what}. Confira o nome da conta (com o #1234) e do personagem.`), { status: 404 });
  return e;
};

const q = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");

// Nome da conta a partir da sessão: o link "ver perfil" da página da conta.
export async function myAccountName() {
  const html = await request(`${BASE}/my-account`, { type: "text" }).catch(() => "");
  const m = /\/account\/view-profile\/([^"'?#<>\s/]+)/.exec(String(html));
  if (!m) return null;
  const slug = decodeURIComponent(m[1]);
  // no link o "#1234" vira "-1234"
  return slug.replace(/-(\d{4})$/, "#$1");
}

export async function listCharacters(accountName) {
  let d;
  try {
    d = await request(`${BASE}/character-window/get-characters?${q({ accountName, realm: REALM })}`);
  } catch (e) {
    throw explain(e, "a lista de personagens");
  }
  const all = Array.isArray(d) ? d : d?.characters ?? [];
  // o site devolve os do PoE1 mesmo pedindo realm=poe2; só aceita o que vier marcado como poe2
  const list = all.filter((c) => c.realm === REALM);
  if (!list.length) {
    throw Object.assign(new Error(all.length
      ? `O site só devolveu personagens do PoE1 (${all.length}). A GGG ainda não libera os do PoE2 por esse caminho — só pelo login oficial de apps registrados (que o Path of Building 2 usa). Por enquanto: importe pelo PoB2 ou cole o código.`
      : "O site não devolveu nenhum personagem de PoE2 pra essa conta. A GGG ainda não libera os do PoE2 por esse caminho; use o Path of Building 2 ou cole o código."), { status: 404, poe1Only: true });
  }
  return list
    .map((c) => ({ name: c.name, league: c.league ?? "", level: c.level ?? 0, class: c.class ?? "", ...resolveClass(c.class ?? "") }))
    .sort((a, b) => b.level - a.level);
}

// "Infernalist" → Witch/Infernalist; "Witch" → Witch
export function resolveClass(cls) {
  const tree = game().tree;
  for (const c of tree.classes) {
    if (c.name === cls) return { className: c.name, ascendancy: "" };
    for (const a of c.ascendancies) if (a.name === cls || a.id === cls) return { className: c.name, ascendancy: a.replaces ?? a.name };
  }
  return { className: cls, ascendancy: "" };
}

const SLOT = {
  Weapon: "Weapon 1", Offhand: "Weapon 2", Weapon2: "Weapon 1 Swap", Offhand2: "Weapon 2 Swap", Weapon3: "Weapon 1 Set 3", Offhand3: "Weapon 2 Set 3",
  AssassinCoin1: "Prospero's Coin 1", AssassinCoin2: "Prospero's Coin 2", IncursionArmLeft: "Arm 2", IncursionArmRight: "Arm 1", IncursionLegLeft: "Leg 2", IncursionLegRight: "Leg 1",
  Helm: "Helmet", BodyArmour: "Body Armour", Gloves: "Gloves", Boots: "Boots", Amulet: "Amulet",
  Ring: "Ring 1", Ring2: "Ring 2", Ring3: "Ring 3", Belt: "Belt",
};

const xe = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ggg = (s) => String(s ?? "").replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1");
const isGem = (it) => it?.frameType === 4 || /gem/i.test(it?.inventoryId ?? "") || !!it?.support;
const gemLevel = (it) => Number(String((it.properties ?? []).find((p) => /^Level$/i.test(ggg(p.name)))?.values?.[0]?.[0] ?? "1").replace(/[^\d]/g, "")) || 1;
const gemQuality = (it) => Number(String((it.properties ?? []).find((p) => /^Quality$/i.test(ggg(p.name)))?.values?.[0]?.[0] ?? "0").replace(/[^\d]/g, "")) || 0;

export function characterToXml(items, passives, info) {
  const { className, ascendancy } = resolveClass(info.class ?? "");
  const cl = game().tree.classes.find((c) => c.name === className); // sem os ids, o motor ignora a árvore inteira
  const lines = [];
  lines.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  lines.push(`<PathOfBuilding2>`);
  lines.push(`<Build level="${Number(info.level) || 1}" className="${xe(className)}" ascendClassName="${xe(ascendancy || "None")}" mainSocketGroup="1" targetVersion="0_1"/>`);
  // pontos de conjunto de arma vêm separados: set1, set2 e, no Master at Arms, set3
  const ws = [1, 2, 3].map((n) => (passives?.specialisations?.[`set${n}`] ?? []).map(Number).filter(Boolean));
  const nodes = [...new Set([...(passives?.hashes ?? []), ...(passives?.hashes_ex ?? []), ...ws.flat()].map(Number).filter(Boolean))];
  lines.push(`<Tree activeSpec="1"><Spec title="${xe(info.name)}" treeVersion="${xe(game().tree.version)}" classInternalId="${cl?.id ?? ""}" ascendancyInternalId="${xe(cl?.ascendancies.find((a) => a.name === ascendancy)?.iid ?? "")}" secondaryAscendClassId="0" nodes="${nodes.join(",")}">${ws.map((l, i) => (l.length ? `<WeaponSet${i + 1} nodes="${l.join(",")}"/>` : "")).join("")}</Spec></Tree>`);

  // itens equipados
  const equip = [];
  const tattoos = []; // Martial Artist: runas no corpo
  const gems = [];
  for (const it of items ?? []) {
    if (isGem(it)) {
      gems.push(it);
      continue;
    }
    let slot = SLOT[it.inventoryId];
    if (it.inventoryId === "Flask") slot = (it.x ?? 0) < 2 ? `Flask ${(it.x ?? 0) + 1}` : `Charm ${(it.x ?? 0) - 1}`;
    if (/charm/i.test(it.inventoryId ?? "")) slot = `Charm ${(it.x ?? 0) + 1}`;
    if (it.inventoryId === "Chakra") { if (BODY_RUNES[it.x ?? 0]) tattoos.push([BODY_RUNES[it.x ?? 0], it.baseType || it.typeLine]); continue; }
    if (!slot) continue;
    equip.push({ slot, it });
    // gemas encaixadas no item (formato antigo)
    for (const s of it.socketedItems ?? []) if (isGem(s)) gems.push(s);
  }
  lines.push(`<Items activeItemSet="1">`);
  equip.forEach(({ it }, i) => lines.push(`<Item id="${i + 1}">\n${xe(listingText(it))}\n</Item>`));
  lines.push(`<ItemSet id="1">${equip.map(({ slot }, i) => `<Slot name="${xe(slot)}" itemId="${i + 1}"/>`).join("")}${tattoos.map(([s, n]) => `<RuneSlot slotName="${xe(s)}" runeName="${xe(n)}"/>`).join("")}</ItemSet>`);
  lines.push(`</Items>`);

  // skills: no PoE2 o suporte fica encaixado na gema de skill
  const groups = [];
  for (const g of gems.filter((x) => !x.support)) groups.push([g, ...(g.socketedItems ?? []).filter((s) => isGem(s))]);
  const loose = gems.filter((x) => x.support && !gems.some((g) => (g.socketedItems ?? []).includes(x)));
  if (loose.length && !groups.length) groups.push(loose);
  lines.push(`<Skills activeSkillSet="1"><SkillSet id="1">`);
  for (const g of groups) {
    lines.push(`<Skill enabled="true">${g.map((x) => `<Gem nameSpec="${xe(ggg(x.typeLine ?? x.baseType).replace(/ Support$/, ""))}" level="${gemLevel(x)}" quality="${gemQuality(x)}" enabled="true"${x.support ? ' skillId="Support"' : ""}/>`).join("")}</Skill>`);
  }
  lines.push(`</SkillSet></Skills>`);
  lines.push(`</PathOfBuilding2>`);
  return lines.join("\n");
}

export async function fetchCharacter(accountName, character) {
  const params = q({ accountName, character, realm: REALM });
  let itemsResp;
  let passResp;
  try {
    itemsResp = await request(`${BASE}/character-window/get-items?${params}`);
  } catch (e) {
    throw explain(e, `os itens de ${character}`);
  }
  try {
    passResp = await request(`${BASE}/character-window/get-passive-skills?${params}`);
  } catch (e) {
    throw explain(e, `a árvore de ${character}`);
  }
  const info = { name: character, ...(itemsResp?.character ?? {}) };
  const xml = characterToXml(itemsResp?.items ?? [], passResp ?? {}, info);
  return { xml, info: { name: info.name, level: info.level, class: info.class, league: info.league } };
}
