@echo off
TITLE Campus Cash Exchange
cd /d "%~dp0"

echo ==================================================
echo   Starting Campus Cash Exchange...
echo ==================================================

echo.
echo [INFO] Stopping any previous server instances...
taskkill /IM node.exe /F >nul 2>&1

echo.
echo [INFO] Starting Server...
start "Campus Cash Server" cmd /k "node server.js"

echo.
echo [INFO] Waiting for server to initialize...
timeout /t 2 /nobreak >nul

echo.
echo [INFO] Opening Browser...
start "" "http://localhost:3001"

echo.
echo ==================================================
echo   App launched! 
echo   Please keep the server window open.
echo   You can minimize it.
echo ==================================================
pause
