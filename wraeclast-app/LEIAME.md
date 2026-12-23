# Wraeclast Codex, aplicativo de Windows

Janela Electron em volta do Codex e da Forja, que continuam nas pastas ao lado (`../poe2-builds`, `../poe2-forge`).

- Testar sem empacotar: `npm install` e `npm start`. Usa os dados da pasta do projeto, como o `iniciar.cmd`.
- Gerar o instalador: `npm run pack`. Precisa do motor em `../poe2-builds/engine` e do NSIS (`winget install NSIS.NSIS`; se o `makensis` não estiver no PATH, aponte `MAKENSIS`).
- Versão: `version` no `package.json`.
- Testes: `npm test`.

## Como funciona

- `main.mjs`: janela, instância única, servidor num processo separado (sobe de novo se cair), sessão do trade cifrada pelo Windows, leitura de item copiado (só com Craft ou Conferir mapa abertos).
- `migrate.mjs`: copia os dados de um Codex antigo.
- `build.mjs`: monta o pacote por lista do que entra; recusa se achar dado pessoal.
- Porta 4980 (os favoritos do navegador dependem dela). Se estiver ocupada, usa a próxima.
- Dados do usuário: `%APPDATA%\Wraeclast Codex`. Registro: `codex.log` lá dentro.

Sem assinatura digital: o Windows mostra o aviso do SmartScreen na primeira vez. Não há atualização automática.
