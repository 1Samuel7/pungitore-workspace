<#
.SYNOPSIS
    The generic checker of the windows testing kit.

.DESCRIPTION
    It reads windows-check.json and says whether the machine is what the
    repository needed it to be. It exits 1 as soon as an assertion fails,
    and it says which one.

    The file holds three kinds of assertion:

      commands  a command that has to end with 0
      paths     a path that has to exist
      contains  a file that has to hold a piece of text

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .github/workflows/check-windows.ps1
#>
[CmdletBinding()]
param(
    # The file with the assertions.
    [string]$File
)

$ErrorActionPreference = 'Continue'

if (-not $File) {
    $File = Join-Path (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)) 'windows-check.json'
}
if (-not (Test-Path -LiteralPath $File)) {
    Write-Host "No se encuentra el archivo de comprobaciones: $File" -ForegroundColor Red
    exit 1
}

$checks = Get-Content -LiteralPath $File -Raw -Encoding UTF8 | ConvertFrom-Json
$failed = 0

function Pass ($text) { Write-Host "   ok   $text" }
function Fail ($text) { Write-Host "   FAIL $text" -ForegroundColor Red; $script:failed++ }

Write-Host ''
Write-Host '== Lo que la maquina deberia tener'

foreach ($command in @($checks.commands)) {
    if (-not $command) { continue }
    & powershell -NoProfile -Command $command *> $null
    if ($LASTEXITCODE -eq 0) {
        Pass "el comando sale con 0: $command"
    } else {
        Fail "el comando sale con $LASTEXITCODE : $command"
    }
}

foreach ($path in @($checks.paths)) {
    if (-not $path) { continue }
    if (Test-Path -LiteralPath $path) {
        Pass "existe: $path"
    } else {
        Fail "no existe: $path"
    }
}

foreach ($item in @($checks.contains)) {
    if (-not $item) { continue }
    if (-not (Test-Path -LiteralPath $item.path)) {
        Fail "no existe: $($item.path)"
        continue
    }
    $content = Get-Content -LiteralPath $item.path -Raw -ErrorAction SilentlyContinue
    if ($content -and $content.Contains($item.text)) {
        Pass "en $($item.path) esta: $($item.text)"
    } else {
        Fail "en $($item.path) no esta: $($item.text)"
    }
}

Write-Host ''
if ($failed -gt 0) {
    Write-Host "La maquina no quedo como deberia: $failed comprobaciones fallaron." -ForegroundColor Red
    exit 1
}
Write-Host 'La maquina quedo como deberia.'
exit 0
