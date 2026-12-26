#!/usr/bin/env bash
# Isolated Outlook read-only pilot. No provider consent, existing service changes,
# schema changes, or firewall changes. Restore prior health-only proxy on failure.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"
domain=sho-connect-one.duckdns.org
origin=https://zsoltandmonika-cloud.github.io
addr=10.0.145.28
runtime=sho-connect-one-runtime.service
gateway=sho-connect-one-https-preview.service
cfg=/etc/sho-connect-one-https-preview/Caddyfile
backup=/etc/sho-connect-one-https-preview/Caddyfile.health-only
bin=/usr/local/libexec/sho-connect-one-https-preview/caddy
unitfile=/etc/systemd/system/$runtime
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
dir="$HOME/.config/sho-connect-one"
sudo -n true
[[ "$(id -un)" == ubuntu && "$HOME" == /home/ubuntu ]]
[[ "$(ip -4 route get 1.1.1.1 | awk '{for(i=1;i<NF;i++) if($i=="src"){print $(i+1);exit}}')" == "$addr" ]]
systemctl is-active --quiet "$gateway"
[[ -z "$(ss -H -ltn 'sport = :8892')" ]] || { echo PORT_8892_IN_USE; exit 1; }
for f in "$backup" "$unitfile"; do
 sudo -n test ! -e "$f" && sudo -n test ! -L "$f" || { echo EXISTING_DEPLOYMENT_NO_OVERWRITE; exit 1; }
done
for f in "$dir/database.env" "$dir/outlook.env" "$dir/supabase-ca.crt"; do
 [[ -f "$f" && ! -L "$f" && "$(stat -c '%u:%a' "$f")" == "$(id -u):600" ]] || { echo LOCAL_CONFIG_PROTECTION_FAILED; exit 1; }
done
[[ "$(stat -c '%u:%a' "$dir")" == "$(id -u):700" && ! -L "$dir" ]]
grep -Fxq "CO_EXTERNAL_ORIGIN=https://$domain" "$dir/outlook.env"
grep -Fxq "CO_CALLBACK_URL=https://$domain/connect-one/callback" "$dir/outlook.env"
grep -Fxq "CO_SHO_ORIGIN=$origin" "$dir/outlook.env"
"$node" setup-db-dashboard.mjs verify
tmp=$(mktemp -d)
created=0
changed=0
saved=0
success=0
cleanup(){
 if (( ! success )); then
  if (( changed )); then
   if sudo -n install -m 0644 "$backup" "$cfg" && sudo -n systemctl restart "$gateway"; then
    echo HEALTH_ONLY_PROXY_RESTORED
   else
    echo ROLLBACK_PROXY_FAILED
   fi
  fi
  if (( created )); then sudo -n systemctl disable --now "$runtime" >/dev/null 2>&1 || true; sudo -n rm -f "$unitfile"; sudo -n systemctl daemon-reload || true; fi
  if (( saved && ! changed )); then sudo -n rm -f "$backup"; fi
  echo DEPLOYMENT_FAILED
 fi
 rm -rf -- "$tmp"
}
trap cleanup EXIT
cat > "$tmp/expected" <<EOF
{
 admin off
 auto_https disable_redirects
 servers {
  protocols h1 h2
 }
}
$domain {
 bind $addr
 tls {
  issuer acme {
   dir https://acme-v02.api.letsencrypt.org/directory
   disable_http_challenge
  }
 }
 handle /connect-one/health {
  reverse_proxy 127.0.0.1:8891
 }
 handle {
  respond 404
 }
}
EOF
sudo -n cmp -s "$tmp/expected" "$cfg" || { echo UNEXPECTED_GATEWAY_CONFIG; exit 1; }
cat > "$tmp/Caddyfile" <<EOF
{
 admin off
 auto_https disable_redirects
 servers {
  protocols h1 h2
  timeouts {
   read_header 10s
   read_body 30s
   idle 60s
  }
 }
 log {
  exclude http.log.error
 }
}
$domain {
 bind $addr
 tls {
  issuer acme {
   dir https://acme-v02.api.letsencrypt.org/directory
   disable_http_challenge
  }
 }
 @connect_one path /connect-one/health /connect-one/callback /connect-one/v1/begin /connect-one/v1/complete /connect-one/v1/connections /connect-one/v1/snapshot
 handle @connect_one {
  reverse_proxy 127.0.0.1:8892
 }
 handle {
  respond 404
 }
}
EOF
XDG_DATA_HOME="$tmp/data" XDG_CONFIG_HOME="$tmp/config" "$bin" validate --config "$tmp/Caddyfile" --adapter caddyfile
cat > "$tmp/$runtime" <<EOF
[Unit]
Description=SHO Connect One isolated read-only OAuth runtime
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=120
StartLimitBurst=3

[Service]
Type=simple
User=ubuntu
WorkingDirectory=$PWD
Environment=HOME=$HOME
Environment=CO_RUNTIME_PORT=8892
ExecStart=$node --env-file=$dir/database.env --env-file=$dir/outlook.env $PWD/hosted-start.mjs
UMask=0077
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=read-only
Restart=on-failure
RestartSec=10
TimeoutStopSec=15

[Install]
WantedBy=multi-user.target
EOF
sudo -n install -m 0644 "$tmp/$runtime" "$unitfile"
created=1
sudo -n systemctl daemon-reload
sudo -n systemctl start "$runtime"
ready(){ "$node" -e 'try{const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.service!=="connect-one"||r.ready!==true||r.mode!=="read-only")process.exit(1)}catch{process.exit(1)}'; }
for i in {1..15}; do
 if curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:8892/connect-one/health 2>/dev/null | ready; then break; fi
 sleep 1
done
curl --noproxy '*' -fsS --max-time 5 http://127.0.0.1:8892/connect-one/health | ready
echo LOCAL_RUNTIME=PASS
sudo -n install -m 0644 "$cfg" "$backup"
saved=1
changed=1
sudo -n install -m 0644 "$tmp/Caddyfile" "$cfg"
sudo -n systemctl restart "$gateway"
base="https://$domain"
req(){ curl --noproxy '*' --resolve "$domain:443:$addr" --max-time 15 "$@"; }
for i in {1..10}; do
 if req -fsS "$base/connect-one/health" 2>/dev/null | ready; then break; fi
 sleep 1
done
req -fsS "$base/connect-one/health" | ready
status(){ req -sS -o /dev/null -w '%{http_code}' "$@"; }
[[ "$(status -X POST -H "Origin: $origin" -H 'Content-Type: application/json' --data '{"profile":"z"}' "$base/connect-one/v1/connections")" == 401 ]]
[[ "$(status -X POST -H 'Origin: https://example.invalid' -H 'Content-Type: application/json' --data '{"profile":"z"}' "$base/connect-one/v1/connections")" == 403 ]]
[[ "$(status -X OPTIONS -H "Origin: $origin" "$base/connect-one/v1/connections")" == 204 ]]
[[ "$(status "$base/connect-one/callback")" == 200 ]]
[[ "$(status "$base/not-connect-one")" == 404 ]]
echo DIRECT_TLS_AND_ROUTE_CHECKS=PASS
sudo -n systemctl enable "$runtime" "$gateway"
success=1
echo CONNECT_ONE_DIRECT_RUNTIME=PASS
echo PUBLIC_OAUTH=READ_ONLY
echo PROVIDER_CONSENT=NOT_TESTED
echo HOST_FIREWALL_PERSISTENCE=NOT_CHANGED
