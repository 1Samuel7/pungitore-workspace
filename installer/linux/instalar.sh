#!/usr/bin/env bash
# instalar.sh — el instalador del workflow de Pungitore (Linux y macOS).
#
#   ./instalar.sh
#
# Guide the person: ask for the key file (the one that travels on the
# pendrive), show what is going to be installed, and run the install while
# the steps are checked off one by one.
#
# Options:
#   --key-file PATH   the file with the key (pungitore-clave.json)
#   --key KEY         the key itself, instead of being asked for it
#   --dry-run         say what would happen, change nothing
#   --yes             do not ask anything
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

KEY=""
KEY_FILE=""
DRY_RUN=0

say()  { printf '%s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
ok()   { printf '   %s\n' "$*"; }
warn() { printf '   ! %s\n' "$*" >&2; }
die()  { printf '\n%s\n' "$*" >&2; exit 1; }

# The steps, in the order install-workflow.sh walks through them.
LABELS=(
  "Preparar la maquina"
  "El mercado de plugins"
  "Instalar los plugins"
  "Escribir las reglas globales"
  "Escribir los ajustes"
  "Copiar los perfiles de modelo"
  "Levantar el proxy del plan"
  "Terminar"
)

# The header the installer prints for each step, in the same order. The
# accent is left out on purpose: the headers are compared without accents,
# so the one written with them and the one written without are the same.
HEADERS=(
  "Lo que hace falta en la maquina"
  "El mercado de plugins"
  "Los plugins"
  "Las reglas globales"
  "Los ajustes"
  "Los perfiles de modelo"
  "El proxy del plan"
  "Listo"
)

while [ $# -gt 0 ]; do
  case "$1" in
    --key-file) KEY_FILE="$2"; shift 2 ;;
    --key)      KEY="$2"; shift 2 ;;
    --dry-run)  DRY_RUN=1; shift ;;
    --yes)      shift ;;
    -h|--help)
      say "uso: instalar.sh [--key-file PATH] [--key KEY] [--dry-run] [--yes]"
      exit 0 ;;
    *) die "opcion desconocida: $1" ;;
  esac
done

# ---------------------------------------------------------- the key file

read_key_file() {
  # A JSON file with the key, or a text file with the key on the first line.
  [ -f "$1" ] || return 1
  if head -c 1 "$1" | grep -q '{'; then
    if command -v python3 >/dev/null 2>&1; then
      python3 -c 'import json, sys
try:
    data = json.load(open(sys.argv[1], encoding="utf-8"))
except Exception:
    sys.exit(1)
key = data.get("apiKey") or data.get("ANTHROPIC_API_KEY") or ""
if not key.strip():
    sys.exit(1)
print(key.strip())
' "$1"
      return $?
    fi
    # Without python, a JSON file is read with grep: the key is on its own line.
    grep -o '"apiKey"[[:space:]]*:[[:space:]]*"[^"]*"' "$1" | head -1 | sed 's/.*:[[:space:]]*"\(.*\)"/\1/'
    return 0
  fi
  grep -v '^[[:space:]]*$' "$1" | head -1
}

find_key_file() {
  # Next to the installer, in the current folder, and on the pendrives.
  local candidate
  for candidate in \
    "$HERE/pungitore-clave.json" \
    "$PWD/pungitore-clave.json" \
    "$HOME/Desktop/pungitore-clave.json" \
    "$HOME/Downloads/pungitore-clave.json" \
    /media/*/pungitore-clave.json \
    /run/media/*/*/pungitore-clave.json \
    /mnt/*/pungitore-clave.json ; do
    [ -f "$candidate" ] && { printf '%s' "$candidate"; return 0; }
  done
  return 1
}

# ------------------------------------------------------------- the steps

print_steps() {
  local label
  for label in "${LABELS[@]}"; do
    printf '   [ ] %s\n' "$label"
  done
}

# Without accents, so the header matches whichever way it was written.
normalize() {
  printf '%s' "$1" | tr 'ÁÉÍÓÚÑáéíóúñ' 'AEIOUNaeioun'
}

# A step is checked off when the next one starts: the header announces the
# beginning of a step, so the one before it is done.
mark_step() {
  local header index
  header="$(normalize "$1")"
  for index in "${!HEADERS[@]}"; do
    if [ "$(normalize "${HEADERS[$index]}")" = "$header" ]; then
      if [ "$index" -gt 0 ]; then
        printf '   [x] %s\n' "${LABELS[$((index - 1))]}"
      fi
      return 0
    fi
  done
  return 1
}

# ------------------------------------------------------------------ main

say ""
say "  Instalador del workflow de Pungitore"
say "  Te va a instalar los plugins, las reglas, los ajustes, los perfiles"
say "  de modelo y el proxy del plan. Solo falta la clave."
say ""

if [ -z "$KEY" ] && [ -z "$KEY_FILE" ]; then
  found="$(find_key_file || true)"
  if [ -n "$found" ]; then
    KEY_FILE="$found"
    ok "Se encontro un archivo de clave: $found"
  fi
fi

if [ -z "$KEY" ] && [ -z "$KEY_FILE" ]; then
  say "   1. Usar un archivo de clave (pungitore-clave.json)"
  say "   2. Escribir la clave a mano"
  printf '\n   Elige (1 o 2): '
  read -r choice
  case "$choice" in
    1)
      printf '   Ruta del archivo de clave: '
      read -r KEY_FILE
      ;;
    2|"")
      printf '   Clave (no se ve mientras escribes): '
      read -rs KEY
      printf '\n'
      ;;
    *)
      die "opcion desconocida: $choice" ;;
  esac
fi

if [ -n "$KEY_FILE" ]; then
  [ -f "$KEY_FILE" ] || die "No se encuentra el archivo de clave: $KEY_FILE"
  KEY="$(read_key_file "$KEY_FILE")"
  [ -n "$KEY" ] || die "No se pudo leer una clave de $KEY_FILE"
  ok "Clave leida de $KEY_FILE"
fi

[ -n "$KEY" ] || die "Falta la clave del plan."

step "Lo que se va a instalar"
print_steps

INSTALLER="$HERE/install-workflow.sh"
[ -f "$INSTALLER" ] || die "No se encuentra install-workflow.sh en $HERE"

args=(--yes)
[ "$DRY_RUN" -eq 1 ] && args+=(--dry-run)

step "La instalacion"

# The key travels in the environment, never in the command line, where
# anyone could read it off the list of processes.
set +e
PUNGITORE_API_KEY="$KEY" bash "$INSTALLER" "${args[@]}" 2>&1 | while IFS= read -r line; do
  printf '%s\n' "$line"
  case "$line" in
    "== "*) mark_step "${line#== }" ;;
  esac
done
status=${PIPESTATUS[0]}

if [ "$status" -eq 0 ]; then
  printf '   [x] %s\n' "${LABELS[${#LABELS[@]} - 1]}"
  step "Listo"
  ok "Abre una terminal y escribe claude para empezar."
  exit 0
fi

step "No se pudo terminar"
warn "el instalador termino con el codigo $status"
exit "$status"
