<#
.SYNOPSIS
    El instalador de doble clic del workflow de Pungitore (Windows).

.DESCRIPTION
    Una ventana que guia a la familia paso a paso: pide el archivo con la
    clave (el que va en el pendrive), muestra lo que se va a instalar y deja
    ver el proceso mientras ocurre.

    La ventana no reinstala nada por su cuenta: llama a install-workflow.ps1,
    que es el que sabe. Este guion solo guía y muestra.

    En modo -Auto no abre ninguna ventana y sirve para las pruebas automáticas.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File instalar.ps1

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File instalar.ps1 -Auto -KeyFile C:\pungitore-clave.json
#>
[CmdletBinding()]
param(
    # El archivo con la clave (pungitore-clave.json).
    [string]$KeyFile,

    # La clave, si ya se tiene a mano.
    [string]$Key,

    # Sin ventana: solo el proceso, para las pruebas.
    [switch]$Auto,

    # No preguntar nada más.
    [switch]$Yes,

    # La carpeta donde vive el instalador (install-workflow.ps1 y compañía).
    [string]$Payload,

    # El PowerShell que hace la instalacion. Por defecto, el del sistema.
    [string]$PowerShell
)

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'

if (-not $Payload) { $Payload = $PSScriptRoot }
if (-not $Payload) { $Payload = (Get-Location).Path }

# ------------------------------------------------------------------ the log

$script:LogPath = Join-Path ([System.IO.Path]::GetTempPath()) ("pungitore-instalacion-{0}.log" -f (Get-Random))
$script:LogTail = New-Object System.Collections.Generic.List[string]

function Say ($text) { Write-Host $text }
function Ok   ($text) { Write-Host "   $text" }

# ---------------------------------------------------------------- the steps

# The same order install-workflow.ps1 walks through. The window checks them
# off as they arrive, so the person sees where the install is.
$script:Steps = @(
    'Preparar la maquina',
    'El mercado de plugins',
    'Instalar los plugins',
    'Escribir las reglas globales',
    'Escribir los ajustes',
    'Copiar los perfiles de modelo',
    'Levantar el proxy del plan',
    'Terminar'
)

# The headers install-workflow.ps1 prints, in the same order. They are
# compared without accents, so the one written with them and the one
# written without are the same header.
$script:Headers = @(
    'lo que hace falta en la maquina'
    'el mercado de plugins'
    'los plugins'
    'las reglas globales'
    'los ajustes'
    'los perfiles de modelo'
    'el proxy del plan'
    'listo'
)

function Normalize-Header ($text) {
    $lower = $text.ToLower()
    $lower = $lower -replace 'á', 'a' -replace 'é', 'e' -replace 'í', 'i' -replace 'ó', 'o' -replace 'ú', 'u' -replace 'ñ', 'n'
    return $lower.Trim()
}

# ------------------------------------------------------------ the key file

function Read-KeyFile ($path) {
    # A JSON file with the key, or a plain text file with the key on the
    # first line. Returns nothing when the file is not there.
    if (-not (Test-Path -LiteralPath $path)) { return $null }
    $text = Get-Content -LiteralPath $path -Raw -Encoding UTF8
    if (-not $text) { return $null }
    $text = $text.Trim()

    if ($text.StartsWith('{')) {
        try {
            $json = $text | ConvertFrom-Json
            if ($json.apiKey) { return $json.apiKey.Trim() }
            if ($json.ANTHROPIC_API_KEY) { return $json.ANTHROPIC_API_KEY.Trim() }
        } catch {
            return $null
        }
        return $null
    }

    $line = ($text -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -First 1)
    if ($line) { return $line.Trim() }
    return $null
}

function Find-KeyFile {
    # The file next to the installer, in the current folder, and on every
    # drive: the pendrive is the usual place.
    $candidates = @()
    $candidates += (Join-Path $Payload 'pungitore-clave.json')
    $candidates += (Join-Path (Get-Location).Path 'pungitore-clave.json')
    try {
        foreach ($drive in [System.IO.DriveInfo]::GetDrives()) {
            if (-not $drive.IsReady) { continue }
            $candidates += (Join-Path $drive.RootDirectory.FullName 'pungitore-clave.json')
            $candidates += (Join-Path $drive.RootDirectory.FullName 'pungitore\pungitore-clave.json')
        }
    } catch {
        # A drive that is not ready is not a reason to stop.
    }
    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    return $null
}

