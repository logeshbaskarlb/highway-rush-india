#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
tools=${TOOLS:-"$ANDROID_HOME/build-tools/35.0.0"}
api=${API:-"$ANDROID_HOME/platforms/android-35/android.jar"}
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/assets" "$out/classes" "$out/dex"
cp index.html "$out/assets/"
"$tools/aapt2" compile --dir android/res -o "$out/res.zip"
"$tools/aapt2" link "$out/res.zip" -I "$api" --manifest android/AndroidManifest.xml -A "$out/assets" -o "$out/raw.apk"
compiler=(javac)
if [[ -n "${ECJ:-}" ]]; then compiler=(java -jar "$ECJ"); fi
"${compiler[@]}" -source 8 -target 8 -bootclasspath "$api" -d "$out/classes" android/RideActivity.java
"$tools/d8" --min-api 26 --lib "$api" --output "$out/dex" "$out"/classes/in/logeshbaskarlb/highwayrush/*.class
(cd "$out/dex" && zip -q "$out/raw.apk" classes.dex)
"$tools/zipalign" -f -p 4 "$out/raw.apk" "$out/aligned.apk"
key="$HOME/.android/highway-rush-debug.keystore"
mkdir -p "$HOME/.android"
if [[ ! -e "$key" ]]; then
 keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Android Debug,O=Android,C=IN"
fi
apk=Highway-Rush-India.apk
"$tools/apksigner" sign --ks "$key" --ks-pass pass:android --out "$apk" "$out/aligned.apk"
"$tools/apksigner" verify --verbose "$apk"
"$tools/aapt" dump badging "$apk" | head -8
