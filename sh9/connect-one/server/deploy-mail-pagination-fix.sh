#!/usr/bin/env bash
# Validate before restarting only the Connect One runtime. No credential changes.
set -euo pipefail
cd -- "$(dirname -- "$0")"
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
unit=sho-connect-one-runtime.service
"$node" --test ../provider-read.test.mjs ../sync-boundary.test.mjs
"$node" --check http-handler.mjs
sudo -n systemctl restart "$unit"
for i in {1..15}; do
 if curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:8892/connect-one/health 2>/dev/null | "$node" -e 'try{const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.ready!==true||r.mode!=="read-only")process.exit(1)}catch{process.exit(1)}'; then
  echo MAIL_PAGINATION_FIX=DEPLOYED
  echo CONNECT_ONE_RUNTIME=PASS
  exit 0
 fi
 sleep 1
done
echo RUNTIME_HEALTH_FAILED
exit 1
