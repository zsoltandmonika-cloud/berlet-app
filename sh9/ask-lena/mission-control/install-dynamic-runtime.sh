#!/bin/bash
set -euo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(dirname "$0")"
test "$(id -un)" = ubuntu
test "$(codex --version)" = "codex-cli 0.179.0"
systemctl is-active --quiet sho-native-gateway-v2
systemctl is-active --quiet sho-mc-code-v1
sudo test -f /etc/credstore.encrypted/sho-siwc-key
node --check personal-runtime-ui.mjs
node --test dynamic-missions.test.mjs personal-mission-server.test.mjs personal-runtime-link.test.mjs
sudo systemd-run --wait --pipe --collect -p User=ubuntu -p Group=ubuntu -p NoNewPrivileges=yes -p PrivateTmp=yes -p ProtectSystem=full -p ProtectKernelTunables=yes -p ProtectKernelModules=yes -p ProtectControlGroups=yes -p RestrictSUIDSGID=yes -p MemoryMax=512M -p TasksMax=128 -p UMask=0077 --setenv=HOME=/home/ubuntu "$HOME/.local/node/bin/node" "$PWD/personal-mission-server.mjs" --sandbox-check
if sudo test -e /etc/systemd/system/sho-mc-dynamic-v1.service; then echo "DYNAMIC_INSTALL=HOLD EXISTING_SERVICE"; exit 1; fi
root="$HOME/.local/share/sho-mc-dynamic-v1"
test ! -e "$root"
mkdir -p "$root"; chmod 700 "$root"
for f in index.html i18n.mjs personal-runtime-ui.mjs personal-mission-server.mjs dynamic-missions.mjs dynamic-qa.mjs dynamic-qa-harness.mjs codex-source-adapter.mjs code-qa.mjs code-qa-harness.mjs code-task-catalog.mjs; do install -m 600 "$f" "$root/$f"; done
tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
cat > "$tmp" <<'UNIT'
[Unit]
Description=SHO owner-local dynamic missions and existing Mission Control private UI
After=network-online.target sho-native-gateway-v2.service
Wants=network-online.target
[Service]
Type=simple
User=ubuntu
Group=ubuntu
Environment=HOME=/home/ubuntu
Environment=PATH=/home/ubuntu/.local/node/bin:/usr/bin:/bin
ExecStart=/home/ubuntu/.local/node/bin/node /home/ubuntu/.local/share/sho-mc-dynamic-v1/personal-mission-server.mjs --serve
LoadCredentialEncrypted=sho-siwc-key:/etc/credstore.encrypted/sho-siwc-key
RuntimeDirectory=sho-mc-dynamic-v1
RuntimeDirectoryMode=0700
UMask=0077
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=full
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
Restart=on-failure
RestartSec=5
TimeoutStopSec=15
KillMode=control-group
MemoryMax=512M
TasksMax=128
[Install]
WantedBy=multi-user.target
UNIT
sudo install -m 644 "$tmp" /etc/systemd/system/sho-mc-dynamic-v1.service
sudo systemctl daemon-reload
sudo systemctl enable --now sho-mc-dynamic-v1.service
for i in $(seq 1 30); do
 if page=$(curl --fail --silent http://127.0.0.1:8792/) && grep -q sho-mc-personal <<< "$page"; then
  test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8792/api/missions)" = 401
  systemctl is-active sho-mc-dynamic-v1
  systemctl is-enabled sho-mc-dynamic-v1
  echo "DYNAMIC_WORKER=ACTIVE PRIVATE_MISSION_CONTROL=READY AUTH_GATE=PASS AI_CALLS=NOT_STARTED HOSTED_PWA=NOT_CONNECTED"
  exit 0
 fi
 sleep 1
done
echo "DYNAMIC_INSTALL=HOLD"; exit 1
