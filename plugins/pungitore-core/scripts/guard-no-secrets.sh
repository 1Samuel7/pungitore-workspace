#!/usr/bin/env bash
# Hard Rule: never write or edit a secret file.
#
# PreToolUse hook on Write/Edit. Denies the call when the target path looks
# like a credential. Any internal failure allows the call through — a rule that
# blocks legitimate work is worse than no rule at all.
set -uo pipefail

HOOK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# The toggle arrives as the first argument, substituted from ${user_config.*}.
# An empty argument means the rule is on: the manifest's default is true.
toggle="$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')"
case "$toggle" in
  false | 0 | off | no) exit 0 ;;
esac

target="$("$HOOK_DIR/_hook_input.py" tool_input.file_path 2>/dev/null || true)"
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
