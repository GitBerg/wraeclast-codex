const has = (re, text) => re.test(text);

export function inferTags(build) {
  const tags = [];
  const add = (id, label, why) => {
    if (!tags.some((t) => t.id === id)) tags.push({ id, label, why });
  };
  const s = build.stats ?? {};
  const st = new Set(build.mainSkillTags ?? []);
  const type = build.mainSkillType ?? "";
  const text = [build.notes, build.title, ...build.specs.map((x) => x.title), ...build.itemSets.map((x) => x.title), ...build.skillSets.map((x) => x.title)].join(" \n ").toLowerCase();
  const set = build.itemSets[build.activeItemSet] ?? { slots: {} };
  const gear = Object.entries(set.slots).filter(([slot]) => !/flask|charm/i.test(slot)).map(([, id]) => build.items[id]).filter(Boolean);
  const uniques = gear.filter((i) => i.rarity === "UNIQUE").length;
  const dps = s.CombinedDPS || s.FullDPS || s.TotalDPS || 0;
  const ehp = s.TotalEHP || 0;
  const ms = s.EffectiveMovementSpeedMod || 1;
  const area = st.has("area") || st.has("chaining") || st.has("nova") || st.has("projectile");
  const multiStage = build.specs.length > 1 || build.itemSets.length > 1;

  if (has(/league ?start|starter|budget|cheap|barat|iniciante|day ?1/, text)) add("starter", "League Starter", "descrito como starter nas notas");
  else if (uniques <= 2 && build.level <= 95) add("starter", "League Starter", `poucos únicos no equipamento (${uniques})`);

  if (has(/end ?game|pinnacle|uber|t4|tier 4|mirror|endgame/, text) || build.level >= 90) add("endgame", "End Game", build.level >= 90 ? `nível ${build.level}` : "notas falam de endgame");

  const bossText = has(/boss|single.?target|pinnacle|uber|arbiter/, text);
  if (bossText || (dps >= 1_500_000 && !area) || (dps >= 3_000_000)) add("boss", "Boss Rush", bossText ? "notas falam de chefes" : `DPS alto (${Math.round(dps / 1000)}k)`);

  const mapText = has(/map(ping)?|clear|speed ?farm|juic/, text);
  if (mapText || area || ms >= 1.35) add("map", "Map Clear", mapText ? "notas falam de mapas/clear" : area ? "skill principal em área/projétil" : `velocidade de movimento ${Math.round((ms - 1) * 100)}%`);

  if (multiStage || has(/level(l)?ing|campaign|campanha|act \d|ato \d/, text)) add("leveling", "Leveling", multiStage ? "build com várias etapas de árvore/itens" : "notas falam de leveling");

  if (ehp >= 35000) add("tanky", "Tanky", `EHP ${Math.round(ehp / 1000)}k`);
  else if (ehp && ehp < 15000 && build.level >= 85) add("glass", "Glass Cannon", `EHP ${Math.round(ehp / 1000)}k`);

  if (uniques === 0) add("ssf", "SSF Friendly", "sem itens únicos");
  else if (uniques >= 6) add("caro", "Caro", `${uniques} itens únicos`);

  if (type === "Minion" || st.has("minion")) add("minion", "Minions", "skill principal de minion");
  else if (type === "Spell" || st.has("spell")) add("spell", "Caster", "skill principal é magia");
  else if (type === "Attack" || st.has("attack")) add(st.has("melee") ? "melee" : "ranged", st.has("melee") ? "Melee" : "Ranged", "skill principal é ataque");
  if (st.has("totem") || type === "Totem") add("totem", "Totem", "usa totem");
  if (st.has("trap") || type === "Trap") add("trap", "Trap", "usa armadilha");

  if (s.LifeUnreserved <= 1 || s.Life <= 1) add("ci", "Energy Shield / CI", "vida 1");
  return tags;
}
