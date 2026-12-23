// Ponte com o Wraeclast Codex: motor PoB2 (cálculo), código do PoB (export) e trade (preços).
// Tudo é importado da pasta do Codex (config.codexDir) só quando precisa.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";
import { pathIds, generateBuild, bossCandidates, clearCandidates, branchCandidates, refineBranches, coreCandidates, refineCore, hasRoom, refMod } from "./engine.mjs";

const CALC_LEVEL = 90;
const SLOT_POB = { weapon: ["Weapon 1"], offhand: ["Weapon 2"], helmet: ["Helmet"], body: ["Body Armour"], gloves: ["Gloves"], boots: ["Boots"], belt: ["Belt"], amulet: ["Amulet"], ring: ["Ring 1", "Ring 2"] };

// Valores de referência pros mods dos itens (os modelos do trade vêm com "#").
// Servem pro cálculo comparar ramificações com o mesmo nível de equipamento, não pra prometer item.
const FILL = [
  [/to Level of all/i, 2],
  [/to all Elemental Resistances/i, 12],
  [/Resistance/i, 30],
  [/to maximum Life/i, 90],
  [/to maximum Mana/i, 60],
  [/to maximum Energy Shield/i, 45],
  [/to Spirit/i, 30],
  [/to (Strength|Dexterity|Intelligence)/i, 25],
  [/increased (Armour|Evasion Rating|Energy Shield)$/i, 70],
  [/Movement Speed/i, 25],
  [/increased Physical Damage/i, 100],
  [/increased Cast Speed/i, 18],
  [/increased Attack Speed/i, 10],
  [/Critical Hit Chance for/i, 60],
  [/to Critical Hit Chance/i, 3],
  [/Critical Damage Bonus/i, 25],
  [/Spell Damage/i, 60],
  [/Minions/i, 35],
  [/Flask Charges/i, 20],
  [/Magnitude/i, 25],
  [/Damage/i, 30],
];
const ADDS = { Physical: [10, 18], Fire: [14, 24], Cold: [12, 21], Lightning: [3, 38], Chaos: [9, 16] };

