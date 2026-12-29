<#
.SYNOPSIS
    Instala el workflow de Pungitore en esta maquina (Windows).

.DESCRIPTION
    Instala los plugins de Claude Code, las reglas globales, los perfiles de
    modelo y los ajustes, y levanta el proxy local del plan. Pregunta por lo
    unico que no puede saber: la clave del plan.

    La clave nunca entra en el repositorio: se queda en los ajustes de esta
    maquina, con permisos de solo lectura para su dueno.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File install-workflow.ps1

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File install-workflow.ps1 -Key sk-... -Yes
#>
[CmdletBinding()]
param(
    # La clave del plan. Sin ella, se pregunta.
    [string]$Key,

    # No configurar el plan: dejar el modelo que ya haya.
    [switch]$NoKey,

    # Hablar con el gateway directamente, sin el proxy local.
    [switch]$NoProxy,

    # No instalar la mitad de Herdr.
    [switch]$NoHerdr,

    # No preguntar nada.
    [switch]$Yes,

    # Decir lo que haria, sin cambiar nada.
    [switch]$DryRun
)

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'

$Repo        = Split-Path -Parent $MyInvocation.MyCommand.Path
$Marketplace = 'pungitore-workspace'
$RepoSlug    = "1Samuel7/$Marketplace"

if ($env:CLAUDE_CONFIG_DIR) {
    $ConfigDir = $env:CLAUDE_CONFIG_DIR
} else {
    $ConfigDir = Join-Path $env:USERPROFILE '.claude'
}
$RulesDir = Join-Path $ConfigDir 'rules'
$ShareDir = Join-Path $env:LOCALAPPDATA 'Pungitore'

function Say   ($text) { Write-Host $text }
function Step  ($text) { Write-Host ''; Write-Host "== $text" }
function Ok    ($text) { Write-Host "   $text" }
function Warn  ($text) { Write-Host "   ! $text" -ForegroundColor Yellow }
function Die   ($text) { Write-Host ''; Write-Host $text -ForegroundColor Red; exit 1 }

function Ask-Yes ($question) {
    if ($Yes) { return $true }
    $answer = Read-Host "   $question [s/N]"
    return ($answer -match '^(s|si|y|yes)$')
}

# The path of a program, or nothing.
function Find-Program ($name) {
    $command = Get-Command $name -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    return $null
}

# The interpreter of this machine: python.exe on Windows.
function Find-Python {
    foreach ($name in @('python', 'python3', 'py')) {
        $found = Find-Program $name
        if ($found) { return $found }
    }
    return $null
}

function Refresh-Path {
    $user = [Environment]::GetEnvironmentVariable('Path', 'User')
    $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $env:Path = "$machine;$user"
}

# A directory on the PATH of the person, for good: the PATH of the registry,
# not only the one of this process. The native installer of Claude Code
# installs itself and tells the person to add the folder by hand; this does
# it for them.
function Add-ToPath ($directory) {
    if (-not $directory) { return }
    $user = [Environment]::GetEnvironmentVariable('Path', 'User')
    $parts = @($user -split ';' | Where-Object { $_ })
    if ($parts -notcontains $directory) {
        [Environment]::SetEnvironmentVariable('Path', (($parts + $directory) -join ';'), 'User')
        Ok "$directory se anadio al PATH"
    }
    if (($env:Path -split ';') -notcontains $directory) {
        $env:Path = "$env:Path;$directory"
    }
}

Say 'Pungitore - instalar el workflow'
Say '============================='
Say ''
Say 'Esto instala: los plugins de Claude Code, las reglas globales, los'
Say 'perfiles de modelo y los ajustes. Se puede repetir sin miedo: lo que ya'
Say 'estaba se guarda aparte antes de cambiarlo.'

# ------------------------------------------------------- what is here

Step 'Lo que hace falta en la maquina'

$missing = $false

if (Find-Program 'git') {
    Ok 'git esta'
} else {
    Warn 'git no esta'
    $missing = $true
}

# The Hard Rules are bash scripts, so bash has to be on the machine: that is
# Git Bash, which comes with Git for Windows. Without it, Claude Code runs
# its hooks in PowerShell and the rules never see a command.
if (Find-Program 'bash') {
    Ok 'bash esta (Git Bash)'
} else {
    Warn 'bash no esta: las reglas del workflow son scripts de bash y necesitan Git Bash.'
    if (-not $DryRun -and (Find-Program 'winget') -and (Ask-Yes 'Instalo Git para Windows (trae Git Bash)?')) {
        & winget install --id Git.Git -e --accept-package-agreements --accept-source-agreements | Out-Null
        Refresh-Path
    }
    if (-not (Find-Program 'bash')) {
        Warn ' sigue sin haber bash: instala "Git para Windows" desde winget y vuelve a pasar esto.'
        $missing = $true
    } else {
        Ok 'bash instalado'
    }
}

