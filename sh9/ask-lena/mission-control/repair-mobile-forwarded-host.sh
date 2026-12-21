#!/bin/bash
set -euo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(dirname "$0")"
test "$(id -un)" = ubuntu
root="$HOME/.local/share/sho-mc-dynamic-v1"
socket=/run/sho-mc-dynamic-v1/mobile.sock
drop=/etc/systemd/system/sho-mc-dynamic-v1.service.d/90-tailnet.conf
systemctl is-active --quiet sho-mc-dynamic-v1
test -S "$socket"
sudo test -f "$drop"
node --test dynamic-missions.test.mjs personal-mission-server.test.mjs personal-runtime-link.test.mjs
node -e 'const fs=require("fs"),s=JSON.parse(fs.readFileSync(process.env.HOME+"/.local/state/sho-mc-dynamic-v1/missions.json"));if(s.version!==1||!Array.isArray(s.missions)||s.missions.some(m=>["running","paused"].includes(m.status)))process.exit(1)'
# Read and validate exact configured identity locally, never print it.
identity=$(sudo cat "$drop" | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{const h=/^Environment=SHO_MC_TAILNET_HOST=([a-z0-9.-]+\.ts\.net)$/m.exec(s),u=/^Environment=SHO_MC_TAILNET_OWNER=([A-Za-z0-9._+-]+@[A-Za-z0-9.-]+)$/m.exec(s);if(!h||!u)process.exit(1);console.log(h[1]+"\n"+u[1])})')
mapfile -t config <<< "$identity"
host="${config[0]}"; owner="${config[1]}"
unset identity
backup=$(mktemp -d "$HOME/sho-mc-hostfix-backup.XXXXXX")
cp -p "$root/personal-mission-server.mjs" "$backup/"
sudo systemctl stop sho-mc-dynamic-v1
rollback(){ install -m 600 "$backup/personal-mission-server.mjs" "$root/personal-mission-server.mjs"; sudo systemctl restart sho-mc-dynamic-v1; }
if ! install -m 600 personal-mission-server.mjs "$root/personal-mission-server.mjs"; then rollback; exit 1; fi
if ! sudo systemctl start sho-mc-dynamic-v1; then rollback; exit 1; fi
for i in $(seq 1 30); do test -S "$socket" && break; sleep 1; done
probe(){ curl --max-time 5 -s -o /dev/null -w '%{http_code}' --unix-socket "$socket" -H 'Host: localhost' -H 'X-Forwarded-Proto: https' "$@"; }
if ! test -S "$socket" || ! test "$(stat -c %a "$socket")" = 600 || ! test "$(stat -c %a "$(dirname "$socket")")" = 700 ||
 ! test "$(probe -H "X-Forwarded-Host: $host" http://localhost/)" = 403 ||
 ! test "$(probe -H "X-Forwarded-Host: $host" -H "Tailscale-User-Login: $owner" http://localhost/)" = 200 ||
 ! test "$(probe -H "X-Forwarded-Host: wrong.example.ts.net" -H "Tailscale-User-Login: $owner" http://localhost/)" = 403 ||
 ! test "$(probe -H "X-Forwarded-Host: $host" -H "Tailscale-User-Login: $owner" http://localhost/api/missions)" = 401 ||
 ! test "$(curl --max-time 5 -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8792/api/missions)" = 401; then
 sudo systemctl stop sho-mc-dynamic-v1
 rollback
 echo "MOBILE_HOST_FIX=HOLD"; exit 1
fi
echo "MOBILE_HOST_FIX=PASS OWNER_GATE=PASS SSH_GATE=PASS PHONE_UAT=NOT_RUN AI_CALLS=NOT_STARTED"
sudo tailscale serve status
