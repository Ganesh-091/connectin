@echo off
TITLE Campus Cash Exchange
cd /d "%~dp0"

echo ==================================================
echo   Starting Campus Cash Exchange Server...
echo ==================================================

echo.
echo [INFO] Stopping any previous server instances...
taskkill /IM node.exe /F >nul 2>&1

echo.
echo [INFO] Checking for Node.js...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is NOT installed or NOT in your PATH.
    echo Please install Node.js from https://nodejs.org/ and try again.
    pause
    exit /b
)

echo.
echo [INFO] Starting Server in new window...
start "Campus Cash Server" cmd /k "node server.js"

echo.
echo [INFO] Waiting 3 seconds for server to initialize...
timeout /t 3 /nobreak >nul

echo.
echo [INFO] Opening Browser...
start "" "http://localhost:3001"

echo.
echo ==================================================
echo   App launched!
echo   You can minimize the server window.
echo   Happy exchanging!
echo ==================================================
pause
