#!/bin/bash
# Owner-local service installation. No inference and no public listener at install.
set -euo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(dirname "$0")"
test "$(id -un)" = ubuntu
test "$(codex --version)" = "codex-cli 0.179.0"
node --check persistent-pilot-worker.mjs
node codex-live-fixture.mjs --selftest
node --test persistent-pilot-worker.test.mjs batch-core.test.mjs local-service.test.mjs
systemctl is-active --quiet sho-native-gateway-v2
test -S /run/sho-native-gateway-v2/gateway.sock
sudo test -f /etc/credstore.encrypted/sho-siwc-key
# Do not replace a previously installed service/state without review.
if sudo test -e /etc/systemd/system/sho-mc-worker-v1.service; then
 echo "WORKER_INSTALL=HOLD EXISTING_SERVICE"; exit 1
fi
root="$HOME/.local/share/sho-mc-worker-v1"
test ! -e "$root"
mkdir -p "$root"
chmod 700 "$root"
# Pinned release directory contains only code, not user state.
for f in persistent-pilot-worker.mjs codex-live-fixture.mjs workflow-state.mjs mission-monitor.mjs; do install -m 600 "$f" "$root/$f"; done
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
cat > "$tmp" <<'UNIT'
[Unit]
Description=SHO Mission Control personal bounded Codex worker
After=network-online.target sho-native-gateway-v2.service
Wants=network-online.target

[Service]
Type=simple
User=ubuntu
Group=ubuntu
Environment=HOME=/home/ubuntu
Environment=PATH=/home/ubuntu/.local/node/bin:/usr/bin:/bin
ExecStart=/home/ubuntu/.local/node/bin/node /home/ubuntu/.local/share/sho-mc-worker-v1/persistent-pilot-worker.mjs --serve
LoadCredentialEncrypted=sho-siwc-key:/etc/credstore.encrypted/sho-siwc-key
RuntimeDirectory=sho-mc-worker-v1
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

[Install]
WantedBy=multi-user.target
UNIT
sudo install -m 644 "$tmp" /etc/systemd/system/sho-mc-worker-v1.service
sudo systemctl daemon-reload
sudo systemctl enable --now sho-mc-worker-v1.service
for i in $(seq 1 30); do
 if node "$root/persistent-pilot-worker.mjs" --status; then
  systemctl is-active sho-mc-worker-v1
  systemctl is-enabled sho-mc-worker-v1
  echo "PERSISTENT_WORKER=ACTIVE PRIVATE_CONTROL=READY AI_CALLS=NOT_STARTED HOSTED_PWA=NOT_CONNECTED"
  exit 0
 fi
 sleep 1
done
echo "WORKER_INSTALL=HOLD"; exit 1
