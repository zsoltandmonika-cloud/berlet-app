#!/usr/bin/env bash
set -euo pipefail
umask 077
kit="$GITHUB_WORKSPACE/.github/budy-autoconnect78"
original="$GITHUB_WORKSPACE/.github/budy76"
bridge=healthhub/android-bridge
stage(){ printf '%s\n' "$1" > "$RUNNER_TEMP/autoconnect78-stage"; }
stage source
test "$(git rev-parse HEAD)" = e6a528239349a863d18fca9c8d9a97399acaf2cc
test "$(cat "$RUNNER_TEMP/autoconnect78-debug-ok")" = "$(git rev-parse HEAD)"
git diff --quiet HEAD --
test -z "$(git status --porcelain --untracked-files=all -- . ':(exclude)healthhub/android-bridge/app/src/main/assets/co-widget-brands/')"
test ! -e "$bridge/app/src/budyFirebasePrivate"
test ! -e "$bridge/app/private-samsung-sdk/samsung-health-data-api.aar"
test -z "${PYTHONOPTIMIZE:-}"
export PATH="$ANDROID_HOME/build-tools/35.0.0:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
analyzer=$(find -L "$ANDROID_HOME/cmdline-tools" -type f -name apkanalyzer | sort -V | tail -1)
test -x "$analyzer"
export PATH="$(dirname "$analyzer"):$PATH"
stage samsung
python3 "$bridge/scripts/load-samsung-sdk-secrets.py"
stage private-input
export BUDY_ARCHIVE="$RUNNER_TEMP/input76.zip"
BUDY_ARCHIVE_SHA256=$(sha256sum "$BUDY_ARCHIVE" | cut -d' ' -f1)
case "$BUDY_ARCHIVE_SHA256" in
  1cc39e240e85394c66efc684329b112dad5a0775e7a17225d75d6f9de3ac7df7|2c4c71d6cc108edcd4d0e769394b922dd76e57c3d54d617d29d02d8891d1e86e) ;;
  *) exit 1 ;;
esac
export BUDY_ARCHIVE_SHA256
python3 -B "$original/prepare_input.py"
stage keystore
export HH_OTA_KEYSTORE_PATH
HH_OTA_KEYSTORE_PATH=$(mktemp "$RUNNER_TEMP/autoconnect78-keystore.XXXXXXXX")
trap 'rm -f -- "$HH_OTA_KEYSTORE_PATH" "$RUNNER_TEMP/HH-One-78-budy.apk" "$bridge/app/build/outputs/apk/release/app-release.apk"' EXIT
printf '%s' "${HH_OTA_KEYSTORE_B64:?}" | base64 --decode > "$HH_OTA_KEYSTORE_PATH"
unset HH_OTA_KEYSTORE_B64
stage build
(cd "$bridge"; gradle :app:assembleRelease -PhhSamsungIntegratedCandidate=true -PshoBudyIntegratedCandidate=true -PshoBudyAutoConnectCandidate=true --no-daemon --max-workers=2)
APK="$RUNNER_TEMP/HH-One-78-budy.apk"
cp "$bridge/app/build/outputs/apk/release/app-release.apk" "$APK"
stage verify
mkdir -m 700 "$RUNNER_TEMP/autoconnect78-envelope"
python3 -B "$kit/verify78.py" "$RUNNER_TEMP/baseline75.apk" "$APK" "$bridge/app/src/budyFirebasePrivate/res" "$RUNNER_TEMP/autoconnect78-envelope/receipt.json"
stage encrypt
expected_recipient_cert_sha256=a2bdcc23675f46c30a858f46d1623980cb25c903867f9a3bf906bce195610708
actual_recipient_cert_sha256="$(openssl x509 -in "$original/recipient.pem" -noout -fingerprint -sha256 | cut -d= -f2 | tr -d ':' | tr '[:upper:]' '[:lower:]')"
test "$actual_recipient_cert_sha256" = "$expected_recipient_cert_sha256"
openssl cms -encrypt -binary -aes-256-gcm -outform DER -in "$APK" -out "$RUNNER_TEMP/autoconnect78-envelope/HH-One-78-budy.apk.cms" -recip "$original/recipient.pem" -keyopt rsa_padding_mode:oaep -keyopt rsa_oaep_md:sha256
test -s "$RUNNER_TEMP/autoconnect78-envelope/HH-One-78-budy.apk.cms"
test -z "$(find "$RUNNER_TEMP/autoconnect78-envelope" -type f -name '*.apk' -print)"
stage complete
