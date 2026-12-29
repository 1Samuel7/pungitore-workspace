#!/usr/bin/env bash
# install-workflow.sh — leaves this machine working the way Marcos works.
#
#   ./install-workflow.sh
#
# It installs the Claude Code plugins, the global rules, the model profiles
# and the settings, and it asks for the key of the plan separately: a secret
# never enters a repository, and this one is public.
#
# Options:
#   --key KEY       the key of the plan, instead of being asked for it
#   --no-key        do not configure the plan at all
#   --no-proxy      talk to the gateway directly, without the local proxy
#   --no-herdr      do not install the Herdr half
#   --herdr         install the Herdr half even if Herdr is not here
#   --yes           do not ask anything; fail instead of asking
#   --dry-run       say what would happen, change nothing
#
# Everything it writes can be undone by hand: it says where it wrote each
# thing, and it keeps a copy of what was there before.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MARKETPLACE="pungitore-workspace"
REPO="1Samuel7/$MARKETPLACE"
CONFIG_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
RULES_DIR="$CONFIG_DIR/rules"
SHARE_DIR="$HOME/.local/share/pungitore"
BIN_DIR="$HOME/.local/bin"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"

KEY=""
NO_KEY=0
NO_PROXY=0
HERDR=auto
ASSUME_YES=0
DRY_RUN=0

say() { printf '%s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
ok() { printf '   %s\n' "$*"; }
warn() { printf '   ! %s\n' "$*" >&2; }
die() { printf '\n%s\n' "$*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --key) shift; KEY="${1:-}" ;;
    --no-key) NO_KEY=1 ;;
    --no-proxy) NO_PROXY=1 ;;
    --herdr) HERDR=yes ;;
    --no-herdr) HERDR=no ;;
    --yes|-y) ASSUME_YES=1 ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help)
      sed -n '2,22p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *) die "unknown option: $1" ;;
  esac
  shift
done

run() {
  if [ "$DRY_RUN" -eq 1 ]; then
    ok "would run: $*"
    return 0
  fi
  "$@"
}

ask_yes() {
  [ "$ASSUME_YES" -eq 1 ] && return 0
  local answer=""
  printf '   %s [s/N] ' "$1"
  read -r answer || true
  case "$answer" in
    s|S|y|Y|si|SI|Sí|SÍ) return 0 ;;
    *) return 1 ;;
  esac
}

read_secret() {
  local answer=""
  printf '   %s ' "$1"
  if [ -t 0 ]; then
    read -r -s answer || true
    printf '\n'
  else
    read -r answer || true
  fi
  printf '%s' "$answer"
}

say "Pungitore — instalar el workflow"
say "============================="
say ""
say "Esto instala: los plugins de Claude Code, las reglas globales, los"
say "perfiles de modelo y los ajustes. Se puede repetir sin miedo: lo que"
say "ya estaba se guarda aparte antes de cambiarlo."

# --------------------------------------------------------------- what is here

step "Lo que hace falta en la máquina"

missing=0
for tool in git; do
  if command -v "$tool" >/dev/null 2>&1; then
    ok "$tool está"
  else
    warn "$tool no está"
    missing=1
  fi
done

# The Python of this machine: python3 on Linux, python on Windows.
PY="$(command -v python3 2>/dev/null || command -v python 2>/dev/null || true)"
if [ -n "$PY" ]; then
  ok "python está ($PY)"
else
  warn "python no está: hace falta para escribir los ajustes y para el proxy."
  missing=1
fi

if command -v node >/dev/null 2>&1; then
  ok "node está ($(node --version))"
else
  warn "node no está: el bucle de aprendizaje y el puente de Herdr lo necesitan."
  warn "  Se instala con: sudo dnf install nodejs   (o: sudo apt install nodejs)"
fi

if command -v claude >/dev/null 2>&1; then
  ok "claude está ($(claude --version 2>/dev/null | head -1))"
else
  warn "claude no está"
  if [ "$DRY_RUN" -eq 0 ] && ask_yes "¿Lo instalo ahora? (necesita internet)"; then
    curl -fsSL https://claude.ai/install.sh | bash
    export PATH="$HOME/.local/bin:$PATH"
    if command -v claude >/dev/null 2>&1; then
      ok "claude instalado"
    else
      die "Claude Code no quedó instalado. Se instala con: curl -fsSL https://claude.ai/install.sh | bash"
    fi
  else
    die "Sin Claude Code no hay workflow. Instálalo con: curl -fsSL https://claude.ai/install.sh | bash"
  fi
fi

