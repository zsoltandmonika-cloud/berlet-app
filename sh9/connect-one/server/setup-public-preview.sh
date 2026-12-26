#!/usr/bin/env bash
# Separate public HTTPS health-only pilot; never modifies Tailscale, existing services,
# firewall, provider credentials or the database. Ubuntu archive package extraction
# is for this pilot only; production must use a maintained package/update policy.
set -euo pipefail
domain=sho-connect-one.duckdns.org
expected=158.180.50.56
unit=sho-connect-one-https-preview
dest=/usr/local/libexec/sho-connect-one-https-preview
cfg=/etc/sho-connect-one-https-preview
unitfile=/etc/systemd/system/$unit.service
sudo -n true || { echo SUDO_REQUIRED; exit 1; }
dns=$(getent ahostsv4 "$domain" | awk '{print $1}' | sort -u)
[[ "$dns" == "$expected" ]] || { printf 'DNS_NOT_READY: %s\n' "$dns"; exit 1; }
echo 'PUBLIC_DNS=PASS'
addr=$(ip -4 route get 1.1.1.1 | awk '{for(i=1;i<NF;i++) if($i=="src"){print $(i+1);exit}}')
[[ "$addr" =~ ^(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)[0-9]+\.[0-9]+(\.[0-9]+)?$ ]] || { echo 'PRIMARY_PRIVATE_IP_NOT_VERIFIED'; exit 1; }
# Caddy must not capture the existing tailnet 443 endpoint.
if ss -H -ltn 'sport = :443' | awk '{print $4}' | grep -vE '(%tailscale0:443)$' | grep -q .; then
 echo 'NON_TAILSCALE_443_LISTENER_PRESENT'; exit 1
fi
[[ ! -e "$dest" && ! -L "$dest" && ! -e "$cfg" && ! -L "$cfg" && ! -e "$unitfile" && ! -L "$unitfile" ]] || { echo 'PREVIEW_FILES_ALREADY_EXIST_NO_OVERWRITE'; exit 1; }
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
curl --noproxy '*' -fsS --max-time 5 http://127.0.0.1:8891/connect-one/health | "$node" -e 'const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.service!=="connect-one"||r.ready!==false)process.exit(1)'
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cd "$tmp"
# Uses apt's signed Ubuntu repository metadata and package hash validation.
sudo -n apt-get update -qq
apt-get download caddy
debs=(caddy_*.deb)
[[ ${#debs[@]} == 1 && -f "${debs[0]}" ]] || { echo CADDY_PACKAGE_NOT_FOUND; exit 1; }
dpkg-deb -x "${debs[0]}" unpack
bin="$tmp/unpack/usr/bin/caddy"
"$bin" version
cat > Caddyfile <<EOF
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
# Adapt/validate before writing root-owned configuration.
XDG_DATA_HOME="$tmp/data" XDG_CONFIG_HOME="$tmp/config" "$bin" validate --config "$tmp/Caddyfile" --adapter caddyfile
cat > "$unit.service" <<EOF
[Unit]
Description=SHO Connect One isolated HTTPS health preview
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=120
StartLimitBurst=3

[Service]
Type=simple
DynamicUser=yes
StateDirectory=$unit
StateDirectoryMode=0700
Environment=HOME=/var/lib/$unit
Environment=XDG_DATA_HOME=/var/lib/$unit
Environment=XDG_CONFIG_HOME=/var/lib/$unit
ExecStart=$dest/caddy run --config $cfg/Caddyfile --adapter caddyfile
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
sudo -n install -d -m 0755 "$dest" "$cfg"
sudo -n install -m 0755 "$bin" "$dest/caddy"
sudo -n install -m 0644 "$tmp/Caddyfile" "$cfg/Caddyfile"
sudo -n install -m 0644 "$tmp/$unit.service" "$unitfile"
sudo -n systemctl daemon-reload
sudo -n systemctl start "$unit"
sleep 2
systemctl is-active "$unit"
printf '\n--- Listeners ---\n'
ss -H -ltn 'sport = :443'
printf '\n--- Host IPv4 firewall (read-only) ---\n'
if command -v iptables >/dev/null; then sudo -n iptables -S INPUT; fi
printf '\nPUBLIC_HTTPS_LISTENER=STARTED\nPUBLIC_ROUTE=HEALTH_ONLY\nLIVE_OAUTH=DISABLED\n'
printf 'PUBLIC_URL=https://%s/connect-one/health\n' "$domain"
printf 'TLS_CERTIFICATE=EXTERNAL_VALIDATION_PENDING\n'
