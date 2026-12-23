@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist data\game\tree.json node scripts\update-data.mjs
start "" http://localhost:4980
node --watch-path=server.mjs --watch-path=lib --watch-path=..\poe2-forge\server.mjs --watch-path=..\poe2-forge\lib --watch-preserve-output server.mjs
