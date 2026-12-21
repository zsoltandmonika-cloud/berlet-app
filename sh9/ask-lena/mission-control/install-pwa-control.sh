#!/bin/bash
# Add owner-only direct browser control to the existing runtime; keep the two
# previously working access paths, no new process, port, public proxy or credential.
set -euo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(dirname "$0")"
test "$(id -un)" = ubuntu
root="$HOME/.local/share/sho-mc-dynamic-v1"
socket=/run/sho-mc-dynamic-v1/mobile.sock
drop=/etc/systemd/system/sho-mc-dynamic-v1.service.d/90-tailnet.conf
newdrop=/etc/systemd/system/sho-mc-dynamic-v1.service.d/91-pwa-control.conf
systemctl is-active --quiet sho-mc-dynamic-v1
test -S "$socket"; sudo test -f "$drop"
if sudo test -e "$newdrop"; then echo PWA_CONTROL_INSTALL=HOLD_ALREADY_CONFIGURED; exit 1; fi
node --check personal-mission-server.mjs
node --test dynamic-missions.test.mjs personal-mission-server.test.mjs personal-runtime-link.test.mjs
node -e 'const fs=require("fs"),s=JSON.parse(fs.readFileSync(process.env.HOME+"/.local/state/sho-mc-dynamic-v1/missions.json"));if(s.version!==1||!Array.isArray(s.missions)||s.missions.some(m=>["running","paused"].includes(m.status)))process.exit(1)'
identity=$(sudo cat "$drop" | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{const h=/^Environment=SHO_MC_TAILNET_HOST=([a-z0-9.-]+\.ts\.net)$/m.exec(s),u=/^Environment=SHO_MC_TAILNET_OWNER=([A-Za-z0-9._+-]+@[A-Za-z0-9.-]+)$/m.exec(s);if(!h||!u)process.exit(1);console.log(h[1]+"\n"+u[1])})')
mapfile -t config <<< "$identity"
host="${config[0]}"; owner="${config[1]}"
unset identity
# Verify Serve remains tailnet only, configured to the same exact Unix socket.
sudo tailscale serve status --json | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{const v=JSON.parse(s);if(!v||Object.values(v.AllowFunnel??{}).some(Boolean))process.exit(1);const handlers=Object.values(v.Web??{}).flatMap(w=>Object.values(w.Handlers??{}));if(handlers.length!==1||handlers[0].Proxy!=="unix:/run/sho-mc-dynamic-v1/mobile.sock")process.exit(1)})'
backup=$(mktemp -d "$HOME/sho-mc-pwa-backup.XXXXXX")
cp -p "$root/personal-mission-server.mjs" "$backup/"
sudo systemctl stop sho-mc-dynamic-v1
rollback(){ sudo rm -f "$newdrop"; install -m 600 "$backup/personal-mission-server.mjs" "$root/personal-mission-server.mjs"; sudo systemctl daemon-reload; sudo systemctl restart sho-mc-dynamic-v1; }
if ! install -m 600 personal-mission-server.mjs "$root/personal-mission-server.mjs"; then rollback; exit 1; fi
if ! printf '[Service]\nEnvironment=SHO_MC_PWA_ORIGIN=https://zsoltandmonika-cloud.github.io\n' | sudo tee "$newdrop" >/dev/null; then rollback; exit 1; fi
sudo chmod 600 "$newdrop"
sudo systemctl daemon-reload
if ! sudo systemctl start sho-mc-dynamic-v1; then rollback; exit 1; fi
for i in $(seq 1 30); do test -S "$socket" && break; sleep 1; done
origin=https://zsoltandmonika-cloud.github.io
probe(){ curl --max-time 5 -s -o /dev/null -w '%{http_code}' --unix-socket "$socket" -H 'Host: localhost' -H "X-Forwarded-Host: $host" -H 'X-Forwarded-Proto: https' "$@"; }
if ! test -S "$socket" || ! test "$(stat -c %a "$socket")" = 600 || ! test "$(stat -c %a "$(dirname "$socket")")" = 700 ||
 ! test "$(probe -H "Origin: $origin" http://localhost/pwa-api/missions)" = 403 ||
 ! test "$(probe -H "Origin: https://wrong.example" -H "Tailscale-User-Login: $owner" http://localhost/pwa-api/missions)" = 403 ||
 ! test "$(probe -H "Origin: $origin" -H "Tailscale-User-Login: $owner" http://localhost/pwa-api/missions)" = 401 ||
 ! test "$(probe -X OPTIONS -H "Origin: $origin" -H "Tailscale-User-Login: $owner" -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: content-type,authorization' http://localhost/pwa-api/login)" = 204 ||
 ! test "$(probe -H "Tailscale-User-Login: $owner" http://localhost/)" = 200 ||
 ! test "$(curl --max-time 5 -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8792/api/missions)" = 401; then
 sudo systemctl stop sho-mc-dynamic-v1; rollback; echo PWA_CONTROL_INSTALL=HOLD; exit 1
fi
echo "PWA_CONTROL_INSTALL=PASS OWNER_GATE=PASS CORS_GATE=PASS SSH_GATE=PASS PHONE_UAT=NOT_RUN AI_CALLS=NOT_STARTED"
sudo tailscale serve status
