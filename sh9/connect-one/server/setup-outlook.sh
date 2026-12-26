#!/usr/bin/env bash
# No secrets in command history, stdout, arguments, or Git.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
"$node" --check setup-outlook.mjs
export CO_SETUP_SHO_ORIGIN=https://zsoltandmonika-cloud.github.io
read -r -p 'Microsoft Application (client) ID: ' client_id
read -r -s -p 'Microsoft Client Secret VALUE (hidden): ' client_secret
printf '\n'
trap 'unset client_id client_secret' EXIT
"$node" setup-outlook.mjs 3< <(printf '%s' "$client_id") 4< <(printf '%s' "$client_secret") 5< <(git show HEAD:healthhub/central-vault/config.js)
