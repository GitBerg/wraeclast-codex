// Estratégias de farm da 1.0 (liga Conquerors of Wraeclast), patch 1.0.0c.
// O efeito de cada nó e mod vem do client 1.0.0.5.3 (data/juice/game.json). A escolha e a ordem vêm dos guias em `src`.
// Preço nenhum fica escrito aqui: tudo que é valor vem do poe.ninja na hora.
export const CHECKED = "21/12/2026";
const CC = (p) => `https://conquestcapped.com/guides/path-of-exile-2/${p}/`;

export const STRATS = [
  {
    id: "expedicao", name: "Grand Expedition: corrida de baús", tree: "Expedition", icon: "Expedition Logbook", invest: "baixo", build: "Qualquer uma", when: "Começo da liga, atlas incompleto",
    pitch: "Entre, exploda só os baús amarelos de moeda e saia. Quase não tem luta e não precisa de tablet.",
    pays: "Os baús dão moeda pronta, sem depender de vender item. Waystone de tier alto é o que permite cair orb Greater e Perfect.",
    drops: ["Exalted Orb", "Chaos Orb", "Greater Exalted Orb", "Perfect Exalted Orb", "Expedition Logbook", "Runic Alloy", "Sovereign Alloy"],
    nodes: [["Expanding Territory", "Escolha Expedition: mais encontros aparecem."], ["Steady Development", "Remnant extra na corrida de baús; explosivo extra se ainda está começando."], ["Strategic Advantage", "Impacto: cada explosão pega mais baús."], ["Sown Seeds", "Mais Logbooks, que valem moeda."], ["Cultivate the Sea", "Água ou Montanha: soma os bônus desse bioma."], ["The Quest Continues", "Pegue quando Grand Expedition virar seu farm principal."]],
    skip: [["Double or Nothing", "Deixe em “Nothing” enquanto a build não estiver pronta."]],
    tablets: [], tabletNote: "Nenhum tablet na corrida de baús. Guarde pra farmar Logbook.",
    way: { want: ["rarity"], tier: "Tier 15 quando der", note: "Alchemy basta. Sobrou Exalt? Use pra buscar raridade de item." },
    steps: ["Abra uma Grand Expedition com waystone de tier 15 (o mínimo é tier 6).", "Olhe o mapa e ache os baús amarelos de moeda antes de explodir qualquer coisa.", "Coloque os explosivos ligando só esses baús.", "Passe o mouse em cada Remnant. Lute só se a recompensa valer perto de 1 Divine.", "Não achou baú bom? Detone um explosivo perto da entrada e saia: tempo é o custo aqui."],
    errors: ["Encadear Remnants numa corrida de baús: deixa os monstros fortes e o lucro não está neles.", "Usar waystone de tier baixo: orb Greater e Perfect não cai.", "Gastar moeda em mod que só deixa monstro mais forte, em vez de raridade."],
    src: [["ConquestCapped: Expedition (13/12)", CC("expedition-farming-atlas")], ["ConquestCapped: tier list 1.0", CC("farming-tier-list")]],
  },
  {
    id: "abyss", name: "Abyss: omens de Amanamu", tree: "Abyss", icon: "Preserved Jawbone", invest: "baixo", build: "Limpeza rápida", when: "Do começo ao fim da liga",
    pitch: "Feche os poços, mate os raros que saem deles e fique com omens e ossos. O tablet é barato e quase toda build faz.",
    pays: "Omen of Light e Abyssal Echoes valem muito e caem dos monstros abissais. Ossos vendem sempre, porque todo craft usa.",
    drops: ["Omen of Light", "Omen of Abyssal Echoes", "Ancient Jawbone", "Ancient Collarbone", "Ancient Rib", "Kulemak's Invitation", "Preserved Collarbone", "Amanamu's Gaze"],
    nodes: [["Balance of Power", "Escolha Amanamu pra omens. Primeiro nó a buscar."], ["Vile Treasures", "Escolha Omens: caem mais."], ["Lord of the Pit", "Cada poço fechado deixa os monstros mais recompensadores."], ["From Below", "Mais um poço em cada Abyss."], ["Dark Depths", "Chance de até 4 poços extras."], ["Sprawling Rupture", "Mais monstros, mais chances de cair."], ["Unholy Influence", "Mais monstros com mod abissal."], ["Close to the Surface", "Faz os mods da sua waystone valerem nas Depths."], ["Rotting Bones", "Mais ossos Ancient."]],
    skip: [],
    tablets: [["TowerAbyssRareMonsterIncrease", 3], ["TowerAbyssEffectivenessPerChasm", 3], ["TowerAbyssExtraTickets", 2], ["TowerAbyssIncreasedRewards", 2], ["TowerAbyssAdditionalChance", 2], ["TowerRarePackIncrease1", 2]], tabletNote: "Dois mods bons já bastam. Tablet caro não se paga aqui.",
    way: { want: ["rares", "mods", "eff"], tier: "Área 78+ pra ter chance de boss", des: ["MapAbyssalOverrun", "MapAbyssAlwaysContainsBoss"], note: "Desecre a waystone com Preserved Vertebrae atrás de “overrun by the Abyssal” ou “lead to an Abyssal Boss”." },
    steps: ["Coloque a waystone e os tablets de Abyss.", "Siga a rachadura e feche os poços um por um. Não pule nenhum: o bônus acumula.", "Apareceu um raro dentro da nuvem escura (Amanamu's Void)? Puxe ele pra fora antes de matar.", "Abriu uma Depths? Limpe até o fim e pegue o baú grande.", "Confira se seu filtro de loot mostra os omens do Abyss."],
    errors: ["Matar o raro dentro da nuvem: só cai Omen of the Liege, o mais barato.", "Escolher Kurgal pra farmar: os guias não veem vantagem de moeda nele.", "Filtro de loot escondendo omens do Abyss."],
    src: [["ConquestCapped: Abyss (1.0)", CC("abyss-farming")], ["ConquestCapped: tier list 1.0", CC("farming-tier-list")]],
  },
  {
    id: "ritual", name: "Ritual: caça de omens", tree: "Ritual", icon: "Omen of Whittling", invest: "médio", build: "Forte em luta parada", when: "Atlas pronto e build estável",
    pitch: "Mate dentro do círculo, junte Tribute e troque por omens. É o farm que mais depende de escolher bem.",
    pays: "Os omens de remover com lado certo (Annulment, Erasure, Whittling) custam vários Divines cada e têm comprador todo dia.",
    drops: ["Omen of Chance", "Omen of Sinistral Annulment", "Omen of Dextral Annulment", "Omen of Sinistral Erasure", "Omen of Dextral Erasure", "Omen of Whittling", "Head of the King", "An Audience with the King", "Omen of Sanctification"],
    nodes: [["Reborn in Shadow", "Primeiro nó: monstros revividos vêm mágicos e raros, então rendem mais Tribute."], ["Tempting Offers", "Mais uma troca das ofertas."], ["Magnanimous Offerings", "20% das trocas saem de graça."], ["Patient Devotion", "Adiar oferta custa metade: é assim que se compra omen caro."], ["Mysterious Rites", "Chance do Ritual da Rainha, com 10 omens a mais."], ["Royal Tithe", "Audiência com o Rei chega antes."], ["Hour of the Nameless", "Libera únicos valiosos no Rite of the Nameless."], ["Ongoing Chants", "O Rite dura um mapa a mais."]],
    skip: [["Royal Lenience", "Só se faltar Tribute pra adiar com frequência."]],
    tablets: [["TowerRitualAdditionalReroll", 3], ["TowerRitualOmenChance", 3], ["TowerRitualRerollCostIncrease", 2], ["TowerRitualDeferCostIncrease", 2], ["TowerRitualTributeIncrease", 2], ["TowerRitualDeferSpeed", 1]], tabletNote: "Troca extra em um tablet só. Nos outros, chance de omen e desconto rendem mais.",
    way: { want: ["pack", "rares"], tier: "Área 79+", note: "Tamanho de grupo vale mais que raridade: mais monstro no círculo, mais Tribute." },
    steps: ["Comece pelos altares perto do boss e dos Summoning Circles.", "Faça todos os altares: o Tribute acumula, e o último vale por todos os monstros anteriores.", "Troque as ofertas até ver omen.", "Achou omen caro sem Tribute? Adie (defer) em vez de comprar coisa pequena.", "O que sobrar de Tribute, ofereça ao Rei."],
    errors: ["Pular altar: joga fora a maior parte do lucro do mapa.", "Rodar mod de waystone que sua build não aguenta: no círculo não dá pra fugir.", "Vender omen sem conferir o preço do dia: muda muito com patch."],
    src: [["ConquestCapped: Ritual (1.0)", CC("ritual-farming")]],
  },
  {
    id: "delirium", name: "Delirium: névoa a 200%", tree: "Delirium", icon: "Simulacrum Splinter", invest: "alto", build: "Muito rápida e resistente", when: "Build pronta",
    pitch: "Espalhe a névoa dos Grand Mirrors por uma região do atlas e só então gaste seus melhores mapas.",
    pays: "Splinters viram Simulacrum e as emoções raras têm preço alto. O retorno só aparece com a região carregada.",
    drops: ["Simulacrum", "Simulacrum Splinter", "Concentrated Liquid Isolation", "Concentrated Liquid Suffering", "Concentrated Liquid Fear", "Potent Liquid Ferocity", "Liquid Despair"],
    nodes: [["Is this about me... or you?", "Obrigatório: sem ele não cai Simulacrum Splinter."], ["You can't scare me anymore!", "Únicos podem dar as emoções Potent."], ["I know your childhood fears...", "25% mais emoções."], ["Recurring Nightmares", "Define como a névoa se espalha. Decide sua região."], ["The mirrors... the mirrors!", "50% mais Fracturing Mirrors."], ["You can't just wake up from this one.", "A névoa dura mais."], ["Come on! Face me!", "Matar único pausa o relógio por 10 s."], ["There's nowhere to hide...", "A névoa cobre os mapas em volta do Simulacrum."], ["You thought you were free?", "Chance de um Simulacrum extra a 100%."]],
    skip: [],
    tablets: [["TowerDeliriumMonsterSplinterIncrease", 3], ["TowerDeliriumDoodadsIncrease", 2], ["TowerDeliriumPackSizeIncrease", 2], ["TowerDeliriumBossChance", 2], ["TowerDeliriumAdditionalShardsChance", 1], ["TowerDeliriumFogPersistence", 1]], tabletNote: "Nos mapas já cobertos pela névoa, Delirium Tablet é desperdício: use tablets de raros.",
    way: { want: ["pack", "rares"], tier: "Área 75+ (senão não cai Splinter)", note: "Prefira mapas abertos: parado, você perde a névoa." },
    steps: ["Procure “Grand Mirror” na busca do atlas.", "Rode mapas baratos e mate o boss dentro da névoa pra gerar mais Grand Mirrors.", "Espalhe a névoa numa região com mapas abertos de que você gosta.", "Com a região a 100%, aparece um Simulacrum de graça.", "Só a 200% use as melhores waystones e tablets."],
    errors: ["Parar dentro da névoa: ela fecha atrás de você, e 5 segundos fora encerram o encontro.", "Gastar mapa bom com a região fria.", "Rodar mapa abaixo da área 75 esperando Splinter."],
    src: [["ConquestCapped: Delirium (1.0)", CC("delirium-farming")]],
  },
  {
    id: "breach", name: "Breach: Hiveblood e Genesis Tree", tree: "Breach", icon: "Breachstone", invest: "médio", build: "Área grande, mapa aberto", when: "Você quer renda constante",
    pitch: "Estabilize as Breaches, junte Hiveblood e abra Wombgifts na Genesis Tree. Catalisadores são a renda fixa.",
    pays: "Catalisadores vendem todo dia. De vez em quando a árvore entrega anel, cinto ou amuleto que paga a semana.",
    drops: ["Reaver Catalyst", "Refined Xoph's Catalyst", "Refined Reaver Catalyst", "Sibilant Catalyst", "Breachstone", "Breach Splinter", "Breachlord Sac"],
    nodes: [["Breeding Program", "Mais do Wombgift que você escolher. Lavish é o padrão pra moeda."], ["Shape the Chains", "Escolha Empower Rares."], ["Tear Open the Rift", "Mapas de Stronghold ganham mods."], ["Moment of Risk", "2 raros a mais por Breach estabilizada."], ["Growing Wealth", "5 pontos a mais no ramo de moeda da Genesis Tree."], ["Diverse Control", "2 pontos a mais em cada ramo."], ["Flesh Flower", "Uma vez só, pra liberar a Grasping Orchid."]],
    skip: [["Reactive Hiveseeding", "Põe Hives nos seus mapas de Unstable Breach e atrapalha."]],
    tablets: [["TowerBreachHivebloodQuantity", 3], ["TowerBreachWombgiftQuantity", 2], ["TowerBreachAdditionalRares", 2], ["TowerBreachWombgiftLevelChance", 1], ["TowerBreachMonsterQuantity", 1]], tabletNote: "Só o mod de Hiveblood aumenta Hiveblood. Nunca use tablet em mapa de Stronghold.",
    way: { want: ["pack", "rares"], tier: "O maior que você limpa bem", note: "Área mais alta sobe Hiveblood e nível do Wombgift. Mapa aberto." },
    steps: ["Entre na Breach e corra pela borda do círculo, matando cada monstro uma vez pra encher a barra.", "Barra cheia: limpe o centro, onde ficam os raros.", "Gaste o Hiveblood antes de chegar a 100.000: o que passa disso se perde.", "Na Genesis Tree, mude os pontos pro que está caro hoje. Redistribuir é de graça.", "300 Splinters → Revelatory Wombgift → Breachstone → revela um Stronghold."],
    errors: ["Deixar o Hiveblood passar de 100.000.", "Abrir Wombgift de nível alto sem olhar os preços antes.", "Pagar caro por tablet de densidade: o Hiveblood é o limite, não os monstros."],
    src: [["ConquestCapped: Breach (1.0)", CC("breach-farming")]],
  },
  {
    id: "templo", name: "Templo de Atziri: montar e lucrar", tree: "Incursion", icon: "Vaal Orb", invest: "médio", build: "Forte contra raros", when: "Você gosta de planejar",
    pitch: "Cada sala deixa o templo inteiro mais recompensador. Quem posiciona bem colhe por muitas visitas.",
    pays: "Architect's Orb, Core Destabiliser e Crystallised Corruption saem das salas e do cofre, e poucos jogadores montam templo bom.",
    drops: ["Architect's Orb", "Vaal Cultivation Orb", "Crystallised Corruption", "Core Destabiliser", "Orb of Extraction", "Vaal Catalysing Infuser", "Ancient Infuser"],
    nodes: [["Efficient Arteries", "15% a mais nas salas com 4 vizinhas: monte compacto."], ["Transcendent Progress", "Libera o tier 4 das salas."], ["Power Relays", "10% a mais em tudo."], ["Xipocado's Machinations", "1% por tipo de sala diferente: varie."], ["Royal Prerogative", "Salas restritas podem escapar do colapso."], ["Riches of the Empire", "15% de duplicar moeda do templo."], ["Expanded Designs", "Mais uma sala restrita por Architect."], ["Stolen Authority", "35% mais medalhões."], ["Atziri's Assets", "Recompensa extra no cofre da Atziri."]],
    skip: [],
    tablets: [["TowerIncursionTokenChance", 3], ["TowerIncursionBossChance", 2], ["TowerIncursionPackSize", 2], ["TowerIncursionSecondaryEncounters", 1], ["TowerIncursionRareChestChance", 1]], tabletNote: "O mod de cristal extra é o que acelera o templo.",
    way: { want: ["pack", "rares"], tier: "O maior confortável", note: "O nível do templo sobe com o seu progresso." },
    steps: ["Ative os Vaal Beacons nos mapas até juntar 6 cristais.", "Nas ruínas, cada sala colocada gasta 1 cristal.", "Planeje aqui na aba Templo antes de clicar: a ordem das vizinhas muda o tier.", "Mate o Architect só quando quiser uma sala restrita: isso derruba salas.", "Só enfrente a Atziri com o templo já aproveitado: a morte dela derruba uma parte grande."],
    errors: ["Matar Architect e Atziri na mesma visita: perde muita sala de uma vez.", "Espalhar salas em linha: poucas vizinhas, tiers baixos.", "Usar medalhão de subir tier em sala que vai cair."],
    src: [["Mobalytics: Vaal Temple", "https://mobalytics.gg/poe-2/guides/vaal-temple"], ["TH.GL: salas e medalhões (dados 1.0)", "https://pathofexile2.th.gl/guides/all-atziris-temple-rooms"]],
  },
  {
    id: "liga", name: "Liga: comandantes e castelos", tree: null, icon: "Crimson Iron", invest: "baixo", build: "Qualquer uma", when: "Sempre, em paralelo",
    pitch: "Três comandantes limpam mapas sozinhos, até com você offline. É renda extra por cima do seu farm.",
    pays: "As tesourarias dos castelos dão os materiais de Forgemark, e os de ilvl alto valem Divines.",
    drops: ["Sovereign Iron", "Undying Hide", "Eternal Gold", "Auric Gold", "Sanguine Iron", "Bloodvial of Komaki", "Bloodvial of Sevira", "Bloodvial of Eldra", "Incurable Hide"],
    nodes: [], skip: [], tablets: [], tabletNote: "",
    way: null,
    steps: ["Escolha a facção: Ezomyte pra começar fácil, Maraketh se o foco é comandante (produz tropa mais rápido), Karui pra exército resistente.", "Suba primeiro os prédios de economia: Trading Posts na Maraketh, Jade Quarry na Karui, Barracks na Ezomyte.", "Mantenha os 3 comandantes sempre em mapa: use waystones que você não vai rodar.", "Antes de dormir, mande os três.", "Cada castelo da sua facção dá raridade de item a todos dela: vale olhar o mapa da guerra."],
    errors: ["Deixar comandante parado por falta de tropa.", "Mandar waystone boa: guarde pra você.", "Gastar material Perfect de Forgemark em item que ainda não merece."],
    src: [["ConquestCapped: facções (1.0)", CC("best-faction")], ["pathofexile.gg: Stronghold e facções", "https://pathofexile.gg/conquerors-of-wraeclast-stronghold-factions-guide/"]],
  },
];

