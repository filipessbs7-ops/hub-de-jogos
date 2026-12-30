@echo off
title Sala da Turma
cd /d "%~dp0"
start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:3777"
node server.js
pause
