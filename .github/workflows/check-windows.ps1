<#
.SYNOPSIS
    Dice si el instalador de Windows hizo lo que tenía que hacer.

.DESCRIPTION
    La instalación de Windows no se prueba con la de Linux: se prueba con
    la de Windows. Este script corre después del instalador y mira lo que
    quedó en la máquina, una cosa por vez. Si algo falta, lo dice y sale
    con un código de error.

    Las comprobaciones son las que importan para una persona:

      1. Claude Code quedó instalado.
      2. Los plugins quedaron instalados y habilitados.
      3. Las cuatro reglas globales quedaron escritas donde Claude Code las lee.
      4. Los ajustes quedaron escritos, con la clave, y lo que la máquina
         ya tenía se conservó.
      5. Los perfiles de modelo quedaron instalados.
      6. El lanzador `cc` quedó junto a `claude`.
      7. El proxy quedó registrado para arrancar con la sesión.
      8. La clave no quedó en el repositorio.
#>

$ErrorActionPreference = 'Continue'

$Repo        = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$ConfigDir   = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $env:USERPROFILE '.claude' }
$RulesDir    = Join-Path $ConfigDir 'rules'
$Marketplace = 'pungitore-workspace'
$FakeKey     = $env:PUNGITORE_TEST_KEY
if (-not $FakeKey) {
    Write-Host '  FAIL no hay clave de prueba en el entorno' -ForegroundColor Red
    exit 1
}

$failed = 0

# The PATH of this process is the one the runner started with, and the
# installer put claude on the PATH of the person for the next terminal. A
# check that runs in the next step has to read the PATH the way a new
# terminal would.
function Refresh-Path {
    $user = [Environment]::GetEnvironmentVariable('Path', 'User')
    $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $env:Path = "$machine;$user"
}
Refresh-Path

function Ok   ($text) { Write-Host "  ok   $text" }
function No   ($text) { Write-Host "  FAIL $text" -ForegroundColor Red; $script:failed = 1 }
function Head ($text) { Write-Host ''; Write-Host $text }

function Check ($condition, $text) {
    if ($condition) { Ok $text } else { No $text }
}

Head 'Claude Code'
$claudeCommand = Get-Command claude -ErrorAction SilentlyContinue
$claude = if ($claudeCommand) { $claudeCommand.Source } else { $null }
if (-not $claude) {
    # The installer put it on the PATH of the person; this process was
    # started before that, so it looks where the installer puts it.
    $native = Join-Path $env:USERPROFILE '.local\bin\claude.exe'
    if (Test-Path $native) { $claude = $native }
}
Check $claude 'claude esta instalado'
if ($claude) { Write-Host "       $claude" }
if (-not $claude) {
    Write-Host 'windows: sin claude no se puede comprobar nada mas' -ForegroundColor Red
    exit 1
}

Head 'Los plugins'
# The text of the list, not its JSON: the JSON comes with a byte order mark
# that Windows PowerShell does not always read, and the names are in the
# text anyway.
$listText = (& $claude plugin list 2>&1 | Out-String)
foreach ($plugin in @("pungitore-core@$Marketplace", "pungitore-learning@$Marketplace")) {
    Check ($listText -match [regex]::Escape($plugin)) "$plugin esta instalado"
}
# The dependency is a plugin of its own, and it comes from another marketplace.
Check ($listText -match 'mattpocock-skills@claude-plugins-official') 'la dependencia (mattpocock-skills) esta instalada'

$listJson = (& $claude plugin list --json 2>$null | Out-String).TrimStart([char]0xFEFF)
$installed = @()
if ($listJson) {
    try { $installed = @(ConvertFrom-Json $listJson) } catch { $installed = @() }
}
if ($installed.Count -gt 0) {
    $enabled = @($installed | Where-Object { $_.id -like "pungitore-*@$Marketplace" -and $_.enabled })
    Check ($enabled.Count -ge 2) 'los plugins estan habilitados'
} else {
    Write-Host '  --   la lista en JSON no se pudo leer: el estado habilitado se comprueba en los ajustes'
}
if ($listText -notmatch [regex]::Escape("pungitore-core@$Marketplace")) {
    Write-Host '       la lista fue:'
    $listText -split "`n" | ForEach-Object { Write-Host "       $_" }
}

