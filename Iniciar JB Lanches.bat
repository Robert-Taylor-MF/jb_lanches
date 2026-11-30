@echo off
title JB Combos & Lanches - Sistema de Gestao
cd /d "%~dp0"
echo Iniciando o sistema da JB Combos & Lanches...
echo Nao feche esta janela enquanto estiver usando o sistema.
echo.
node server/index.js --open
if errorlevel 1 (
  echo.
  echo Erro ao iniciar o servidor. Verifique se o Node.js esta instalado.
)
pause
