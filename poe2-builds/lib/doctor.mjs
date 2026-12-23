import { game } from "./gamedata.mjs";
import { stagesFromBuild, gearOf } from "./progression.mjs";
import { buildToXml, itemText } from "./pobxml.mjs";
import { engineStatus, calcXml, trySlots, addNodes } from "./engine.mjs";
import { gemCard, gemIdByName } from "./gems.mjs";

const ELE = [["Fire", "fogo"], ["Cold", "frio"], ["Lightning", "raio"]];
const HIT_TYPES = [["Physical", "físico"], ["Fire", "fogo"], ["Cold", "frio"], ["Lightning", "raio"], ["Chaos", "caos"]];
const RES_CAP = 75;
const SLOT_PT = { "Weapon 1": "Arma", "Weapon 2": "Mão secundária", Helmet: "Elmo", "Body Armour": "Peitoral", Gloves: "Luvas", Boots: "Botas", Amulet: "Amuleto", "Ring 1": "Anel 1", "Ring 2": "Anel 2", "Ring 3": "Anel 3", Belt: "Cinto" };
const SLOT_ART = { "Weapon 1": "a arma", "Weapon 2": "a mão secundária", Helmet: "o elmo", "Body Armour": "o peitoral", Gloves: "as luvas", Boots: "as botas", Amulet: "o amuleto", "Ring 1": "o anel 1", "Ring 2": "o anel 2", "Ring 3": "o anel 3", Belt: "o cinto" };
const slotPt = (s) => SLOT_PT[s] ?? s;

const n = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
export const dpsOf = (s = {}) => Math.max(n(s.FullDPS), n(s.CombinedDPS), n(s.TotalDPS), n(s.MinionFullDPS), n(s.MinionCombinedDPS), n(s.MinionTotalDPS));
const poolOf = (s = {}) => n(s.Life) + n(s.EnergyShield) + n(s.Ward);
const minHitOf = (s = {}) => {
  const v = HIT_TYPES.slice(0, 4).map(([k]) => s[`${k}MaximumHitTaken`]).filter((x) => typeof x === "number" && x > 0);
  return v.length ? Math.min(...v) : 0;
};
const resPts = (s = {}) => ELE.reduce((a, [k]) => a + Math.min(RES_CAP, n(s[`${k}Resist`])), 0);
const pctDelta = (a, b) => (a > 0 ? (b - a) / a : b > 0 ? 1 : 0);
const r1 = (v) => (Math.round(v * 10) / 10).toLocaleString("pt-BR");
const pctTxt = (v) => `${v >= 0 ? "+" : ""}${r1(v * 100)}%`;
const kfmt = (v) => (v >= 1e6 ? `${r1(v / 1e6)}M` : v >= 1e4 ? `${Math.round(v / 1e3)}k` : v >= 1e3 ? `${r1(v / 1e3)}k` : `${Math.round(v)}`);

export function gainOf(base, next, w = { dps: 1, ehp: 1, hit: 0.6, res: 1.2 }) {
  const g = {
    dps: pctDelta(dpsOf(base), dpsOf(next)),
    ehp: pctDelta(n(base.TotalEHP), n(next.TotalEHP)),
    hit: pctDelta(minHitOf(base), minHitOf(next)),
    res: resPts(next) - resPts(base),
    chaos: Math.min(RES_CAP, n(next.ChaosResist)) - Math.min(RES_CAP, n(base.ChaosResist)),
    life: n(next.Life) - n(base.Life),
    es: n(next.EnergyShield) - n(base.EnergyShield),
    move: n(next.EffectiveMovementSpeedMod) - n(base.EffectiveMovementSpeedMod),
  };
  // requisito que você cumpre hoje e deixaria de cumprir com a troca (ou que ficaria pior)
  const lack = (s, a, r) => Math.max(0, n(s[r]) - n(s[a]));
  const need = {};
  for (const [k, a, r] of [["str", "Str", "ReqStr"], ["dex", "Dex", "ReqDex"], ["int", "Int", "ReqInt"]]) {
    const d = Math.round(lack(next, a, r) - lack(base, a, r));
    if (d > 0) need[k] = d;
  }
  const sp = Math.round(Math.max(0, -n(next.SpiritUnreserved)) - Math.max(0, -n(base.SpiritUnreserved)));
  if (sp > 0) need.spirit = sp;
  if (Object.keys(need).length) g.need = need;
  g.score = Math.round((g.dps * w.dps + g.ehp * w.ehp + g.hit * w.hit + (g.res / RES_CAP) * w.res + (g.chaos / RES_CAP) * 0.4 * w.res + g.move * 0.8) * 1000) / 10;
  return g;
}

