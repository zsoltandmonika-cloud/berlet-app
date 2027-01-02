#!/usr/bin/env bash
set -euo pipefail
umask 077
kit="$GITHUB_WORKSPACE/.github/private-ota-batch"
original="$GITHUB_WORKSPACE/.github/budy76"
bridge=healthhub/android-bridge
stage(){ printf '%s\n' "$1" > "$RUNNER_TEMP/private-ota-stage"; }
stage source
test "$(git rev-parse HEAD)" = 47fb343c4d7047f8c355431c52f3f60e2a2d99e9
test "$(cat "$RUNNER_TEMP/private-ota-debug-ok")" = "$(git rev-parse HEAD)"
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
stage keystore
export HH_OTA_KEYSTORE_PATH
HH_OTA_KEYSTORE_PATH=$(mktemp "$RUNNER_TEMP/private-ota-keystore.XXXXXXXX")
trap 'rm -f -- "$HH_OTA_KEYSTORE_PATH"' EXIT
printf '%s' "${HH_OTA_KEYSTORE_B64:?}" | base64 --decode > "$HH_OTA_KEYSTORE_PATH"
unset HH_OTA_KEYSTORE_B64
stage bridge-build
(cd "$bridge"; gradle :app:assembleRelease -PhhSamsungIntegratedCandidate=true -PshoPrivateOtaBatch=true --no-daemon --max-workers=2)
APK="$bridge/app/build/outputs/apk/release/app-release.apk"
cp "$APK" "$RUNNER_TEMP/HH-One-76-bridge.apk"
rm -rf "$bridge/app/build"
stage private-input
export BUDY_ARCHIVE="$RUNNER_TEMP/input76.zip"
BUDY_ARCHIVE_SHA256=$(sha256sum "$BUDY_ARCHIVE" | cut -d' ' -f1)
case "$BUDY_ARCHIVE_SHA256" in
  1cc39e240e85394c66efc684329b112dad5a0775e7a17225d75d6f9de3ac7df7|2c4c71d6cc108edcd4d0e769394b922dd76e57c3d54d617d29d02d8891d1e86e) ;;
  *) exit 1 ;;
esac
export BUDY_ARCHIVE_SHA256
python3 -B "$original/prepare_input.py"
stage budy-build
(cd "$bridge"; gradle :app:assembleRelease -PhhSamsungIntegratedCandidate=true -PshoBudyIntegratedCandidate=true -PshoPrivateOtaBatch=true --no-daemon --max-workers=2)
cp "$APK" "$RUNNER_TEMP/HH-One-77-budy.apk"
stage verify
mkdir -m 700 "$RUNNER_TEMP/private-ota-envelopes"
python3 -B "$kit/check_signed.py" "$RUNNER_TEMP/baseline75.apk" "$RUNNER_TEMP/HH-One-76-bridge.apk" "$RUNNER_TEMP/HH-One-77-budy.apk" "$bridge/app/src/budyFirebasePrivate/res" "$RUNNER_TEMP/private-ota-envelopes/receipt.json"
stage encrypt
expected_recipient_cert_sha256="$(sed -n 's/^# OTA_RECIPIENT_CERT_SHA256=//p' "$kit/build.sh" | head -n1)"
actual_recipient_cert_sha256="$(openssl x509 -in "$original/recipient.pem" -noout -fingerprint -sha256 | cut -d= -f2 | tr -d ':' | tr '[:upper:]' '[:lower:]')"
[[ "$expected_recipient_cert_sha256" =~ ^[0-9a-f]{64}$ ]]
test "$actual_recipient_cert_sha256" = "$expected_recipient_cert_sha256"
for name in HH-One-76-bridge HH-One-77-budy; do
  openssl cms -encrypt -binary -aes-256-gcm -outform DER -in "$RUNNER_TEMP/$name.apk" -out "$RUNNER_TEMP/private-ota-envelopes/$name.apk.cms" \
    -recip "$original/recipient.pem" -keyopt rsa_padding_mode:oaep -keyopt rsa_oaep_md:sha256
  test -s "$RUNNER_TEMP/private-ota-envelopes/$name.apk.cms"
done
test -z "$(find "$RUNNER_TEMP/private-ota-envelopes" -type f -name '*.apk' -print)"
stage complete
# OTA_RECIPIENT_CERT_SHA256=a2bdcc23675f46c30a858f46d1623980cb25c903867f9a3bf906bce195610708