# --------------------------------------------------------------- the child

function Find-PowerShell {
    # The PowerShell that does the install. The one of the system is the
    # usual answer; a machine with only PowerShell 7 has no powershell.exe,
    # and that one works just as well.
    if ($PowerShell) { return $PowerShell }
    $system = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    if ($env:SystemRoot -and (Test-Path -LiteralPath $system)) { return $system }
    foreach ($name in @('pwsh', 'powershell')) {
        $found = Get-Command $name -ErrorAction SilentlyContinue
        if ($found) { return $found.Source }
    }
    return $null
}

function Start-Install ($apiKey, $logFile) {
    # The install runs in its own process so that a crash cannot take the
    # window with it, and so the window can read the log as it is written.
    $script = Join-Path $Payload 'install-workflow.ps1'
    if (-not (Test-Path -LiteralPath $script)) {
        throw "No se encuentra install-workflow.ps1 en $Payload"
    }

    $shell = Find-PowerShell
    if (-not $shell) { throw 'No se encuentra PowerShell en esta maquina' }

    # The output of the install goes to the log file, which the window reads
    # as it is written. Redirecting it from cmd is what keeps this simple:
    # reading the events of the process would need a runspace that the
    # thread of the event does not have.
    $comspec = $env:ComSpec
    if (-not $comspec) { $comspec = 'cmd.exe' }

    $start = New-Object System.Diagnostics.ProcessStartInfo
    $start.FileName = $comspec
    $start.Arguments = '/c ""{0}" -NoProfile -ExecutionPolicy Bypass -File "{1}" -Yes > "{2}" 2>&1"' -f $shell, $script, $logFile
    $start.WorkingDirectory = $Payload
    $start.UseShellExecute = $false
    # The key travels in the environment, never in the command line, where
    # anyone could read it off the list of processes.
    $start.EnvironmentVariables['PUNGITORE_API_KEY'] = $apiKey

    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $start
    $process.Start() | Out-Null
    return $process
}

# --------------------------------------------------------------- the window

