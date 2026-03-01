@echo off
color 0A
title Campus Cash Exchange App

echo ===================================================
echo   Starting Campus Cash Exchange Local Server...
echo ===================================================
echo.

:: Open the default web browser to the app's local URL
start "" "http://localhost:3001"

:: Start the Node.js server (this keeps the command prompt open)
node server.js

:: If the server stops or crashes, pause so the user can see the error
pause
