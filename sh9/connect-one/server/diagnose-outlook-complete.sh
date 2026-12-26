#!/usr/bin/env bash
# Redeploy diagnostic-only server change. No secrets printed; no proxy or firewall changes.
set -euo pipefail
cd -- "$(dirname -- "$0")"
unit=sho-connect-one-runtime.service
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
sudo -n true
systemctl is-active --quiet "$unit"
"$node" --check provider-token-client.mjs
"$node" --check http-handler.mjs
sudo -n systemctl restart "$unit"
for i in {1..15}; do
 if curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:8892/connect-one/health 2>/dev/null | "$node" -e 'try{const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.ready!==true||r.mode!=="read-only")process.exit(1)}catch{process.exit(1)}'; then
  echo OAUTH_DIAGNOSTICS_ACTIVE
  echo 'Retry + Outlook in the browser, then read the sanitized diagnostics here.'
  sudo -n timeout 180 journalctl -u "$unit" -n 0 -f --no-pager -o cat | grep --line-buffered '^CONNECT_ONE_OAUTH_DIAG ' || true
  exit 0
 fi
 sleep 1
done
echo RUNTIME_HEALTH_FAILED
exit 1
