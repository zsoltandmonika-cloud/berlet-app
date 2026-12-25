#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
tools="$HOME/.local/share/kistesho-tools"
IFS= read -r repo < "$tools/repository.path"
command -v node >/dev/null || { echo KISTESHO=HOLD_NODE_REQUIRED; exit 1; }
if [[ -z "${KISTESHO_PLAYWRIGHT_MODULE:-}" ]]; then
  export KISTESHO_PLAYWRIGHT_MODULE="$(cd "$repo" && node -p "require.resolve('playwright')" 2>/dev/null)" || { echo KISTESHO=HOLD_PLAYWRIGHT_MODULE_REQUIRED; exit 1; }
fi
if [[ -z "${CHROME_PATH:-}" ]]; then
  export CHROME_PATH="$(command -v chromium || command -v chromium-browser || command -v google-chrome || true)"
fi
# Shared lock prevents mirror activation during a QA run.
exec flock -s -w 30 "$HOME/.local/share/kistesho/sync.lock" node "$tools/browser-qa.mjs"
