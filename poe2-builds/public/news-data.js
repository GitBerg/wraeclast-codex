// Uma entrada por versão, a mais nova primeiro. É o "post" que aparece depois de atualizar.
// go: pra onde o botão leva ({ view, tab, strat } ou { settings }).
export const NEWS = [
  {
    v: "1.5.1", date: "26 de dezembro de 2026", title: "Árvore de passivas do patch 1.0.1",
    lead: "O desenho da árvore agora é o mesmo que está no jogo, e o cálculo e a tela falam a mesma língua.",
    items: [
      { big: true, tag: "melhor", title: "Árvore redesenhada", text: "20 nós novos, entre eles Infinite Incantation, Harmony of Elements e Prospero's Pact no lugar novo. Mais de 100 textos corrigidos, e os ícones ficaram nítidos no zoom. Vale no Catálogo, na Temporada e na Forja.", go: { view: "browse", label: "Abrir o Catálogo" } },
      { big: true, tag: "melhor", title: "Itens do patch", text: "Entraram os amuletos Enriched Crimson e Enriched Bloodstone, mais de 20 bases Runeforged e Runemastered e 6 modificadores das moedas de Prospero." },
      { tag: "certo", title: "Bônus da campanha não contam como ponto", text: "Os prêmios permanentes da história não entram mais na conta de pontos da árvore." },
    ],
  },
  {
    v: "1.5.0", date: "26 de dezembro de 2026", title: "Atualiza sozinho, e o guia de mapas virou outro",
    lead: "O Codex agora se atualiza por trás, mostra tudo que está fazendo e ganhou um caminho completo pro começo do endgame.",
    items: [
      { big: true, tag: "novo", title: "Começo de endgame, com régua", text: "Seis etapas, do primeiro mapa ao farm de verdade. O Codex confere suas resistências, suas mortes por mapa e seu lucro, e diz em que etapa você está. No fim da tela, os hábitos de quem enriquece e o seu número em cada um.", go: { view: "juice", tab: "start", label: "Ver minha etapa" } },
      { big: true, tag: "novo", title: "Meta: o que rende agora", text: "Todas as mecânicas em ordem, com o lucro que jogadores mediram, quanto custa começar, o risco e o que você mesmo mediu. Entraram mapas Cleansed, corrida de Citadels, Grand Expedition com Olroth, Trial of Chaos e essências.", go: { view: "juice", tab: "meta", label: "Ver o ranking" } },
      { tag: "melhor", title: "Castelos por completo", text: "Signets, Sevira, comandantes, o que cada metal da tesouraria faz, qual facção escolher e o que a 1.0.1 mudou.", go: { view: "juice", tab: "strat", strat: "liga", label: "Abrir castelos" } },
      { tag: "novo", title: "Atualização sem instalador", text: "A versão nova baixa e se prepara sozinha. Você clica em Reiniciar, o Codex fecha e volta atualizado em segundos.", go: { settings: "app", label: "Ajustar" } },
      { tag: "melhor", title: "Dá pra ver o motor atualizando", text: "Etapa, arquivos baixados, teste no fim e o resultado: qual versão saiu e qual entrou. Ele também não se perde mais quando o Codex atualiza.", go: { settings: "engine", label: "Ver o motor" } },
      { tag: "melhor", title: "Personagem sem abre e fecha janela", text: "O poe.ninja abre encaixado no Codex e some sozinho. Depois você vê o que mudou: nível, dano, vida e as peças trocadas." },
      { tag: "certo", title: "Quanto vale o seu item", text: "O preço agora segue o mais barato igual ou melhor que o seu, e não a média de quem pede caro. Cada anúncio diz se é melhor ou pior: clique nele pra comparar mod por mod." },
      { tag: "melhor", title: "Medição mais completa", text: "O Meu farm conta mortes e tier, aceita valores em Divine e tem um campo pra somar o resto sem lançar item por item.", go: { view: "juice", tab: "farm", label: "Abrir o Meu farm" } },
    ],
  },
  {
    v: "1.4.6", date: "25 de dezembro de 2026", title: "Preços na tela e modo campanha",
    lead: "O que entrou na família 1.4.",
    items: [
      { tag: "novo", title: "Preços na tela", text: "Shift+F10 com o baú aberto mostra quanto vale cada moeda, runa, essência e fragmento." },
      { tag: "novo", title: "Campanha ou Endgame", text: "Na campanha ficam só as ferramentas de subir de nível." },
      { tag: "certo", title: "Tablet pela mecânica dele", text: "O de Ritual é avaliado como Ritual, com os valores do item." },
    ],
  },
];
