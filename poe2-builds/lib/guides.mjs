import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { request, HttpError } from "./net.mjs";
import { decodeCode, identifyLink } from "./pob.mjs";

const MOBA_QUERY = `query Poe2UgDocumentWidgetBuildPlannerExportQuery($input: Poe2UserGeneratedDocumentInputById!, $variantId: String!) {
  poe2 { documents { userGeneratedDocumentById(input: $input) { error errorMessage data { exportToGame(variantId: $variantId) } } } }
}`;

const walk = function* (v) {
  if (v && typeof v === "object") {
    yield v;
    for (const c of Array.isArray(v) ? v : Object.values(v)) yield* walk(c);
  }
};

const unhtml = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

const blocked = (e, host) => {
  if (e instanceof HttpError && (e.status === 403 || e.status === 503 || /cloudflare/i.test(e.message))) {
    return Object.assign(new Error(`${host} bloqueou o acesso automático. Abra o guia no navegador, use o botão de exportar pro jogo (.build) do site e o Codex pega o arquivo da pasta Downloads sozinho (aba "Encontradas no PC").`), { status: 409 });
  }
  return e;
};

function findPobCode(html, state) {
  const cands = [];
  if (state) for (const row of walk(state)) for (const [k, v] of Object.entries(row)) if (typeof v === "string" && /pob|pathofbuilding/i.test(k)) cands.push(v);
  for (const m of unhtml(html).matchAll(/(?<![A-Za-z0-9_+/=-])([A-Za-z0-9_+/=-]{200,})(?![A-Za-z0-9_+/=-])/g)) cands.push(m[1]);
  for (const c of cands) {
    const code = c.replace(/\s+/g, "");
    try {
      const xml = decodeCode(code);
      if (/<PathOfBuilding2\b/.test(xml)) return code;
    } catch {}
  }
  return null;
}

function findPobLink(html) {
  for (const m of unhtml(html).matchAll(/https?:\/\/[^\s"'<>]+/g)) {
    const l = identifyLink(m[0]);
    if (l?.raw) return m[0];
  }
  return null;
}

const saveSample = (root, host, text) => {
  try {
    const dir = join(root, "samples");
    mkdirSync(dir, { recursive: true });
    const f = join(dir, `${host.replace(/[^\w.-]/g, "_")}-${Date.now()}.html`);
    writeFileSync(f, text);
    return f;
  } catch {
    return null;
  }
};

function preloaded(html) {
  const at = html.indexOf("window.__PRELOADED_STATE__=");
  if (at < 0) return null;
  try { return JSON.parse(html.slice(at + 27, html.indexOf("</script>", at)).trim().replace(/;$/, "")); } catch { return null; }
}
const docIdOf = (state) => {
  if (state) for (const v of walk(state)) if (typeof v.id === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v.id) && v.type === "builds") return v.id;
  return null;
};

async function mobalytics(url, html) {
  const state = preloaded(html);
  if (!state) return null;
  const code = findPobCode("", state);
  if (code) return { code };
  let docId = null;
  let variants = null;
  for (const v of walk(state)) {
    if (!docId && typeof v.id === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v.id) && v.type === "builds") docId = v.id;
    if (!variants && Array.isArray(v.buildVariants?.values)) variants = v.buildVariants.values.filter((x) => typeof x?.id === "string");
  }
  if (!docId || !variants?.length) return null;
  const labels = {};
  for (const m of html.matchAll(/<div[^>]*data-key="([^"]+)"[^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/g)) labels[m[1]] ??= unhtml(m[2].replace(/<[^>]*>/g, "")).trim();
  const files = [];
  for (const v of variants.slice(0, 16)) {
    const r = await request("https://mobalytics.gg/api/poe-2/v1/graphql/query", { method: "POST", body: { query: MOBA_QUERY, variables: { input: { id: docId }, variantId: v.id }, operationName: "Poe2UgDocumentWidgetBuildPlannerExportQuery" }, headers: { origin: "https://mobalytics.gg", referer: url } });
    const exp = r?.data?.poe2?.documents?.userGeneratedDocumentById;
    const text = exp?.data?.exportToGame;
    if (!exp?.error && typeof text === "string") files.push({ name: `${labels[v.id] || v.name || v.id}.build`, text });
  }
  return files.length ? { files } : null;
}

