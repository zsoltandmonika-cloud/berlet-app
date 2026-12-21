#!/bin/bash
# Test under the service hardening before touching the installed code.
set -euo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(dirname "$0")"
test "$(id -un)" = ubuntu
root="$HOME/.local/share/sho-mc-code-v1"
test -f "$root/code-task-worker.mjs"
systemctl is-active --quiet sho-mc-code-v1
node --test code-task-worker.test.mjs owner-console.test.mjs
# No credentials passed to this preflight; only known-good and known-bad source.
sudo systemd-run --wait --pipe --collect -p User=ubuntu -p Group=ubuntu -p NoNewPrivileges=yes -p PrivateTmp=yes -p ProtectSystem=full -p ProtectKernelTunables=yes -p ProtectKernelModules=yes -p ProtectControlGroups=yes -p RestrictSUIDSGID=yes -p MemoryMax=512M -p TasksMax=128 -p UMask=0077 --setenv=HOME=/home/ubuntu "$HOME/.local/node/bin/node" "$PWD/code-task-worker.mjs" --sandbox-check
echo HARDENED_SANDBOX=PASS
node "$root/code-task-worker.mjs" --status | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{const v=JSON.parse(s);if(v.status!=="blocked"||v.phase!=="preflight"||v.completed!==0||v.operation!==null||v.receipts.length!==0||v.reason!=="SANDBOX_OR_CANDIDATE_FAILED")process.exit(1)})'
backup=$(mktemp -d "$HOME/sho-code-worker-backup.XXXXXX")
for f in code-qa.mjs code-task-worker.mjs; do cp -p "$root/$f" "$backup/$f"; done
sudo systemctl stop sho-mc-code-v1
rollback(){ for f in code-qa.mjs code-task-worker.mjs; do install -m 600 "$backup/$f" "$root/$f"; done; sudo systemctl start sho-mc-code-v1; }
for f in code-qa.mjs code-task-worker.mjs; do if ! install -m 600 "$f" "$root/$f"; then rollback; exit 1; fi; done
if ! sudo systemctl start sho-mc-code-v1; then rollback; exit 1; fi
for i in $(seq 1 30); do
 if node "$root/code-task-worker.mjs" --status; then
  node "$root/code-task-worker.mjs" --reset-preflight
  echo "CODE_WORKER_REPAIR=PASS PREVIOUS_FAILURE_ARCHIVED=YES AI_CALLS=NOT_STARTED"
  exit 0
 fi
 sleep 1
done
sudo systemctl stop sho-mc-code-v1
rollback
echo CODE_WORKER_REPAIR=HOLD
exit 1