if [ "$missing" -ne 0 ]; then
  say ""
  say "   (Falta algo de lo de arriba: instálalo y vuelve a pasar esto.)"
fi

# ------------------------------------------------------------- the marketplace

step "El mercado de plugins"

if claude plugin marketplace list 2>/dev/null | grep -q "GitHub ($REPO)"; then
  ok "el mercado $MARKETPLACE ya está"
  run claude plugin marketplace update "$MARKETPLACE" || warn "el mercado no se pudo actualizar"
else
  run claude plugin marketplace add "$REPO" || die "no se pudo añadir el mercado $REPO"
  ok "mercado añadido: $REPO"
fi

# The marketplace the dependency comes from. `pungitore-core` declares
# `mattpocock-skills@claude-plugins-official`, and a plugin whose dependency
# is not in a marketplace that is added cannot be installed. On a machine
# that has never had a plugin, that marketplace is not there yet.
OFFICIAL_MARKETPLACE="claude-plugins-official"
OFFICIAL_REPO="anthropics/$OFFICIAL_MARKETPLACE"

if claude plugin marketplace list 2>/dev/null | grep -q "$OFFICIAL_MARKETPLACE"; then
  ok "el mercado $OFFICIAL_MARKETPLACE ya esta"
else
  if run claude plugin marketplace add "$OFFICIAL_REPO"; then
    ok "mercado anadido: $OFFICIAL_REPO (de donde viene la dependencia)"
  else
    die "no se pudo anadir el mercado $OFFICIAL_REPO, del que depende pungitore-core"
  fi
fi

# ----------------------------------------------------------------- the plugins

step "Los plugins"

install_plugin() {
  local name="$1"
  if claude plugin list 2>/dev/null | grep -q "^  ❯ $name@$MARKETPLACE"; then
    ok "$name ya está"
    return 0
  fi
  if [ "$DRY_RUN" -eq 1 ]; then
    ok "would install: $name"
    return 0
  fi
  if claude plugin install "$name@$MARKETPLACE" -y >/dev/null 2>&1; then
    ok "$name instalado"
    return 0
  fi
  # The CLI can end with a complaint — an option of the plugin that is not
  # set yet — and still have installed it. What says the truth is the list.
  if claude plugin list 2>/dev/null | grep -q "$name@$MARKETPLACE"; then
    ok "$name instalado"
    return 0
  fi
  warn "$name no se pudo instalar"
  return 1
}

install_plugin "pungitore-core"
install_plugin "pungitore-learning"

if [ "$HERDR" = "no" ]; then
  ok "el puente de Herdr queda fuera (--no-herdr)"
elif command -v herdr-app >/dev/null 2>&1 || [ "$HERDR" = "yes" ]; then
  install_plugin "pungitore-herdr"
else
  ok "Herdr no está en esta máquina: el puente queda fuera."
  ok "  Si algún día lo instalas, vuelve a pasar este script."
fi

# -------------------------------------------------------------------- the rules

step "Las reglas globales"

if [ "$DRY_RUN" -eq 1 ]; then
  ok "would run: $HERE/plugins/pungitore-core/scripts/install-global-rules.sh"
else
  bash "$HERE/plugins/pungitore-core/scripts/install-global-rules.sh" \
    || warn "las reglas no se pudieron escribir"
fi

# ----------------------------------------------------------------- the settings

step "Los ajustes"

if [ "$NO_KEY" -eq 1 ]; then
  ok "el plan no se configura (--no-key)"
  KEY=""
elif [ "$DRY_RUN" -eq 1 ]; then
  ok "would ask for the key of the plan"
  KEY=""
elif [ -n "$KEY" ]; then
  ok "la clave viene de la línea de órdenes"
elif [ -n "${PUNGITORE_API_KEY:-}" ]; then
  KEY="$PUNGITORE_API_KEY"
  ok "la clave viene de PUNGITORE_API_KEY"
elif [ -n "${ANTHROPIC_AUTH_TOKEN:-}" ]; then
  KEY="$ANTHROPIC_AUTH_TOKEN"
  ok "la clave viene de ANTHROPIC_AUTH_TOKEN"
else
  say ""
  say "   La clave del plan (MiniMax). No se escribe en ningún repositorio:"
  say "   queda solo en los ajustes de esta máquina, con permiso 600."
  KEY="$(read_secret 'Clave:')"
  say ""
fi

if [ -n "$KEY" ] && [ "$DRY_RUN" -eq 0 ]; then
  "$PY" "$HERE/scripts/merge-settings.py" \
    "$HERE/pungitore-settings.json" "$CONFIG_DIR/settings.json" "$KEY" \
    $([ "$NO_PROXY" -eq 1 ] && echo --no-proxy) \
    || warn "los ajustes no se pudieron escribir"
