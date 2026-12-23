// O pacote do CraftedExile põe um mod só para as essências "de escolha", e ele está errado em quase toda base:
// - Enhancement: aparece sempre "Evasion and Energy Shield". O certo é a defesa que a própria base tem.
// - Infinite: aparece sempre Intelligence. O jogo diz "Strength, Dexterity or Intelligence" e ninguém publicou
//   como escolhe, então ela sai do planejador (que trataria como garantida) e fica só no Aprender.
export function fixEssences(g) {
  let fixed = 0;
  const lost = [];
  for (const [name, p] of Object.entries(g.pages)) {
    for (const n of Object.keys(p.ess)) {
      if (n.endsWith("Essence of the Infinite")) delete p.ess[n];
      else if (/^(Lesser |Greater )?Essence of Enhancement$/.test(n) && /EvasionAndEnergyShield/.test(g.mods[p.ess[n]].id)) {
        const cur = g.mods[p.ess[n]];
        const hit = p.pool.map(([i]) => i).find((i) => { const m = g.mods[i]; return m.r?.length === 1 && m.r[0][0] === cur.r[0][0] && m.r[0][1] === cur.r[0][1] && /^\{0\}% increased (Armour|Evasion|Energy Shield)/.test(m.t); });
        if (hit === undefined) lost.push(`${name}: ${n}`);
        else { if (p.ess[n] !== hit) fixed++; p.ess[n] = hit; }
      }
    }
  }
  return { fixed, lost };
}