function New-WizardWindow ($apiKeyFromFile) {
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing

    [System.Windows.Forms.Application]::EnableVisualStyles()

    $form = New-Object System.Windows.Forms.Form
    $form.Text = 'Instalar el workflow de Pungitore'
    $form.Size = New-Object System.Drawing.Size(820, 620)
    $form.StartPosition = 'CenterScreen'
    $form.FormBorderStyle = 'FixedDialog'
    $form.MaximizeBox = $false
    $form.Font = New-Object System.Drawing.Font('Segoe UI', 9)

    $title = New-Object System.Windows.Forms.Label
    $title.Text = 'Instalar el workflow de Pungitore'
    $title.Font = New-Object System.Drawing.Font('Segoe UI', 16, [System.Drawing.FontStyle]::Bold)
    $title.AutoSize = $true
    $title.Location = New-Object System.Drawing.Point(18, 14)
    $form.Controls.Add($title)

    $intro = New-Object System.Windows.Forms.Label
    $intro.Text = 'Vas a instalar el flujo de trabajo completo: los plugins, las reglas, los ajustes, los perfiles de modelo y el proxy del plan. Solo hace falta la clave.'
    $intro.AutoSize = $false
    $intro.Size = New-Object System.Drawing.Size(784, 34)
    $intro.Location = New-Object System.Drawing.Point(20, 48)
    $form.Controls.Add($intro)

    # --- 1. the key -------------------------------------------------------

    $groupKey = New-Object System.Windows.Forms.GroupBox
    $groupKey.Text = '1. La clave del plan'
    $groupKey.Location = New-Object System.Drawing.Point(16, 88)
    $groupKey.Size = New-Object System.Drawing.Size(788, 128)
    $form.Controls.Add($groupKey)

    $radioFile = New-Object System.Windows.Forms.RadioButton
    $radioFile.Name = 'radioFile'
    $radioFile.Text = 'Tengo el archivo de clave (pungitore-clave.json)'
    $radioFile.AutoSize = $true
    $radioFile.Location = New-Object System.Drawing.Point(14, 22)
    $radioFile.Checked = $true
    $groupKey.Controls.Add($radioFile)

    $textPath = New-Object System.Windows.Forms.TextBox
    $textPath.Name = 'textPath'
    $textPath.Location = New-Object System.Drawing.Point(34, 48)
    $textPath.Size = New-Object System.Drawing.Size(560, 23)
    $groupKey.Controls.Add($textPath)

    $buttonBrowse = New-Object System.Windows.Forms.Button
    $buttonBrowse.Name = 'buttonBrowse'
    $buttonBrowse.Text = 'Examinar...'
    $buttonBrowse.Location = New-Object System.Drawing.Point(602, 47)
    $buttonBrowse.Size = New-Object System.Drawing.Size(90, 25)
    $groupKey.Controls.Add($buttonBrowse)

    $radioType = New-Object System.Windows.Forms.RadioButton
    $radioType.Name = 'radioType'
    $radioType.Text = 'Escribir la clave a mano'
    $radioType.AutoSize = $true
    $radioType.Location = New-Object System.Drawing.Point(14, 84)
    $groupKey.Controls.Add($radioType)

    $textKey = New-Object System.Windows.Forms.TextBox
    $textKey.Name = 'textKey'
    $textKey.Location = New-Object System.Drawing.Point(150, 82)
    $textKey.Size = New-Object System.Drawing.Size(444, 23)
    $textKey.UseSystemPasswordChar = $true
    $groupKey.Controls.Add($textKey)

    # --- 2. what it installs ---------------------------------------------

    $groupSteps = New-Object System.Windows.Forms.GroupBox
    $groupSteps.Text = '2. Lo que se instala'
    $groupSteps.Location = New-Object System.Drawing.Point(16, 224)
    $groupSteps.Size = New-Object System.Drawing.Size(788, 116)
    $form.Controls.Add($groupSteps)

    $checkSteps = New-Object System.Windows.Forms.CheckedListBox
    $checkSteps.Name = 'checkSteps'
    $checkSteps.Location = New-Object System.Drawing.Point(12, 20)
    $checkSteps.Size = New-Object System.Drawing.Size(760, 88)
    $checkSteps.CheckOnClick = $false
    $groupSteps.Controls.Add($checkSteps)
    # The index that Add returns would leave the function with something
    # else to return, and the caller wants the window and nothing else.
    foreach ($step in $script:Steps) { $checkSteps.Items.Add($step, $false) | Out-Null }

    # --- 3. the log --------------------------------------------------------

    $labelLog = New-Object System.Windows.Forms.Label
    $labelLog.Text = '3. El proceso'
    $labelLog.AutoSize = $true
    $labelLog.Location = New-Object System.Drawing.Point(18, 348)
    $form.Controls.Add($labelLog)

    $boxLog = New-Object System.Windows.Forms.RichTextBox
    $boxLog.Name = 'boxLog'
    $boxLog.Location = New-Object System.Drawing.Point(18, 370)
    $boxLog.Size = New-Object System.Drawing.Size(784, 168)
    $boxLog.ReadOnly = $true
    $boxLog.BackColor = [System.Drawing.Color]::FromArgb(24, 24, 24)
    $boxLog.ForeColor = [System.Drawing.Color]::Gainsboro
    $boxLog.Font = New-Object System.Drawing.Font('Consolas', 9)
    $boxLog.WordWrap = $false
    $form.Controls.Add($boxLog)

    $bar = New-Object System.Windows.Forms.ProgressBar
    $bar.Location = New-Object System.Drawing.Point(18, 542)
    $bar.Size = New-Object System.Drawing.Size(784, 18)
    $bar.Style = 'Marquee'
    $bar.Visible = $false
    $form.Controls.Add($bar)

    $labelState = New-Object System.Windows.Forms.Label
    $labelState.Text = 'Listo para empezar.'
    $labelState.AutoSize = $true
    $labelState.Location = New-Object System.Drawing.Point(18, 566)
    $form.Controls.Add($labelState)

    $buttonInstall = New-Object System.Windows.Forms.Button
    $buttonInstall.Name = 'buttonInstall'
    $buttonInstall.Text = 'Instalar'
    $buttonInstall.Size = New-Object System.Drawing.Size(120, 32)
    $buttonInstall.Location = New-Object System.Drawing.Point(574, 562)
    $form.Controls.Add($buttonInstall)

    $buttonClose = New-Object System.Windows.Forms.Button
    $buttonClose.Name = 'buttonClose'
    $buttonClose.Text = 'Cerrar'
    $buttonClose.Size = New-Object System.Drawing.Size(120, 32)
    $buttonClose.Location = New-Object System.Drawing.Point(700, 562)
    $form.Controls.Add($buttonClose)

    # --- behaviour ---------------------------------------------------------

    if ($apiKeyFromFile) {
        # The key came in with -KeyFile: it is already loaded.
        $textKey.Text = $apiKeyFromFile
        $radioType.Checked = $true
        $labelState.Text = 'La clave ya esta cargada. Pulsa Instalar.'
    } else {
        $found = Find-KeyFile
        if ($found) {
            $textPath.Text = $found
            $labelState.Text = "Se encontro la clave en: $found"
        } else {
            $radioType.Checked = $true
            $labelState.Text = 'Elige el archivo de clave o escribe la clave a mano.'
        }
    }

    $buttonBrowse.Add_Click({
        $dialog = New-Object System.Windows.Forms.OpenFileDialog
        $dialog.Title = 'Elige el archivo con la clave'
        $dialog.Filter = 'Archivo de clave (*.json;*.txt)|*.json;*.txt|Todos los archivos (*.*)|*.*'
        if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
            $textPath.Text = $dialog.FileName
            $radioFile.Checked = $true
        }
    })

    $buttonInstall.Add_Click({
        $key = $null
        if ($radioFile.Checked) {
            $path = $textPath.Text.Trim()
            if (-not $path) {
                [System.Windows.Forms.MessageBox]::Show('Elige el archivo con la clave, o escribe la clave a mano.', 'Falta la clave') | Out-Null
                return
            }
            $key = Read-KeyFile $path
            if (-not $key) {
                [System.Windows.Forms.MessageBox]::Show("No se pudo leer una clave de $path. El archivo debe tener la clave en apiKey, o ser un texto con la clave en la primera linea.", 'No se pudo leer la clave') | Out-Null
                return
            }
        } else {
            $key = $textKey.Text.Trim()
            if (-not $key) {
                [System.Windows.Forms.MessageBox]::Show('Escribe la clave del plan.', 'Falta la clave') | Out-Null
                return
            }
        }

        $buttonInstall.Enabled = $false
        $buttonBrowse.Enabled = $false
        $textPath.Enabled = $false
        $textKey.Enabled = $false
        $radioFile.Enabled = $false
        $radioType.Enabled = $false
        $bar.Visible = $true
        $labelState.Text = 'Instalando...'

        try {
            $process = Start-Install $key $script:LogPath
        } catch {
            $bar.Visible = $false
            $labelState.Text = "No se pudo empezar: $($_.Exception.Message)"
            $buttonInstall.Enabled = $true
            $buttonBrowse.Enabled = $true
            $textPath.Enabled = $true
            $textKey.Enabled = $true
            $radioFile.Enabled = $true
            $radioType.Enabled = $true
            return
        }

        # The log is read as it is written, so the window shows the install.
        # The state lives in a hashtable: a scriptblock that runs later
        # cannot write back into the scope it was written in.
        $state = @{ offset = 0; process = $process }
        $timer = New-Object System.Windows.Forms.Timer
        $timer.Interval = 250
        $timer.Add_Tick({
            if (Test-Path -LiteralPath $script:LogPath) {
                $content = $null
                try { $content = Get-Content -LiteralPath $script:LogPath -Raw -ErrorAction Stop } catch { $content = $null }
                if ($content -and $content.Length -gt $state.offset) {
                    $new = $content.Substring($state.offset)
                    $state.offset = $content.Length
                    $boxLog.AppendText($new)
                    $boxLog.SelectionStart = $boxLog.Text.Length
                    $boxLog.ScrollToCaret()
                    foreach ($line in ($new -split "`r?`n")) {
                        if ($line -match '^==\s+(.+)$') {
                            $title = Normalize-Header $Matches[1]
                            for ($i = 0; $i -lt $script:Headers.Count; $i++) {
                                if ($script:Headers[$i] -eq $title) {
                                    # The header announces the beginning of a
                                    # step: the one before it is done.
                                    for ($j = 0; $j -lt $i; $j++) {
                                        if (-not $checkSteps.GetItemChecked($j)) { $checkSteps.SetItemChecked($j, $true) }
                                    }
                                    break
                                }
                            }
                        }
                    }
                }
            }
            if ($state.process.HasExited) {
                $timer.Stop()
                $bar.Visible = $false
                for ($j = 0; $j -lt $checkSteps.Items.Count; $j++) {
                    if ($state.process.ExitCode -eq 0) { $checkSteps.SetItemChecked($j, $true) }
                }
                if ($state.process.ExitCode -eq 0) {
                    $labelState.Text = 'Listo. Abre una terminal y escribe claude.'
                    [System.Windows.Forms.MessageBox]::Show('Instalado. Abre una terminal y escribe claude para empezar.', 'Listo') | Out-Null
                } else {
                    $labelState.Text = "Termino con errores (codigo $($state.process.ExitCode)). El registro esta en la ventana."
                    [System.Windows.Forms.MessageBox]::Show('La instalacion termino con errores. El registro esta en la ventana de abajo.', 'No se pudo terminar') | Out-Null
                }
                $buttonInstall.Enabled = $true
                $buttonBrowse.Enabled = $true
                $textPath.Enabled = $true
                $textKey.Enabled = $true
                $radioFile.Enabled = $true
                $radioType.Enabled = $true
            }
        })
        $timer.Start()
    })

    $buttonClose.Add_Click({ $form.Close() })
    $form.Add_FormClosing({
        param($sender, $e)
        if ($buttonInstall.Enabled -eq $false) {
            $answer = [System.Windows.Forms.MessageBox]::Show('La instalacion sigue en marcha. Si sales ahora puede quedar a medias. Quitar de todos modos?', 'Salir', [System.Windows.Forms.MessageBoxButtons]::YesNo)
            if ($answer -ne [System.Windows.Forms.DialogResult]::Yes) { $e.Cancel = $true }
        }
    })

    return $form
}