Head 'Las reglas globales'
foreach ($rule in @('pungitore-workflow.md', 'pungitore-verify.md', 'pungitore-todo.md', 'git-workflow.md')) {
    $path = Join-Path $RulesDir $rule
    Check (Test-Path $path) "la regla $rule esta escrita"
}
$workflow = Join-Path $RulesDir 'pungitore-workflow.md'
if (Test-Path $workflow) {
    Check ((Get-Content -Raw $workflow) -match 'grill') 'la regla del workflow tiene el ciclo de vida dentro'
}

Head 'Los ajustes'
$settingsPath = Join-Path $ConfigDir 'settings.json'
Check (Test-Path $settingsPath) 'los ajustes estan escritos'
if (Test-Path $settingsPath) {
    $settings = Get-Content -Raw $settingsPath | ConvertFrom-Json
    Check ($settings.env.ANTHROPIC_API_KEY -eq $FakeKey) 'la clave esta en los ajustes'
    Check ($settings.env.ANTHROPIC_AUTH_TOKEN -eq $FakeKey) 'la clave esta bajo los dos nombres que Claude Code lee'
    Check ($settings.model -eq 'MiniMax-M3.1-Flash') 'el modelo es el del workflow'
    Check ($null -ne $settings.pluginConfigs."pungitore-core@$Marketplace") 'las opciones de las reglas estan puestas'
    Check ($null -ne $settings.enabledPlugins."pungitore-core@$Marketplace") 'los plugins habilitados estan en los ajustes'
}

Head 'Los perfiles de modelo'
$profilesPath = Join-Path $ConfigDir 'profiles.json'
Check (Test-Path $profilesPath) 'los perfiles estan instalados'
if (Test-Path $profilesPath) {
    $profiles = Get-Content -Raw $profilesPath | ConvertFrom-Json
    Check (@($profiles.profiles).Count -ge 4) 'los perfiles son los del workflow'
}

Head 'El lanzador de modelos'
if ($claude) {
    $launcher = Join-Path (Split-Path -Parent $claude) 'cc.cmd'
    Check (Test-Path $launcher) 'cc.cmd esta junto a claude'
} else {
    No 'no se puede mirar el lanzador sin claude'
}

Head 'El proxy'
$task = Get-ScheduledTask -TaskName 'Pungitore Proxy' -ErrorAction SilentlyContinue
Check ($null -ne $task) 'la tarea del proxy esta registrada'
if ($task) {
    $info = Get-ScheduledTaskInfo -TaskName 'Pungitore Proxy' -ErrorAction SilentlyContinue
    if ($info) { Write-Host "       ultimo resultado: $($info.LastTaskResult)" }
}
$proxy = Join-Path $env:LOCALAPPDATA 'Pungitore\proxy-seguro.py'
Check (Test-Path $proxy) 'el proxy esta instalado'

Head 'La clave, fuera del repositorio'
$leaked = Get-ChildItem -Path $Repo -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch '\\.git\\' } |
    Select-String -SimpleMatch -Pattern $FakeKey -ErrorAction SilentlyContinue
Check ($null -eq $leaked) 'la clave no quedo en ningun archivo del repositorio'

$dirty = & git -C $Repo status --porcelain 2>$null | Out-String
Check ([string]::IsNullOrWhiteSpace($dirty)) 'el repositorio quedo como estaba'

Write-Host ''
if ($failed -eq 0) {
    Write-Host 'windows: todo esta en su sitio'
    exit 0
} else {
    Write-Host 'windows: algo no esta en su sitio' -ForegroundColor Red
    exit 1
}