const gainText = (g) => {
  const parts = [];
  if (Math.abs(g.dps) >= 0.01) parts.push(`${pctTxt(g.dps)} dano`);
  if (Math.abs(g.ehp) >= 0.01) parts.push(`${pctTxt(g.ehp)} EHP`);
  if (Math.abs(g.hit) >= 0.02 && Math.abs(g.hit - g.ehp) > 0.02) parts.push(`${pctTxt(g.hit)} maior golpe`);
  if (g.res) parts.push(`${g.res > 0 ? "+" : ""}${Math.round(g.res)}% resistência`);
  if (Math.abs(g.move ?? 0) >= 0.01) parts.push(`${pctTxt(g.move)} movimento`);
  return parts.join(" · ");
};

const unesc = (s) => String(s ?? "").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const escAttr = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const gemName = (tag) => unesc(/\bnameSpec="([^"]*)"/.exec(tag)?.[1] ?? "");

const editGroups = (xml, mainName, fn) => {
  let hit = false;
  const out = xml.replace(/<Skill\b[^>]*>[\s\S]*?<\/Skill>/g, (block) => {
    const names = [...block.matchAll(/<Gem\b[^>]*>/g)].map((m) => gemName(m[0]));
    if (!names.includes(mainName)) return block;
    hit = true;
    return fn(block);
  });
  return hit ? out : null;
};

const setAttr = (tag, k, v) => (new RegExp(`\\b${k}="[^"]*"`).test(tag) ? tag.replace(new RegExp(`\\b${k}="[^"]*"`), `${k}="${v}"`) : tag.replace(/<Gem\b/, `<Gem ${k}="${v}"`));
const editGem = (block, name, fn) => block.replace(/<Gem\b[^>]*>/g, (tag) => (gemName(tag) === name ? fn(tag) : tag));

export const withGemLevel = (xml, main, level) => editGroups(xml, main, (b) => editGem(b, main, (t) => setAttr(t, "level", level)));
export const withoutGem = (xml, main, name) => editGroups(xml, main, (b) => editGem(b, name, (t) => setAttr(t, "enabled", "false")));
export const withGem = (xml, main, name, level = 1) => {
  const id = gemIdByName(name);
  const tag = `<Gem nameSpec="${escAttr(name)}"${id ? ` gemId="${escAttr(String(id).replace(/\/Gem\//i, "/Gems/"))}"` : ""} level="${level}" quality="0" enabled="true"/>`;
  return editGroups(xml, main, (b) => b.replace(/<\/Skill>$/, `${tag}</Skill>`));
};

export function stageList(build) {
  const st = stagesFromBuild(build);
  if (st.length) return st.map((s, i) => ({ idx: i, title: s.title, from: s.from, to: s.to }));
  return [{ idx: 0, title: build.title || "Build", from: 1, to: 100 }];
}

export function pickStage(build, level, override = null) {
  const list = stageList(build);
  if (override !== null && override !== undefined && list[override]) return { ...list[override], auto: false };
  let pick = list.filter((s) => s.from <= level && level <= s.to).at(-1) ?? list.filter((s) => s.from <= level).at(-1) ?? list[0];
  return { ...pick, auto: true };
}

const stageModel = (b, idx) => {
  const at = (arr, active) => (b.specs.length > 1 || b.itemSets.length > 1 || b.skillSets.length > 1 ? Math.min(idx, arr.length - 1) : active);
  const spec = b.specs[at(b.specs, b.activeSpec)] ?? { nodes: [] };
  const setIdx = at(b.itemSets, b.activeItemSet);
  const ss = b.skillSets[at(b.skillSets, b.activeSkillSet)] ?? { groups: [] };
  return { spec, gear: gearOf(b, setIdx), groups: ss.groups ?? [] };
};

