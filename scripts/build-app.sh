#!/usr/bin/env bash
# Builds the signed Android app. The first time it also makes the key that signs it.
# Android accepts an update only with the same key, so keep a copy of both key files.
set -euo pipefail
cd "$(dirname "$0")/../apps/mobile"
key=android/addis-cupping.jks
settings=android/key.properties

# Java comes with Android Studio.
keytool=
for place in keytool "/c/Program Files/Android/Android Studio/jbr/bin/keytool" \
  "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool"; do
  if "$place" -help > /dev/null 2>&1; then keytool=$place; break; fi
done
[ -n "$keytool" ] || { echo "Java was not found. It comes with Android Studio."; exit 1; }

if [ -f "$key" ] && [ ! -f "$settings" ]; then
  echo "$settings is missing. Put your copy back: without it the app cannot be updated."; exit 1
fi
if [ ! -f "$key" ]; then
  # Made by the computer and kept only in the settings file, so nobody has to remember it.
  password=$(node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))")
  export KEY_PASSWORD=$password
  umask 077
  printf 'storeFile=addis-cupping.jks\nkeyAlias=addis\npassword=%s\n' "$password" > "$settings"
  "$keytool" -genkeypair -keystore "$key" -storetype PKCS12 -alias addis -keyalg RSA -keysize 4096 \
    -validity 10000 -dname "CN=Addis Exporter, C=ET" -storepass:env KEY_PASSWORD 2> /dev/null ||
    { rm -f "$key" "$settings"; echo "The key could not be made."; exit 1; }
  echo "NEW KEY MADE"
fi

flutter pub get
flutter build apk --release --split-per-abi

echo
echo "The app:    apps/mobile/build/app/outputs/flutter-apk/app-arm64-v8a-release.apk"
echo "For Google: package name com.addisexporter.cupping"
KEY_PASSWORD=$(sed -n 's/^password=//p' "$settings" | tr -d '\r')
export KEY_PASSWORD
"$keytool" -list -v -keystore "$key" -alias addis -storepass:env KEY_PASSWORD 2> /dev/null |
  sed -n 's/^[[:space:]]*SHA1: /For Google: SHA-1 /p'
echo "APP READY"
