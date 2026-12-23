// Textos do Craft em português. Regras conferidas na 1.0.0c (client 1.0.0.5.3 + fontes listadas em SOURCES).
export const CLASS_PT = { Ring: "Anel", Amulet: "Amuleto", Belt: "Cinto", "Body Armour": "Peitoral", Boots: "Botas", Gloves: "Luvas", Helmet: "Elmo", Buckler: "Broquel", CrestShield: "Escudo de brasão", Targe: "Targe", TowerShield: "Escudo de torre", Focus: "Foco", Quiver: "Aljava", Jewel: "Joia", Bow: "Arco", Crossbow: "Besta", Claw: "Garra", Dagger: "Adaga", Flail: "Mangual", Spear: "Lança", "One Hand Axe": "Machado de 1 mão", "One Hand Mace": "Maça de 1 mão", "One Hand Sword": "Espada de 1 mão", "Two Hand Axe": "Machado de 2 mãos", "Two Hand Mace": "Maça de 2 mãos", "Two Hand Sword": "Espada de 2 mãos", Warstaff: "Bordão", Staff: "Cajado", Wand: "Varinha", Sceptre: "Cetro", Talisman: "Talismã", TrapTool: "Armadilha", LifeFlask: "Frasco de vida", ManaFlask: "Frasco de mana", UtilityFlask: "Charm" };
// Machado, garra e mangual têm base no client da 1.0 mas não caem no jogo: ficam fora da lista até a GGG liberar.
export const CLASS_GROUPS = [["Joalheria", ["Ring", "Amulet", "Belt"]], ["Armadura", ["Helmet", "Body Armour", "Gloves", "Boots", "Buckler", "CrestShield", "Targe", "TowerShield", "Focus"]], ["Armas de conjurador", ["Wand", "Staff", "Sceptre"]], ["Armas de ataque", ["Bow", "Quiver", "Crossbow", "Spear", "Warstaff", "One Hand Mace", "Two Hand Mace", "Talisman", "One Hand Sword", "Two Hand Sword", "Dagger", "TrapTool"]], ["Outros", ["Jewel", "LifeFlask", "ManaFlask", "UtilityFlask"]]];
export const DEF_PT = { str_dex_int: "Arm · Eva · ES", str_dex: "Armadura · Evasão", str_int: "Armadura · ES", dex_int: "Evasão · ES", str: "Armadura", dex: "Evasão", int: "Escudo de energia" };