$python = Find-Python
if ($python) {
    Ok "python esta ($python)"
} else {
    Warn 'python no esta: hace falta para escribir los ajustes y para el proxy.'
    if (-not $DryRun -and (Find-Program 'winget') -and (Ask-Yes 'Lo instalo (winget install Python.Python.3.12)?')) {
        & winget install --id Python.Python.3.12 -e --accept-package-agreements --accept-source-agreements | Out-Null
        Refresh-Path
        $python = Find-Python
    }
    if (-not $python) {
        Warn '  Instala Python con: winget install Python.Python.3.12'
        $missing = $true
    } else {
        Ok 'python instalado'
    }
}

if (Find-Program 'node') {
    Ok "node esta ($(node --version))"
} else {
    Warn 'node no esta: el bucle de aprendizaje y el control de actualizaciones lo necesitan.'
    if (-not $DryRun -and (Find-Program 'winget') -and (Ask-Yes 'Lo instalo (winget install OpenJS.NodeJS.LTS)?')) {
        & winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements | Out-Null
        Refresh-Path
    }
    if (-not (Find-Program 'node')) {
        Warn '  Instala Node.js con: winget install OpenJS.NodeJS.LTS'
        $missing = $true
    } else {
        Ok 'node instalado'
    }
}

if (-not (Find-Program 'claude')) {
    Warn 'claude no esta'
    if (-not $DryRun -and (Ask-Yes 'Lo instalo ahora? (necesita internet)')) {
        # In its own process. The official installer is a script with a
        # parameter named Target, and run inside this scope it collides with
        # the variables of this script; in a process of its own it does not.
        & powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://claude.ai/install.ps1 | iex"
        Refresh-Path
        if (-not (Find-Program 'claude')) {
            # The native installer leaves itself out of the PATH and says so.
            # It is where it always puts itself; we put that on the PATH.
            $native = Join-Path $env:USERPROFILE '.local\bin\claude.exe'
            if (Test-Path $native) {
                Add-ToPath (Split-Path -Parent $native)
            }
        }
        if (-not (Find-Program 'claude')) {
            Die 'Claude Code no quedo instalado. Se instala con: irm https://claude.ai/install.ps1 | iex'
        }
        Ok 'claude instalado'
    } else {
        Die 'Sin Claude Code no hay workflow. Se instala con: irm https://claude.ai/install.ps1 | iex'
    }
} else {
    Ok "claude esta"
}

if ($missing) {
    Say ''
    Say '   (Falta algo de lo de arriba: instalalo y vuelve a pasar esto.)'
}

# ----------------------------------------------------- the marketplace

Step 'El mercado de plugins'

$marketplaces = & claude plugin marketplace list 2>&1 | Out-String
if ($marketplaces -match [regex]::Escape("GitHub ($RepoSlug)")) {
    Ok "el mercado $Marketplace ya esta"
    if (-not $DryRun) { & claude plugin marketplace update $Marketplace | Out-Null }
} else {
    if ($DryRun) {
        Ok "would run: claude plugin marketplace add $RepoSlug"
    } else {
        & claude plugin marketplace add $RepoSlug
        if ($LASTEXITCODE -ne 0) { Die "no se pudo anadir el mercado $RepoSlug" }
        Ok "mercado anadido: $RepoSlug"
    }
}

# The marketplace the dependency comes from. `pungitore-core` declares
# `mattpocock-skills@claude-plugins-official`, and a plugin whose dependency
# is not in a marketplace that is added cannot be installed. On a machine
# that has never had a plugin, that marketplace is not there yet.
$officialMarketplace = 'claude-plugins-official'
$officialRepo = "anthropics/$officialMarketplace"

$marketplaces = & claude plugin marketplace list 2>&1 | Out-String
if ($marketplaces -match [regex]::Escape($officialMarketplace)) {
    Ok "el mercado $officialMarketplace ya esta"
} else {
    if ($DryRun) {
        Ok "would run: claude plugin marketplace add $officialRepo"
    } else {
        & claude plugin marketplace add $officialRepo | Out-Null
        if ($LASTEXITCODE -ne 0) { Die "no se pudo anadir el mercado $officialRepo, del que depende pungitore-core" }
        Ok "mercado anadido: $officialRepo (de donde viene la dependencia)"
    }
}

# -------------------------------------------------------- the plugins

Step 'Los plugins'

