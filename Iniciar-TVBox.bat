@echo off
title Project TV UI
cd /d "%~dp0"
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3740 " ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1
node server.js
pause
