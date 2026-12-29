#!/usr/bin/env bash
# Example coffees for showing the lab to somebody.
#   bash scripts/sample-data.sh add      puts them in, or starts them over
#   bash scripts/sample-data.sh remove   takes them out again, and nothing else
# It writes into the lab of apps/api/.env, which is your online lab.
set -euo pipefail
cd "$(dirname "$0")/.."

what=${1:-}
if [ "$what" != add ] && [ "$what" != remove ]; then
  echo "Use: bash scripts/sample-data.sh add   (or remove)"; exit 1
fi
[ -f apps/api/.env ] || { echo "Run this first: bash scripts/setup-env.sh"; exit 1; }
read -rp "This changes your online lab. Type yes to $what the sample data: " sure
[ "$sure" = yes ] || { echo "Nothing was changed."; exit 1; }
echo "Working. On a slow connection this takes a few minutes."
pnpm --silent build:api > /dev/null
pnpm --silent --filter @addis/api sample "$what"
