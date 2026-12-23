@echo off
chcp 65001 >nul
cd /d "%~dp0"
start "" http://localhost:4990
node --watch-path=lib --watch-path=server.mjs --watch-preserve-output server.mjs