export function fillMod(text) {
  const t = String(text || "").replace(/^\+(?=#)/, "");
  if (!t.includes("#")) return null;
  const adds = t.match(/^Adds # to # (\w+)/i);
  if (adds) {
    const [lo, hi] = ADDS[adds[1][0].toUpperCase() + adds[1].slice(1).toLowerCase()] || [10, 18];
    return t.replace("#", lo).replace("#", hi);
  }
  const v = FILL.find(([re]) => re.test(t))?.[1] ?? 20;
  const out = t.replace(/#/g, v);
  return /^\d/.test(out) && /\bto\b/.test(out) && !/increased|reduced|more|less/.test(out) ? `+${out}` : out;
}

export function createCodex(codexDir, { shared = () => false } = {}) {
  const libFile = (name) => (codexDir ? join(codexDir, "lib", name) : null);
  const has = (name) => !!libFile(name) && existsSync(libFile(name));
  const load = (name) => import(pathToFileURL(libFile(name)).href);
  let mods = null;
  const modules = async () => {
    if (mods) return mods;
    if (!has("pobxml.mjs") || !has("engine.mjs")) throw Object.assign(new Error("Pasta do Codex não encontrada (config.json → codexDir)."), { status: 409, code: "codex-missing" });
    const [engine, pobxml, gamedata] = await Promise.all([load("engine.mjs"), load("pobxml.mjs"), load("gamedata.mjs")]);
    mods = { engine, pobxml, gamedata };
    return mods;
  };
  let tradeMods = null;
  const trade = async () => {
    if (tradeMods) return tradeMods;
    if (!has("trade.mjs")) throw Object.assign(new Error("trade.mjs do Codex não encontrado."), { status: 409 });
    const [t, net] = await Promise.all([load("trade.mjs"), load("net.mjs")]);
    tradeMods = t;
    // dentro do Codex a sessão do trade já está configurada: não mexe nela
    if (shared()) return t;
    const cfg = join(codexDir, "data", "config.json");
    try {
      net.setConfig(existsSync(cfg) ? JSON.parse(readFileSync(cfg, "utf8").replace(/^\uFEFF/, "")) : {});
    } catch {
      net.setConfig({});
    }
    tradeMods = t;
    return t;
  };

  const plans = new Map();
  const xmlOf = async (build, game, rawTree, branchId, skill, plan) => {
    const { pobxml } = await modules();
    const cb = toCodexBuild(build, game, rawTree, branchId, skill);
    return withAttributes(pobxml.buildToXml(cb), rawTree, cb.specs[0].nodes, plan);
  };
  // Uma conta sem os nós de atributo diz o que as gemas/itens pedem; o resto da build usa isso.
  const planOf = async (build, game, rawTree) => {
    const key = JSON.stringify([build.skills, build.items, build.tree?.core, build.ascendancy?.name]);
    if (plans.has(key)) return plans.get(key);
    const { engine } = await modules();
    const main = mainAttr(game, build);
    let plan = { need: {}, main };
    if (engine.engineStatus().installed) {
      const r = await engine.calcXml(await xmlOf(build, game, rawTree, "mista", build.skills?.boss?.name, null));
      const s = r.stats || {};
      plan = { need: Object.fromEntries(ATTR_KEYS.map((k) => [k, Math.max(0, (s[`Req${k}`] || 0) - (s[k] || 0))])), main };
    }
    plans.set(key, plan);
    if (plans.size > 50) plans.delete(plans.keys().next().value);
    return plan;
  };

  // O que os nós de atributo não cobrem vira mod de atributo nos itens (anéis, amuleto, luvas, botas, elmo, cinto).
  const fixAttributes = async (build, game, rawTree) => {
    const { engine } = await modules();
    const r = await engine.calcXml(await xmlOf(build, game, rawTree, "mista", build.skills?.boss?.name, await planOf(build, game, rawTree)));
    const s = r.stats || {};
    const added = [];
    const ATTR_EN = { Str: "Strength", Dex: "Dexterity", Int: "Intelligence" };
    const order = ["ring", "amulet", "gloves", "boots", "helmet", "belt"];
    for (const k of ATTR_KEYS.sort((a, b) => (s[`Req${b}`] || 0) - (s[b] || 0) - ((s[`Req${a}`] || 0) - (s[a] || 0)))) {
      let miss = (s[`Req${k}`] || 0) - (s[k] || 0);
      for (const slot of order) {
        if (miss <= 0) break;
        const it = (build.items || []).find((x) => x.slot === slot && x.base);
        if (!it) continue;
        const mods = it.mods || (it.mods = []);
        if (!hasRoom(game, it.base, mods, `# to ${ATTR_EN[k]}`)) continue;
        const ref = refMod(game, it.base, `# to ${ATTR_EN[k]}`);
        (it.refs ||= {})[`+# to ${ATTR_EN[k]}`] = ref;
        const each = Number(ref?.match(/\d+/)?.[0]) || 25;
        mods.push(`+# to ${ATTR_EN[k]}`);
        for (const list of Object.values(it.branch || {})) if (hasRoom(game, it.base, list, `# to ${ATTR_EN[k]}`)) list.push(`+# to ${ATTR_EN[k]}`);
        miss -= slot === "ring" ? each * 2 : each;
        added.push(`${ATTR_PT[k]} em ${it.label || slot}`);
      }
    }
    return added;
  };

  return {
    available: () => has("engine.mjs") && has("pobxml.mjs"),
    async status() {
      if (!this.available()) return { codex: false, engine: false };
      const { engine } = await modules();
      const s = engine.engineStatus();
      return { codex: true, engine: s.installed, version: s.version, error: s.error };
    },
    toXml: async (build, game, rawTree, branchId, mainSkill) => xmlOf(build, game, rawTree, branchId, mainSkill, await planOf(build, game, rawTree)),
    async calc(build, game, rawTree) {
      const { engine } = await modules();
      if (!engine.engineStatus().installed) throw Object.assign(new Error("Motor PoB2 não instalado: abra o Codex → Diagnóstico → Instalar (ou npm run setup-engine na pasta do Codex)."), { status: 409, code: "engine-missing" });
      const roles = [
        ["boss", build.skills?.boss?.name],
        ["clear", build.skills?.clear?.name],
      ].filter(([, n]) => n);
      const branches = build.branches?.length ? build.branches : [{ id: null }];
      const out = {};
      const warnings = new Set();
      const plan = await planOf(build, game, rawTree);
      for (const br of branches) {
        const row = {};
        for (const [role, skill] of roles) {
          const r = await engine.calcXml(await xmlOf(build, game, rawTree, br.id, skill, plan));
          const s = r.stats || {};
          row[role] = Math.round(dpsOf(r));
          if (role === "boss" && (br.id === "mista" || branches.length === 1) && Number.isFinite(s.SpiritUnreserved) && s.SpiritUnreserved < 0) warnings.add(`Spirit estourada: os buffs pedem ${Math.round((s.Spirit || 0) - s.SpiritUnreserved)} e a build tem ${Math.round(s.Spirit || 0)}. Tire um suporte de aura ou consiga spirit no amuleto/peitoral.`);
          if (role === "boss" && (br.id === "mista" || branches.length === 1)) {
            for (const a of ["Str", "Dex", "Int"]) {
              const miss = Math.round((s[`Req${a}`] || 0) - (s[a] || 0));
              if (miss > 0) warnings.add(`Faltam ${miss} de ${ATTR_PT[a]} pras gemas e itens (pede ${Math.round(s[`Req${a}`])}, a build tem ${Math.round(s[a] || 0)}): coloque ${ATTR_PT[a]} em anéis, amuleto e luvas.`);
            }
          }
          if (r.skill?.name && r.skill.name !== skill) warnings.add(`O PoB2 calculou "${r.skill.name}" no lugar de "${skill}" (gema não reconhecida).`);
          if (role === "boss" || !row.ehp) Object.assign(row, { ehp: Math.round(s.TotalEHP || 0), life: Math.round(s.Life || 0), es: Math.round(s.EnergyShield || 0), maxHit: Math.round(s.SecondMinimalMaximumHitTaken || 0), supports: r.skill?.supports?.length ?? null });
        }
        out[br.id ?? "_"] = row;
      }
      const ref = out.mista || out[branches[0].id ?? "_"];
      const pct = (a, b) => (a && b ? Math.round((a / b - 1) * 100) : null);
      const version = engine.engineStatus().version;
      return {
        version,
        level: CALC_LEVEL,
        at: new Date().toISOString(),
        branches: Object.fromEntries(Object.entries(out).map(([id, r]) => [id, { ...r, dpsPct: pct(r.boss, ref.boss), ehpPct: pct(r.ehp, ref.ehp) }])),
        warnings: [...warnings],
      };
    },
    // Forja com o PoB2: escolhe a skill de boss pelo DPS real e refaz as ramificações pelo ganho de cada notável.
    async forge(game, rawTree, input, onStep = () => {}) {
      const { engine } = await modules();
      let build = generateBuild(game, input);
      if (!engine.engineStatus().installed) return { build, tuned: false };
      const mistaDps = async (b) => dpsOf(await engine.calcXml(await xmlOf(b, game, rawTree, "mista", b.skills?.boss?.name, await planOf(b, game, rawTree))));
      const tried = [];
      const roleDps = async (b, role) => dpsOf(await engine.calcXml(await xmlOf(b, game, rawTree, "mista", b.skills?.[role]?.name, await planOf(b, game, rawTree))));
      // Limpeza: fica a mais indicada pelo estilo, a menos que o PoB2 mostre dano nulo ou muito abaixo das outras.
      const clears = clearCandidates(game, input, 4);
      if (clears.length > 1) {
        onStep(`Testando ${clears.length} skills de limpeza no PoB2`);
        const rows = [];
        for (const name of clears) {
          const b = name === build.skills.clear.name ? build : generateBuild(game, { ...input, clearSkill: name });
          if (b.skills.clear.name === name) rows.push({ b, name, dps: await roleDps(b, "clear") });
        }
        const top = Math.max(...rows.map((x) => x.dps));
        const pick = rows.find((x) => x.dps > 0 && x.dps >= top * 0.45) ?? rows[0];
        build = pick.b;
        if (pick.name !== clears[0]) input = { ...input, clearSkill: pick.name };
        else input = { ...input, clearSkill: clears[0] };
      }
      const cands = bossCandidates(game, input, 4);
      if (cands.length > 1) {
        onStep(`Testando ${cands.length} skills de boss no PoB2`);
        let best = { build, dps: await mistaDps(build) };
        tried.push({ name: build.skills.boss.name, dps: Math.round(best.dps) });
        for (const name of cands) {
          if (name === build.skills.boss.name) continue;
          let b;
          try {
            b = generateBuild(game, { ...input, bossSkill: name });
          } catch {
            continue;
          }
          if (b.skills.boss.name !== name) continue;
          const dps = await mistaDps(b);
          tried.push({ name, dps: Math.round(dps) });
          if (dps > best.dps * 1.05) best = { build: b, dps };
        }
        build = best.build;
        build.id = build.id.replace(/-[a-z0-9]+$/, "") + "-" + Date.now().toString(36);
      }
      const measure = async (ids) => {
        const xml = await xmlOf(build, game, rawTree, "none", build.skills?.boss?.name, await planOf(build, game, rawTree));
        const res = await engine.addNodes(xml, ids);
        const baseDps = dpsOf({ stats: res.base, skill: null }) || 0;
        const baseEhp = res.base?.TotalEHP || 0;
        const gains = new Map();
        for (const [id, st] of Object.entries(res.results || {})) gains.set(Number(id), { dps: baseDps ? (dpsOf({ stats: st, skill: null }) / baseDps - 1) * 100 : 0, ehp: baseEhp ? ((st.TotalEHP || 0) / baseEhp - 1) * 100 : 0 });
        return { gains, baseDps };
      };
      onStep("Medindo cada passiva no PoB2 (o passo mais demorado)");
      const guess = { core: build.tree.core, weaponSet: build.tree.weaponSet, summary: build.tree.summary, nodes: (build.leveling || []).map((l) => l.nodes), dps: await mistaDps(build) };
      build.tree.core = [];
      const first = await measure(coreCandidates(game, build));
      build.tree.core = guess.core;
      if (first.baseDps) refineCore(game, build, first.gains);
      onStep("Escolhendo as variantes");
      const ids = branchCandidates(game, build);
      const { gains } = await measure(ids);
      refineBranches(game, build, gains);
      // arma da Ofensiva: só fica se render mais que a arma normal
      const wpn = (build.items || []).find((x) => x.slot === "weapon");
      if (wpn?.branch?.ofensiva) {
        const offDps = async () => dpsOf(await engine.calcXml(await xmlOf(build, game, rawTree, "ofensiva", build.skills?.boss?.name, await planOf(build, game, rawTree))));
        const alt = await offDps();
        const keep = wpn.branch.ofensiva;
        delete wpn.branch.ofensiva;
        if ((await offDps()) < alt) wpn.branch.ofensiva = keep;
      }
      onStep("Fechando atributos");
      const fixed = [];
      for (let i = 0; i < 3; i++) {
        const more = await fixAttributes(build, game, rawTree);
        if (!more.length) break;
        fixed.push(...more);
      }
      build.tuned = { ...(build.tuned || {}), bossTried: tried, measured: first.gains.size + gains.size, attributes: fixed };
      return { build, tuned: true };
    },
    async pobCode(build, game, rawTree, branchId) {
      let plan;
      try {
        plan = await planOf(build, game, rawTree);
      } catch {
        plan = { need: {}, main: mainAttr(game, build) };
      }
      const xml = await xmlOf(build, game, rawTree, branchId, build.skills?.boss?.name, plan);
      return deflateSync(Buffer.from(xml, "utf8"), { level: 9 }).toString("base64").replace(/\+/g, "-").replace(/\//g, "_");
    },
    async league() {
      const t = await trade();
      return t.pickCurrentLeague(await t.leagues());
    },
    async price(item, league, branchId) {
      const t = await trade();
      if (item.unique) {
        const r = await t.uniqueSearch(league, { name: item.unique.name, base: item.unique.base, rarity: "UNIQUE" });
        return { kind: "unique", name: item.unique.name, ...summary(r) };
      }
      if (!item.base) return { kind: "none", total: 0, listings: [] };
      const texts = (item.branch?.[branchId] || item.mods || []).map((m) => String(m).replace(/^\+(?=#)/, "")).filter((m) => m.includes("#"));
      if (!texts.length) {
        const r = await t.uniqueSearch(league, { base: item.base, rarity: "RARE" });
        return { kind: "base", ...summary(r) };
      }
      const r = await t.weightedSearch(league, { item: { base: item.base, rarity: "RARE" }, weights: texts.map((text) => ({ text, weight: 1 })) });
      return { kind: r.strategy === "base" ? "base" : "rare", strategy: r.strategy, note: r.strategyNote, unmatched: r.unmatched, ...summary(r) };
    },
  };
}

const ATTR_PT = { Str: "Força", Dex: "Destreza", Int: "Inteligência" };
const ATTR_KEYS = ["Str", "Dex", "Int"];

// Nós "+5 to any Attribute" do PoE2: o PoB2 só conta se o XML disser qual atributo (Overrides → AttributeOverride).
// plan.need = quanto falta de cada atributo sem esses nós; plan.main = atributo principal da classe (recebe a sobra).
function withAttributes(xml, rawTree, nodeIds, plan) {
  const attrs = nodeIds.filter((id) => rawTree?.nodes?.[id]?.k === "a");
  if (!attrs.length) return xml;
  const lists = { Str: [], Dex: [], Int: [] };
  const left = { ...(plan?.need || {}) };
  for (const id of attrs) {
    const [key, v] = ATTR_KEYS.map((k) => [k, left[k] || 0]).sort((a, b) => b[1] - a[1])[0];
    const to = v > 0 ? key : plan?.main || "Str";
    lists[to].push(id);
    left[to] = (left[to] || 0) - 5;
  }
  const tag = `<Overrides><AttributeOverride strNodes="${lists.Str.join(",")}" dexNodes="${lists.Dex.join(",")}" intNodes="${lists.Int.join(",")}"/></Overrides>`;
  return xml.replace("</Spec>", `${tag}</Spec>`);
}

function mainAttr(game, build) {
  const a = game.classes.find((c) => c.name === build.class?.name)?.attrs || {};
  const best = Object.entries(a).sort((x, y) => y[1] - x[1])[0]?.[0] || "str";
  return { str: "Str", dex: "Dex", int: "Int" }[best] || "Str";
}

function dpsOf(r) {
  const s = r.stats || {};
  const minion = /minion/i.test((r.skill?.types || []).join(" ")) || (s.MinionCombinedDPS || 0) > (s.CombinedDPS || 0);
  return minion ? s.MinionCombinedDPS || s.MinionTotalDPS || 0 : s.CombinedDPS || s.TotalDPS || 0;
}

function summary(r) {
  const prices = (r.listings || []).map((l) => l.price).filter((p) => p && p.amount > 0);
  const byCur = {};
  for (const p of prices) (byCur[p.currency] ||= []).push(p.amount);
  // Prefere exalted/divine (o que o jogador usa pra comparar); senão a moeda com mais anúncios.
  const rank = (c) => (c === "exalted" ? 2 : c === "divine" ? 1 : 0);
  const [currency, amounts] = Object.entries(byCur).sort((a, b) => rank(b[0]) - rank(a[0]) || b[1].length - a[1].length)[0] || [null, []];
  amounts.sort((a, b) => a - b);
  const q = (f) => amounts[Math.min(amounts.length - 1, Math.floor(f * amounts.length))];
  return {
    total: r.total || 0,
    url: r.url || null,
    currency,
    min: amounts.length ? amounts[0] : null,
    typical: amounts.length ? q(0.5) : null,
    max: amounts.length ? q(0.9) : null,
    seen: amounts.length,
  };
}

// --- build da Forja → build no formato do Codex (o pobxml.buildToXml do Codex monta o XML) ---

function treeNodeIds(game, className, names) {
  const owned = pathIds(game, className, names);
  const start = [...owned][0];
  owned.delete(start);
  return [...owned];
}

function ascNodeIds(rawTree, ascName, picked) {
  if (!rawTree || !ascName) return [];
  const nodes = new Map();
  for (const [key, n] of Object.entries(rawTree.nodes || {})) if (n.asc === ascName) nodes.set(Number(key), { id: Number(key), name: n.n, k: n.k, adj: [] });
  for (const [key, n] of Object.entries(rawTree.nodes || {})) {
    const a = nodes.get(Number(key));
    if (!a) continue;
    for (const e of n.e || []) {
      const b = nodes.get(Number(Array.isArray(e) ? e[0] : e));
      if (!b || a.adj.includes(b.id)) continue;
      a.adj.push(b.id);
      b.adj.push(a.id);
    }
  }
  if (!nodes.size) return [];
  const start = [...nodes.values()].find((n) => n.k === "as") || [...nodes.values()].sort((a, b) => b.adj.length - a.adj.length)[0];
  const lit = new Set([start.id]);
  for (const name of picked) {
    const target = [...nodes.values()].find((n) => n.name === name);
    if (!target || lit.has(target.id)) continue;
    const prev = new Map([...lit].map((id) => [id, null]));
    const queue = [...lit];
    for (let i = 0; i < queue.length && !prev.has(target.id); i++) {
      for (const nb of nodes.get(queue[i]).adj) {
        if (prev.has(nb)) continue;
        prev.set(nb, queue[i]);
        queue.push(nb);
      }
    }
    for (let cur = target.id; cur != null && !lit.has(cur); cur = prev.get(cur)) lit.add(cur);
  }
  lit.delete(start.id);
  return [...lit];
}

function toCodexBuild(build, game, rawTree, branchId, mainSkill) {
  const branch = branchId === "none" ? null : (build.branches || []).find((b) => b.id === branchId) || (build.branches || []).find((b) => b.id === "mista") || null;
  const names = [...(build.tree?.core || []), ...(branch?.nodes || [])];
  const mainIds = treeNodeIds(game, build.class?.name, names);
  // pontos de set de arma: a build usa uma arma só, então vão iguais no set I e no II (assim valem sempre)
  const wsNames = build.tree?.weaponSet || [];
  const mainSet = new Set(mainIds);
  const wsIds = wsNames.length ? treeNodeIds(game, build.class?.name, [...names, ...wsNames]).filter((id) => !mainSet.has(id)) : [];
  const nodes = [...mainIds, ...wsIds, ...ascNodeIds(rawTree, build.ascendancy?.name || build.class?.ascendancy, (build.ascendancy?.nodes || []).flatMap((n) => [n.name, ...(n.free || [])]))];

  const items = {};
  const slots = {};
  for (const it of build.items || []) {
    if (!it.base || !SLOT_POB[it.slot]) continue;
    const explicits = (it.branch?.[branch?.id] || it.mods || []).map((m) => it.refs?.[m] || fillMod(m)).filter(Boolean);
    const id = `forja-${it.slot}`;
    items[id] = { rarity: explicits.length ? "RARE" : "NORMAL", name: explicits.length ? `Forja ${it.label || it.slot}` : it.base, base: it.base, explicits };
    for (const s of SLOT_POB[it.slot]) slots[s] = id;
  }

  const gem = (name, support = false) => ({ name, support, level: support ? 1 : 20 });
  const group = (s, label) => (s?.name ? { label, gems: [gem(s.name), ...(s.supports || []).map((x) => gem(x.name, true))] } : null);
  const groups = [
    group(build.skills?.boss, "Boss"),
    build.skills?.clear?.name !== build.skills?.boss?.name ? group(build.skills?.clear, "Limpeza") : null,
    ...(build.skills?.combo || []).map((c) => ({ label: c.role || "Combo", gems: [gem(c.name)] })),
    ...(build.skills?.utility || []).map((u) => ({ label: "Utilidade", gems: [gem(u.name)] })),
    ...(build.skills?.spirit?.gems || []).map((sg) => ({ label: "Spirit", gems: [gem(sg.name), ...(sg.supports || []).map((x) => gem(x.name, true))] })),
  ].filter(Boolean);

  return {
    className: build.class?.name,
    ascendancy: build.ascendancy?.name || build.class?.ascendancy || null,
    level: CALC_LEVEL,
    mainSkill: mainSkill || build.skills?.boss?.name,
    specs: [{ nodes, sockets: [], ws: { 1: wsIds, 2: wsIds } }],
    activeSpec: 0,
    itemSets: [{ slots }],
    activeItemSet: 0,
    skillSets: [{ groups }],
    activeSkillSet: 0,
    items,
  };
}
