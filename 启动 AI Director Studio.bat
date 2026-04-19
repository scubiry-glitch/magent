@echo off
chcp 65001 >nul 2>&1
title AI Director Studio
echo.
echo   ╔═══════════════════════════════════════════╗
echo   ║        AI Director Studio                 ║
echo   ╚═══════════════════════════════════════════╝
echo.
echo  正在启动，请稍候...
echo.
cd /d "%~dp0"
npm run dev
if errorlevel 1 (
    echo.
    echo  启动失败，请确保已执行以下步骤：
    echo   1. 在项目根目录执行: npm install
    echo   2. 复制 .env.example 为 .env.local 并填入 API Key
    echo.
    pause
)
