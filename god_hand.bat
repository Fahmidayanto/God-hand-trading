@echo off
chcp 65001 >nul
title God Hand Trading - VS Code Tasks Launcher

echo ===================================================
echo   God Hand Trading - Backend + Frontend (VS Code)
echo ===================================================
echo.
echo [INFO] Membuka / memfokuskan workspace di VS Code...
call code -r "%~dp0"
echo.
echo ===================================================
echo   CARA MENJALANKAN SERVICE DI DALAM VS CODE:
echo ===================================================
echo   1. Di jendela VS Code, tekan shortcut keyboard:
echo      Ctrl + Shift + B
echo.
echo   ATAU
echo.
echo   2. Dari menu bar atas VS Code:
echo      Terminal -^> Run Task... -^> God Hand (Run Backend + Frontend)
echo.
echo   Kedua service akan terbuka di 2 tab terminal VS Code:
echo   - 1. Backend Server (:8000)
echo   - 2. Frontend Dashboard (:5173)
echo ===================================================
echo.
pause
