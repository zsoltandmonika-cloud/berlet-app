#!/usr/bin/env bash
set -euo pipefail
umask 077
kit=$(cd "$(dirname "$0")" && pwd)
src=healthhub/android-bridge/app/build/outputs/apk/release/app-release.apk
test -s "$src"
out="$RUNNER_TEMP/HH-One-76.apk.cms"
test ! -e "$out"
openssl cms -encrypt -binary -aes-256-gcm -outform DER -in "$src" -out "$out" \
  -recip "$kit/recipient.pem" -keyopt rsa_padding_mode:oaep -keyopt rsa_oaep_md:sha256
test -s "$out"
