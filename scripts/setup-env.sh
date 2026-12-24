#!/usr/bin/env bash
# Asks for the secrets and saves them in apps/api/.env, which git ignores.
# Nothing you type is shown or kept in the shell history. Press Enter to keep a saved value.
set -euo pipefail
cd "$(dirname "$0")/.."
file=apps/api/.env

saved() { [ -f "$file" ] && sed -n "s/^$1='\(.*\)'\$/\1/p" "$file" | head -n 1 || true; }
clean() { printf '%s' "$1" | tr -d '\r\n' | sed "s/^[[:space:]]*//; s/[[:space:]]*\$//"; }
ask() { # name, question
  local typed
  read -rsp "$2: " typed; echo
  typed=$(clean "$typed")
  printf -v "$1" '%s' "${typed:-$(saved "$1")}"
}

ask DATABASE_URL "Neon connection string"
# Neon can also copy a whole psql command. Keep only the address in it.
DATABASE_URL=$(printf '%s' "$DATABASE_URL" | grep -oE "postgres(ql)?://[^'\"[:space:]]+" || true)
if [ -z "$DATABASE_URL" ]; then
  echo "Nothing was saved. The connection string must start with postgresql://"; exit 1
fi
ask GOOGLE_CLIENT_ID "Google client ID (Enter to skip)"
ask GOOGLE_CLIENT_SECRET "Google client secret (Enter to skip)"
if { [ -n "$GOOGLE_CLIENT_ID" ] && [ -z "$GOOGLE_CLIENT_SECRET" ]; } ||
  { [ -z "$GOOGLE_CLIENT_ID" ] && [ -n "$GOOGLE_CLIENT_SECRET" ]; }; then
  echo "Nothing was saved. Google needs both the client ID and the client secret."; exit 1
fi
case "$DATABASE_URL$GOOGLE_CLIENT_ID$GOOGLE_CLIENT_SECRET" in
  *"'"*) echo "Nothing was saved. A value has a quote mark in it."; exit 1 ;;
esac
AUTH_SECRET=$(saved AUTH_SECRET)
[ -n "$AUTH_SECRET" ] ||
  AUTH_SECRET=$(node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))")

umask 077
for name in DATABASE_URL AUTH_SECRET GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET; do
  printf "%s='%s'\n" "$name" "${!name}"
done > "$file"

echo "SETTINGS SAVED"
[ -n "$GOOGLE_CLIENT_ID" ] && echo "Google login: on" || echo "Google login: off for now"