const meModel = (me) => ({ spec: me.specs[me.activeSpec] ?? { nodes: [] }, gear: gearOf(me), groups: me.skillSets[me.activeSkillSet]?.groups ?? [] });

const mainGroupOf = (groups, skill) => groups.find((g) => g.gems.some((x) => x.name === skill && !x.support)) ?? null;
const supportsOf = (g) => (g?.gems ?? []).filter((x) => x.support && x.enabled !== false).map((x) => x.name);
const activesOf = (groups) => [...new Set(groups.filter((g) => g.enabled !== false).flatMap((g) => g.gems.filter((x) => !x.support && x.enabled !== false).map((x) => x.name)))];

const refMaxHit = (lv) => (lv < 40 ? 600 + lv * 30 : lv < 65 ? lv * 45 : lv * 68);

const NODE_KIND = (nd) => (nd.asc ? "ascendência" : nd.k === "k" ? "keystone" : "notável");

export async function diagnose({ build, me, stageOverride = null, level = null }) {
  const lv = level ?? me.level ?? 1;
  const stage = pickStage(build, lv, stageOverride);
  const stages = stageList(build);
  const tree = game().tree;
  const out = { level: lv, stage, stages, engine: { used: false, installed: engineStatus().installed, error: null }, me: null, guide: null, findings: [], steps: [], nodes: [], gear: [], gems: null, clear: null };

  const g = stageModel(build, stage.idx);
  const m = meModel(me);
  const mainSkill = build.mainSkill;
  const myMain = mainGroupOf(m.groups, mainSkill) ? mainSkill : me.mainSkill;
  const usesMain = !!mainGroupOf(m.groups, mainSkill);

  let ms = me.stats ?? {};
  let gs = build.stats ?? {};
  let meXml = null;
  if (out.engine.installed) {
    try {
      // o motor mede o DPS do grupo principal do XML: tem que ser a skill da build, senão
      // trocar suporte/nível dela não muda nada ("quase nada" em tudo)
      meXml = buildToXml({ ...me, mainSkill: myMain });
      const guideXml = buildToXml({ ...build, stageLevel: lv }, stage.idx);
      const a = await calcXml(meXml);
      const b = await calcXml(guideXml);
      ms = a.stats;
      gs = b.stats;
      out.engine.used = true;
      out.engine.mySkill = a.skill;
      out.engine.guideSkill = b.skill;
      out.engine.warnings = [...(a.warnings ?? []), ...(b.warnings ?? []).map((w) => `guia: ${w}`)];
    } catch (e) {
      out.engine.error = e.message;
      meXml = null;
    }
  }
  const pick = (s) => ({ dps: dpsOf(s), life: n(s.Life), es: n(s.EnergyShield), pool: poolOf(s), ehp: n(s.TotalEHP), minHit: minHitOf(s), res: Object.fromEntries([...ELE, ["Chaos"]].map(([k]) => [k.toLowerCase(), s[`${k}Resist`] ?? null])), hits: Object.fromEntries(HIT_TYPES.map(([k]) => [k.toLowerCase(), s[`${k}MaximumHitTaken`] ?? null])), move: s.EffectiveMovementSpeedMod ?? null, spiritFree: s.SpiritUnreserved ?? null });
  out.me = pick(ms);
  out.guide = pick(gs);
  const haveGuide = Object.keys(gs).length > 0;
  const F = out.findings;

  const resGaps = [];
  for (const [k, pt] of ELE) {
    const v = ms[`${k}Resist`];
    if (v === undefined || v >= RES_CAP) continue;
    resGaps.push({ k, pt, v: Math.round(v), gap: Math.round(RES_CAP - v) });
  }
  if (resGaps.length) {
    const worst = Math.max(...resGaps.map((x) => x.gap));
    const early = lv < 45;
    const sev = early ? Math.min(0.5, worst / 60) : worst >= 30 ? 1 : worst >= 15 ? 0.8 : 0.55;
    F.push({ id: "res", area: "defesa", sev, title: `Resistências abaixo de 75%: ${resGaps.map((x) => `${x.pt} ${x.v}%`).join(", ")}`, fix: `Suba as resistências até 75%: faltam ${resGaps.map((x) => `${x.gap}% de ${x.pt}`).join(", ")}`, detail: `${early ? "Ainda é campanha, dá pra ir aos poucos." : "É o que mais mata em mapa: com resistência baixa, um golpe só já basta."} O kit procura no trade as peças baratas que fecham a conta.`, gaps: resGaps, action: { type: "kit" } });
  }
  if (ms.ChaosResist !== undefined && lv >= 65) {
    const want = Math.max(0, Math.min(RES_CAP, n(gs.ChaosResist)));
    const v = ms.ChaosResist;
    if (v < 0 || v < want - 20) F.push({ id: "res-chaos", area: "defesa", sev: v < -10 ? 0.6 : 0.4, title: `Resistência a caos em ${Math.round(v)}%`, fix: `Suba a resistência a caos: você tem ${Math.round(v)}%`, detail: `Caos negativo pesa em mapas com veneno e em chefes. ${want ? `O guia nessa etapa tem ${Math.round(want)}%.` : "Busque ao menos 0%."}`, mine: Math.round(v), target: Math.max(0, want), unit: "%", action: { type: "kit" } });
  }
  const myHit = minHitOf(ms);
  if (myHit) {
    const weakest = HIT_TYPES.slice(0, 4).map(([k, pt]) => ({ k, pt, v: n(ms[`${k}MaximumHitTaken`]) })).filter((x) => x.v > 0).sort((a, b) => a.v - b.v)[0];
    const ref = refMaxHit(lv);
    const gHit = haveGuide ? n(gs[`${weakest.k}MaximumHitTaken`]) : 0;
    const ratio = Math.min(weakest.v / ref, gHit ? weakest.v / gHit : 9);
    if (ratio < 0.85) {
      const why = [];
      if (weakest.k === "Physical" && n(ms.PhysicalDamageReduction) < 20) why.push(`só ${Math.round(n(ms.PhysicalDamageReduction))}% de redução física (armadura)`);
      if (weakest.k !== "Physical" && n(ms[`${weakest.k}Resist`]) < RES_CAP) why.push(`resistência a ${weakest.pt} abaixo de 75%`);
      if (haveGuide && poolOf(ms) < poolOf(gs) * 0.8) why.push(`vida+ES ${kfmt(poolOf(ms))} contra ${kfmt(poolOf(gs))} do guia`);
      F.push({ id: "max-hit", area: "defesa", sev: ratio < 0.5 ? 0.95 : ratio < 0.7 ? 0.75 : 0.5, title: `Um golpe de ${weakest.pt} acima de ${kfmt(weakest.v)} te mata`, fix: `Aguente golpes maiores: hoje ${kfmt(weakest.v)} de dano de ${weakest.pt} te mata de uma vez`, detail: `${why.length ? `Por causa de ${why.join(" e ")}. ` : ""}Mire em ${kfmt(Math.max(ref, gHit))}${gHit > ref ? ", o que o guia aguenta nesta etapa" : " (referência do Codex pro seu nível)"}.`, mine: Math.round(weakest.v), target: Math.round(Math.max(ref, gHit)), action: { type: "hunt" } });
    }
  }
  if (haveGuide && poolOf(gs) > 0) {
    const ratio = poolOf(ms) / poolOf(gs);
    if (ratio < 0.8) F.push({ id: "pool", area: "defesa", sev: ratio < 0.55 ? 0.8 : 0.5, title: `Vida + Energy Shield em ${Math.round(ratio * 100)}% do guia`, fix: "Junte mais vida e Energy Shield", detail: `Você tem ${kfmt(n(ms.Life))} de vida${n(ms.EnergyShield) ? ` e ${kfmt(n(ms.EnergyShield))} de ES` : ""}; o guia nessa etapa tem ${kfmt(n(gs.Life))}${n(gs.EnergyShield) ? ` e ${kfmt(n(gs.EnergyShield))} de ES` : ""}.`, mine: Math.round(poolOf(ms)), target: Math.round(poolOf(gs)), action: { type: "hunt" } });
  }
  if (out.engine.used) {
    const rec = n(ms.LifeRegenRecovery) + n(ms.LifeLeechGainRate) + n(ms.LifeRecoup) + n(ms.LifeOnHitRate) + (n(ms.EnergyShield) > n(ms.Life) ? n(ms.EnergyShieldRecharge) * 0.3 + n(ms.EnergyShieldRegenRecovery) : n(ms.EnergyShieldRegenRecovery));
    const pool = Math.max(1, poolOf(ms));
    const gRec = n(gs.LifeRegenRecovery) + n(gs.LifeLeechGainRate) + n(gs.LifeRecoup) + n(gs.LifeOnHitRate) + (n(gs.EnergyShield) > n(gs.Life) ? n(gs.EnergyShieldRecharge) * 0.3 + n(gs.EnergyShieldRegenRecovery) : n(gs.EnergyShieldRegenRecovery));
    if (lv >= 40 && rec / pool < 0.02 && (gRec / Math.max(1, poolOf(gs)) > rec / pool * 1.5 || rec === 0)) F.push({ id: "recovery", area: "defesa", sev: 0.55, title: rec ? `Recuperação baixa: ${kfmt(rec)}/s` : "Sem recuperação contínua de vida", fix: "Arrume um jeito de recuperar vida no meio da luta", detail: `Fora o frasco, você recupera ${r1((rec / pool) * 100)}% da vida por segundo${gRec ? `; o guia recupera ${kfmt(gRec)}/s` : ""}. Regeneração, leech ou recoup fazem você sobreviver a vários golpes médios em sequência.`, action: { type: "hunt" } });
    const layers = [n(ms.EvadeChance) >= 25, n(ms.PhysicalDamageReduction) >= 20, n(ms.EffectiveBlockChance ?? ms.BlockChance) >= 15, n(ms.DeflectChance) >= 15].filter(Boolean).length;
    if (lv >= 55 && layers === 0) F.push({ id: "layers", area: "defesa", sev: 0.45, title: "Nenhuma camada de mitigação", fix: "Escolha uma camada de defesa: armadura, evasão ou bloqueio", detail: `Evasão ${Math.round(n(ms.EvadeChance))}%, redução física ${Math.round(n(ms.PhysicalDamageReduction))}%, bloqueio ${Math.round(n(ms.BlockChance))}%, deflexão ${Math.round(n(ms.DeflectChance))}%. Hoje tudo que te acerta entra cheio. Troque peças pelas da defesa que a sua árvore já melhora.`, action: { type: "hunt" } });
  }
  if (typeof ms.SpiritUnreserved === "number" && ms.SpiritUnreserved < 0) F.push({ id: "spirit", area: "geral", sev: 0.8, title: `Spirit estourado em ${Math.abs(Math.round(ms.SpiritUnreserved))}`, fix: `Faltam ${Math.abs(Math.round(ms.SpiritUnreserved))} de Spirit: desligue uma aura ou consiga mais`, detail: "Sem Spirit pra todas, alguma aura, companheiro ou buff está desligado no jogo. Spirit vem de amuleto, peitoral e cetro.", action: { type: "gems" } });
  const attrGaps = [["Str", "ReqStr", "Força"], ["Dex", "ReqDex", "Destreza"], ["Int", "ReqInt", "Inteligência"]].map(([k, req, pt]) => ({ pt, gap: Math.round(n(ms[req]) - n(ms[k])) })).filter((x) => x.gap > 0);
  if (attrGaps.length) F.push({ id: "attr", area: "geral", sev: 0.85, title: `Atributo abaixo do requisito: ${attrGaps.map((x) => `faltam ${x.gap} de ${x.pt}`).join(", ")}`, fix: `Falta atributo pra usar o que você tem: ${attrGaps.map((x) => `${x.gap} de ${x.pt}`).join(", ")}`, detail: "Item ou gema sem o requisito não funciona. Nós de +5 na árvore, anel ou amuleto resolvem barato.", action: { type: "tree" } });
  if (ms.EffectiveMovementSpeedMod !== undefined && lv >= 45 && ms.EffectiveMovementSpeedMod < 1.2) F.push({ id: "move", area: "clear", sev: 0.4, title: `Velocidade de movimento ${pctTxt(ms.EffectiveMovementSpeedMod - 1)}`, fix: `Troque a bota por uma de 25% ou mais de movimento (você tem ${pctTxt(ms.EffectiveMovementSpeedMod - 1)})`, detail: "Andar mais rápido limpa mais mapa por hora e tira você de cima dos golpes.", action: { type: "hunt", slot: "Boots" } });

  const myDps = dpsOf(ms);
  const gDps = dpsOf(gs);
  if (!usesMain) F.push({ id: "main-skill", area: "dano", sev: 0.7, title: `Você não usa ${mainSkill}`, fix: `Troque pra ${mainSkill}, a skill principal do guia`, detail: `A sua parece ser ${me.mainSkill || "outra"}. Enquanto forem diferentes, a comparação de dano é aproximada.`, action: { type: "gems" } });
  if (gDps && myDps && usesMain) {
    const ratio = myDps / gDps;
    if (ratio < 0.65) F.push({ id: "dps", area: "dano", sev: ratio < 0.35 ? 0.85 : 0.6, title: `Dano em ${Math.round(ratio * 100)}% do guia na mesma etapa`, fix: `Seu dano está em ${Math.round(ratio * 100)}% do guia nesta etapa`, detail: `Você faz ${kfmt(myDps)} de DPS; o guia no seu nível, ${kfmt(gDps)}. Comece pela arma, pelo nível da gema e pelos suportes.`, action: { type: "hunt", slot: "Weapon 1" }, mine: Math.round(myDps), target: Math.round(gDps) });
  }

  // sem DPS calculado não dá pra dizer que o dano "está em dia"
  out.noDps = !myDps;
  if (out.engine.used && !myDps) F.push({ id: "no-dps", area: "dano", sev: 0.3, title: "Dano não calculado", fix: "O motor não conseguiu medir seu dano", detail: `${m.gear["Weapon 1"] ? `${myMain} não funciona com a arma que veio na importação, ou o Path of Building ainda não calcula essa skill.` : "Seu personagem veio sem arma."} Confira a arma e a skill principal no Path of Building e importe de novo.`, action: { type: "me" } });

  const myTags = gemCard(myMain).tags.map((t) => String(t).toLowerCase());
  const guideActives = activesOf(g.groups);
  const myActives = activesOf(m.groups);
  const aoe = myTags.some((t) => /aoe|area|projectile|chain|nova|cascade|orb/.test(t));
  out.clear = { skill: myMain, tags: gemCard(myMain).tags, aoe, guideExtra: guideActives.filter((x) => !myActives.includes(x)).slice(0, 6) };
  if (!aoe) F.push({ id: "clear", area: "clear", sev: 0.35, title: `${myMain} é de alvo único`, fix: `${myMain} acerta um alvo por vez: use algo em área pra limpar`, detail: `${out.clear.guideExtra.length ? ` O guia também usa: ${out.clear.guideExtra.join(", ")}.` : " Suportes de área/projétil ou uma segunda skill de clear ajudam."}` });

  const steps = out.steps;
  const wDef = Math.max(...F.filter((f) => f.area === "defesa").map((f) => f.sev), 0);
  const weights = { dps: wDef >= 0.75 ? 0.8 : 1.1, ehp: wDef >= 0.75 ? 1.5 : 1, hit: wDef >= 0.75 ? 0.9 : 0.5, res: 1.3 };
  out.weights = weights;

  if (meXml) {
    const meStats = ms;
    try {
      const myNodes = new Set(m.spec.nodes ?? []);
      const cand = (g.spec.nodes ?? []).filter((id) => !myNodes.has(id)).map((id) => [id, tree.nodes[id]]).filter(([, nd]) => nd && (nd.k === "n" || nd.k === "k" || (nd.asc && nd.k !== "s"))).slice(0, 40);
      if (cand.length) {
        const r = await addNodes(meXml, cand.map(([id]) => id));
        out.nodes = cand.map(([id, nd]) => {
          const st = r.results[String(id)];
          if (!st) return null;
          const gain = gainOf(meStats, st, weights);
          return { id, name: nd.n, kind: NODE_KIND(nd), asc: !!nd.asc, stats: nd.s ?? [], gain };
        }).filter(Boolean).sort((a, b) => b.gain.score - a.gain.score);
      }
    } catch (e) {
      out.engine.error ??= e.message;
    }
    try {
      const texts = [];
      const slots = [];
      const meta = [];
      for (const [slot, it] of Object.entries(g.gear)) {
        if (/Flask|Charm|Swap|Set 3|Coin|^(Arm|Leg) \d/i.test(slot)) continue;
        const mine = m.gear[slot];
        if (mine && it.rarity === "UNIQUE" && mine.name === it.name) continue;
        const t = itemText(it);
        if (!t) continue;
        texts.push(t);
        slots.push(slot);
        meta.push({ slot, name: it.name, base: it.base, rarity: it.rarity, partial: !!it.fromGuide && it.rarity !== "UNIQUE", levelReq: it.levelReq ?? 0, mine: mine ? { name: mine.name, base: mine.base, rarity: mine.rarity } : null });
      }
      if (texts.length) {
        const r = await trySlots(meXml, texts, slots);
        out.gear = meta.map((x, i) => (r.results[i]?.stats ? { ...x, gain: gainOf(meStats, r.results[i].stats, weights) } : null)).filter(Boolean).sort((a, b) => b.gain.score - a.gain.score);
      }
    } catch (e) {
      out.engine.error ??= e.message;
    }
    if (usesMain && myDps) {
      try {
        const gm = mainGroupOf(g.groups, mainSkill);
        const mm = mainGroupOf(m.groups, mainSkill);
        const mine = supportsOf(mm);
        const want = supportsOf(gm).filter((s) => !mine.includes(s));
        const gemsOut = { have: [], missing: [], level: null };
        for (const s of mine) {
          const x = withoutGem(meXml, mainSkill, s);
          if (!x) continue;
          const st = (await calcXml(x)).stats;
          gemsOut.have.push({ name: s, worth: gainOf(st, meStats, weights) });
        }
        for (const s of gm ? want.slice(0, 6) : []) {
          const lvGem = gm.gems.find((x) => x.name === s)?.level ?? 1;
          const x = withGem(meXml, mainSkill, s, lvGem);
          if (!x) continue;
          const st = (await calcXml(x)).stats;
          gemsOut.missing.push({ name: s, gain: gainOf(meStats, st, weights) });
        }
        const myLevel = mm.gems.find((x) => x.name === mainSkill)?.level ?? 1;
        const gLevelRaw = gm?.gems.find((x) => x.name === mainSkill);
        const target = Math.min(20, gLevelRaw && !gLevelRaw.guessed ? gLevelRaw.level : lv >= 65 ? 20 : Math.max(1, Math.floor(lv / 3.3)));
        if (myLevel < target) {
          const x = withGemLevel(meXml, mainSkill, target);
          if (x) gemsOut.level = { name: mainSkill, from: myLevel, to: target, gain: gainOf(meStats, (await calcXml(x)).stats, weights) };
        }
        gemsOut.have.sort((a, b) => a.worth.score - b.worth.score);
        gemsOut.missing.sort((a, b) => b.gain.score - a.gain.score);
        out.gems = gemsOut;
      } catch (e) {
        out.engine.error ??= e.message;
      }
    }
  }

  if (!out.engine.used) {
    const myNodes = new Set(m.spec.nodes ?? []);
    const miss = (g.spec.nodes ?? []).filter((id) => !myNodes.has(id)).map((id) => tree.nodes[id]).filter((nd) => nd && (nd.k === "n" || nd.k === "k"));
    if (miss.length) steps.push({ area: "árvore", cost: "pontos de passiva", title: `${miss.length} notáveis do guia que você ainda não tem`, detail: miss.slice(0, 6).map((x) => x.n).join(", ") + (miss.length > 6 ? "…" : ""), action: { type: "tree" }, score: 20 });
    if (usesMain) {
      const want = supportsOf(mainGroupOf(g.groups, mainSkill)).filter((s) => !supportsOf(mainGroupOf(m.groups, mainSkill)).includes(s));
      if (want.length) steps.push({ area: "dano", cost: "gema de suporte", title: `Suportes do guia que faltam em ${mainSkill}`, detail: want.join(", "), action: { type: "gems" }, score: 22 });
    }
  }

  const crit = F.filter((f) => f.sev >= 0.75).sort((a, b) => b.sev - a.sev);
  for (const f of crit) steps.push({ area: f.area, urgent: true, title: f.fix ?? f.title, detail: f.detail, action: f.action, score: 1000 * f.sev });
  if (out.nodes.length) {
    const top = out.nodes.filter((x) => x.gain.score > 1).slice(0, 4);
    if (top.length) steps.push({ area: "árvore", cost: "pontos de passiva", title: `Pegue estas passivas do guia: ${top.map((x) => x.name).join(", ")}`, detail: "São as que mais rendem no seu personagem. O ganho ao lado é o da primeira, sem contar o caminho até ela.", gain: top[0].gain, action: { type: "tree", nodes: top.map((x) => x.id) }, score: top.reduce((a, x) => a + x.gain.score, 0) * 1.4 });
  }
  if (out.gems?.level && out.gems.level.gain.score > 2) steps.push({ area: "dano", cost: "gema", title: `Suba ${out.gems.level.name} do nível ${out.gems.level.from} pro ${out.gems.level.to}`, detail: "Use uma gema de skill sem lapidar do nível certo.", gain: out.gems.level.gain, action: { type: "gems" }, score: out.gems.level.gain.score * 1.3 });
  if (out.gems?.missing?.length) {
    const best = out.gems.missing[0];
    const weakest = out.gems.have[0];
    const swap = out.gems.have.find((x) => x.worth.score > 0.5 && x.worth.score < best.gain.score * 0.6);
    if (best.gain.score > 2) steps.push({ area: "dano", cost: "gema de suporte", title: swap ? `Troque o suporte ${swap.name} por ${best.name}` : `Coloque o suporte ${best.name} em ${mainSkill}`, detail: swap ? `Hoje ${swap.name} rende ${gainText(swap.worth) || "quase nada"}.` : "Sem encaixe livre? Troque o suporte que menos rende (veja a lista abaixo).", gain: best.gain, action: { type: "gems" }, score: (best.gain.score - (swap ? swap.worth.score : 0)) * 1.3 });
  }
  for (const x of out.gear.filter((x) => x.gain.score > 3).slice(0, 4)) {
    steps.push({ area: x.gain.dps > x.gain.ehp ? "dano" : "defesa", cost: "trade", title: `Troque ${SLOT_ART[x.slot] ?? slotPt(x.slot)} por algo como ${x.name}`, detail: [x.base && x.base !== x.name ? `Base ${x.base}.` : "", x.partial ? "Ganho estimado: o guia só descreve os mods principais." : "", x.levelReq > lv ? `Pede nível ${x.levelReq}; a busca traz versões que você já pode usar.` : ""].filter(Boolean).join(" ") || "Ganho calculado com o item no lugar do seu.", gain: x.gain, action: { type: "hunt", slot: x.slot }, score: x.gain.score });
  }
  for (const f of F.filter((f) => f.sev < 0.75)) steps.push({ area: f.area, title: f.fix ?? f.title, detail: f.detail, action: f.action, score: f.sev * 25 });
  steps.sort((a, b) => b.score - a.score);

  const defense = Math.max(0, ...F.filter((f) => f.area === "defesa").map((f) => f.sev));
  const offense = Math.max(0, ...F.filter((f) => f.area === "dano").map((f) => f.sev));
  const grade = (v) => (v >= 0.75 ? "bad" : v >= 0.45 ? "warn" : "ok");
  // defesa genérica sem slot: aponta a peça que mais aumenta o golpe que você aguenta
  const bestDef = [...out.gear].sort((a, b) => b.gain.hit + b.gain.ehp - a.gain.hit - a.gain.ehp)[0];
  if (bestDef && bestDef.gain.ehp + bestDef.gain.hit > 0.02) for (const st of steps) if (st.action?.type === "hunt" && !st.action.slot) st.action = { type: "hunt", slot: bestDef.slot };
  const gearSlots = new Set();
  out.steps = steps.filter((st) => !(st.cost === "trade" && gearSlots.has(st.action.slot)) && (st.cost !== "trade" || gearSlots.add(st.action.slot))).slice(0, 10);
  out.verdict = { defense: grade(defense), offense: offense < 0.45 && (out.noDps || !gDps) ? "none" : grade(offense) };
  if (!Object.keys(ms).length) out.verdict.defense = "none";
  F.sort((a, b) => b.sev - a.sev);
  return out;
}

export function rankListings(base, list, weights) {
  return list.map((x) => (x.stats ? gainOf(base, x.stats, weights) : null));
}