const add = (n) => ({ what: `Coloca ${n}.` });
export const CUR = {
  transmute: { ...add("1 mod aleatório e deixa o item mágico (azul)"), why: "É o começo mais barato: item azul só tem 1 prefixo e 1 sufixo, então dá pra testar muita base gastando quase nada." },
  aug: { ...add("o segundo mod no item mágico"), why: "O item azul ainda tem um lado vazio. Se vier ruim, a base se perde, mas ela é barata." },
  regal: { ...add("1 mod aleatório e o item vira raro (amarelo)"), why: "Raro abre espaço pra 3 prefixos e 3 sufixos. Só vale quando o azul já tem o que você quer." },
  exalt: { ...add("1 mod aleatório no item raro"), why: "Ainda tem espaço livre no lado que falta. Não apaga nada do que você já tem." },
  chaos: { what: "Tira 1 mod aleatório e coloca outro aleatório.", why: "Troca lixo por uma nova chance, mas pode levar embora um mod bom." },
  annul: { what: "Tira 1 mod aleatório.", why: "O lado que você precisa está cheio de lixo. Tirar abre espaço, com risco de levar um mod bom." },
  alch: { what: "Transforma o item normal em raro com 4 mods aleatórios.", why: "Quatro chances de uma vez, por pouco. Se não vier nada útil, joga fora e tenta outra base." },
  reveal: { what: "No Poço das Almas (Well of Souls) você escolhe 1 entre 3 mods.", why: "Escolha o que está no seu alvo. Se nenhum estiver, pegue o que ocupa o lado menos importante." },
  reforge: { what: "A bancada do Varric transforma cada marca num mod novo, fraturado (travado).", why: "Só dá pra fazer uma vez por item: marque tudo que não presta antes." },
  rebase: { what: "Descarta esta base e começa numa nova.", why: "Consertar este item custaria mais do que recomeçar. É a decisão que mais economiza no craft." },
  fracture: { what: "Trava 1 mod aleatório pra sempre. Precisa de 4 mods, sem contar o desecrated.", why: "Se travar o seu mod caro, nada mais tira ele: aí dá pra usar Chaos e Annul sem medo. Se travar lixo, a base se perde." },
  divine: { what: "Sorteia de novo os números dos mods, sem trocar os mods.", why: "" },
  vaal: { what: "Corrompe: pode melhorar, piorar ou não fazer nada, e o item não aceita mais craft.", why: "" },
};
const TIER_WHY = { g: " A versão Greater corta os tiers fracos (mínimo de nível 35; em Transmute/Augment, 44).", p: " A versão Perfect só deixa os tiers altos (mínimo de nível 50; em Transmute/Augment, 70)." };
const OMEN_WHY = {
  sinistral_exaltation: "Sinistral = prefixo: o Exalt só pode cair do lado que falta.", dextral_exaltation: "Dextral = sufixo: o Exalt só pode cair do lado que falta.",
  sinistral_coronation: "Força o Regal a colocar um prefixo.", dextral_coronation: "Força o Regal a colocar um sufixo.",
  sinistral_annulment: "O Annul só mexe nos prefixos: seus sufixos ficam seguros.", dextral_annulment: "O Annul só mexe nos sufixos: seus prefixos ficam seguros.",
  sinistral_erasure: "O Chaos só tira prefixo.", dextral_erasure: "O Chaos só tira sufixo.", whittling: "O Chaos tira o mod de menor nível, em vez de um aleatório.", light: "O Annul só tira o mod desecrated: o resto fica seguro, e dá pra usar outro osso.",
  sinistral_crystallisation: "A essência só tira prefixo.", dextral_crystallisation: "A essência só tira sufixo.",
  sinistral_necromancy: "O osso só coloca prefixo.", dextral_necromancy: "O osso só coloca sufixo.",
};
export const omenWhy = (id) => OMEN_WHY[id] ?? "";
export const tierOf = (id) => (/^g(transmute|aug|regal|exalt|chaos)$/.test(id) ? "g" : /^p(transmute|aug|regal|exalt|chaos)$/.test(id) ? "p" : "");
export function explain(id, name) {
  const t = tierOf(id);
  const b = CUR[t ? id.slice(1) : id];
  if (b) return { what: b.what, why: b.why + (TIER_WHY[t] ?? "") };
  if (id.startsWith("ess:")) return /^(Perfect|Essence of (Hysteria|Delirium|Horror|Insanity|the Abyss|the Breach))|Alloy/.test(name) ? { what: "Tira 1 mod aleatório e coloca um mod garantido.", why: "O mod que falta é certo; o risco é só o que ela tira." } : { what: "Transforma o item mágico em raro com um mod garantido.", why: "Troca a sorte do Regal por certeza: um dos seus mods já vem pronto." };
  if (/jawbone|rib|collarbone|cranium/.test(id)) return { what: "Coloca um mod desecrated oculto; com o item cheio, tira um aleatório antes.", why: "Ocupa o espaço que falta com 1 mod à sua escolha entre 3, em vez de 1 sorteado. Só cabe um desecrated por item." };
  if (/^bloodvial/.test(id)) return { what: "Marca um sufixo pra virar um mod Bloodforged, que só existe assim.", why: "Só um por item, e pede ilvl 65 ou mais. O mod vem de uma lista própria, travado." };
  if (/^sanguar/.test(id)) return { what: "Marca um mod pra subir 1 tier na bancada.", why: "Só serve em item de ilvl 35 ou menos: é ferramenta de campanha." };
  if (/iron|hide|gold|bloodstone/.test(id)) return { what: "Marca um mod que você escolhe pra ser trocado na bancada.", why: "Você decide o que sai. O que entra é aleatório e vem travado (fraturado)." };
  return { what: "", why: "" };
}

