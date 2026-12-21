#!/bin/bash
# Owner has enrolled the VM in their own tailnet before invoking.
set -euo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
test "$(id -un)" = ubuntu
root="$HOME/.local/share/sho-mc-dynamic-v1"
grep -q PERSONAL_MOBILE_SOCKET "$root/personal-mission-server.mjs"
systemctl is-active --quiet sho-mc-dynamic-v1
# Do not overwrite any existing Serve/Funnel endpoint on this node.
sudo tailscale serve status --json | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{const v=JSON.parse(s||"{}");if(v&&Object.keys(v).length)process.exit(1)})'
identity=$(sudo tailscale status --json | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{const v=JSON.parse(s);if(v.BackendState!=="Running"||!v.Self||v.Self.Tags?.length)process.exit(1);const host=v.Self.DNSName?.replace(/\.$/,""),owner=v.User?.[v.Self.UserID]?.LoginName;if(!/^[a-z0-9][a-z0-9.-]*\.ts\.net$/.test(host??"")||! /^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+$/.test(owner??""))process.exit(1);console.log(host+"\n"+owner)})')
mapfile -t config <<< "$identity"
unset identity
host="${config[0]}"; owner="${config[1]}"
node -e 'const fs=require("fs"),p=process.env.HOME+"/.local/state/sho-mc-dynamic-v1/missions.json",s=JSON.parse(fs.readFileSync(p));if(s.version!==1||!Array.isArray(s.missions)||s.missions.some(m=>["running","paused"].includes(m.status)))process.exit(1)'
drop=/etc/systemd/system/sho-mc-dynamic-v1.service.d/90-tailnet.conf
if sudo test -e "$drop"; then echo "TAILNET_ENABLE=HOLD EXISTING_CONFIG"; exit 1; fi
sudo install -d -m 755 "$(dirname "$drop")"
printf '[Service]\nEnvironment=SHO_MC_TAILNET_HOST=%s\nEnvironment=SHO_MC_TAILNET_OWNER=%s\n' "$host" "$owner" | sudo tee "$drop" >/dev/null
sudo chmod 600 "$drop"
rollback(){ sudo rm -f "$drop"; sudo systemctl daemon-reload; sudo systemctl restart sho-mc-dynamic-v1; }
sudo systemctl daemon-reload
if ! sudo systemctl restart sho-mc-dynamic-v1; then rollback; exit 1; fi
socket=/run/sho-mc-dynamic-v1/mobile.sock
for i in $(seq 1 30); do test -S "$socket" && break; sleep 1; done
if ! test -S "$socket" || ! test "$(stat -c %a "$socket")" = 600 || ! test "$(stat -c %a "$(dirname "$socket")")" = 700; then rollback; exit 1; fi
# Verify no public access or identity bypass before enabling Serve.
if ! test "$(curl -s -o /dev/null -w '%{http_code}' --unix-socket "$socket" -H "Host: localhost" -H "X-Forwarded-Host: $host" http://localhost/)" = 403; then rollback; exit 1; fi
if ! test "$(curl -s -o /dev/null -w '%{http_code}' --unix-socket "$socket" -H "Host: localhost" -H "X-Forwarded-Host: $host" -H "Tailscale-User-Login: $owner" -H 'X-Forwarded-Proto: https' http://localhost/api/missions)" = 401; then rollback; exit 1; fi
echo "MOBILE_OWNER_GATE=PASS"
# Serve, never Funnel. CLI can require HTTPS consent in owner's browser.
if ! sudo tailscale serve --bg --https=443 "unix:$socket"; then
 echo "TAILNET_SERVE=HOLD HTTPS_CONSENT_OR_VERSION_REQUIRED"
 rollback; exit 1
fi
if ! sudo tailscale serve status --json | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{const v=JSON.parse(s);if(!v||Object.values(v.AllowFunnel??{}).some(Boolean))process.exit(1);const handlers=Object.values(v.Web??{}).flatMap(w=>Object.values(w.Handlers??{}));if(handlers.length!==1||handlers[0].Proxy!=="unix:/run/sho-mc-dynamic-v1/mobile.sock")process.exit(1)})'; then
 sudo tailscale serve --https=443 off || true
 rollback
 echo "TAILNET_SERVE=HOLD CONFIG_NOT_VERIFIED"; exit 1
fi
sudo tailscale serve status
echo "PRIVATE_MISSION_CONTROL_URL=https://$host/"
echo "TAILNET_SERVE=CONFIGURED PHONE_UAT=NOT_RUN AI_CALLS=NOT_STARTED"
