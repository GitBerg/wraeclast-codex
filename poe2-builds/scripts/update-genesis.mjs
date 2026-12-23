// Gera data/juice/genesis.json (Genesis Tree) a partir do export do client: posição, ligação e efeito de cada nó.
// Uso: node scripts/update-genesis.mjs [BrequelTree.json]   (sem caminho: baixa do RePoE)
// O export não traz o texto dos efeitos: a tabela abaixo segue o poe2db (client 1.0).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAW = "https://raw.githubusercontent.com/repoe-fork/poe2/master";
const src = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : await fetch(`${RAW}/data/passive_skill_trees/BrequelTree.json`).then((r) => { if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`); return r.json(); });
const version = process.argv[3] ?? (await fetch(`${RAW}/exported-version.txt`).then((r) => r.text()).catch(() => "")).trim();

const lvl = (en, pt) => [`${en} Modifiers on Birthed Items have Minimum Modifier Level #`, `${pt}: só saem mods de nível # pra cima.`];
const lucky = (en, pt) => [`${en}Modifiers on Birthed Items roll their values an additional # times, keeping the highest value`, `${pt}: o número é sorteado # vezes a mais e fica o maior.`];
const more = (en, pt) => [`#% increased chance to Birth ${en}`, `${pt}: #% mais chance de nascer.`];
const amu = (n) => [`Birthed Items have #% increased chance to be ${n} Amulets`, `${n} Amulet: #% mais chance de nascer.`];
const base = (n) => [`Birthed Items have #% chance to be ${n}`, `#% de chance de nascer ${n}.`];
const no = (en, pt) => [`Cannot Birth ${en}`, `Não nasce mais ${pt}.`];
const noMod = (en, pt) => [`Birthed Items cannot have ${en} Modifiers`, `Nunca vem com mod de ${pt}.`];
const has = (en, pt) => [`Birthed Items always have ${en} Modifier`, `Sempre vem com um mod de ${pt}.`];
const twin = (en, pt) => [`Birth an additional item of the same type when Birthing ${en}`, `Nasceu ${pt}? Vem outro igual junto.`];
const T = {
  "additional_item_chance_%": ["#% Surpassing chance to Birth an additional Item", "#% de chance de nascer um item a mais. Passando de 100%, pode vir mais de um."],
  "16_to_24_additional_splinters_chance_%": ["#% chance to Birth 16 to 24 additional Breach Splinters when Birthing Breach Splinters", "Nasceu Breach Splinter? #% de chance de vir de 16 a 24 a mais."],
  "absent_amulet_chance_+%": amu("Absent"), "lament_amulet_chance_+%": amu("Lament"), "portent_amulet_chance_+%": amu("Portent"),
  "additional_catalyst_different_type_chance_%": ["#% Surpassing chance to Birth an additional Catalyst of a different type when Birthing Catalysts", "Nasceu catalisador? #% de chance de vir outro, de tipo diferente."],
  "additional_catalyst_same_type_chance_%": ["#% Surpassing chance to Birth an additional Catalyst of the same type when Birthing Catalysts", "Nasceu catalisador? #% de chance de vir outro igual."],
  "additional_jewel_catalyst_different_type_chance_%": ["#% Surpassing chance to Birth an additional Jewel Catalyst of a different type when Birthing Jewel Catalysts", "O mesmo vale pros catalisadores de joia: #%."],
  "additional_jewel_catalyst_same_type_chance_%": ["#% Surpassing chance to Birth an additional Jewel Catalyst of the same type when Birthing Jewel Catalysts", "O mesmo vale pros catalisadores de joia: #%."],
  "caster_modifier_value_lucky_rolls_+": lucky("Caster ", "Mods de magia"), "minion_modifier_value_lucky_rolls_+": lucky("Minion ", "Mods de lacaio"), "modifier_value_lucky_rolls_+": lucky("", "Todos os mods"), "prefix_modifier_value_lucky_rolls_+": lucky("Prefix ", "Prefixos"), "suffix_modifier_value_lucky_rolls_+": lucky("Suffix ", "Sufixos"),
  "catalyst_chance_%": ["#% chance for Birthed Currency to be a Catalyst", "#% de chance de a moeda nascer catalisador."],
  "chaos_orb_chance_+%": more("Chaos Orbs", "Chaos Orb"), "vaal_orb_chance_+%": more("Vaal Orbs", "Vaal Orb"), "divine_orb_chance_+%": more("Divine Orbs", "Divine Orb"), "exalted_orb_chance_+%": more("Exalted Orbs", "Exalted Orb"), "jewellers_orb_chance_+%": more("Jeweller's Orbs", "Jeweller's Orb"), "orb_of_alchemy_chance_+%": more("Orbs of Alchemy", "Orb of Alchemy"), "orb_of_anunulment_chance_+%": more("Orbs of Annulment", "Orb of Annulment"), "orb_of_augmentation_chance_+%": more("Orbs of Augmentation", "Orb of Augmentation"), "orb_of_transmutation_chance_+%": more("Orbs of Transmutation", "Orb of Transmutation"), "regal_orb_chance_+%": more("Regal Orbs", "Regal Orb"), "quality_currency_chance_+%": more("Quality Currency", "Moeda de qualidade"),
  minimum_armour_modifier_level: lvl("Armour", "Armadura"), minimum_attribute_modifier_level: lvl("Attribute", "Atributos"), minimum_caster_crit_modifier_levela: lvl("Caster Critical", "Crítico de magia"), minimum_caster_modifier_levela: lvl("Caster", "Magia"), minimum_caster_prefix_modifier_levela: lvl("Caster Prefix", "Prefixos de magia"), minimum_caster_speed_modifier_levela: lvl("Caster Speed", "Velocidade de magia"), minimum_caster_suffix_modifier_levela: lvl("Caster Suffix", "Sufixos de magia"), minimum_chaos_resistance_modifier_levelb: lvl("Chaos Resistance", "Resistência a caos"), minimum_charm_modifier_level: lvl("Charm", "Charms"), minimum_cold_resistance_modifier_level: lvl("Cold Resistance", "Resistência a frio"), minimum_damage_modifier_level: lvl("Damage", "Dano"), minimum_defence_modifier_levela: lvl("Armour, Evasion and Energy Shield", "Defesas"), minimum_dexterity_modifier_level: lvl("Dexterity", "Destreza"), minimum_energy_shield_modifier_level: lvl("Energy Shield", "Energy Shield"), minimum_evasion_modifier_level: lvl("Evasion", "Evasão"), minimum_fire_resistance_modifier_level: lvl("Fire Resistance", "Resistência a fogo"), minimum_flask_modifier_level: lvl("Flask", "Frascos"), minimum_intelligence_modifier_level: lvl("Intelligence", "Inteligência"), minimum_life_modifier_level: lvl("Life", "Vida"), minimum_lightning_resistance_modifier_level: lvl("Lightning Resistance", "Resistência a raio"), minimum_mana_modifier_levela: lvl("Mana", "Mana"), minimum_minion_damage_modifier_levelb: lvl("Minion Damage", "Dano de lacaio"), minimum_minion_modifier_level: lvl("Minion", "Lacaios"), minimum_minion_prefix_modifier_levela: lvl("Minion Prefix", "Prefixos de lacaio"), minimum_minion_resistance_modifier_levelb: lvl("Minion Resistance", "Resistência de lacaio"), minimum_minion_speed_modifier_levelb: lvl("Minion Speed", "Velocidade de lacaio"), minimum_minion_suffix_modifier_levela: lvl("Minion Suffix", "Sufixos de lacaio"), minimum_prefix_modifier_level: lvl("Prefix", "Prefixos"), minimum_suffix_modifier_level: lvl("Suffix", "Sufixos"), minimum_resistance_modifier_level: lvl("Resistance", "Resistências"), minimum_resource_modifier_levela: lvl("Life and Mana", "Vida e mana"), minimum_strength_modifier_level: lvl("Strength", "Força"),
  minimum_modifier_level: ["Birthed Items have Minimum Modifier Level #", "Todos os mods: só saem de nível # pra cima."], minimum_modifier_levelb: ["Birthed Items have Minimum Modifier Level #", "Todos os mods: só saem de nível # pra cima."],
  "resource_cost_+%": ["Birthing consumes #% reduced Hiveblood", "Gasta #% menos Hiveblood."],
  "special_catalyst_chance_%": ["#% chance for Birthed Catalysts to be Jewel Catalysts", "#% de chance de o catalisador nascer na versão de joia."],
  convert_items_to_gold: ["All Birthed items are converted to Gold", "Tudo que nasce vira ouro."],
  "5_additional_items_same_type_chance_%": ["#% chance to Birth 5 additional Items of the same type", "#% de chance de nascerem mais 5 iguais."],
  "desecration_chance_%": ["#% chance for Birthed Currency to be an Altered Collarbone", "#% de chance de nascer um Altered Collarbone."],
  "essence_chance_%": ["#% chance for Birthed Currency to be an Essence of the Breach", "#% de chance de nascer uma Essence of the Breach."],
  no_perfect_jewellers_orbs: no("Perfect Jeweller's Orbs", "Perfect Jeweller's Orb"), no_gem_cutters_prisms: no("Gemcutter's Prisms", "Gemcutter's Prism"), no_divine_orbs: no("Divine Orbs", "Divine Orb"), no_orbs_of_augmentation: no("Orbs of Augmentation", "Orb of Augmentation"), no_orbs_of_annulment: no("Orbs of Annulment", "Orb of Annulment"), no_orbs_of_transmutation: no("Orbs of Transmutation", "Orb of Transmutation"), no_chance_orbs: no("Orbs of Chance", "Orb of Chance"),
  "2_additional_quality_currency_same_type_chance_%": twin("Quality Currency", "moeda de qualidade"), "additional_regal_orb_chance_%": twin("Regal Orbs", "Regal Orb"), "additional_alchemy_orb_chance_%": twin("Orbs of Alchemy", "Orb of Alchemy"), "additional_exalted_orb_chance_%": twin("Exalted Orbs", "Exalted Orb"),
  only_catalysts: ["Can only Birth Catalysts", "Só nasce catalisador."],
  "breach_splinters_chance_%": ["#% chance for Birthed Currency to be a stack of Breach Splinters", "#% de chance de nascer uma pilha de Breach Splinters."],
  "breachlord_sac_chance_%": ["0.3% chance for Birthed Currency to be a Breachlord Sac", "0,3% de chance de nascer um Breachlord Sac."],
  "consume_no_resource_chance_%": ["#% chance for Birthing to not consume Hiveblood", "#% de chance de não gastar Hiveblood."],
  "3_to_7_additional_chaos_or_vaal_chance_%": ["#% chance to Birth an additional 3 to 7 items of the same type when Birthing Vaal Orbs or Chaos Orbs", "Nasceu Vaal ou Chaos? #% de chance de virem de 3 a 7 a mais."],
  "10_additional_exalted_orb_chance_%": ["#% chance to Birth 10 additional items of the same type when Birthing Exalted Orbs", "Nasceu Exalted? #% de chance de virem mais 10."],
  guarantee_open_prefix: ["Birthed Items always have an empty Prefix Modifier", "Sempre nasce com um prefixo livre, pronto pra craft."], guarantee_open_suffix: ["Birthed Items always have an empty Suffix Modifier", "Sempre nasce com um sufixo livre, pronto pra craft."],
  suffix_modifier_values_always_max: ["Suffix Modifiers on Birthed Items have maximum values", "Todo sufixo nasce com o número máximo."], prefix_modifier_values_always_max: ["Prefix Modifiers on Birthed Items have maximum values", "Todo prefixo nasce com o número máximo."],
  guarantee_resistance_modifier: has("a Resistance", "resistência"), guarantee_attribute_modifier: has("an Attribute", "atributo"), guarantee_resource_modifier: has("a Life or Mana", "vida ou mana"), guarantee_defence_modifier: has("an Armour, Evasion or Energy Shield", "armadura, evasão ou Energy Shield"),
  "reservation_amulet_chance_%": ["Birthed Items have #% chance to be Lament, Portent or Absent Amulets", "#% de chance de nascer Lament, Portent ou Absent Amulet."],
  "corona_amulet_chance_%": base("Corona Amulets"), "stalking_belt_chance_%": base("Stalking Belts"), "sinew_belt_chance_%": base("Sinew Belts"), "invoking_belt_chance_%": base("Invoking Belts"), "forking_belt_chance_%": base("Forking Belts"), "breach_ring_chance_%": base("Breach Rings"),
  no_caster_modifiers: noMod("Caster", "magia"), no_critical_modifiers: noMod("Critical", "crítico"), no_attack_modifiers: noMod("Attack", "ataque"),
  enable_minion_modifiers: ["Birthed Items can roll additional Minion-related Modifiers", "Libera mods de lacaio que só existem aqui."], enable_caster_modifiers: ["Birthed Items can roll additional Caster-related Modifiers", "Libera mods de magia que só existem aqui."],
  guarantee_x_minion_modifiers: has("a Minion", "lacaio"), guarantee_x_caster_modifier: has("a Caster", "magia"),
  guarantee_two_minion_modifiers: ["Birthed Items always have two Minion Modifiers", "Sempre vem com dois mods de lacaio."], guarantee_two_caster_modifiers: ["Birthed Items always have two Caster Modifiers", "Sempre vem com dois mods de magia."],
  "temporary_minion_limit_crafted_chance_%": ["Birthed Items have #% chance to be crafted with “of Multitudes”", "#% de chance de nascer com o mod “of Multitudes”."],
  breach_ring_additional_quality: ["Birthed Breach Rings have #% chance to instead Birth as a Refined Breach Ring", "#% de chance de o Breach Ring nascer Refined."],
};
// nós que são uma lista: o texto do client só diz “do tipo…”
const LIST = {
  "Cut Off the Lesser": ["Birthed Orbs of Transmutation and Augmentation are always Greater or Perfect", "Transmutation e Augmentation nascem sempre Greater ou Perfect."],
  "Ignorant to Power": ["Cannot Birth Skittering, Reaver, Sibilant or Necrotic Catalysts", "Tira os catalisadores Skittering, Reaver, Sibilant e Necrotic do sorteio."],
  "Rejection of One": ["Cannot Birth Xoph's, Tul's, Esh's, Uul-Netol's or Chayula's Catalysts", "Tira os catalisadores Xoph's, Tul's, Esh's, Uul-Netol's e Chayula's do sorteio."],
  "Forgo the Flesh": ["Cannot Birth Flesh, Neural, Adaptive or Carapace Catalysts", "Tira os catalisadores Flesh, Neural, Adaptive e Carapace do sorteio."],
  "Selectively Bred": ["Cannot Birth Chaos Orbs or Vaal Orbs", "Tira Chaos Orb e Vaal Orb do sorteio."],
  "Imbue the Body": ["Birthed Items have a Modifier of type: Fire, Cold or Lightning Resistance", "Garante uma resistência. Opções do nó: fogo, frio ou raio."],
  "Inherited Talents": ["Birthed Items have a Modifier of type: Strength, Dexterity or Intelligence", "Garante um atributo. Opções do nó: Força, Destreza ou Inteligência."],
  "The Greatest Cost": ["Birthed Items cannot be: Solar or Gold Amulets", "Tira amuletos do sorteio. Opções do nó: Solar, Gold."],
  "Potential Ignored": ["Birthed Items cannot be: Amber, Lapis, Jade or Stellar Amulets", "Tira amuletos do sorteio. Opções do nó: Amber, Lapis, Jade, Stellar."],
  "Burn the Harvest": ["Birthed Items cannot be: Crimson, Azure, Lunar or Bloodstone Amulets", "Tira amuletos do sorteio. Opções do nó: Crimson, Azure, Lunar, Bloodstone."],
  "Jewel of the Lords": ["5% chance for Birthed Items to be crafted with: “of Xoph”, “Tul's”, “Uul-Netol's” or “of Esh”", "5% de chance de nascer com um mod craftado. Opções: of Xoph, Tul's, Uul-Netol's, of Esh."],
  "Form or Focus": ["Birthed Items have a Modifier of type: Life or Mana", "Garante um mod. Opções do nó: vida ou mana."],
  "Evolved Hide": ["Birthed Items have a Modifier of type: Armour, Evasion or Energy Shield", "Garante uma defesa. Opções do nó: armadura, evasão ou Energy Shield."],
  Unfeeling: ["Birthed Items cannot have: Fire, Cold or Lightning Modifiers", "Tira um elemento do sorteio. Opções do nó: fogo, frio ou raio."], "Elude the Storm": ["Birthed Items cannot have: Fire, Cold or Lightning Modifiers", "Tira um elemento do sorteio. Opções do nó: fogo, frio ou raio."],
  "Hollow Wailing": ["Birthed Items have an empty Modifier: Prefix or Suffix", "Nasce com uma vaga livre pra craft. Opções do nó: prefixo ou sufixo."], "Whimpering Echos": ["Birthed Items have an empty Modifier: Prefix or Suffix", "Nasce com uma vaga livre pra craft. Opções do nó: prefixo ou sufixo."],
  Husk: ["Birthed Items cannot have: Life or Mana Modifiers", "Tira mods do sorteio. Opções do nó: vida ou mana."], "Selective Sustenance": ["Birthed Items cannot have: Life or Mana Modifiers", "Tira mods do sorteio. Opções do nó: vida ou mana."],
  "Severed Veins": ["Birthed Items cannot have: Flask or Charm Modifiers", "Tira mods do sorteio. Opções do nó: frasco ou charm."], "Sever Inexperience": ["Birthed Items cannot have: Strength, Dexterity or Intelligence Modifiers", "Tira um atributo do sorteio. Opções do nó: Força, Destreza ou Inteligência."],
  "Prime Appendages": ["5% chance for Birthed Items to be: Biostatic or Grasping Rings", "5% de chance de nascer numa base especial. Opções: Biostatic ou Grasping Ring."], "Beaten to a Pulp": ["10% chance for Birthed Items to be: Kinetic or Oneiric Rings", "10% de chance de nascer numa base especial. Opções: Kinetic ou Oneiric Ring."], Engorged: ["10% chance for Birthed Items to be: Vitalic or Mnemonic Rings", "10% de chance de nascer numa base especial. Opções: Vitalic ou Mnemonic Ring."],
};
const CRAFT = { "Beyond Death": "of Unending, Underling's", "Strength of the Crypt": "Instructor's, Monstrous, of Scattering", "Shepherd's Touch": "of Coherence, of Ravaging, of Binding", "Extract the Elements": "Erupting, Energising, Glacial", "Abberant Power": "of Expectation, of Imbuing", "Arcane Possession": "of Exertion, Unshackling", "Augmented Effigies": "Sacrificial, of the Cabal", "Disciplined Pets": "of Punctuality, of Invigoration", "Under Their Skin": "Scratching, Contaminating", "Morbid Magic": "Soul Stealer's, of Lancing", "Beyond the Body": "Burdensome, of Vastness", Unrestrained: "of Amplification, of Drenching", "Master of One": "Storm Chaser's, Fire Breather's, Tempest Rider's" };
for (const [k, l] of Object.entries(CRAFT)) LIST[k] = [`5% chance for Birthed Items to be crafted with: ${l}`, `5% de chance de nascer com um mod craftado. Opções: ${l}.`];

const BR = { Currency: "currency", Amulets: "amulet", Rings: "ring", Belts: "belt", Breachstones: "stone" };
const nodes = {}, edges = new Set(), miss = [];
for (const g of src.groups) for (const p of g.passives) {
  const s = src.passives[p.hash];
  const b = BR[/^BrequelTree(Currency|Amulets|Rings|Belts|Breachstones)/.exec(s.id)?.[1]];
  if (!b) { miss.push(s.id); continue; }
  const a = (2 * Math.PI * p.position_clockwise) / (src.skills_per_orbit[p.radius] || 1);
  const k = /StartNode/.test(s.id) ? "R" : /Slot/.test(s.id) ? "W" : s.is_notable ? "N" : "S";
  const en = [], pt = [];
  if (LIST[s.name]) { en.push(LIST[s.name][0]); pt.push(LIST[s.name][1]); }
  else for (const [id, v] of Object.entries(s.stats)) {
    const t = T[id.replace(/^brequel_reward_/, "")];
    if (!t) { miss.push(`${s.name}: ${id}`); continue; }
    if (/guarantee_x_/.test(id) && Object.keys(s.stats).some((x) => /guarantee_two/.test(x))) continue;
    en.push(t[0].replaceAll("#", Math.abs(v))); pt.push(t[1].replaceAll("#", Math.abs(v)));
  }
  nodes[p.hash] = { n: s.name, b, k, x: Math.round(g.x + Math.sin(a) * src.orbit_radii[p.radius]), y: Math.round(g.y - Math.cos(a) * src.orbit_radii[p.radius]), en, pt };
  for (const c of p.connections) edges.add([p.hash, c].sort((x, y) => x - y).join("-"));
}
if (miss.length) throw new Error(`Efeito sem texto, nada foi gravado:\n${miss.join("\n")}`);
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "juice", "genesis.json");
writeFileSync(OUT, JSON.stringify({ version, nodes, edges: [...edges].map((e) => e.split("-").map(Number)) }));
console.log(Object.keys(nodes).length, "nós,", edges.size, "ligações, client", version);
