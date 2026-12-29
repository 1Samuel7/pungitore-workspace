@echo off
REM cc.cmd - launches Claude Code with a model profile of %USERPROFILE%\.claude\profiles.json
REM
REM   cc          the default profile (Flash, the cheap one)
REM   cc m3       the profile named "m3"
REM   cc list     every profile, with its price
REM
REM The profile is passed with --model, --effort and --autocompact, which win
REM over the settings in %USERPROFILE%\.claude\settings.json. Nothing is
REM written to that file.
REM
REM This is the Windows of the `cc` command: the same profiles, the same
REM profiles.json, the same three numbers.

setlocal EnableExtensions EnableDelayedExpansion

set "PROFILES=%USERPROFILE%\.claude\profiles.json"

if not exist "%PROFILES%" (
  echo cc: no encuentro %PROFILES% 1>&2
  exit /b 1
)

where powershell >nul 2>&1
if errorlevel 1 (
  echo cc: no hay powershell en esta maquina 1>&2
  exit /b 1
)

if "%~1"=="list" goto list

set "CC_WANT=%~1"

REM The profile is read with PowerShell, because reading JSON in cmd is a
REM way to write a program in a language that does not have JSON.
for /f "usebackq tokens=1,2,3 delims=|" %%a in (`powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$p = Get-Content -Raw -LiteralPath $env:PROFILES | ConvertFrom-Json; $w = $env:CC_WANT; if ($w) { $x = @($p.profiles | Where-Object { $_.id -eq $w }) } else { $x = @($p.profiles)[0] }; if (-not $x -or -not $x.model) { exit 3 }; Write-Output ($x.model + '|' + $x.effort + '|' + $x.window)"`) do (
  set "MODEL=%%a"
  set "EFFORT=%%b"
  set "WINDOW=%%c"
)

if not defined MODEL (
  echo cc: perfil desconocido '%CC_WANT%'. 1>&2
  powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$p = Get-Content -Raw -LiteralPath $env:PROFILES | ConvertFrom-Json; $p.profiles | ForEach-Object { Write-Output ('  ' + $_.id) }" 1>&2
  exit /b 1
)

claude --model "%MODEL%" --effort "%EFFORT%" --autocompact "%WINDOW%"
exit /b %ERRORLEVEL%

:list
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$p = Get-Content -Raw -LiteralPath $env:PROFILES | ConvertFrom-Json; $p.profiles | ForEach-Object { $pr = $_.price; $pi = if ($pr) { $pr.in } else { 0 }; $po = if ($pr) { $pr.out } else { 0 }; Write-Output ('  {0,-10} {1,-22} {2,-9} {3,-9} {4,6:N2} {5,6:N2}' -f $_.id, $_.model, $_.effort, $_.window, $pi, $po) }"
exit /b %ERRORLEVEL%
