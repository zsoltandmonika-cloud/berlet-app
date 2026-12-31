#!/usr/bin/env bash
# Execute from a fresh private, disposable checkout after passing the review gates.
set -euo pipefail
umask 077
kit=$(cd "$(dirname "$0")" && pwd)
bridge=healthhub/android-bridge
test "$(git rev-parse HEAD)" = b6dbbe2a80ca05607e0da085427eb2afab78591d
test -z "$(git status --porcelain)"
test -z "${PYTHONOPTIMIZE:-}"
test -n "${RUNNER_TEMP:?}"
export PATH="${ANDROID_HOME:?}/build-tools/35.0.0:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
analyzer=$(find -L "$ANDROID_HOME/cmdline-tools" -type f -name apkanalyzer | sort -V | tail -1)
test -x "$analyzer"
export PATH="$(dirname "$analyzer"):$PATH"
command -v apksigner apkanalyzer aapt2 gradle
test ! -e "$bridge/app/src/budyFirebasePrivate"
test ! -e "$bridge/app/private-samsung-sdk/samsung-health-data-api.aar"
test ! -e "$RUNNER_TEMP/baseline75.apk"
test -z "${HH_OTA_KEYSTORE_B64:-}${HH_OTA_KEYSTORE_PASSWORD:-}${HH_OTA_KEY_PASSWORD:-}${BUDY_INPUT:-}${BUDY_ARCHIVE:-}"
python3 -B "$kit/test_stage.py"
python3 -B "$kit/test_media.py"
(cd "$bridge"; python3 -B scripts/test_budy_manifest.py)
node --test "$bridge"/tests/{premium-widgets-build75,dropbox-uploader-recovery-20261122,lena-native-widget-01529,lena-pwa-voice-01531,lena-inline-voice-01533}.test.cjs
python3 "$bridge/scripts/export-widget-brands.py"
test -s "$bridge/app/src/main/assets/co-widget-brands/manifest.json"
(cd "$bridge"; gradle :app:assembleDebug :app:testDebugUnitTest --no-daemon)
(cd "$bridge"; gradle :app:assembleDebug :app:testDebugUnitTest -PshoBudyInternalCompileOnly=true --no-daemon)
git rev-parse HEAD > "$RUNNER_TEMP/verified76"
