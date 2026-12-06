#!/usr/bin/env bash
# Builds dist/masaa.apk from dist/app/index.html (run app/build.py first).
# Needs, in $TOOLS: aapt2 and android-framework.jar (from apktool-lib 3.0.3), dalvik-dx-16.0.1.jar,
# apksig-2.3.0.jar and android-4.1.1.4.jar (all from Maven Central), plus a JDK.
# The signing key lives outside the repository: $KEYSTORE (PKCS12) with password $KEYPASS.
# Keep that key: an update must be signed with the same key, or Android refuses to install it over the old one.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(dirname "$HERE")"
# Local settings (tool folder, keystore, password) can live in android/local/env, which is not committed.
[ -f "$HERE/local/env" ] && . "$HERE/local/env"
: "${TOOLS:?set TOOLS}" "${KEYSTORE:?set KEYSTORE}" "${KEYPASS:?set KEYPASS}"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
mkdir -p "$W/stubs" "$W/classes" "$W/res" "$W/apk/assets"

# 1. resources and manifest
"$TOOLS/aapt2" compile --dir "$HERE/res" -o "$W/res.zip"
"$TOOLS/aapt2" link -o "$W/base.apk" -I "$TOOLS/android-framework.jar" --manifest "$HERE/AndroidManifest.xml" \
  --min-sdk-version 24 --target-sdk-version 34 "$W/res.zip"

# 2. code (the stubs only help compiling and are not packaged)
javac --release 8 -nowarn -cp "$TOOLS/android-4.1.1.4.jar" -d "$W/stubs" "$HERE"/stubs/android/webkit/*.java
javac --release 8 -nowarn -cp "$W/stubs:$TOOLS/android-4.1.1.4.jar" -d "$W/classes" "$HERE"/src/app/masaa/*.java
java -cp "$TOOLS/dalvik-dx-16.0.1.jar" com.android.dx.command.Main --dex --min-sdk-version=24 --output="$W/apk/classes.dex" "$W/classes"

# 3. the page
cp "$ROOT/dist/app/index.html" "$W/apk/assets/index.html"
cp "$W/base.apk" "$W/unsigned.apk"
(cd "$W/apk" && zip -q -0 "$W/unsigned.apk" classes.dex && zip -q -9 -r "$W/unsigned.apk" assets)

python3 -I "$HERE/tools/zipalign.py" "$W/unsigned.apk" "$W/aligned.apk"

# 4. sign
javac --release 8 -nowarn -cp "$TOOLS/apksig-2.3.0.jar" -d "$W" "$HERE/tools/Sign.java"
java --add-exports java.base/sun.security.x509=ALL-UNNAMED --add-exports java.base/sun.security.pkcs=ALL-UNNAMED -cp "$W:$TOOLS/apksig-2.3.0.jar" Sign "$KEYSTORE" "$KEYPASS" "$W/aligned.apk" "$ROOT/dist/masaa.apk"
echo "wrote $ROOT/dist/masaa.apk"
