@echo off
chcp 65001 >nul
title Sarra-Final - Launcher (100%% Local Audio: Whisper + Piper)
color 0A

echo.
echo ============================================================
echo   Sarra-Final - Assistant Audio Local (Jarvis Mark)
echo   Silero VAD + faster-whisper (STT) + Piper (TTS)
echo   Chat: Ollama (local) ou Gemini API | Cache disque SHA-256
echo ============================================================
echo.

cd /d "%~dp0"

:: Detection automatique du Python .venv (3.12 recommande)
if exist "%~dp0.venv\Scripts\python.exe" (
    set "PYTHON_BIN=%~dp0.venv\Scripts\python.exe"
    echo [ENV] Python virtuel detecte : %PYTHON_BIN%
) else (
    echo [ENV] .venv absent, utilisation du python systeme
)

:: [1/3] Liberation des ports 5173 et 3000
echo.
echo [1/3] Liberation des ports 5173 et 3000...
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5173.*LISTENING"') do taskkill /PID %%p /F >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3000.*LISTENING"') do taskkill /PID %%p /F >nul 2>&1
echo   OK - Ports liberes

:: [2/3] Demarrage Backend (server.js:3000) + Vite (5173)
echo.
echo [2/3] Demarrage Backend (3000) et Vite (5173)...
start "Sarra - Backend (3000)" cmd /k "title Backend 3000 && node server.js"
start "Sarra - Frontend Vite (5173)" cmd /k "title Frontend 5173 && npm run dev"

echo   Attente de Vite (5173) et Backend (3000)...
node -e "const http=require('http');const check=(url,hdrs)=>new Promise(ok=>{const r=http.get(url,{headers:hdrs||{},timeout:1000},res=>{res.resume();ok(res.statusCode===200);});r.on('error',()=>ok(false));r.on('timeout',()=>{r.destroy();ok(false);});});(async()=>{for(let i=0;i<60;i++){const v1=await check('http://localhost:5173/');const v=v1?true:await check('http://127.0.0.1:5173/');const b=await check('http://127.0.0.1:3000/api/health',{'X-Sarra-Client':'sarra-desktop'});if(v&&b){console.log('Health check OK: 5173 + 3000');process.exit(0);}await new Promise(r=>setTimeout(r,500));}console.error('ERREUR: Vite (5173) ou Backend (3000) injoignable apres 30s.');process.exit(1);})();"
if errorlevel 1 (
    echo.
    echo ============================================================
    echo   ERREUR - Echec health check 5173 / 3000
    echo ============================================================
    pause
    exit /b 1
)

:: [3/3] Demarrage Electron Overlay
echo.
echo [3/3] Demarrage Electron Overlay...
set NODE_ENV=development
call npx electron .

:: Nettoyage propre a la fermeture d'Electron
echo.
echo Fermeture d'Electron detectee - arret des services...
taskkill /fi "WINDOWTITLE eq Backend 3000" /f >nul 2>&1
taskkill /fi "WINDOWTITLE eq Frontend 5173" /f >nul 2>&1
echo OK - Services arretes.