export const RECIPES = [
  { id: "bota-inicio", title: "Bota de início de mapas", tag: "barato", base: "Bladed Shoes", ilvl: 64, note: "Velocidade, vida e uma resistência: o upgrade que mais se sente entrando em mapas.", mods: [["#% increased Movement Speed", 3], ["+# to maximum Life", 5], ["+#% to Fire Resistance", 5]] },
  { id: "anel-res", title: "Anel de vida e resistências", tag: "barato", base: "Ruby Ring", ilvl: 64, note: "Fecha resistência sem gastar no trade. Troque os elementos pelos que faltam em você.", mods: [["+# to maximum Life", 4], ["+#% to Cold Resistance", 5], ["+#% to Lightning Resistance", 5]] },
  { id: "cinto", title: "Cinto de vida e resistências", tag: "barato", base: "Heavy Belt", ilvl: 64, note: "Mesma ideia do anel, com mais vida.", mods: [["+# to maximum Life", 4], ["+#% to Fire Resistance", 5], ["+#% to Cold Resistance", 5]] },
  { id: "bota-fim", title: "Bota de 30%+ de velocidade", tag: "médio", base: "Quickslip Shoes", ilvl: 82, note: "Tier alto de velocidade com vida e resistência a caos.", mods: [["#% increased Movement Speed", 2], ["+# to maximum Life", 3], ["+#% to Chaos Resistance", 3]] },
  { id: "luva-ataque", title: "Luva de velocidade de ataque", tag: "médio", base: "Grand Bracers", ilvl: 82, note: "Velocidade de ataque é sufixo; vida e dano ficam nos prefixos.", mods: [["#% increased Attack Speed", 2], ["+# to maximum Life", 4]] },
  { id: "amuleto-spirit", title: "Amuleto de Spirit", tag: "médio", base: "Solar Amulet", ilvl: 82, note: "Spirit abre mais um buff persistente. Combina com o implícito da base.", mods: [["+# to Spirit", 2], ["+# to maximum Life", 5]] },
  { id: "peito-eva", title: "Peitoral de evasão e vida", tag: "médio", base: "Slipstrike Vest", ilvl: 82, note: "Defesa % com vida alta, base de personagens de destreza.", mods: [["#% increased Evasion Rating", 3], ["+# to maximum Life", 3]] },
  { id: "aljava", title: "Aljava de projéteis", tag: "médio", base: "Visceral Quiver", ilvl: 82, note: "Velocidade de ataque e crítico, os dois sufixos que builds de arco mais disputam.", mods: [["#% increased Attack Speed", 1], ["#% increased Critical Hit Chance for Attacks", 2]] },
  { id: "varinha-nivel", title: "Varinha de +nível de magia", tag: "médio", base: "Runic Fork", ilvl: 82, note: "A chance do +nível ninguém mediu ainda, então o custo sai como faixa. A velocidade vem garantida pela essência.", mods: [["+# to Level of all Spell Skills", 2], ["#% increased Cast Speed", 3]] },
  { id: "cajado", title: "Cajado de +nível de magia", tag: "médio", base: "Permafrost Staff", ilvl: 82, note: "Mesma ideia da varinha, com números maiores por ocupar as duas mãos.", mods: [["+# to Level of all Spell Skills", 2], ["#% increased Cast Speed", 3]] },
  { id: "cetro", title: "Cetro de Spirit e lacaios", tag: "médio", base: "Hallowed Sceptre", ilvl: 82, note: "Spirit segura mais lacaios; o nível deles é o que mais sobe o dano.", mods: [["#% increased Spirit", 3], ["+# to Level of all Minion Skills", 2]] },
  { id: "foco", title: "Foco de conjuração", tag: "médio", base: "Tasalian Focus", ilvl: 82, note: "Velocidade de conjuração com Energy Shield: o par da varinha.", mods: [["#% increased Energy Shield", 3], ["#% increased Cast Speed", 3]] },
  { id: "arco", title: "Arco físico rápido", tag: "médio", base: "Fanatic Bow", ilvl: 82, note: "% de dano físico multiplica a base inteira; velocidade fecha o DPS.", mods: [["#% increased Physical Damage", 3], ["#% increased Attack Speed", 3]] },
  { id: "besta", title: "Besta física rápida", tag: "médio", base: "Siege Crossbow", ilvl: 82, note: "O mesmo par do arco, numa base mais forte e mais lenta.", mods: [["#% increased Physical Damage", 3], ["#% increased Attack Speed", 3]] },
  { id: "lanca", title: "Lança física rápida", tag: "médio", base: "Grand Spear", ilvl: 82, note: "Serve pra golpe e pra arremesso: o dano físico local vale nos dois.", mods: [["#% increased Physical Damage", 3], ["#% increased Attack Speed", 3]] },
  { id: "bordao", title: "Quarterstaff físico rápido", tag: "médio", base: "Aegis Quarterstaff", ilvl: 82, note: "Base de Monge. Velocidade acelera os combos.", mods: [["#% increased Physical Damage", 3], ["#% increased Attack Speed", 3]] },
  { id: "maca1", title: "Maça de uma mão física", tag: "médio", base: "Fortified Hammer", ilvl: 82, note: "Deixa a outra mão livre pra escudo ou segunda maça.", mods: [["#% increased Physical Damage", 3], ["#% increased Attack Speed", 3]] },
  { id: "maca2", title: "Maça de duas mãos física", tag: "médio", base: "Ruination Maul", ilvl: 82, note: "A maior base de dano: % físico rende mais aqui do que em qualquer outra.", mods: [["#% increased Physical Damage", 3], ["#% increased Attack Speed", 3]] },
  { id: "espada1", title: "Espada de uma mão física", tag: "médio", base: "Molten Shortsword", ilvl: 82, note: "Espada chegou na 1.0. A chance de cada mod ainda é estimada.", mods: [["#% increased Physical Damage", 3], ["#% increased Attack Speed", 3]] },
  { id: "espada2", title: "Espada de duas mãos física", tag: "médio", base: "Balanced Longsword", ilvl: 82, note: "Espada chegou na 1.0. A chance de cada mod ainda é estimada.", mods: [["#% increased Physical Damage", 3], ["#% increased Attack Speed", 3]] },
  { id: "adaga", title: "Adaga de crítico", tag: "médio", base: "Crescent Dagger", ilvl: 82, note: "A adaga já nasce com crítico alto: % de crítico rende dobrado.", mods: [["#% increased Physical Damage", 3], ["#% increased Critical Hit Chance", 3]] },
  { id: "talisma", title: "Talismã físico rápido", tag: "médio", base: "Maji Talisman", ilvl: 82, note: "Arma das formas de Druida. Dano físico e velocidade valem transformado.", mods: [["#% increased Physical Damage", 3], ["#% increased Attack Speed", 3]] },
  { id: "armadilha", title: "Armadilha de recarga", tag: "médio", base: "Mechanised Trap", ilvl: 82, note: "Arma de Sombra pra mão secundária. Recarga é jogar mais armadilhas.", mods: [["#% increased Cooldown Recovery Rate for throwing Traps", 2], ["+# to Level of all Trap Skills", 2]] },
];

