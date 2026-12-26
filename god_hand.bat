@echo off
chcp 65001 >nul
title God Hand Trading - VS Code Tasks Launcher

echo ===================================================
echo   God Hand Trading - Python + Rust + Frontend
echo ===================================================
echo.
echo [INFO] Menyalakan Rust Backend Server (:8090)...
start "God Hand Rust Backend (:8090)" powershell -ExecutionPolicy Bypass -NoExit -File "%~dp0god-hand-trading\start_replay_rust.ps1"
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
echo   Ketiga service akan aktif bersamaan:
echo   - 1. Python Backend Server (:8000)
echo   - 2. Frontend Dashboard (:1420)
echo   - 3. Rust Backend Server (:8090) - Replay, Trades, Home Stats
echo ===================================================
echo.
pause
