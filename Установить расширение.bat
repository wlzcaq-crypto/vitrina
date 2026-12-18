@echo off
rem Installs or updates the Vitrina browser extension (Opera GX, Opera, Chrome, Edge, Yandex Browser).
rem ASCII only on purpose: cmd.exe misreads UTF-8 text in .bat files. Russian text is printed by Node.js.
setlocal
cd /d "%~dp0"
set "NODE="
for /f "delims=" %%i in ('where node.exe 2^>nul') do if not defined NODE set "NODE=%%i"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE if exist "%NVM_SYMLINK%\node.exe" set "NODE=%NVM_SYMLINK%\node.exe"
if not defined NODE goto nonode
"%NODE%" "%~dp0extension\install\install.mjs" %*
echo.
pause
exit /b 0

:nonode
echo Node.js was not found. Install it from https://nodejs.org and run this file again.
echo Or install manually: opera://extensions - Developer mode - Load unpacked - folder "extension".
pause
exit /b 1