export const CONCEPTS = [
  ["Prefixo e sufixo", "Todo mod é um dos dois. Item raro cabe 3 prefixos + 3 sufixos; mágico cabe 1 + 1; joia rara cabe 2 + 2. Se os 3 prefixos estão cheios, nenhum orb coloca mais prefixo até um sair."],
  ["Tier (T1 é o melhor)", "O mesmo mod existe em vários tamanhos. T1 é o maior. Pedir T1 em tudo multiplica o custo: T3 costuma custar uma fração do T1 e render quase o mesmo."],
  ["Nível do item (ilvl)", "É o teto dos tiers. Um T1 de nível 82 nunca aparece em item ilvl 75. Segure Alt no jogo pra ver o ilvl antes de gastar."],
  ["Peso", "Alguns mods são mais comuns que outros. O jogo não publica os pesos: usamos os medidos pela comunidade (poe2db). “~” quer dizer que a medida veio de outro tipo de item. “?” quer dizer que ninguém mediu, e aí o custo sai como faixa."],
  ["Nível mínimo de mod", "Greater e Perfect cortam os tiers fracos, mas nunca apagam um tipo de mod inteiro: sobra sempre o maior tier que o seu ilvl permite."],
  ["Brick", "Item que não vale mais a pena continuar. Não é só o que travou: se terminar daqui custa mais do que recomeçar, já é brick. O passo a passo avisa na hora."],
  ["Custo esperado", "Média de gasto por item pronto, contando as tentativas que deram errado. Metade das pessoas gasta menos que a mediana; 1 em cada 10 gasta mais que o valor de “azar”."],
  ["Fraturado", "Mod travado: nada tira, nada muda. Ótimo quando é o mod certo, péssimo quando não é. Item com mod fraturado não aceita Forgemark."],
];

export const RULES = [
  ["Forgemark", "Marque quantos mods quiser e reforje uma vez só. Os normais param no ilvl 64; Greater tem nível mínimo 35 e Perfect, 50."],
  ["Bloodmark", "Só um por item, só no lugar de um sufixo, e os mods começam no nível 65."],
  ["Desecração", "Um mod desecrated por item. Gnawed para no ilvl 64; Ancient garante nível 40+. Item cheio perde um mod aleatório."],
  ["Fracturing Orb", "Precisa de 4 mods fraturáveis. Mod desecrated não conta e não fratura."],
  ["Essências", "Lesser, normal e Greater: mágico → raro com mod garantido. Perfect, corrompidas e Alloys: no raro, tiram 1 mod e colocam o garantido."],
  ["Não existem na 1.0", "Orb of Alteration e Scouring não estão em jogo: raro não volta a ser normal. Por isso recomeçar é sempre com base nova."],
];

export const SOURCES = [
  ["Dados do client 1.0.0.5.3 (RePoE)", "https://github.com/repoe-fork/poe2"],
  ["Pesos: poe2db", "https://poe2db.tw/us/Modifiers"],
  ["Motor de simulação: CraftedExile (MIT), com correções", "https://github.com/XtremeBOSSNL/crafted-exile"],
  ["Forgemarks: poe2wiki", "https://www.poe2wiki.net/wiki/Forgemark"],
  ["Orbs Greater/Perfect (1.0.0)", "https://poe2crafting.com/guides/poe2-greater-perfect-orbs"],
  ["Desecração (1.0)", "https://poe2crafting.com/guides/poe2-desecration-abyssal-bones"],
];
