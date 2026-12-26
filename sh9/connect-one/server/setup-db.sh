#!/usr/bin/env bash
# Run interactively on the owner-controlled Oracle host. Never paste passwords into chat.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"
export PATH="$HOME/.local/opt/node-v22.24.0-linux-x64/bin:$PATH"
node --version
command -v npm >/dev/null
cfg="$HOME/.config/sho-connect-one"
mkdir -p -m 700 "$cfg"
[[ -d "$cfg" && ! -L "$cfg" && "$(stat -c '%a' "$cfg")" == 700 ]] || { echo 'UNSAFE_CONFIG_DIRECTORY'; exit 1; }
if [[ ! -f "$cfg/supabase-ca.crt" ]]; then
  tmp=$(mktemp "$cfg/ca.XXXXXXXX")
  trap 'rm -f -- "$tmp"' EXIT
  curl --proto '=https' --tlsv1.2 -fsSL --max-time 30 'https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt' -o "$tmp"
  chmod 600 "$tmp"
  mv -n -- "$tmp" "$cfg/supabase-ca.crt"
  rm -f -- "$tmp"
  trap - EXIT
fi
[[ ! -L "$cfg/supabase-ca.crt" && "$(stat -c '%a' "$cfg/supabase-ca.crt")" == 600 ]] || { echo 'UNSAFE_CA_FILE'; exit 1; }
# Generate a local lock on first install, retain it for subsequent npm ci.
# Registry integrity checks remain enabled; never execute dependency install scripts.
if [[ -f package-lock.json ]]; then
  npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
else
  npm install --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
fi
node --check setup-db.mjs
printf '\nSupabase Dashboard > Connect > Session pooler > Host (port 5432).\n'
read -r -p 'Pooler host (only hostname): ' CO_SETUP_DB_HOST
if [[ ! "$CO_SETUP_DB_HOST" =~ ^aws-[0-9]+-eu-central-1\.pooler\.supabase\.com$ && "$CO_SETUP_DB_HOST" != 'db.vhsrupphzcjkdrusonzh.supabase.co' ]]; then
  echo 'INVALID_DB_HOST'; exit 1
fi
export CO_SETUP_DB_HOST
printf 'Enter the existing Supabase database password, not a Google/Microsoft password.\n'
read -r -s -p 'Supabase database password (hidden): ' admin_password
printf '\n'
trap 'unset admin_password' EXIT
node setup-db.mjs 3< <(printf '%s' "$admin_password")
