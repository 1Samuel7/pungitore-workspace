#!/usr/bin/env bash
# Hard Rule: never write or edit a secret file.
#
# PreToolUse hook on Write/Edit. Denies the call when the target path looks
# like a credential. Any internal failure allows the call through — a rule that
# blocks legitimate work is worse than no rule at all.
set -uo pipefail

HOOK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=hook-field.sh
. "$HOOK_DIR/hook-field.sh"
hook_input_init

# The toggle is read from the plugin's configuration, not from an argument.
toggle="$("$HOOK_DIR/toggle.sh" noSecretFiles 2>/dev/null || echo true)"
case "$toggle" in
  false | 0 | off | no) exit 0 ;;
esac

target="$(hook_field tool_input.file_path)"
[ -n "$target" ] || exit 0

base="$(basename "$target")"

case "$base" in
  .env | .env.* | *.pem | *.key | *.p12 | *.pfx | *.keystore | *.jks | \
  id_rsa | id_rsa.* | id_ed25519 | id_ecdsa | id_ecdsa.* | id_dsa | \
  .npmrc | .pypirc | .netrc | .htpasswd | .pgpass | *.kdbx | \
  credentials | credentials.json | service-account*.json | \
  *.gpg | *.jks | secrets.yml | secrets.yaml | .secrets | .vault_pass)
    reason="'$base' looks like a credential. Hard Rule: never write or edit secret files. If a secret really must change, the user has to do it themselves."
    ;;
  *)
    exit 0
    ;;
esac

cat <<EOF
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"$reason"}}
EOF
exit 0