else
  ok "los ajustes no se tocan"
fi

# ------------------------------------------------------------- the model profiles

step "Los perfiles de modelo"

if [ "$DRY_RUN" -eq 1 ]; then
  ok "would copy: $HERE/tools/profiles.json -> $CONFIG_DIR/profiles.json"
  ok "would copy: $HERE/tools/cc -> $BIN_DIR/cc"
else
  mkdir -p "$CONFIG_DIR" "$BIN_DIR"
  cp "$HERE/tools/profiles.json" "$CONFIG_DIR/profiles.json"
  ok "perfiles: $CONFIG_DIR/profiles.json"
  # The launcher goes next to claude, so it is on the PATH wherever claude is.
  claude_bin="$(command -v claude 2>/dev/null || true)"
  target_dir="$BIN_DIR"
  if [ -n "$claude_bin" ]; then
    target_dir="$(dirname "$claude_bin")"
    [ -w "$target_dir" ] || target_dir="$BIN_DIR"
  fi
  mkdir -p "$target_dir"
  cp "$HERE/tools/cc" "$target_dir/cc"
  chmod +x "$target_dir/cc"
  ok "el comando cc: $target_dir/cc"
  case ":$PATH:" in
    *":$BIN_DIR:"*) ;;
    *) warn "$BIN_DIR no está en el PATH: escribe 'export PATH=\"\$HOME/.local/bin:\$PATH\"' en ~/.bashrc" ;;
  esac
fi

# -------------------------------------------------------------------- the proxy

step "El proxy del plan"

if [ "$NO_PROXY" -eq 1 ]; then
  ok "el proxy no se instala (--no-proxy): se habla con el gateway directo"
elif [ "$DRY_RUN" -eq 1 ]; then
  ok "would install: $SHARE_DIR/proxy-seguro.py"
  ok "would install: $UNIT_DIR/claude-proxy.service"
else
  mkdir -p "$SHARE_DIR" "$UNIT_DIR"
  cp "$HERE/tools/proxy-seguro.py" "$SHARE_DIR/proxy-seguro.py"
  chmod +x "$SHARE_DIR/proxy-seguro.py"
  ok "proxy: $SHARE_DIR/proxy-seguro.py"

  sed -e "s|@PROXY@|$SHARE_DIR/proxy-seguro.py|g" \
      "$HERE/tools/claude-proxy.service" >"$UNIT_DIR/claude-proxy.service"
  ok "unidad: $UNIT_DIR/claude-proxy.service"

  if command -v systemctl >/dev/null 2>&1; then
    systemctl --user daemon-reload >/dev/null 2>&1
    if systemctl --user enable --now claude-proxy >/dev/null 2>&1; then
      ok "el proxy arranca con la sesión"
    else
      warn "el proxy no arrancó: systemctl --user enable --now claude-proxy"
    fi
  else
    warn "no hay systemd: arranca el proxy a mano con: \"$PY\" -I $SHARE_DIR/proxy-seguro.py 8799"
  fi
fi

# ------------------------------------------------------------------- the finish

step "Listo"

if [ "$DRY_RUN" -eq 1 ]; then
  say ""
  say "   Esto era un ensayo: no se ha cambiado nada."
  say ""
  say "   Para hacerlo de verdad, pasa esto otra vez sin --dry-run."
  exit 0
fi

say ""
say "   Los plugins están instalados, las reglas están en $RULES_DIR"
say "   y los ajustes están en $CONFIG_DIR/settings.json."
say ""
say "   Para empezar, abre una terminal y escribe:"
say ""
say "     cd ~/Downloads/PROJECTS   (o donde tengas tus proyectos)"
say "     claude"
say ""
say "   Después, dentro de Claude Code:"
say ""
say "     /pungitore-core:start      — dónde estamos y qué toca"
say "     /pungitore-core:next       — la única acción siguiente"
say "     /pungitore-core:hard-rules — qué reglas están puestas"
say ""
say "   El workflow se actualiza solo al abrir una sesión. Para forzarlo:"
say ""
say "     /pungitore-core:update"
say ""
if [ -n "$KEY" ]; then
  say "   La clave quedó en tu máquina, con permiso 600. No la copies a un"
  say "   repositorio, ni a un chat, ni a una nota."
  say ""
fi
say "   Para quitarlo: borra los plugins con 'claude plugin disable <nombre>',"
say "   las reglas de $RULES_DIR y la unidad con 'systemctl --user disable --now claude-proxy'."