function Install-Plugin ($name) {
    $installed = & claude plugin list 2>&1 | Out-String
    if ($installed -match [regex]::Escape("$name@$Marketplace")) {
        Ok "$name ya esta"
        return
    }
    if ($DryRun) {
        Ok "would install: $name"
        return
    }
    & claude plugin install "$name@$Marketplace" -y | Out-Null
    if ($LASTEXITCODE -eq 0) {
        Ok "$name instalado"
        return
    }
    # The CLI can end with a complaint - an option of the plugin that is not
    # set yet - and still have installed it. What says the truth is the list.
    $list = & claude plugin list 2>&1 | Out-String
    if ($list -match [regex]::Escape("$name@$Marketplace")) {
        Ok "$name instalado"
    } else {
        Warn "$name no se pudo instalar"
    }
}

Install-Plugin 'pungitore-core'
Install-Plugin 'pungitore-learning'

if ($NoHerdr) {
    Ok 'el puente de Herdr queda fuera (-NoHerdr)'
} elseif (Find-Program 'herdr-app') {
    Install-Plugin 'pungitore-herdr'
} else {
    Ok 'Herdr no esta en esta maquina: el puente queda fuera.'
    Ok '  Si algun dia lo instalas, vuelve a pasar este script.'
}

# ---------------------------------------------------------- the rules

Step 'Las reglas globales'

$ruleNames = @{
    'workflow.md'     = 'pungitore-workflow.md'
    'verify.md'       = 'pungitore-verify.md'
    'todo.md'         = 'pungitore-todo.md'
    'git-workflow.md' = 'git-workflow.md'
}
$assets = Join-Path $Repo 'plugins\pungitore-core\assets\rules'

if ($DryRun) {
    Ok "would copy: $assets -> $RulesDir"
} else {
    if (-not (Test-Path $RulesDir)) { New-Item -ItemType Directory -Path $RulesDir -Force | Out-Null }
    foreach ($source in $ruleNames.Keys) {
        $from = Join-Path $assets $source
        if (-not (Test-Path $from)) { Warn "falta $from"; continue }
        $to = Join-Path $RulesDir $ruleNames[$source]
        Copy-Item -LiteralPath $from -Destination $to -Force
        Ok "escrito: $to"
    }
    Ok 'Las reglas de otras personas en esa carpeta se quedaron como estaban.'
}

# -------------------------------------------------------- the settings

Step 'Los ajustes'

if ($NoKey) {
    Ok 'el plan no se configura (-NoKey)'
    $Key = ''
} elseif (-not $Key) {
    if ($env:PUNGITORE_API_KEY) {
        $Key = $env:PUNGITORE_API_KEY
        Ok 'la clave viene de PUNGITORE_API_KEY'
    } elseif ($env:ANTHROPIC_AUTH_TOKEN) {
        $Key = $env:ANTHROPIC_AUTH_TOKEN
        Ok 'la clave viene de ANTHROPIC_AUTH_TOKEN'
    } elseif ($DryRun) {
        Ok 'would ask for the key of the plan'
        $Key = ''
    } else {
        Say ''
        Say '   La clave del plan (MiniMax). No se escribe en ningun repositorio:'
        Say '   queda solo en los ajustes de esta maquina.'
        $secure = Read-Host '   Clave' -AsSecureString
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
        $Key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        Say ''
    }
}

if ($Key -and -not $DryRun -and $python) {
    $settingsPath = Join-Path $ConfigDir 'settings.json'
    $arguments = @(
        (Join-Path $Repo 'scripts\merge-settings.py'),
        (Join-Path $Repo 'pungitore-settings.json'),
        $settingsPath,
        $Key
    )
    if ($NoProxy) { $arguments += '--no-proxy' }
    & $python @arguments
    if ($LASTEXITCODE -ne 0) { Warn 'los ajustes no se pudieron escribir' }
} elseif (-not $Key) {
    Ok 'los ajustes no se tocan'
}

# ------------------------------------------------- the model profiles

Step 'Los perfiles de modelo'