function Show-Wizard ($apiKeyFromFile) {
    # The last thing the function returns is the window, whatever else it
    # may have let out along the way.
    $form = @(New-WizardWindow $apiKeyFromFile)[-1]
    [void]$form.ShowDialog()
}

# ------------------------------------------------------------------- main

# When the script is dot-sourced, only the functions are wanted: the test
# builds the window with them.
if ($MyInvocation.InvocationName -eq '.') { return }

if ($Auto) {
    # The same work without a window, for the automatic tests.
    $apiKey = $Key
    if (-not $apiKey -and $KeyFile) { $apiKey = Read-KeyFile $KeyFile }
    if (-not $apiKey) { $apiKey = $env:PUNGITORE_API_KEY }
    if (-not $apiKey) {
        Say 'Falta la clave: usa -KeyFile o -Key.'
        exit 2
    }
    Say '== El instalador'
    Ok "payload: $Payload"
    Ok "clave: desde $KeyFile"
    $process = Start-Install $apiKey $script:LogPath
    $process.WaitForExit()
    Get-Content -LiteralPath $script:LogPath -ErrorAction SilentlyContinue | ForEach-Object { Write-Host $_ }
    exit $process.ExitCode
}

if ($KeyFile) {
    $key = Read-KeyFile $KeyFile
    if (-not $key) { Say "No se pudo leer una clave de $KeyFile"; exit 2 }
    Show-Wizard $key
} else {
    Show-Wizard $null
}