export async function importFromPage(url, root) {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, "");
  let html;
  try {
    html = await request(url, { type: "text", headers: { accept: "text/html,application/xhtml+xml" } });
  } catch (e) {
    throw blocked(e, host);
  }
  if (/mobalytics\.gg$/.test(host)) {
    const r = await mobalytics(url, html).catch((e) => {
      throw blocked(e, host);
    });
    if (r) return r;
  }
  const code = findPobCode(html, null);
  if (code) return { code };
  const link = findPobLink(html);
  if (link) return { link };
  const sample = saveSample(root, host, html);
  throw Object.assign(new Error(`Não achei build nessa página (${host}). Use o botão de exportar do site (.build ou código do PoB).${sample ? ` Cópia da página salva em ${sample} pra investigar.` : ""}`), { status: 422 });
}

// ---------- extras do Mobalytics: o que o .build não traz ----------
// Nível das gemas, set de arma, ícones dos itens, joias e a árvore de cada variante (atos, mapas…).
const titleCase = (slug) => String(slug ?? "").split("-").map((w, i) => (i && /^(of|the|and|a|in)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
const modName = (slug) => String(slug ?? "").replace(/^Crafted/, "").replace(/^Jewel/, "").replace(/\d+$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").trim();
const SLOT_KEYS = ["mainHand", "offHand", "helmet", "body", "gloves", "boots", "amulet", "leftRing", "rightRing", "extraRing", "belt", "flask1", "flask2", "charm1", "charm2", "charm3", "charm4", "charm5", "charm6"];

const CI = "commonItem { name iconURL isUnique }";
const PLAIN_SLOTS = ["helmet", "body", "gloves", "boots", "amulet", "leftRing", "rightRing", "extraRing", "belt", "flask1", "flask2", "charm1", "charm2", "charm3", "charm4", "charm5", "charm6"];
const RUNE_SLOTS = new Set(["helmet", "body", "gloves", "boots"]);
const HAND = `${CI} runes { slug }`;
// o .build não traz o conjunto III nem o Escudeiro: aqui vêm com os mods
const CIM = "commonItem { name iconURL isUnique explicitDescriptions { description } }";
const HAND_M = `${CIM} runes { slug }`;
const extraQuery = (by) => `query Poe2BuildExtras($input: Poe2UserGeneratedDocumentInput${by}!) { poe2 { documents { userGeneratedDocument${by}(input: $input) { error data { id content { __typename ... on NgfDocumentCmWidgetContentVariantsV1 { data { childrenVariants { id title description { value } } } } ... on NgfDocumentCmWidgetRichTextSimplifiedV2 { data { title content { value } } } ... on NgfDocumentCmWidgetStrengthsAndWeaknessesV1 { data { title strengths { value } weaknesses { value } } } } data { questRewards { quests { quest { name act area } reward { name bakedDescription } } } buildVariants { values { id skillGems { gems { activeSkill { name level } weaponSet } } equipment { mainHand { set1 { ${HAND} } set2 { ${HAND} } set3 { ${HAND_M} } } offHand { set1 { ${HAND} } set2 { ${HAND} } set3 { ${HAND_M} } } chakras { slug } ${PLAIN_SLOTS.map((k) => `${k} { ${CI}${RUNE_SLOTS.has(k) ? " runes { slug }" : ""} }`).join(" ")} } squireEquipment { mainHand { set1 { ${HAND_M} } } offHand { set1 { ${HAND_M} } } ${["helmet", "body", "gloves", "boots", "amulet", "leftRing", "rightRing", "belt"].map((k) => `${k} { ${CIM} }`).join(" ")} } passiveTree { coins { coinSlug prefixSlugs suffixSlugs } mainTree { selectedSlugs } set1Tree { selectedSlugs } set2Tree { selectedSlugs } set3Tree { selectedSlugs } ascendancyTree { selectedSlugs } jewels { nodeSlug jewelSlug isUnique iconURL prefixSlugs suffixSlugs poe2TradeRequest { url } } } } } } } } } } }`;

const SQUIRE = { mainHand: "Weapon 1", offHand: "Weapon 2", helmet: "Helmet", body: "Body Armour", gloves: "Gloves", boots: "Boots", amulet: "Amulet", leftRing: "Ring 1", rightRing: "Ring 2", belt: "Belt" };
const nodeNum = (s) => Number(String(s ?? "").replace(/^node-/, "")) || 0;

// ordem de leitura: atos primeiro (Act 1, 2…), depois mapas/endgame na ordem do guia
const variantRank = (t) => {
  const act = /\bact\s*(\d+)/i.exec(t);
  if (act) return Number(act[1]) + (/(\d+)\s*[-–]\s*(\d+)/.exec(t)?.[1] ?? 0) / 1000;
  if (/interlude|interl[uú]dio/i.test(t)) return 7;
  if (/campaign|leveling/i.test(t)) return 8;
  if (/early|start|in[ií]cio/i.test(t)) return 9;
  return 10;
};

function shapeExtras(url, values, titles, order = []) {
  const variants = values.filter((v) => typeof v?.id === "string").map((v) => {
    const gems = (v.skillGems?.gems ?? []).map((g) => ({ name: g.activeSkill?.name ?? "", level: g.activeSkill?.level ?? null, set: g.weaponSet ? Number(String(g.weaponSet).replace(/\D/g, "")) || null : null })).filter((g) => g.name);
    const items = {};
    const put = (k, c, runes) => c?.name && (items[k] = { name: c.name, icon: c.iconURL ?? null, unique: !!c.isUnique, runes: (runes ?? []).map((r) => r?.slug).filter(Boolean), ...(c.explicitDescriptions ? { mods: c.explicitDescriptions.map((d) => d?.description).filter(Boolean) } : {}) });
    const eq = v.equipment ?? {};
    for (const hand of ["mainHand", "offHand"]) for (const set of ["set1", "set2", "set3"]) put(`${hand}${set === "set1" ? "" : set.slice(3)}`, eq[hand]?.[set]?.commonItem, eq[hand]?.[set]?.runes);
    for (const k of PLAIN_SLOTS) put(k, eq[k]?.commonItem, eq[k]?.runes);
    const pt = v.passiveTree ?? {};
    const tree = new Set();
    for (const k of ["mainTree", "set1Tree", "set2Tree", "set3Tree", "ascendancyTree"]) for (const sl of pt[k]?.selectedSlugs ?? []) if (nodeNum(sl)) tree.add(nodeNum(sl));
    const ws = { 1: (pt.set1Tree?.selectedSlugs ?? []).map(nodeNum).filter(Boolean), 2: (pt.set2Tree?.selectedSlugs ?? []).map(nodeNum).filter(Boolean), 3: (pt.set3Tree?.selectedSlugs ?? []).map(nodeNum).filter(Boolean) };
    const sq = {};
    for (const [k, slot] of Object.entries(SQUIRE)) {
      const c = /Hand$/.test(k) ? v.squireEquipment?.[k]?.set1?.commonItem : v.squireEquipment?.[k]?.commonItem;
      if (c?.name) sq[slot] = { name: c.name, icon: c.iconURL ?? null, unique: !!c.isUnique, mods: (c.explicitDescriptions ?? []).map((d) => d?.description).filter(Boolean) };
    }
    const chakras = (eq.chakras ?? []).map((r) => r?.slug ?? null);
    const coins = (pt.coins ?? []).filter((c) => c?.coinSlug).map((c) => ({ name: titleCase(c.coinSlug), ids: [...(c.prefixSlugs ?? []), ...(c.suffixSlugs ?? [])] }));
    const jewels = {};
    for (const j of pt.jewels ?? []) {
      const node = nodeNum(j.nodeSlug);
      if (node) jewels[node] = { name: titleCase(j.jewelSlug), unique: !!j.isUnique, icon: j.iconURL ?? null, mods: [...(j.prefixSlugs ?? []), ...(j.suffixSlugs ?? [])].map(modName).filter(Boolean), kind: String(j.jewelSlug ?? ""), trade: /^https:\/\/(www\.)?pathofexile2?\.com\/trade/.test(j.poe2TradeRequest?.url ?? "") ? j.poe2TradeRequest.url : null };
    }
    return { id: v.id, title: titles[v.id] ?? String(v.id), gems, items, tree: [...tree], ws, jewels, ...(Object.keys(sq).length ? { squire: sq } : {}), ...(chakras.some(Boolean) ? { chakras } : {}), ...(coins.length ? { coins } : {}) };
  });
  const pos = (id) => order.indexOf(id) + 1 || 99;
  variants.sort((a, b) => variantRank(a.title) - variantRank(b.title) || pos(a.id) - pos(b.id));
  return { v: 5, link: url, fetchedAt: new Date().toISOString(), variants };
}

// Texto rico do Mobalytics (Lexical) → blocos simples e seguros: [{ t: "h"|"p"|"ul"|"ol", parts | items }]
// parte = { text, b?, i?, href?, icon? } (o "static-data-widget" é a citação de item/skill com ícone)
function lexical(value) {
  const root = value?.root;
  if (!root) return [];
  const inline = (n, out = []) => {
    if (!n) return out;
    if (n.type === "text") out.push({ text: n.text ?? "", ...(n.format & 1 ? { b: 1 } : {}), ...(n.format & 2 ? { i: 1 } : {}) });
    else if (n.type === "linebreak") out.push({ text: "\n" });
    else if (n.type === "static-data-widget") out.push({ text: n.label ?? n.id ?? "", icon: /^https:\/\/cdn\.mobalytics\.gg\//.test(n.icon ?? "") ? n.icon : undefined, b: 1 });
    else if (n.type === "link") {
      const kids = [];
      for (const c of n.children ?? []) inline(c, kids);
      const href = /^https?:\/\//.test(n.url ?? "") ? n.url : undefined;
      for (const k of kids) out.push({ ...k, href });
    } else for (const c of n.children ?? []) inline(c, out);
    return out;
  };
  const blocks = [];
  for (const n of root.children ?? []) {
    if (n.type === "heading") blocks.push({ t: "h", parts: inline(n) });
    else if (n.type === "list") blocks.push({ t: n.listType === "number" ? "ol" : "ul", items: (n.children ?? []).map((li) => inline(li)).filter((x) => x.some((p) => p.text.trim())) });
    else {
      const parts = inline(n);
      if (parts.some((p) => p.text.trim() || p.icon)) blocks.push({ t: "p", parts });
    }
  }
  return blocks;
}

function guideTexts(doc) {
  const sections = [];
  for (const c of doc.data.content ?? []) {
    const d = c?.data;
    if (c?.__typename === "NgfDocumentCmWidgetRichTextSimplifiedV2" && d?.content?.value) {
      const blocks = lexical(d.content.value);
      if (blocks.length) sections.push({ title: d.title || "", blocks });
    } else if (c?.__typename === "NgfDocumentCmWidgetStrengthsAndWeaknessesV1") {
      const st = lexical(d?.strengths?.value);
      const wk = lexical(d?.weaknesses?.value);
      if (st.length || wk.length) sections.push({ title: d.title || "Pontos fortes e fracos", strengths: st, weaknesses: wk });
    }
  }
  const quests = (doc.data.data?.questRewards?.quests ?? []).map((q) => ({ name: q.quest?.name ?? "", act: q.quest?.act ?? "", area: q.quest?.area ?? "", reward: q.reward?.bakedDescription ?? q.reward?.name ?? "" })).filter((q) => q.name);
  const variantDesc = {};
  for (const c of doc.data.content ?? []) for (const v of c?.data?.childrenVariants ?? []) if (v?.id && v.description?.value) variantDesc[v.id] = lexical(v.description.value);
  return { sections, quests, variantDesc };
}

export async function mobalyticsExtras(url) {
  const slug = /\/poe-2\/builds\/([^/?#]+)/.exec(url)?.[1];
  // guia no perfil do autor (/poe-2/profile/<autor>/builds/<nome>): a API só acha pelo id, que está na página
  const id = slug ? null : docIdOf(preloaded(await request(url, { type: "text", headers: { accept: "text/html,application/xhtml+xml" } })));
  if (!slug && !id) throw new Error("não achei o guia nessa página do Mobalytics");
  const by = slug ? "BySlug" : "ById";
  // a API deles responde mesmo quando a página fica atrás do Cloudflare
  const r = await request("https://mobalytics.gg/api/poe-2/v1/graphql/query", { method: "POST", body: { query: extraQuery(by), variables: { input: slug ? { slug, type: "builds" } : { id } }, operationName: "Poe2BuildExtras" }, headers: { origin: "https://mobalytics.gg", referer: url } });
  const doc = r?.data?.poe2?.documents?.[`userGeneratedDocument${by}`];
  if (r?.errors?.length) throw new Error(r.errors[0].message);
  if (doc?.error || !doc?.data) throw new Error(doc?.error ?? "guia não encontrado");
  const titles = {};
  const order = [];
  for (const c of doc.data.content ?? []) for (const v of c?.data?.childrenVariants ?? []) if (v?.id && v.title && !(v.id in titles)) {
    titles[v.id] = String(v.title).trim();
    order.push(v.id);
  }
  const values = doc.data.data?.buildVariants?.values ?? [];
  if (!values.length) throw new Error("guia sem variantes");
  return { ...shapeExtras(url, values, titles, order), texts: guideTexts(doc) };
}
