// Começo de endgame, em etapas. Cada etapa só se fecha com algo que dá pra conferir.
// `auto` é lido do personagem ou do Meu farm; o resto a pessoa marca. Regra que é opinião do Codex leva `codex: true`, e a tela diz.
const CC = (p) => `https://conquestcapped.com/guides/path-of-exile-2/${p}/`;
export const STAGES = [
  {
    id: "entrar", name: "Entrar nos mapas", tier: "Tier 1 a 5", goal: "Parar de morrer e nunca ficar sem waystone.",
    checks: [
      { auto: "fire", t: "Resistência a fogo em 75%" }, { auto: "cold", t: "Resistência a frio em 75%" }, { auto: "light", t: "Resistência a raio em 75%" },
      { id: "botas", t: "Botas com 25% a 30% de velocidade" }, { id: "filtro", t: "Filtro de loot ligado", go: { view: "tools", tab: "filter", label: "Criar o meu" } },
    ],
    todo: ["A campanha termina tirando 60% das suas resistências: feche as três antes do primeiro mapa.", "Orb of Transmutation em toda waystone de tier 1 a 5. Alchemy só se estiver sobrando.", "Vá sempre até o boss do mapa: é ele que mais dá waystone.", "Faltou mapa? Junte 3 waystones no Forgemaster's Bench, ou compre do Doryani.", "Gaste Exalted cedo em peça de equipamento: é a moeda que mais rápido perde valor no começo da liga."],
    avoid: ["Subir de tier mais rápido do que a build aguenta. Cada morte custa um portal e, no fim, a waystone."],
  },
  {
    id: "subir", name: "Subir o atlas", tier: "Tier 6 a 13", goal: "Ganhar pontos de atlas rápido, com uma árvore que ajuda a sobreviver.",
    checks: [
      { id: "hilda", t: "Hilda liberada (Atlas Master mais rápida)" }, { id: "torre", t: "Precursor Tower e Ancient Gateway feitos" }, { id: "bastiao", t: "Last Bastion conquistada com o Varric" },
      { auto: "deaths10", t: "10 mapas medidos com no máximo 1 morte", codex: true },
    ],
    todo: ["Orb of Alchemy em toda waystone de tier 6 a 13.", "Na árvore principal, Shrines primeiro e depois Essências ou Strongboxes. O Fubgun evita Rogue Exiles, Summoning Circles e Azmeri Spirits até a build firmar.", "Guarde suas melhores waystones pros mapas com boss Powerful.", "Comece a história do Varric já: as construções do Stronghold produzem tropa com o tempo.", "Venda omens, ossos, catalisadores, fragmentos e Logbooks. Não junte."],
    avoid: ["Tentar três mecânicas ao mesmo tempo.", "Delirium e Templo agora: pedem build e atlas prontos."], strat: "essencia",
  },
  {
    id: "arvore", name: "Fechar a árvore do atlas", tier: "Tier 11 a 15", goal: "Os 75 pontos da árvore principal e os três comandantes trabalhando.",
    checks: [
      { id: "pts75", t: "75 pontos na árvore principal" }, { id: "gateways", t: "Os dois Gateways e as duas Enigma Chambers" }, { id: "masters", t: "Doryani e Jado liberados" },
      { id: "sevira", t: "Sevira derrotada: guerra dos castelos aberta" }, { id: "tres", t: "Três comandantes com fila de mapas" },
    ],
    todo: ["Siga os mapas com ícone da Fortress: é deles que vem a maior parte dos pontos.", "Ordem da história: Western Gateway, Eastern Gateway (pede tier mais alto), Burning Monolith, Patriarch e Matriarch Halls.", "Doryani: três Corrupted Nexuses e o Immured Fury. Jado: quatro mapas de Anomaly.", "Mande os comandantes com toda waystone que você não vai usar."],
    avoid: ["Entrar em Patriarch ou Matriarch Hall despreparado: uma morte fecha a tentativa."], strat: "liga",
  },
  {
    id: "t15", name: "Firmar o tier 15", tier: "Tier 14 e 15, 5 mods", goal: "Rodar tier 15 com 5 mods sem sustos. É aqui que orb Greater e Perfect começa a cair.",
    checks: [
      { auto: "t15", t: "10 mapas de tier 15 com no máximo 1 morte", codex: true }, { auto: "chaos", t: "Resistência a caos acima de zero", codex: true }, { id: "regras", t: "Marquei os mods que minha build não aguenta", go: { view: "juice", tab: "check", label: "Marcar" } },
    ],
    todo: ["Exalted nas waystones de tier 14 e 15 até chegar a 5 mods.", "Pare em 5: o sexto mod tira a sua chance de renascer no mapa.", "Citadels e Halls pedem waystone com chance de waystone alta.", "Rode Expedition só pelos baús amarelos: funciona com build ainda fraca."],
    avoid: ["Vaal Orb em waystone agora.", "Copiar o mapa de 6 mods de um vídeo: a build dele não é a sua."], strat: "expedicao",
  },
  {
    id: "focar", name: "Escolher um farm e medir", tier: "Tier 15", goal: "Uma mecânica só, medida de verdade, antes de julgar.",
    checks: [
      { auto: "active", t: "Uma estratégia em uso", go: { view: "juice", tab: "meta", label: "Escolher" } }, { auto: "maps10", t: "10 mapas medidos nela" }, { auto: "maps30", t: "30 mapas medidos nela", codex: true }, { auto: "profit", t: "Ela dá lucro pra você" },
    ],
    todo: ["Escolha pela sua build, não pelo maior número: veja a aba Meta.", "Abra a medição antes do primeiro mapa e marque cada mapa e cada morte.", "Lance tudo que caiu e tudo que gastou. Preço do dia fica gravado junto.", "Com 10 mapas você tem uma pista; com 30, uma resposta."],
    avoid: ["Trocar de farm porque dois mapas vieram ruins.", "Comparar seu lucro com o de quem tem personagem de 500 Divines."],
  },
  {
    id: "crescer", name: "Reinvestir", tier: "Tier 15, 6 mods e tablets", goal: "Fazer cada Divine gasto voltar maior.",
    checks: [
      { auto: "roi", t: "Cada 1 gasto volta pelo menos 2", codex: true }, { auto: "two", t: "Duas estratégias medidas pra comparar", codex: true }, { auto: "power", t: "Dano ou vida efetiva subiu nos últimos 7 dias" },
    ],
    todo: ["Suba uma coisa por vez (tablet melhor, sexto mod, Delirium) e meça 10 mapas. Não rendeu mais? Volte.", "Separe parte do lucro pra build. Mais dano é mais mapa por hora.", "Reveja a aba Meta a cada patch: o preço dos omens muda o ranking em dias."],
    avoid: ["Investir em mapa enquanto ainda morre: a morte leva o investimento junto."],
  },
];
// O que os guias dizem que separa quem enriquece, e o número que mostra isso em você
export const HABITS = [
  { t: "Tempo vale mais que mapa cheio", how: "Nas corridas de Expedition, o Fubgun abre só os baús de moeda e sai. Ele estimou mais de 20 Divines em 3 a 4 horas no segundo dia da liga, sem registro mapa a mapa.", m: "Mapas por hora", k: "mapsHour" },
  { t: "Sobreviver vem antes de lucrar", how: "A regra dele pra waystone para em 5 mods até a build aguentar: o sexto tira o renascimento.", m: "Mortes a cada 10 mapas", k: "deaths" },
  { t: "Dinheiro parado perde valor", how: "No começo da liga o Exalted é o que mais desvaloriza. Os guias mandam virar equipamento logo.", m: "Dano nos últimos 7 dias", k: "power" },
  { t: "Uma mecânica por vez", how: "Repetir a mesma deixa você rápido nela, e só com uma sessão inteira medida dá pra julgar.", m: "Mapas na estratégia mais usada", k: "focus" },
  { t: "Gastar pouco pra ganhar", how: "As farms mais bem colocadas hoje começam com poucos Divines. Mapa caro só depois que o barato já deu lucro.", m: "Quanto volta de cada 1 gasto", k: "roi" },
];
export const START_SRC = [["ConquestCapped: começo da liga (13/12)", CC("league-start")], ["ConquestCapped: endgame", CC("endgame")], ["Mobalytics: árvore de atlas do Fubgun (21/12)", "https://mobalytics.gg/poe-2/atlas-trees/fubgun-atlas-tree-strats"], ["ConquestCapped: Expedition", CC("expedition-farming-atlas")]];