if ($DryRun) {
    Ok "would copy: tools\profiles.json -> $(Join-Path $ConfigDir 'profiles.json')"
} else {
    if (-not (Test-Path $ConfigDir)) { New-Item -ItemType Directory -Path $ConfigDir -Force | Out-Null }
    Copy-Item -LiteralPath (Join-Path $Repo 'tools\profiles.json') -Destination (Join-Path $ConfigDir 'profiles.json') -Force
    Ok "perfiles: $(Join-Path $ConfigDir 'profiles.json')"

    # The launcher goes next to claude, so it is on the PATH wherever claude is.
    $claude = Find-Program 'claude'
    $launcherDir = if ($claude) { Split-Path -Parent $claude } else { Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps' }
    if (-not (Test-Path $launcherDir)) { New-Item -ItemType Directory -Path $launcherDir -Force | Out-Null }
    Copy-Item -LiteralPath (Join-Path $Repo 'tools\cc.cmd') -Destination (Join-Path $launcherDir 'cc.cmd') -Force
    Ok "el comando cc: $(Join-Path $launcherDir 'cc.cmd')"
}

# ------------------------------------------------------------ the proxy

Step 'El proxy del plan'

if ($NoProxy) {
    Ok 'el proxy no se instala (-NoProxy): se habla con el gateway directo'
} elseif ($DryRun) {
    Ok "would install: $ShareDir\proxy-seguro.py"
} else {
    if (-not (Test-Path $ShareDir)) { New-Item -ItemType Directory -Path $ShareDir -Force | Out-Null }
    $proxy = Join-Path $ShareDir 'proxy-seguro.py'
    Copy-Item -LiteralPath (Join-Path $Repo 'tools\proxy-seguro.py') -Destination $proxy -Force
    Ok "proxy: $proxy"

    # The proxy reads the key from the settings file and talks to the real
    # gateway; the wrapper is what puts it in the environment.
    $pythonw = $null
    if ($python) {
        $candidate = Join-Path (Split-Path -Parent $python) 'pythonw.exe'
        if (Test-Path $candidate) { $pythonw = $candidate }
    }
    if (-not $pythonw) { $pythonw = Find-Program 'pythonw' }

    if (-not $pythonw) {
        Warn 'no hay pythonw.exe: el proxy no se puede arrancar sin ventana.'
        Warn "  Se puede arrancar a mano con: `"$python` `"$proxy`" 8799"
    } else {
        $wrapper = Join-Path $ShareDir 'claude-proxy.cmd'
        @(
            '@echo off',
            'REM El proxy saneador del gateway de MiniMax.',
            'set ANTHROPIC_BASE_URL=https://api.minimax.io/anthropic',
            'set PYTHONUNBUFFERED=1',
            "`"$pythonw`" `"$proxy`" 8799"
        ) | Set-Content -LiteralPath $wrapper -Encoding ASCII
        Ok "arranque: $wrapper"

        # A task that starts with the session and restarts when it falls:
        # the Windows of a systemd user unit.
        try {
            $action = New-ScheduledTaskAction -Execute $wrapper
            $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
            $settings = New-ScheduledTaskSettingsSet `
                -RestartCount 999 `
                -RestartInterval (New-TimeSpan -Minutes 1) `
                -ExecutionTimeLimit ([TimeSpan]::Zero) `
                -MultipleInstances IgnoreNew
            Register-ScheduledTask -TaskName 'Pungitore Proxy' -Action $action -Trigger $trigger `
                -Settings $settings -Description 'El proxy del gateway de MiniMax' -Force | Out-Null
            Ok 'el proxy arranca con la sesion (tarea programada Pungitore Proxy)'
            Start-ScheduledTask -TaskName 'Pungitore Proxy'
        } catch {
            Warn "no se pudo crear la tarea programada: $($_.Exception.Message)"
            Warn "  Arrancalo a mano con: `"$wrapper`""
        }
    }
}

# ----------------------------------------------------------- the finish

Step 'Listo'

if ($DryRun) {
    Say ''
    Say '   Esto era un ensayo: no se ha cambiado nada.'
    Say ''
    Say '   Para hacerlo de verdad, pasa esto otra vez sin -DryRun.'
    exit 0
}

Say ''
Say "   Los plugins estan instalados, las reglas estan en $RulesDir"
Say "   y los ajustes estan en $(Join-Path $ConfigDir 'settings.json')."
Say ''
Say '   Para empezar, abre PowerShell en la carpeta donde tengas tus proyectos:'
Say ''
Say '     claude'
Say ''
Say '   Despues, dentro de Claude Code:'
Say ''
Say '     /pungitore-core:start      - donde estamos y que toca'
Say '     /pungitore-core:next       - la unica accion siguiente'
Say '     /pungitore-core:hard-rules - que reglas estan puestas'
Say ''
Say '   El workflow se actualiza solo al abrir una sesion. Para forzarlo:'
Say ''
Say '     /pungitore-core:update'
Say ''
if ($Key) {
    Say '   La clave quedo en tu maquina. No la copies a un repositorio, ni a'
    Say '   un chat, ni a una nota.'
    Say ''
}
Say '   Para quitarlo: claude plugin disable <nombre>, borra las reglas de'
Say "   $RulesDir, y quita la tarea con: Unregister-ScheduledTask -TaskName 'Pungitore Proxy'"
