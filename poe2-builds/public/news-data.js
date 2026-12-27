// Uma entrada por versão, a mais nova primeiro. É o "post" que aparece depois de atualizar.
// go: pra onde o botão leva ({ view, tab, strat } ou { settings }).
export const NEWS = [
  {
    v: "1.7.0", date: "27 de dezembro de 2026", title: "Craft copiando item caro, e atualização leve",
    lead: "A ficha de craft parte de parecidos que valem muito, e as próximas versões baixam só o que mudou.",
    items: [
      { big: true, tag: "novo", title: "Parecidos caros viram modelo", text: "O Codex procura itens à venda com quase os mesmos mods do seu e que valem bem mais. Cada um vira uma meta: o que falta no seu, a chance, o gasto e se compensa. Dá pra abrir a lista no trade.", go: { view: "craft", label: "Abrir o Craft" } },
      { big: true, tag: "certo", title: "Menos “sem preço”", text: "Eram buscas demais seguidas, e o trade parava de responder. Agora são poucas, ficam guardadas por 10 minutos e, se o trade pedir pra esperar, você vê a contagem ou o motivo." },
      { big: true, tag: "novo", title: "Atualização leve", text: "A partir da próxima versão, o Codex baixa só os arquivos que mudaram, em vez de uns 115 MB. Se algo não bater, ele usa o instalador completo." },
    ],
  },
  {
    v: "1.6.2", date: "27 de dezembro de 2026", title: "O craft agora diz na cara se compensa",
    lead: "Gastar divine pra receber exalted não é mais oferecido como se fosse bom negócio.",
    items: [
      { big: true, tag: "certo", title: "Primeiro o veredito, depois as metas", text: "A ficha começa dizendo se craftar compensa, quanto você gastaria, por quanto o item sairia e quanto ele teria que valer pra empatar. Se dá prejuízo, o botão vira “Craftar mesmo assim”.", go: { view: "craft", label: "Abrir o Craft" } },
      { big: true, tag: "novo", title: "Quanto cada mod acrescenta", text: "O Codex olha no trade quanto pedem pelo seu item com mais um mod, um por um. Se um deles vale bem mais, ele testa buscar só esse." },
      { tag: "certo", title: "Preço de itens com Spirit", text: "O trade tem dois filtros com o mesmo texto, e o Codex usava o errado. Se você viu preço estranho em peça com Spirit, confira de novo." },
    ],
  },
  {
    v: "1.6.1", date: "27 de dezembro de 2026", title: "O atalho de craft não troca mais a sua arma",
    lead: "O jogo lê o X mesmo com o Ctrl apertado. O atalho agora é Ctrl+F3.",
    items: [
      { big: true, tag: "certo", title: "Ctrl+C e depois Ctrl+F3", text: "Com o mouse no item, copie e aperte Ctrl+F3: ele abre no craft. Quem estava com Ctrl+X passa pro novo sozinho.", go: { settings: "overlay", label: "Trocar o atalho" } },
      { tag: "melhor", title: "Aviso ao escolher uma letra", text: "Nos Ajustes, o Codex avisa quando o atalho usa uma letra que o jogo também lê." },
    ],
  },
  {
    v: "1.6.0", date: "27 de dezembro de 2026", title: "Craft do item que você achou",
    lead: "Achou um raro com potencial? Leve pro craft com um atalho e saiba o que buscar, o que usar e a hora de parar.",
    items: [
      { big: true, tag: "novo", title: "Um atalho, e o item está no craft", text: "Com o mouse no item, aperte Ctrl+C e depois Ctrl+F3. O Codex mostra o tier de cada mod, o que vale guardar, o espaço que sobra e o que serve nele.", go: { view: "craft", label: "Abrir o Craft" } },
      { big: true, tag: "novo", title: "Parar ou continuar", text: "Você diz quanto quer gastar. A cada moeda o Codex refaz a conta e pergunta se vale seguir quando o dinheiro aperta, a chance cai, um mod bom sai ou o gasto passa do que o item deve valer." },
      { big: true, tag: "novo", title: "Metas com chance e preço", text: "Mais um mod bom, encher os espaços ou o item inteiro: cada meta mostra a chance de terminar com o seu dinheiro, o gasto médio e quanto pedem por um parecido no trade." },
      { tag: "novo", title: "Sem arriscar os mods bons", text: "A rota segura para antes de qualquer moeda que possa tirar o que você quer guardar. Aceitar risco é um clique, com a chance de perder à vista." },
      { tag: "certo", title: "Nunca mais “descarte a base”", text: "Pra um item que você só tem um, o passo a passo não manda jogar fora." },
    ],
  },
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
