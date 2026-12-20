#!/usr/bin/env bash
# Builds the Android app straight from the SDK tools: no Gradle, no libraries.
#
#   android/build.sh                 -> android/build/music-manager.apk
#   MM_COMPUTER=http://host:5000 android/build.sh   (default: this machine's LAN address)
#   MM_DEBUG=1 android/build.sh                     (lets chrome://inspect debug the page)
#
# Needs ANDROID_HOME (or ~/Android/Sdk) with build-tools and a platform, and a JDK.
set -euo pipefail
cd "$(dirname "$0")"

SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
BT="$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)"
ANDROID_JAR="$(ls -d "$SDK"/platforms/android-* | sort -V | tail -1)/android.jar"
COMPUTER="${MM_COMPUTER:-http://$(hostname -I | awk '{print $1}'):5000}"
VERSION_NAME="${MM_VERSION:-1.0}"
VERSION_CODE="${MM_VERSION_CODE:-$(date +%s | cut -c1-9)}"
KEYSTORE="${MM_KEYSTORE:-$HOME/.android/musicmanager.keystore}"
OUT=build
DEBUG_FLAG=$([ -n "${MM_DEBUG:-}" ] && echo true || echo false)

echo "build-tools: $BT"
echo "platform:    $ANDROID_JAR"
echo "computer:    $COMPUTER"

rm -rf "$OUT"
mkdir -p "$OUT"/{gen-res/values,gen-java/app/musicmanager,classes,dex,assets/mini}

# Values that differ per build
cat > "$OUT/gen-res/values/config.xml" <<EOF
<?xml version="1.0" encoding="utf-8"?>
<resources><string name="default_computer" translatable="false">$COMPUTER</string></resources>
EOF
cat > "$OUT/gen-java/app/musicmanager/BuildInfo.java" <<EOF
package app.musicmanager;
final class BuildInfo { static final String VERSION = "$VERSION_NAME"; static final boolean DEBUG = $DEBUG_FLAG; }
EOF

# The page: the same files the server serves at /mini/
cp ../static/mini/index.html ../static/mini/*.css ../static/mini/*.js "$OUT/assets/mini/"
cp ../static/favicon.svg ../static/favicon-32.png ../static/apple-touch-icon.png "$OUT/assets/"

# Resources and manifest
"$BT/aapt2" compile --dir res -o "$OUT/res.zip"
"$BT/aapt2" compile --dir "$OUT/gen-res" -o "$OUT/gen-res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$ANDROID_JAR" \
    --manifest AndroidManifest.xml --java "$OUT/gen-java" -A "$OUT/assets" \
    --min-sdk-version 26 --target-sdk-version 34 \
    --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
    "$OUT/res.zip" "$OUT/gen-res.zip"

# Code
javac -nowarn --release 11 -encoding UTF-8 -classpath "$ANDROID_JAR" -d "$OUT/classes" \
    $(find java "$OUT/gen-java" -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$ANDROID_JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')

# Package, align, sign
cp "$OUT/base.apk" "$OUT/unsigned.apk"
(cd "$OUT/dex" && zip -q -X ../unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
if [ ! -f "$KEYSTORE" ]; then
    # Your own signing key. Keep it: Android only installs updates signed with the same key.
    keytool -genkeypair -keystore "$KEYSTORE" -storepass android -keypass android -alias musicmanager \
        -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Music Manager" >/dev/null 2>&1
    echo "created signing key $KEYSTORE"
fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android \
    --ks-key-alias musicmanager --out "$OUT/music-manager.apk" "$OUT/aligned.apk"

ls -l "$OUT/music-manager.apk" | awk '{printf "built %s (%.0f KB)\n", $NF, $5/1024}'
