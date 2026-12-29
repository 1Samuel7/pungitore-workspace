#!/usr/bin/env bash
# build-installers.sh — the installers that the family downloads.
#
#   ./scripts/build-installers.sh
#
# It builds three things:
#
#   * pungitore-instalador.exe   the Windows installer: a real
#     executable, built with NSIS, that opens the wizard.
#   * pungitore-instalador-windows.zip   the same thing without
#     the executable, for the machines where the antivirus says no.
#   * pungitore-instalador-linux.tar.gz   the Linux and macOS
#     installer: a script that guides the person in the terminal.
#
# The payload is copied from the repository as it is: the same installer,
# the same rules, the same settings. Nothing is written twice.
#
# NSIS is not needed on the machine: when makensis is missing, this script
# downloads it (the official Debian package) into ~/.cache/nsis-toolchain
# and uses it from there. Nothing is installed system wide.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST="$ROOT/dist"
NSIS_CACHE="$HOME/.cache/nsis-toolchain"
VERSION="$(grep -o '"version": "[^"]*"' "$ROOT/.claude-plugin/marketplace.json" | head -1 | sed 's/.*: "//; s/"//')"

MAKENSIS_BIN=""
MAKENSIS_DIR=""

say()  { printf '%s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
ok()   { printf '   %s\n' "$*"; }
die()  { printf '\n%s\n' "$*" >&2; exit 1; }

# ------------------------------------------------------------ the payload

# The files that make the Windows installer work, and where they land.
# The wizard lives at the root, next to install-workflow.ps1.
PAYLOAD_FILES=(
  "installer/windows/instalar.ps1|instalar.ps1"
  "installer/windows/instalar.cmd|instalar.cmd"
  "install-workflow.ps1|install-workflow.ps1"
  "pungitore-settings.json|pungitore-settings.json"
  "scripts/merge-settings.py|scripts/merge-settings.py"
  "tools/profiles.json|tools/profiles.json"
  "tools/cc.cmd|tools/cc.cmd"
  "tools/proxy-seguro.py|tools/proxy-seguro.py"
)

PAYLOAD_RULES_DIR="plugins/pungitore-core/assets/rules"

build_payload() {
  # $1: the directory the payload is written to.
  local target="$1" entry source destination rule
  rm -rf "$target"
  mkdir -p "$target"
  for entry in "${PAYLOAD_FILES[@]}"; do
    source="${entry%%|*}"
    destination="${entry##*|}"
    [ -f "$ROOT/$source" ] || die "falta $source"
    mkdir -p "$target/$(dirname "$destination")"
    cp "$ROOT/$source" "$target/$destination"
  done
  mkdir -p "$target/$PAYLOAD_RULES_DIR"
  for rule in "$ROOT/$PAYLOAD_RULES_DIR"/*.md; do
    [ -f "$rule" ] || die "no hay reglas en $PAYLOAD_RULES_DIR"
    cp "$rule" "$target/$PAYLOAD_RULES_DIR/"
  done
}

# ------------------------------------------------------------------ NSIS

# makensis, from the machine or from the cache. The cache is filled the
# first time it is needed.
find_makensis() {
  if command -v makensis >/dev/null 2>&1; then
    MAKENSIS_BIN="$(command -v makensis)"
    MAKENSIS_DIR=""
    return 0
  fi
  if [ -x "$NSIS_CACHE/bin/makensis" ]; then
    MAKENSIS_BIN="$NSIS_CACHE/bin/makensis"
    MAKENSIS_DIR="$NSIS_CACHE/share/nsis"
    return 0
  fi
  return 1
}

fetch_nsis() {
  # The official Debian package: the compiler and the stubs it needs.
  # It is unpacked into the cache; nothing is installed system wide.
  local pool="http://deb.debian.org/debian/pool/main/n/nsis"
  local work listing newest common version
  work="$(mktemp -d)"

  ok "se descarga NSIS (el compilador del instalador)"
  listing="$(curl -fsSL "$pool/")"

  newest="$(printf '%s' "$listing" | grep -oE 'nsis_[0-9][^"]*_amd64\.deb' | sort -V | tail -1)"
  [ -n "$newest" ] || die "no se encontro el paquete de nsis en $pool"
  # The stubs have to be the same version as the compiler.
  version="$(printf '%s' "$newest" | sed 's/^nsis_//; s/_amd64\.deb$//')"
  common="$(printf '%s' "$listing" | grep -oE "nsis-common_${version}_all\.deb" | head -1)"
  [ -n "$common" ] || die "no se encontro nsis-common $version en $pool"

  curl -fsSL -o "$work/nsis.deb" "$pool/$newest"
  curl -fsSL -o "$work/common.deb" "$pool/$common"

  mkdir -p "$work/a" "$work/b" "$NSIS_CACHE/bin" "$NSIS_CACHE/share"
  (cd "$work/a" && ar x "$work/nsis.deb" && tar xf data.tar.*)
  (cd "$work/b" && ar x "$work/common.deb" && tar xf data.tar.*)

  cp "$work/a/usr/bin/makensis" "$NSIS_CACHE/bin/makensis"
  chmod +x "$NSIS_CACHE/bin/makensis"
  rm -rf "$NSIS_CACHE/share/nsis"
  cp -r "$work/b/usr/share/nsis" "$NSIS_CACHE/share/nsis"

  cat > "$NSIS_CACHE/nsisconf.nsh" <<EOF
!define NSISDIR "$NSIS_CACHE/share/nsis"
!define NSIS_MAX_STRLEN 8192
EOF
  rm -rf "$work"
  ok "NSIS en $NSIS_CACHE"
}

# ------------------------------------------------------------- the .exe

# The NSIS lines that copy the payload, one directory at a time.
payload_lines() {
  local payload="$1" file relative directory previous="" escaped
  while IFS= read -r file; do
    relative="${file#"$payload"/}"
    directory="$(dirname "$relative")"
    if [ "$directory" != "$previous" ]; then
      escaped="$(printf '%s' "$directory" | sed 's|/|\\\\|g')"
      printf '  SetOutPath "$INSTDIR\\\\%s"\n' "$escaped"
      previous="$directory"
    fi
    printf '  File "%s"\n' "$file"
  done < <(find "$payload" -type f | sort)
}

build_windows() {
  local payload="$1"
  step "El instalador de Windows"

  if ! find_makensis; then
    fetch_nsis
    find_makensis || die "no se pudo preparar NSIS"
  fi
  ok "compilador: $MAKENSIS_BIN"

  local nsi="$payload/instalador.nsi"
  python3 - "$ROOT/installer/nsis/instalador.nsi.in" "$nsi" "$VERSION" "$payload" "$DIST/pungitore-instalador.exe" <<'PYTHON'
import os
import sys

template_path, out_path, version, payload, outfile = sys.argv[1:6]

with open(template_path, encoding="utf-8") as handle:
    template = handle.read()

files = []
previous = ""
for root, _, names in os.walk(payload):
    for name in sorted(names):
        full = os.path.join(root, name)
        relative = os.path.relpath(full, payload)
        directory = os.path.dirname(relative)
        if directory != previous:
            escaped = directory.replace("/", "\\\\")
            files.append('  SetOutPath "$INSTDIR\\\\%s"' % escaped)
            previous = directory
        files.append('  File "%s"' % full.replace("\\", "/"))

template = template.replace("%%FILES%%", "\n".join(files))
template = template.replace("%%VERSION%%", version)
template = template.replace("%%OUTFILE%%", outfile)

with open(out_path, "w", encoding="utf-8") as handle:
    handle.write(template)
PYTHON

  # makensis reads its own configuration from NSISDIR.
  if [ -n "$MAKENSIS_DIR" ]; then
    NSISDIR="$MAKENSIS_DIR" "$MAKENSIS_BIN" "$nsi" > "$payload/build.log" 2>&1 || {
      cat "$payload/build.log"; die "no se pudo compilar el instalador"
    }
  else
    "$MAKENSIS_BIN" "$nsi" > "$payload/build.log" 2>&1 || {
      cat "$payload/build.log"; die "no se pudo compilar el instalador"
    }
  fi

  ok "dist/pungitore-instalador.exe"
}

# -------------------------------------------------------------- the .zip

build_zip() {
  local payload="$1"
  step "El zip de Windows (por si el antivirus bloquea el ejecutable)"
  local staging="$payload/../pungitore-instalador-windows"
  rm -rf "$staging"
  mkdir -p "$staging"
  cp -r "$payload/." "$staging/"
  rm -f "$staging/instalador.nsi" "$staging/build.log"
  (cd "$staging" && zip -qr "$DIST/pungitore-instalador-windows.zip" .)
  ok "dist/pungitore-instalador-windows.zip"
}

# ------------------------------------------------------------- the Linux

build_linux() {
  local payload="$1"
  step "El instalador de Linux y macOS"
  local staging="$payload/../pungitore-instalador-linux"
  rm -rf "$staging"
  mkdir -p "$staging/scripts" "$staging/tools" "$staging/$PAYLOAD_RULES_DIR"
  cp "$ROOT/installer/linux/instalar.sh" "$staging/instalar.sh"
  chmod +x "$staging/instalar.sh"
  cp "$ROOT/install-workflow.sh" "$staging/install-workflow.sh"
  cp "$ROOT/scripts/merge-settings.py" "$staging/scripts/"
  cp "$ROOT/tools/profiles.json" "$ROOT/tools/cc" "$ROOT/tools/proxy-seguro.py" "$ROOT/tools/claude-proxy.service" "$staging/tools/"
  cp "$ROOT/$PAYLOAD_RULES_DIR"/*.md "$staging/$PAYLOAD_RULES_DIR/"
  cp "$ROOT/installer/clave/pungitore-clave.ejemplo.json" "$staging/"

  tar -czf "$DIST/pungitore-instalador-linux.tar.gz" -C "$(dirname "$staging")" "$(basename "$staging")"
  ok "dist/pungitore-instalador-linux.tar.gz"
}

# ------------------------------------------------------------------ main

# --payload DIR assembles the payload and stops: the automatic tests use it
# to run the wizard against the very thing the family downloads.
if [ "${1:-}" = "--payload" ]; then
  [ -n "${2:-}" ] || die "falta el directorio del payload"
  build_payload "$2"
  ok "payload en $2"
  exit 0
fi

step "El paquete"
mkdir -p "$DIST"
rm -f "$DIST"/pungitore-instalador-*

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

build_payload "$WORK/payload"
ok "payload listo"

build_windows "$WORK/payload"
build_zip "$WORK/payload"
build_linux "$WORK/payload"

step "Listo"
ls -lh "$DIST"
say ""
say "El .exe y el tar.gz son lo que se descarga la familia. La clave nunca"
say "va dentro: se pide en el instalador."
