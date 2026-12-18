@echo off
rem Vitrina launcher. ASCII only on purpose: cmd.exe misreads UTF-8 text in .bat files.
rem   start.bat         - run Vitrina.exe if it exists, otherwise run from sources with Node.js
rem   start.bat node    - always run from sources with Node.js (console stays open with the log)
setlocal
cd /d "%~dp0"

if /i "%~1"=="node" goto findnode
if exist "%~dp0Vitrina.exe" goto runexe
goto findnode

:runexe
echo Starting Vitrina.exe ...
start "" "%~dp0Vitrina.exe" %*
exit /b 0

:findnode
set "NODE="
for /f "delims=" %%i in ('where node.exe 2^>nul') do if not defined NODE set "NODE=%%i"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE if exist "%NVM_SYMLINK%\node.exe" set "NODE=%NVM_SYMLINK%\node.exe"
if not defined NODE goto nonode

"%NODE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if errorlevel 1 goto oldnode

echo Node.js: "%NODE%"
echo Starting Vitrina from sources. The app window opens by itself; closing it stops the program.
echo Log is printed below. Press Ctrl+C to stop.
echo.
"%NODE%" app.js
echo.
echo Vitrina stopped.
pause
exit /b 0

:nonode
echo Node.js was not found (looked in PATH and "%ProgramFiles%\nodejs").
echo Install Node.js 22 or newer from https://nodejs.org or use Vitrina.exe.
pause
exit /b 1

:oldnode
echo Node.js at "%NODE%" is too old:
"%NODE%" --version
echo Vitrina needs Node.js 22 or newer: https://nodejs.org
pause
exit /b 1
