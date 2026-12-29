#!/usr/bin/env bash
# windows-test-kit.sh — the windows testing kit, into another repository.
#
#   bash scripts/windows-test-kit.sh /ruta/al/otro/repositorio
#
# It leaves in that repository:
#
#   .github/workflows/windows-check.yml   the workflow: a real Windows, on
#                                         every push
#   .github/workflows/check-windows.ps1    the generic checker
#   windows-check.json                     what the machine should have
#   windows-sandbox/WindowsSandbox.wsb    the disposable Windows
#
# The command that runs on Windows is asked for, or given with --command.
# Everything can be changed by hand afterwards: the kit is a starting
# point, not a cage.
#
# The guide is in docs/COMO-PROBAR-WINDOWS.md.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KIT="$ROOT/tools/windows-test-kit"

TARGET=""
NAME=""
COMMAND=""
SANDBOX_COMMAND=""
SANDBOX_SCRIPT=""

say()  { printf '%s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
ok()   { printf '   %s\n' "$*"; }
die()  { printf '\n%s\n' "$*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --name)             NAME="$2"; shift 2 ;;
    --command)          COMMAND="$2"; shift 2 ;;
    --sandbox-command)  SANDBOX_COMMAND="$2"; shift 2 ;;
    --sandbox-script)   SANDBOX_SCRIPT="$2"; shift 2 ;;
    -h|--help)
      say "uso: windows-test-kit.sh REPOSITORIO [--name NOMBRE] [--command CMD] [--sandbox-command CMD] [--sandbox-script RUTA]"
      exit 0 ;;
    -*)
      die "opcion desconocida: $1" ;;
    *)
      TARGET="$1"; shift ;;
  esac
done

[ -n "$TARGET" ] || die "falta el repositorio donde dejar el kit"
[ -d "$TARGET" ] || die "no existe el directorio: $TARGET"
TARGET="$(cd "$TARGET" && pwd)"

if [ -z "$NAME" ]; then
  NAME="$(basename "$TARGET")"
fi

if [ -z "$COMMAND" ]; then
  say ""
  say "   ¿Que comando tiene que correr en Windows?"
  say "   (se puede cambiar despues en .github/workflows/windows-check.yml)"
  printf '   > '
  read -r COMMAND
  COMMAND="${COMMAND:-Write-Host 'aqui va el comando'}"
fi

# The folder inside the sandbox: the name of the repository, without the
# spaces, so the command can be typed without escaping.
SANDBOX_NAME="$(printf '%s' "$NAME" | sed 's/[^A-Za-z0-9_-]/-/g')"
SANDBOX_FOLDER="C:\\$SANDBOX_NAME"

if [ -z "$SANDBOX_COMMAND" ]; then
  if [ -n "$SANDBOX_SCRIPT" ]; then
    SANDBOX_COMMAND="cmd.exe /k \"powershell -ExecutionPolicy Bypass -File $SANDBOX_FOLDER\\$SANDBOX_SCRIPT\""
  else
    SANDBOX_COMMAND="cmd.exe /k \"echo abre aqui la terminal y corre lo que quieras probar\""
  fi
fi

step "El workflow"

mkdir -p "$TARGET/.github/workflows"
python3 - "$KIT/windows-check.yml.in" "$TARGET/.github/workflows/windows-check.yml" \
  "$NAME" "$COMMAND" <<'PYTHON'
import sys

template_path, out_path, name, command = sys.argv[1:5]

with open(template_path, encoding="utf-8") as handle:
    template = handle.read()

template = template.replace("@@NAME@@", name)
template = template.replace("@@LABEL@@", "the command of the repository")
template = template.replace("@@COMMAND@@", command)

with open(out_path, "w", encoding="utf-8") as handle:
    handle.write(template)
PYTHON
ok ".github/workflows/windows-check.yml"

cp "$KIT/check-windows.ps1" "$TARGET/.github/workflows/check-windows.ps1"
ok ".github/workflows/check-windows.ps1"

if [ -f "$TARGET/windows-check.json" ]; then
  ok "windows-check.json ya estaba: no se toca"
else
  cp "$KIT/windows-check.json.ejemplo" "$TARGET/windows-check.json"
  ok "windows-check.json (por rellenar)"
fi

step "El Sandbox"

mkdir -p "$TARGET/windows-sandbox"
python3 - "$KIT/WindowsSandbox.wsb.in" "$TARGET/windows-sandbox/WindowsSandbox.wsb" \
  "$TARGET" "\\$SANDBOX_NAME" "$SANDBOX_COMMAND" <<'PYTHON'
import sys

template_path, out_path, host, folder, command = sys.argv[1:6]

with open(template_path, encoding="utf-8") as handle:
    template = handle.read()

template = template.replace("@@HOSTFOLDER@@", host)
template = template.replace("@@SANDBOXFOLDER@@", folder)
template = template.replace("@@COMMAND@@", command.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))

with open(out_path, "w", encoding="utf-8") as handle:
    handle.write(template)
PYTHON
ok "windows-sandbox/WindowsSandbox.wsb"

step "Listo"
say "   El repositorio $TARGET ya tiene el kit."
say ""
say "   Falta rellenar windows-check.json con lo que esa maquina deberia"
say "   tener, y abrir el .wsb con doble clic para probarlo a mano."
say ""
say "   La guia esta en $ROOT/docs/COMO-PROBAR-WINDOWS.md"
