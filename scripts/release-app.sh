#!/usr/bin/env bash
# Builds the signed Android app and puts it on GitHub as a release, with its checksums.
# The version comes from apps/mobile/pubspec.yaml, and the words from docs/releases.
# When the internet drops, run it again: it goes on where it stopped.
set -euo pipefail
cd "$(dirname "$0")/.."
stop() { echo "STOPPED: $1"; exit 1; }

pubspec=apps/mobile/pubspec.yaml
read_version() { tr -d '\r' | sed -nE 's/^version: *([0-9]+\.[0-9]+\.[0-9]+)\+([0-9]+)$/\1 \2/p'; }
read -r version build < <(read_version < "$pubspec") || stop "$pubspec has no version."
tag="v$version"
notes="docs/releases/$tag.md"
links=apps/web/public/.well-known/assetlinks.json
out=apps/mobile/build/release
apks=apps/mobile/build/app/outputs/flutter-apk

gh=gh
command -v gh > /dev/null || gh="/c/Program Files/GitHub CLI/gh.exe"
command -v "$gh" > /dev/null || stop "GitHub CLI is missing. Run: winget install --id GitHub.cli"
"$gh" auth status > /dev/null 2>&1 || stop "Sign in to GitHub first. Run: gh auth login --web"
GH_REPO=$(git remote get-url origin | tr -d '\r' | sed -E 's#^.*github\.com[:/]##; s#\.git$##')
export GH_REPO

# Only the real key may sign a release, and it must stay out of git.
for file in addis-cupping.jks key.properties; do
  [ -f "apps/mobile/android/$file" ] || stop "apps/mobile/android/$file is missing. Put your copy back."
  git check-ignore -q "apps/mobile/android/$file" || stop "$file is not ignored by git."
done
[ -f "$notes" ] || stop "$notes is missing. Write what is new in this version."

# What people install has to be what GitHub shows.
git fetch -q --tags origin main
if [ -n "$(git status --porcelain)" ]; then
  git status --short
  stop "These changes are not committed. Commit and push them first."
fi
commit=$(git rev-parse HEAD)
[ "$commit" = "$(git rev-parse origin/main)" ] || stop "This folder and GitHub are different. Push or pull first."

state=$("$gh" release view "$tag" --json isDraft --jq .isDraft 2> /dev/null | tr -d '\r' || true)
[ "$state" != false ] || stop "$tag is on GitHub already. Raise the version in $pubspec."
last=$(git describe --tags --match 'v*' --abbrev=0 2> /dev/null || true)
if [ -n "$last" ] && [ "$last" != "$tag" ]; then
  read -r _ last_build < <(git show "$last:$pubspec" | read_version)
  [ "$build" -gt "$last_build" ] || stop "The number after the + must be higher than $last_build."
fi

if [ "$(cat "$out/commit" 2> /dev/null)" = "$commit" ] &&
  (cd "$out" && sha256sum --quiet -c ./*.sha256 > /dev/null 2>&1); then
  echo "The app of this version is built already."
else
  bash scripts/build-app.sh
  git diff --quiet -- "$links" || stop "The key is not the one that the website knows."

  # The Android tools read back who signed the app.
  java=
  for place in java "/c/Program Files/Android/Android Studio/jbr/bin/java" \
    "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/java"; do
    if "$place" -version > /dev/null 2>&1; then java=$place; break; fi
  done
  [ -n "$java" ] || stop "Java was not found. It comes with Android Studio."
  sdk=$(tr -d '\r' < apps/mobile/android/local.properties |
    sed -nE 's/^sdk\.dir=//p' | sed -E 's/\\\\/\//g; s/\\:/:/g')
  tool=$(find "$sdk/build-tools" -name apksigner.jar 2> /dev/null | sort -V | tail -n 1)
  [ -n "$tool" ] || stop "apksigner was not found in the Android SDK."
  print=$(sed -nE 's/^ *"([0-9A-F:]{95})".*$/\1/p' "$links" | tr -d ':' | tr 'A-F' 'a-f')

  rm -rf "$out"
  mkdir -p "$out"
  cp "$apks/app-arm64-v8a-release.apk" "$out/addis-exporter.apk"
  cp "$apks/app-armeabi-v7a-release.apk" "$out/addis-exporter-older-phones.apk"
  for name in addis-exporter addis-exporter-older-phones; do
    signer=$("$java" -jar "$tool" verify --print-certs "$out/$name.apk") || stop "$name.apk is not signed."
    [[ -n $print && $signer == *"$print"* ]] || stop "$name.apk is signed with another key."
    (cd "$out" && sha256sum "$name.apk" > "$name.apk.sha256")
  done
  echo "$commit" > "$out/commit"
  echo "SIGNED WITH YOUR KEY"
fi

# Nobody sees a draft, so people never meet a release with a missing file.
if [ -z "$state" ]; then
  "$gh" release create "$tag" --draft --target "$commit" --title "Addis Exporter $version" \
    --notes-file "$notes" > /dev/null || stop "GitHub did not answer. Run this again."
fi
for file in addis-exporter.apk addis-exporter-older-phones.apk; do
  for one in "$file" "$file.sha256"; do
    echo "Sending $one"
    sent=
    for wait in 5 15 30 0; do
      if "$gh" release upload "$tag" "$out/$one" --clobber; then sent=yes; break; fi
      sleep "$wait"
    done
    [ -n "$sent" ] || stop "$one did not arrive. Run this again, nothing is lost."
  done
done
"$gh" release edit "$tag" --draft=false --latest > /dev/null || stop "GitHub did not answer. Run this again."

# Reads the release like a visitor, without the login.
page="https://github.com/$GH_REPO/releases"
for address in "$page/tag/$tag" "$page/latest/download/addis-exporter.apk" \
  "$page/latest/download/addis-exporter.apk.sha256" \
  "$page/latest/download/addis-exporter-older-phones.apk" \
  "$page/latest/download/addis-exporter-older-phones.apk.sha256"; do
  curl -fsSL -r 0-0 --retry 5 --retry-all-errors --retry-delay 3 -o /dev/null "$address" ||
    stop "It is released, but $address does not open. Is the repository private?"
done
echo
echo "The release:  $page/tag/$tag"
echo "The download: $page/latest/download/addis-exporter.apk"
echo "RELEASED $tag"
