#!/usr/bin/env bash
# Builds dist/masaa-alarm.apk, the wake-up alarm that rings with the app closed.
# Uses the same tools and key as ../build-apk.sh (see there), plus, in $TOOLS, android-all-34.jar
# (org.robolectric:android-all:14-robolectric-10818077 from Maven Central), used only to compile.
# The recordings, their titles and the fonts are private: they live in android/local/alarm/assets
# (w1.mp3 … w8.mp3, clips.txt, fonts/), which is not committed.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ANDROID="$(dirname "$HERE")"; ROOT="$(dirname "$ANDROID")"
[ -f "$ANDROID/local/env" ] && . "$ANDROID/local/env"
: "${TOOLS:?set TOOLS}" "${KEYSTORE:?set KEYSTORE}" "${KEYPASS:?set KEYPASS}"
ASSETS="${ALARM_ASSETS:-$ANDROID/local/alarm/assets}"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
mkdir -p "$W/classes" "$W/apk/assets" "$ROOT/dist"

"$TOOLS/aapt2" compile --dir "$HERE/res" -o "$W/res.zip"
"$TOOLS/aapt2" link -o "$W/base.apk" -I "$TOOLS/android-framework.jar" --manifest "$HERE/AndroidManifest.xml" \
  --java "$W/gen" --min-sdk-version 28 --target-sdk-version 34 "$W/res.zip"

javac --release 8 -nowarn -encoding UTF-8 -cp "$TOOLS/android-all-34.jar" -d "$W/classes" \
  "$HERE"/src/app/masaa/alarm/*.java "$W"/gen/app/masaa/alarm/R.java
java -cp "$TOOLS/dalvik-dx-16.0.1.jar" com.android.dx.command.Main --dex --min-sdk-version=28 --output="$W/apk/classes.dex" "$W/classes"

cp -r "$ASSETS"/. "$W/apk/assets/"
cp "$W/base.apk" "$W/unsigned.apk"
# the recordings stay uncompressed, so they can be played straight from the package
(cd "$W/apk" && zip -q -0 "$W/unsigned.apk" classes.dex && zip -q -0 -r "$W/unsigned.apk" assets -i '*.mp3' \
  && zip -q -9 -r "$W/unsigned.apk" assets -x '*.mp3')
python3 -I "$ANDROID/tools/zipalign.py" "$W/unsigned.apk" "$W/aligned.apk"

javac --release 8 -nowarn -cp "$TOOLS/apksig-2.3.0.jar" -d "$W" "$ANDROID/tools/Sign.java"
java --add-exports java.base/sun.security.x509=ALL-UNNAMED --add-exports java.base/sun.security.pkcs=ALL-UNNAMED \
  -cp "$W:$TOOLS/apksig-2.3.0.jar" Sign "$KEYSTORE" "$KEYPASS" "$W/aligned.apk" "$ROOT/dist/masaa-alarm.apk"
echo "wrote $ROOT/dist/masaa-alarm.apk"
