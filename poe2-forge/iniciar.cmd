@echo off
chcp 65001 >nul
rem A Forja roda dentro do Wraeclast Codex (aba Forja). Este atalho sobe o Codex e abre a Forja.
rem Para rodar a Forja sozinha (porta 4990): iniciar-sozinha.cmd
cd /d "%~dp0..\poe2-builds"
if not exist server.mjs (
  echo Codex nao encontrado em %~dp0..\poe2-builds. Abrindo a Forja sozinha.
  cd /d "%~dp0"
  start "" http://localhost:4990
  node --watch-path=lib --watch-path=server.mjs --watch-preserve-output server.mjs
  goto :eof
)
if not exist data\game\tree.json node scripts\update-data.mjs
start "" http://localhost:4980/forja/
node --watch-path=server.mjs --watch-path=lib --watch-path=..\poe2-forge\server.mjs --watch-path=..\poe2-forge\lib --watch-preserve-output server.mjs
