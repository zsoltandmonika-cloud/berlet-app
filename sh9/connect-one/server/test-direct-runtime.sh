#!/usr/bin/env bash
# Read-only local runtime smoke test. Never changes public proxy, firewall or provider consent.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
dir="$HOME/.config/sho-connect-one"
unit=sho-connect-one-runtime-smoke
origin=https://zsoltandmonika-cloud.github.io
base=http://127.0.0.1:8892
sudo -n true
[[ -z "$(ss -H -ltn 'sport = :8892')" ]] || { echo PORT_8892_IN_USE; exit 1; }
for f in "$dir/database.env" "$dir/outlook.env" "$dir/supabase-ca.crt"; do
 [[ -f "$f" && ! -L "$f" && "$(stat -c '%u:%a' "$f")" == "$(id -u):600" ]] || { echo LOCAL_CONFIG_PROTECTION_FAILED; exit 1; }
done
[[ -d "$dir" && ! -L "$dir" && "$(stat -c '%u:%a' "$dir")" == "$(id -u):700" ]] || { echo LOCAL_CONFIG_DIRECTORY_UNSAFE; exit 1; }
"$node" --check hosted-start.mjs
"$node" setup-db-dashboard.mjs verify
grep -Fxq 'CO_EXTERNAL_ORIGIN=https://sho-connect-one.duckdns.org' "$dir/outlook.env"
grep -Fxq 'CO_CALLBACK_URL=https://sho-connect-one.duckdns.org/connect-one/callback' "$dir/outlook.env"
grep -Fxq "CO_SHO_ORIGIN=$origin" "$dir/outlook.env"
# Stop only the transient test unit, including on failure.
started=0
cleanup(){ if (( started )); then sudo -n systemctl stop "$unit" >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT
sudo -n systemd-run --unit="$unit" --collect --uid="$(id -un)" --property=NoNewPrivileges=yes --property=PrivateTmp=yes --property=RuntimeMaxSec=90 --setenv=CO_RUNTIME_PORT=8892 "$node" --env-file="$dir/database.env" --env-file="$dir/outlook.env" "$PWD/hosted-start.mjs"
started=1
for i in {1..15}; do
 if curl --noproxy '*' -fsS --max-time 2 "$base/connect-one/health" 2>/dev/null | "$node" -e 'try{const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.service!=="connect-one"||r.ready!==true||r.mode!=="read-only")process.exit(1)}catch{process.exit(1)}'; then break; fi
 sleep 1
done
curl --noproxy '*' -fsS --max-time 5 "$base/connect-one/health" | "$node" -e 'const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.service!=="connect-one"||r.ready!==true||r.mode!=="read-only")process.exit(1)'
echo RUNTIME_LOCAL=PASS
status(){ curl --noproxy '*' -sS --max-time 15 -o /dev/null -w '%{http_code}' "$@"; }
[[ "$(status -X POST -H "Origin: $origin" -H 'Content-Type: application/json' --data '{"profile":"z"}' "$base/connect-one/v1/connections")" == 401 ]] || { echo MISSING_AUTH_CHECK_FAILED; exit 1; }
[[ "$(status -X POST -H 'Origin: https://example.invalid' -H 'Content-Type: application/json' --data '{"profile":"z"}' "$base/connect-one/v1/connections")" == 403 ]] || { echo ORIGIN_CHECK_FAILED; exit 1; }
[[ "$(status -X OPTIONS -H "Origin: $origin" "$base/connect-one/v1/connections")" == 204 ]] || { echo CORS_CHECK_FAILED; exit 1; }
[[ "$(status "$base/connect-one/callback")" == 200 ]] || { echo CALLBACK_CHECK_FAILED; exit 1; }
[[ "$(status "$base/not-connect-one")" == 404 ]] || { echo ROUTE_CHECK_FAILED; exit 1; }
echo AUTH_AND_CORS_BOUNDARY=PASS
echo CALLBACK_LOCAL=PASS
echo PUBLIC_OAUTH=DISABLED
echo CONNECT_ONE_RUNTIME_SMOKE=PASS
