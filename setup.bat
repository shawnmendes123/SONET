@echo off
setlocal EnableExtensions
title SONET setup - Music, Made Visible.
cd /d "%~dp0"

echo.
echo   S O N E T   -   Music, Made Visible.
echo   ------------------------------------
echo   This installs what SONET needs (only if missing) and launches it.
echo.

set "WG=winget install -e --silent --accept-source-agreements --accept-package-agreements"

rem --- Node.js -------------------------------------------------------------
where node >nul 2>nul
if errorlevel 1 (
  echo [1/4] Installing Node.js LTS ...
  %WG% --id OpenJS.NodeJS.LTS
) else (
  echo [1/4] Node.js found.
)
set "PATH=%PATH%;%ProgramFiles%\nodejs"

rem --- Rust ----------------------------------------------------------------
if exist "%USERPROFILE%\.cargo\bin\cargo.exe" (
  echo [2/4] Rust found.
) else (
  echo [2/4] Installing Rust ...
  %WG% --id Rustlang.Rustup
)
set "PATH=%PATH%;%USERPROFILE%\.cargo\bin"
rustup default stable >nul 2>nul

rem --- C++ build tools (needed by Rust on Windows) --------------------------
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
set "HASVC="
if exist "%VSWHERE%" (
  for /f "usebackq delims=" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "HASVC=1"
)
if defined HASVC (
  echo [3/4] C++ build tools found.
) else (
  echo [3/4] Installing Visual Studio C++ Build Tools - approve the Windows admin prompt ...
  winget install -e --id Microsoft.VisualStudio.2022.BuildTools --accept-source-agreements --accept-package-agreements --override "--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
)

rem --- Project -------------------------------------------------------------
echo [4/4] Installing SONET's packages (first time takes a few minutes) ...
call npm install
if errorlevel 1 goto :fail

echo.
echo   Launching SONET. The first launch compiles the app (5-10 minutes).
echo   Keep this window open while SONET is running.
echo.
call npm run tauri dev
goto :eof

:fail
echo.
echo   Something went wrong above. If Node or Rust was just installed,
echo   close this window and double-click setup.bat once more.
pause
