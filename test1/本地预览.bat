@echo off
cd /d "%~dp0"
title Soul Fingerprint - Local Preview
echo.
echo ==========================================================
echo   LOCAL PREVIEW
echo.
echo   1. Keep this window OPEN while testing.
echo   2. On this PC :  http://127.0.0.1:8765
echo   3. On your phone (same WiFi) : http://YOUR-IP:8765
echo      -> use the IPv4 address printed below
echo ==========================================================
echo.
echo Your IPv4 address(es):
ipconfig | findstr /i "IPv4"
echo.

set "PYCMD="
where python >nul 2>nul && set "PYCMD=python"
if not defined PYCMD (
  where py >nul 2>nul && set "PYCMD=py"
)

if not defined PYCMD (
  echo [i] Python was not found.
  echo     Opening index.html directly in your browser...
  echo     ^(phone preview needs Python; see the guide^)
  echo.
  start "" "index.html"
  pause
  exit /b
)

%PYCMD% -m http.server 8765
echo.
echo Server stopped.
pause
