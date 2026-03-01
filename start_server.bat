@echo off
echo Starting Campus Cash Exchange Server...
echo.
echo Please wait...
echo.
echo Once the server starts, keep this window OPEN.
echo You can access the app at: http://localhost:3001
echo.
cd /d "%~dp0"
node server.js
pause
