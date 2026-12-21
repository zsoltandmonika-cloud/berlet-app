#!/bin/bash
# Prepare the mobile-capable server, but leave Serve off until owner enrollment.
set -euo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(dirname "$0")"
root="$HOME/.local/share/sho-mc-dynamic-v1"
test "$(id -un)" = ubuntu
test -f "$root/personal-mission-server.mjs"
systemctl is-active --quiet sho-mc-dynamic-v1
node --check personal-runtime-ui.mjs
node --test dynamic-missions.test.mjs personal-mission-server.test.mjs personal-runtime-link.test.mjs
# Never interrupt an active or paused mission or discard uncertain execution.
node -e 'const fs=require("fs"),p=process.env.HOME+"/.local/state/sho-mc-dynamic-v1/missions.json",s=JSON.parse(fs.readFileSync(p));if(s.version!==1||!Array.isArray(s.missions)||s.missions.some(m=>["running","paused"].includes(m.status)))process.exit(1)'
if sudo test -e /etc/systemd/system/sho-mc-dynamic-v1.service.d/90-tailnet.conf; then echo "MOBILE_UPDATE=HOLD ALREADY_CONFIGURED"; exit 1; fi
backup=$(mktemp -d "$HOME/sho-mc-mobile-backup.XXXXXX")
for f in personal-mission-server.mjs personal-runtime-ui.mjs; do cp -p "$root/$f" "$backup/$f"; done
sudo systemctl stop sho-mc-dynamic-v1
rollback(){ for f in personal-mission-server.mjs personal-runtime-ui.mjs; do install -m 600 "$backup/$f" "$root/$f"; done; sudo systemctl start sho-mc-dynamic-v1; }
for f in personal-mission-server.mjs personal-runtime-ui.mjs; do if ! install -m 600 "$f" "$root/$f"; then rollback; exit 1; fi; done
if ! sudo systemctl start sho-mc-dynamic-v1; then rollback; exit 1; fi
for i in $(seq 1 30); do
 if page=$(curl --fail --silent http://127.0.0.1:8792/) && grep -q sho-mc-personal <<< "$page"; then
  test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8792/api/missions)" = 401
  echo "MOBILE_RUNTIME=PREPARED EXISTING_SSH=READY AI_CALLS=NOT_STARTED TAILNET=NOT_ENABLED"
  exit 0
 fi
 sleep 1
done
sudo systemctl stop sho-mc-dynamic-v1; rollback; exit 1
