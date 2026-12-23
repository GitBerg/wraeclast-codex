# Wraeclast Codex

Builds, craft, preços e mapas de Path of Exile 2, num aplicativo de Windows com overlay por cima do jogo.

## Instalar

Baixe o `Wraeclast-Codex-Setup` mais novo em [Releases](https://github.com/GitBerg/wraeclast-codex/releases/latest) e abra.
O instalador não tem assinatura paga, então o Windows pode avisar: clique em **Mais informações** e **Executar assim mesmo**.
Depois disso o próprio aplicativo avisa quando sai versão nova.

## O que tem

- **Campanha**: gemas e trocas pro seu nível, busca nos vendedores e filtro de loot.
- **Endgame**: diagnóstico da build, caçador de upgrades, craft passo a passo, atlas, templo, Genesis Tree e farm.
- **Dentro do jogo**: Ctrl+C num item diz se ele melhora você e quanto vale; Shift+F10 mostra o preço das moedas no baú.

O Codex lê o que você copia e, quando você aperta o atalho de preços, uma foto da tela. Não manda tecla nem clique pro jogo e não lê a memória dele.

## Pastas

| Pasta | O que é |
|---|---|
| `wraeclast-app` | aplicativo (Electron), overlay e instalador |
| `poe2-builds` | o Codex: servidor local e telas |
| `poe2-forge` | a Forja, gerador de builds |

Precisa de Node 22. `npm test` em cada pasta roda os testes. Mudar a versão em `wraeclast-app/package.json` e enviar pra `main` publica um instalador novo.

## Créditos

Path of Building Community PoE2 (MIT), LuaJIT (MIT), CraftedExile (MIT), Three.js (MIT), Electron (MIT), fontes Cinzel e Spectral (OFL). Preços: poe.ninja.
Path of Exile, nomes e artes do jogo são da Grinding Gear Games. Este é um projeto de fã, sem vínculo com ela.
