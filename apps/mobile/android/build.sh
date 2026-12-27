#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:?Set ANDROID_HOME to an Android SDK with platform 35 and build-tools 35.0.0}"
tools="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
mkdir -p dist
work=$(mktemp -d dist/compile.XXXXXXXX)
trap 'rm -rf "$work"' EXIT
mkdir "$work"/{classes,gen,dex}
origin=$(node -e '
const fs = require("node:fs");
const file = "../web/.env.local";
const env = fs.existsSync(file) ? require("node:util").parseEnv(fs.readFileSync(file,"utf8")) : {};
const url = new URL(process.env.INKWRITE_ORIGIN || env.NEXT_PUBLIC_WORKOS_REDIRECT_URI);
if (url.protocol !== "https:" && url.origin !== "http://localhost:3017") throw Error("Use an HTTPS Inkwrite origin");
console.log(url.origin);')
echo "Cloud and assistant: $origin"
cp android/AndroidManifest.xml "$work/"
if [[ $origin = http://localhost:3017 ]]; then
  sed -i 's/usesCleartextTraffic="false"/usesCleartextTraffic="true"/' "$work/AndroidManifest.xml"
fi
printf 'package page.inkwrite.mobile; final class Host { static final String ORIGIN = "%s"; }\n' "$origin" > "$work/gen/Host.java"
"$tools/aapt2" compile --dir android/res -o "$work/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$work/AndroidManifest.xml" -A build -o "$work/app.apk" "$work/res.zip"
java -m jdk.compiler/com.sun.tools.javac.Main -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath "$platform:$tools/core-lambda-stubs.jar" -d "$work/classes" android/src/*.java "$work/gen/Host.java"
"$tools/d8" --min-api 29 --lib "$platform" --output "$work/dex" "$work"/classes/page/inkwrite/mobile/*.class
(cd "$work" && zip -q -j app.apk dex/classes.dex)
"$tools/zipalign" -f 4 "$work/app.apk" "$work/aligned.apk"
key="${INKWRITE_DEBUG_KEY:-$PWD/dist/inkwrite-debug.jks}"
if [[ ! -f "$key" ]]; then
  (umask 077; keytool -genkeypair -alias inkwrite -keyalg RSA -keysize 2048 -validity 3650 -keystore "$key" -storepass android -keypass android -dname "CN=Inkwrite Debug")
fi
"$tools/apksigner" sign --ks "$key" --ks-pass pass:android --out dist/Inkwrite.apk "$work/aligned.apk"
"$tools/apksigner" verify dist/Inkwrite.apk
echo "Verified dist/Inkwrite.apk"
