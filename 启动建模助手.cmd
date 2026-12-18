@echo off
cd /d "%~dp0"
start "Sculta - DeepSeek" /min node server/index.mjs
timeout /t 3 /nobreak >nul
start "" http://127.0.0.1:4178/
