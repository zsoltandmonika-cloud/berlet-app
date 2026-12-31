#!/usr/bin/env bash
# Check the actual release tree, not the debug worktree containing Gradle outputs.
set -euo pipefail
pin=b6dbbe2a80ca05607e0da085427eb2afab78591d
assets=healthhub/android-bridge/app/src/main/assets/co-widget-brands
test "$(git rev-parse HEAD)" = "$pin"
test "$(cat "${RUNNER_TEMP:?}/verified76")" = "$pin"
git diff --quiet "$pin" --
status=$(git status --porcelain --untracked-files=all -- . ":(exclude)$assets/")
test -z "$status"
test -s "$assets/manifest.json"
test ! -e healthhub/android-bridge/app/src/budyFirebasePrivate
test ! -e healthhub/android-bridge/app/private-samsung-sdk/samsung-health-data-api.aar
test ! -e "$RUNNER_TEMP/baseline75.apk"
