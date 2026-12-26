#!/usr/bin/env bash
# Private tailnet-only routing test. Never changes the existing HTTPS 443 route.
set -euo pipefail
cd -- "$(dirname -- "$0")"
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
unit=sho-connect-one-preview
sudo -n true || { echo 'SUDO_NONINTERACTIVE_REQUIRED'; exit 1; }
dns=$(tailscale status --json | "$node" -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); const d=s.Self?.DNSName?.replace(/\.$/,""); if(s.BackendState!=="Running"||!d||!/^[a-z0-9.-]+\.ts\.net$/.test(d))process.exit(1); console.log(d)')
origin="https://$dns:8443"
# Refuse to overwrite any existing Serve/Funnel endpoint on this port.
sudo -n tailscale serve status --json | "$node" -e 'const x=JSON.parse(require("fs").readFileSync(0,"utf8"))??{}; if(x.TCP?.["8443"]||Object.keys(x.Web??{}).some(k=>k.endsWith(":8443"))||Object.keys(x.AllowFunnel??{}).some(k=>k.endsWith(":8443"))){console.error("PORT_8443_ALREADY_CONFIGURED");process.exit(1)}'
if [[ -n "$(ss -H -ltn 'sport = :8891')" || -n "$(ss -H -ltn 'sport = :8443')" ]]; then echo 'PORT_ALREADY_IN_USE'; exit 1; fi
if systemctl is-active --quiet "$unit"; then echo 'PREVIEW_ALREADY_ACTIVE'; exit 1; fi
started=0
mapped=0
cleanup(){
 if (( mapped )); then sudo -n tailscale serve --https=8443 off >/dev/null 2>&1 || true; fi
 if (( started )); then sudo -n systemctl stop "$unit" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT
sudo -n systemd-run --unit="$unit" --collect --uid="$(id -un)" --property=NoNewPrivileges=yes --property=PrivateTmp=yes --setenv="CO_PREVIEW_ORIGIN=$origin" "$node" "$PWD/disabled-start.mjs"
started=1
for i in 1 2 3 4 5; do
 if curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:8891/connect-one/health >/dev/null 2>&1; then break; fi
 sleep 1
done
curl --noproxy '*' -fsS --max-time 5 http://127.0.0.1:8891/connect-one/health | "$node" -e 'const r=JSON.parse(require("fs").readFileSync(0,"utf8")); if(r.service!=="connect-one"||r.ready!==false)process.exit(1)'
sudo -n tailscale serve --bg --https=8443 http://127.0.0.1:8891
mapped=1
sudo -n tailscale serve status --json | "$node" -e 'const x=JSON.parse(require("fs").readFileSync(0,"utf8")); if(Object.entries(x.AllowFunnel??{}).some(([k,v])=>k.endsWith(":8443")&&v))throw Error("PUBLIC_FUNNEL_FORBIDDEN")'
tailip=$(tailscale ip -4)
[[ "$tailip" =~ ^100\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo 'TAILSCALE_IPV4_MISSING'; exit 1; }
response=$(curl --noproxy '*' --resolve "$dns:8443:$tailip" -fsS --max-time 30 "$origin/connect-one/health")
printf '%s' "$response" | "$node" -e 'const r=JSON.parse(require("fs").readFileSync(0,"utf8")); if(r.service!=="connect-one"||r.ready!==false)process.exit(1)'
if getent ahostsv4 "$dns" >/dev/null 2>&1; then echo 'ORACLE_MAGICDNS=PASS'; else echo 'ORACLE_MAGICDNS=UNRESOLVED (TLS tested with explicit IP)'; fi
trap - EXIT
printf 'CONNECT_ONE_PRIVATE_HTTPS=PASS\nREDIRECT_URI=%s/connect-one/callback\nLIVE_OAUTH=DISABLED\n' "$origin"
