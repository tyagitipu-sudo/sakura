@echo off
rem Copy this file next to the tools\ and sakura\ folders (e.g. D:\Catan).
rem It updates the game from GitHub, then starts it for home play.
rem Pass -Online (or use "Play Online.cmd") to also open a link for friends.
setlocal
set "ROOT=%~dp0"
echo Checking for game updates...
"%ROOT%tools\git\cmd\git.exe" -C "%ROOT%sakura" pull --ff-only || echo Could not update (offline or local changes). Starting the current version.
if exist "%ROOT%sakura\scripts\windows\start-catan.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%sakura\scripts\windows\start-catan.ps1" -Root "%ROOT:~0,-1%" %*
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%start-catan.ps1"
)
pause