export const REWARD_PT = { way: "waystones", rarity: "raridade de item", pack: "tamanho de grupo", rares: "mágicos e raros", mods: "mods nos raros", eff: "força e recompensa dos monstros", quant: "quantidade de itens" };
// Quanto cada mod costuma machucar. É ponto de partida: na tela você marca o que a SUA build não aguenta.
export const DANGER = { MapPlayerMaximumResists: 3, MapPlayerRecoveryRate: 3, MapMonstersElementalPenetration: 3, MapMonsterCritIncrease: 3, MapMonsterDamageAsChaos: 2, MapMonsterDamageAsFire: 2, MapMonsterDamageAsCold: 2, MapMonsterDamageAsLightning: 2, MapMonsterDamageIncrease: 2, MapMonsterSpeedIncrease: 2, MapPlayerCooldownRecovery: 2, MapPlayerFlaskChargeGain: 2, MapSpreadShockedGround: 2, MapMonsterArmourBreak: 2, MapAbyssDamageRotation: 3, MapAbyssMarkedForDeath: 3, MapAbyssActionSpeed: 2, MapAbyssModManaSiphonGround: 2 };
export const WAY_PT = { MapMonsterDamageAsFire: "Dano extra de fogo", MapMonsterDamageAsCold: "Dano extra de frio", MapMonsterDamageAsLightning: "Dano extra de raio", MapMonsterDamageAsChaos: "Dano extra de caos", MapMonsterDamageIncrease: "Mais dano dos monstros", MapMonsterSpeedIncrease: "Monstros mais rápidos", MapMonsterCritIncrease: "Monstros com crítico alto", MapMonsterLifeIncrease: "Monstros com mais vida", MapMonsterElementalResistances: "Monstros com resistência elemental", MapMonsterPoisoning: "Monstros envenenam", MapMonsterBleeding: "Monstros causam sangramento", MapMonsterStunAilmentThreshold: "Difíceis de atordoar e afligir", MapMonsterArmourBreak: "Quebram sua armadura", MapMonsterAccuracy: "Mais precisão dos monstros", MapMonsterStunBuildup: "Atordoam você mais fácil", MapMonsterElementAilmentChance: "Mais ignição, choque e gelo em você", MapSpreadBurningGround: "Chão em chamas", MapSpreadChilledGround: "Chão gelado", MapSpreadShockedGround: "Chão eletrificado", MapMonstersElementalPenetration: "Penetram suas resistências", MapPlayerMaximumResists: "Menos resistência máxima sua", MapPlayerFlaskChargeGain: "Menos carga de frasco", MapPlayerRecoveryRate: "Você recupera menos vida e ES", MapPlayerCooldownRecovery: "Suas recargas demoram mais", MapMonstersBaseSelfCriticalMultiplier: "Seu crítico rende menos", MapMonstersCurseEffectOnSelf: "Suas maldições rendem menos", MapAbyssalOverrun: "Tomado pelo Abyss (14–18 a mais)", MapAbyssalAdditionalPits: "2–3 Abysses a mais", MapAbyssalIncreasedAbyssMonsters: "50–100% mais monstros do Abyss", MapAbyssalAbyssMonsterExperience: "Mais experiência no Abyss", MapAbyssCracksAlwaysLeadToDepths: "Abyss leva às Depths", MapAbyssAlwaysContainsBoss: "Abyss leva a um boss", MapAbyssCracksAllMagicMonsterChance: "Abyss com monstros mágicos", MapAbyssDifficultyRewardIncreasePerPit: "Recompensa cresce por poço", MapAbyssContainsHarvester: "Incubator Queen a mais", MapAbyssModManaSiphonGround: "Chão que drena mana", MapAbyssRareMonstersAbyssalModifier: "Raros com mod abissal extra", MapAbyssRareMonstersSoulEater: "Raros comem almas", MapAbyssGuaranteeRewards: "Poços sempre com recompensa", MapAbyssVines: "Vinhas te prendem", MapAbyssActionSpeed: "Você fica lento a cada skill", MapAbyssDamageRotation: "3 s sem dano a cada 10 s", MapAbyssMarkedForDeath: "Marcado pra morrer após matar raro" };

