#!/usr/bin/env bash
# Execute from a fresh private, disposable checkout after passing the review gates.
set -euo pipefail
umask 077
kit=$(cd "$(dirname "$0")" && pwd)
bridge=healthhub/android-bridge
test "$(git rev-parse HEAD)" = b6dbbe2a80ca05607e0da085427eb2afab78591d
test -z "$(git status --porcelain -- . ":!healthhub/android-bridge/app/src/main/assets/co-widget-brands/")"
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
test -n "${HH_OTA_KEYSTORE_B64:?}"
test -n "${HH_OTA_KEYSTORE_PASSWORD:?}"
test -n "${HH_OTA_KEY_ALIAS:?}"
test -n "${HH_OTA_KEY_PASSWORD:?}"
test "$(cat "$RUNNER_TEMP/verified76")" = "$(git rev-parse HEAD)"
test -s "$bridge/app/src/main/assets/co-widget-brands/manifest.json"
export BUDY_ARCHIVE="$RUNNER_TEMP/input76.zip"
BUDY_ARCHIVE_SHA256=$(sha256sum "$BUDY_ARCHIVE" | cut -d' ' -f1)
case "$BUDY_ARCHIVE_SHA256" in
  1cc39e240e85394c66efc684329b112dad5a0775e7a17225d75d6f9de3ac7df7|2c4c71d6cc108edcd4d0e769394b922dd76e57c3d54d617d29d02d8891d1e86e) ;;
  *) echo 'Unapproved private input archive'; exit 1 ;;
esac
export BUDY_ARCHIVE_SHA256
python3 -B "$kit/prepare_input.py"
python3 -B "$kit/check_release.py" "$RUNNER_TEMP/baseline75.apk"
python3 "$bridge/scripts/load-samsung-sdk-secrets.py"
export HH_OTA_KEYSTORE_PATH
HH_OTA_KEYSTORE_PATH=$(mktemp "$RUNNER_TEMP/keystore.XXXXXXXX")
trap 'rm -f -- "$HH_OTA_KEYSTORE_PATH"' EXIT
printf '%s' "$HH_OTA_KEYSTORE_B64" | base64 --decode > "$HH_OTA_KEYSTORE_PATH"
unset HH_OTA_KEYSTORE_B64
(cd "$bridge"; gradle :app:assembleRelease -PhhSamsungIntegratedCandidate=true -PshoBudyIntegratedCandidate=true --no-daemon --max-workers=2)
BASE="$RUNNER_TEMP/baseline75.apk"
APK="$bridge/app/build/outputs/apk/release/app-release.apk"
python3 -B "$bridge/scripts/budy_manifest.py" "$BASE" "$APK"
python3 -B "$kit/check_release.py" "$APK" "$bridge/app/src/budyFirebasePrivate/res"
python3 - "$BASE" "$APK" <<'PY'
import os,sys,zipfile
base,apk=sys.argv[1:]
assert os.path.getsize(apk)>os.path.getsize(base)*0.70
with zipfile.ZipFile(apk) as z:
    assert 'assets/co-widget-brands/manifest.json' in z.namelist()
    assert len([n for n in z.namelist() if n.startswith('assets/co-widget-brands/') and n.endswith('.png')])>=20
    dex=b''.join(z.read(n) for n in z.namelist() if n.startswith('classes') and n.endswith('.dex'))
    for marker in (b'BudyFirebaseService',b'BudyFirebasePairingActivity',b'SamsungHealthDirectPilot',b'SamsungDirectBackgroundSync',b'com/samsung/android/sdk/health/data',b'FamilyGuardNativeRelay',b'ScNativeContacts',b'SamsungWellnessCollector',b'samsungSleepSessions',b'samsungEnergyScores',b'samsungNightOxygen',b'samsungNightSkinTemperature',b'LenaWidgetSettingsActivity',b'LenaWidgetQuickActivity',b'LenaWidgetInlineActivity',b'VoiceLayoutSync',b'ConnectOneWidgetProvider',b'ConnectOneLiveSnapshot',b'ConnectOneLiveWidgetRenderer',b'ConnectOneRefreshWorker',b'PremiumWidgetChrome',b'PremiumWidgetAvatar',b'PremiumWidgetOptions',b'PremiumWidgetFormat',b'WidgetLocale',b'sho-co-item-'):
        assert marker in dex, marker
PY
sha256sum "$APK"
