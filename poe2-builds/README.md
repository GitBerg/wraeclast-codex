# Wraeclast Codex — temporada, upgrades e mercado do PoE2

Ferramenta local (Node 22+, sem dependências npm).

## Rodar

- Duplo clique em `iniciar.cmd`, ou `npm start` → http://localhost:4980
- Patch novo do jogo: `npm run update-data` (árvore, ícones, bases, arte de itens, gemas oficiais e stats do trade; fontes: GitHub do Path of Building PoE2, RePoE e Exiled Exchange 2)
- Motor de cálculo: botão **Instalar** no diagnóstico (ou ⚙ Ajustes), ou `npm run setup-engine`. Baixa o LuaJIT (MSI do DevelopersCommunity/cmake-luajit, hash conferido, extraído sem instalar) e o código do Path of Building 2 da última release (só os `.lua`, ~40 MB) para `engine/`. Rode de novo quando sair versão nova do PoB2.

- Aplicativo de Windows: pasta `../wraeclast-app` (veja o LEIAME dela). Lá os dados do usuário ficam em `%APPDATA%\Wraeclast Codex`.
- Testes: `npm test`

## O que faz

- **Craft**: você diz a base e os mods que quer; o Codex simula as rotas da 1.0 (orbs, essências, omens, ossos, Forgemarks), mostra a mais barata com chance e custo, e depois guia orb por orb: qual usar, por quê, e se ainda vale continuar com o item que saiu. Tem lucro (craftar ou comprar) e uma aba pra aprender as regras.
- **Mapas**: estratégias de farm com fonte, árvore do Atlas com o caminho, conferência de waystone/tablet colada, busca pronta pro baú, gerador de Templo da Atziri, Genesis Tree da Breach e diário com lucro por hora.

- **Minha temporada** (tela inicial): build que você segue + seu personagem →
  - **Diagnóstico**: você × guia na etapa do seu nível (DPS, vida, ES, EHP, maior golpe que aguenta, resistências, movimento); **o que fazer agora**, em ordem de ganho real (passivas do guia, nível de gema, troca de suporte, item do guia em cada slot), cada um com botão de ação
  - equipamento com % do item da build e caçador de upgrades (com o motor, cada oferta do trade é testada no seu personagem: +% dano, +% EHP, resistência, movimento)
- **Seu personagem**: lista as builds salvas no Path of Building 2 (`Documentos\Path of Building (PoE2)\Builds`); escolha uma vez e o Codex relê sozinho quando você salvar de novo no PoB. Ou cole código/link.
- **Catálogo**: classes/ascendências (uso na liga); builds por arquivos `.build` (achados sozinhos em Downloads e na pasta do Build Planner do jogo, ou arrastados), link de guia (Mobalytics) ou link/código do PoB (Maxroll, pobb.in, pob.codes, poe2db, poe.ninja, pastebin); selo de versão antiga
- **Build**: equipamento em boneco com tooltip, árvore interativa, gemas com dados oficiais, progressão, notas, orçamento por slot
- **Ferramentas → Fechar resistências**: suas resistências + peças que pode trocar + orçamento → kits do trade que levam tudo ao limite
- **Enviar pro jogo**: grava o `.build` direto em `Documentos\My Games\Path of Exile 2\BuildPlanner`
- **Fundo** (⚙ Ajustes): arte da ascendência da build que você segue (padrão), aleatório, qualquer arte de ascendência ou imagem/vídeo do PC (fica em `public/wallpapers/`)
- Preços e cotação com os ícones das moedas (baixados por `npm run update-data` do trade oficial; reserva: Exiled Exchange 2)

## Configuração

`data/config.json`: `port`, `poesessid` (opcional) e `pobBuildsDir` (opcional, se as builds do PoB ficam em outra pasta).

Variáveis para teste: `CODEX_DATA`, `CODEX_POB_DIR`, `CODEX_DOWNLOADS_DIR`, `CODEX_PLANNER_DIR`, `CODEX_ENGINE`, `PORT`.

## Limites

- poe.ninja: só cotação e % de uso por classe. Builds/personagens de lá não são buscados automaticamente (a documentação deles proíbe uso por terceiros e o acesso é protegido); exporte o `.build` no site e o Codex pega da pasta Downloads
- Maxroll/Mobalytics podem recusar acesso automático; aí use o botão de exportar do site
- Itens de guia vindos de `.build` só trazem os mods que o autor escreveu: ganhos desses itens são marcados como estimados
- Rede da empresa bloqueia poe.ninja/pathofexile.com
