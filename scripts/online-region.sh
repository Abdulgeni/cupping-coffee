#!/usr/bin/env bash
# Puts the online app in the Render region that is nearest to the Neon database.
# It reads the region from the saved connection string and shows nothing else from it.
set -euo pipefail
cd "$(dirname "$0")/.."
file=apps/api/.env
[ -f "$file" ] || { echo "Run this first: bash scripts/setup-env.sh"; exit 1; }

host=$(sed -n "s/^DATABASE_URL=//p" "$file" | sed -E "s#^['\"]?postgres(ql)?://([^@/]*@)?([^/:?'\"]+).*#\3#")
case "$host" in
  *us-west* | *westus*) region=oregon ;;
  *us-east-2*) region=ohio ;;
  *us-east* | *eastus* | *sa-east*) region=virginia ;;
  *ap-*) region=singapore ;;
  *) region=frankfurt ;;
esac
sed "s/^\( *region: \).*/\1$region/" render.yaml > render.yaml.new
cat render.yaml.new > render.yaml
rm render.yaml.new
echo "REGION: $region"
