@echo off
REM instalar.cmd — the double-click entry of the Windows installer.
REM
REM The .exe that ships in the release opens this same wizard. This file is
REM here for the case where the person downloads the .zip instead: double
REM click on it and the same window opens.
setlocal

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1" %*
if errorlevel 1 (
    echo.
    echo La instalacion no pudo terminar. El registro esta arriba.
    pause
)
endlocal
