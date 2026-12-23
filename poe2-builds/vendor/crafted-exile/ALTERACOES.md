# CraftedExile no Codex

Base: https://github.com/XtremeBOSSNL/crafted-exile (MIT), commit 2f7719a de 18/12/2026. Só o motor (`src/engine`).
Gerar o pacote do site: `npx esbuild vendor/crafted-exile/src/index.ts --bundle --format=esm --target=es2022 --outfile=public/vendor/crafted-exile/engine.js`

O que mudou aqui:
- **Peso 1 do poe2db é "ninguém mediu"**, não "raríssimo": cada peso leva a origem (`scripts/update-craft.mjs`) e o motor aceita uma hipótese para os desconhecidos.
- Tiers de mods com número fixo no texto ("35% increased Movement Speed", "+3 to Level…") agora são o mesmo mod.
- Greater/Perfect nunca eliminam um tipo de mod inteiro: sobra o maior tier que o ilvl permite.
- Osso em item cheio remove um mod aleatório; mod desecrated não fratura; Forgemark comum para no ilvl 64; Bloodmark respeita o nível do mod.
- Planejador: osso em mod comum (com ou sem omen de lado), Omen of Light pra repetir e Fracturing Orb.
- Planejador: preço que falta não é grátis; omens de adicionar e de remover são decisões separadas; descarte de base, segunda chance no Augment e Forgemarks viraram opções; a base entra no custo.
