#!/bin/bash
set -euo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(dirname "$0")"
test "$(id -un)" = ubuntu
test "$(codex --version)" = "codex-cli 0.179.0"
systemctl is-active --quiet sho-native-gateway-v2
systemctl is-active --quiet sho-mc-worker-v1
sudo test -f /etc/credstore.encrypted/sho-siwc-key
node --test code-task-worker.test.mjs owner-console.test.mjs
if ! test -x /usr/bin/bwrap; then
 echo "CODE_WORKER_INSTALL=HOLD BUBBLEWRAP_MISSING"; exit 2
fi
# Probe real OS isolation BEFORE installing any new worker.
node code-task-worker.mjs --sandbox-check
if sudo test -e /etc/systemd/system/sho-mc-code-v1.service; then echo "CODE_WORKER_INSTALL=HOLD EXISTING_SERVICE"; exit 1; fi
root="$HOME/.local/share/sho-mc-code-v1"
test ! -e "$root"
mkdir -p "$root"; chmod 700 "$root"
for f in codex-source-adapter.mjs code-task-catalog.mjs code-qa-harness.mjs code-qa.mjs code-task-worker.mjs; do install -m 600 "$f" "$root/$f"; done
tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
cat > "$tmp" <<'UNIT'
[Unit]
Description=SHO owner-local bounded source candidate worker
After=network-online.target sho-native-gateway-v2.service
Wants=network-online.target
[Service]
Type=simple
User=ubuntu
Group=ubuntu
Environment=HOME=/home/ubuntu
Environment=PATH=/home/ubuntu/.local/node/bin:/usr/bin:/bin
ExecStart=/home/ubuntu/.local/node/bin/node /home/ubuntu/.local/share/sho-mc-code-v1/code-task-worker.mjs --serve
LoadCredentialEncrypted=sho-siwc-key:/etc/credstore.encrypted/sho-siwc-key
RuntimeDirectory=sho-mc-code-v1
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
sudo install -m 644 "$tmp" /etc/systemd/system/sho-mc-code-v1.service
sudo systemctl daemon-reload
sudo systemctl enable --now sho-mc-code-v1.service
for i in $(seq 1 30); do if node "$root/code-task-worker.mjs" --status; then
 systemctl is-active sho-mc-code-v1; systemctl is-enabled sho-mc-code-v1
 echo "CODE_WORKER=ACTIVE PRIVATE_CONTROL=READY AI_CALLS=NOT_STARTED HOSTED_PWA=NOT_CONNECTED"; exit 0
 fi; sleep 1; done
echo "CODE_WORKER_INSTALL=HOLD"; exit 1
