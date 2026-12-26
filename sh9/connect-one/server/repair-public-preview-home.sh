#!/usr/bin/env bash
# Repair only the previously installed health-only preview service.
set -euo pipefail
unit=sho-connect-one-https-preview.service
path=/etc/systemd/system/$unit
drop=/etc/systemd/system/$unit.d
sudo -n true
sudo -n test -f "$path"
sudo -n grep -Fxq 'Description=SHO Connect One isolated HTTPS health preview' "$path"
sudo -n grep -Fxq 'DynamicUser=yes' "$path"
sudo -n grep -Fxq 'StateDirectory=sho-connect-one-https-preview' "$path"
sudo -n systemctl stop "$unit"
sudo -n install -d -m 0755 "$drop"
printf '%s\n' '[Unit]' 'StartLimitIntervalSec=120' 'StartLimitBurst=3' '[Service]' 'Environment=HOME=/var/lib/sho-connect-one-https-preview' | sudo -n tee "$drop/10-preview-home.conf" >/dev/null
sudo -n systemctl daemon-reload
sudo -n systemctl reset-failed "$unit" 2>/dev/null || true
sudo -n systemctl start "$unit"
sleep 3
systemctl is-active "$unit" || true
ss -H -ltn 'sport = :443'
sudo -n journalctl -u "$unit" -n 18 --no-pager
printf '\nLIVE_OAUTH=DISABLED\n'
