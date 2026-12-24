#!/usr/bin/env bash
# Makes the first admin account. Run it again with the same email to change the password.
set -euo pipefail
cd "$(dirname "$0")/.."

read -rp "Your name: " OWNER_NAME
read -rp "Your email: " OWNER_EMAIL
read -rsp "New password, 10 or more characters: " OWNER_PASSWORD; echo
read -rsp "The same password again: " again; echo
if [ "$OWNER_PASSWORD" != "$again" ]; then
  echo "The passwords are different. Nothing was saved."; exit 1
fi
export OWNER_NAME OWNER_EMAIL OWNER_PASSWORD
echo "Saving"
pnpm --silent build:api > /dev/null
pnpm --silent --filter @addis/api owner:create
