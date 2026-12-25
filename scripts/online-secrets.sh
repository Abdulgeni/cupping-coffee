#!/usr/bin/env bash
# Copies each saved secret to the clipboard, one at a time, to paste into Render.
# Nothing is shown on the screen, and the clipboard is emptied at the end.
set -euo pipefail
cd "$(dirname "$0")/.."
file=apps/api/.env
[ -f "$file" ] || { echo "Run this first: bash scripts/setup-env.sh"; exit 1; }

if command -v clip.exe > /dev/null; then copy() { clip.exe; }
elif command -v pbcopy > /dev/null; then copy() { pbcopy; }
elif command -v xclip > /dev/null; then copy() { xclip -selection clipboard; }
else echo "No clipboard tool was found on this computer."; exit 1; fi
trap 'printf "" | copy' EXIT

for name in DATABASE_URL GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET; do
  value=$(sed -n "s/^$name='\(.*\)'\$/\1/p" "$file" | head -n 1)
  if [ -z "$value" ]; then
    echo "$name is not saved here. Leave it empty in Render."
    continue
  fi
  printf '%s' "$value" | copy
  read -rp "$name is copied. Paste it into Render, then press Enter here. "
done
echo "DONE. The clipboard is empty again."
