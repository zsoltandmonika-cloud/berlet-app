#!/usr/bin/env bash
# Install only the network-denied offline candidate observation service.
# No AI, release, trust-key creation, pilot activation or PWA writes.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH" GIT_TERMINAL_PROMPT=0
fail(){ echo "CANDIDATE_QA_DEPLOY=HOLD $1" >&2; exit 1; }
readonly commit='47f44115d59969b191e8a576101fbc0dad50b8e0'
readonly rel='sh9/ask-lena/mission-control'
readonly root='/opt/sho-mc-candidate-observation-v1'
readonly unit='sho-mc-candidate-observation-v1'
readonly units='/etc/systemd/system'
readonly state="$HOME/.local/state"
readonly queue="$state/sho-mc-candidate-observations"
test "$(id -un)" = ubuntu && test "$HOME" = /home/ubuntu || fail OWNER_REQUIRED
repo="$(git rev-parse --show-toplevel)" || fail REPOSITORY_REQUIRED
test "$repo" = "$HOME/sho-mc-dynamic.jtRHhd" && test -d "$repo/.git" && test ! -L "$repo/.git" || fail REPOSITORY_MISMATCH
nodebin="$(command -v node)"
export NODE_PATH="$(npm root -g)"
browserdir="${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"
# Fixed safe paths, no shell expansion in generated unit values.
test "$nodebin" = "$HOME/.local/node/bin/node" || fail NODE_PATH_UNVERIFIED
test "$NODE_PATH" = "$HOME/.local/node/lib/node_modules" || fail GLOBAL_MODULE_PATH_UNVERIFIED
test "$browserdir" = "$HOME/.cache/ms-playwright" && test -d "$browserdir" && test ! -L "$browserdir" || fail CHROMIUM_CACHE_UNVERIFIED
for f in "$root" "$units/$unit.service" "$units/$unit.timer"; do
 test ! -e "$f" && test ! -L "$f" || fail EXISTING_INSTALL_REVIEW_REQUIRED
done
sudo systemctl is-active --quiet sho-mc-dynamic-v1 && sudo systemctl is-active --quiet sho-mc-autonomous-observer-v1.timer || fail EXISTING_SERVICES_NOT_ACTIVE
for d in "$queue" "$state/sho-mc-independent-sources" "$state/sho-mc-independent-acceptance" "$HOME/.config/sho-mc-independent-sources"; do
 if test -e "$d" || test -L "$d"; then
  test -d "$d" && test ! -L "$d" && test "$(stat -c %u "$d")" = "$(id -u)" && test "$(stat -c %a "$d")" = 700 || fail PRIVATE_DIRECTORY_UNSAFE
 else install -d -m 700 "$d"; fi
done
test -z "$(find "$queue" -mindepth 1 -maxdepth 1 -print -quit)" || fail EXISTING_QA_JOBS_REVIEW_REQUIRED
for p in "$state/sho-mc-autonomous-controller/MC-002.json" "$state/sho-mc-autonomous-controller/MC-003.json" "$state/sho-mc-project-execution/MC-002.lock" "$state/sho-mc-project-execution/MC-003.lock"; do
 test ! -e "$p" && test ! -L "$p" || fail ACTIVE_OR_UNCERTAIN_PROJECT
done
tmp="$(mktemp -d)"
changed=0
cleanup(){
 rc=$?
 set +e
 if test "$changed" = 1; then
  sudo systemctl disable --now "$unit.timer" >/dev/null 2>&1
  sudo systemctl stop "$unit.service" >/dev/null 2>&1
  sudo rm -f "$units/$unit.service" "$units/$unit.timer"
  sudo rm -rf -- "$root"
  sudo systemctl daemon-reload
  echo 'CANDIDATE_QA_DEPLOY=ROLLED_BACK'
 fi
 rm -rf "$tmp"
 exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
git -C "$repo" fetch --no-tags origin feat/sho-mc-project-dispatcher-v1
git -C "$repo" archive "$commit" "$rel" | tar -x -C "$tmp"
src="$tmp/$rel"
(cd "$src" && "$nodebin" --test project-dispatcher.test.mjs project-transaction.test.mjs) || fail REGRESSION_QA_FAILED
files=(project-candidate-observation-worker.mjs project-candidate-observation-queue.mjs project-independent-candidate-observation.mjs project-m1-browser-baseline.mjs project-cumulative-candidate.mjs project-dispatcher.mjs project-workspace.mjs)
for f in "${files[@]}"; do test -f "$src/$f" && test ! -L "$src/$f" || fail SOURCE_MISSING; done
cat > "$tmp/$unit.service" <<UNIT
[Unit]
Description=SHO offline candidate browser observation (not acceptance)
After=local-fs.target
[Service]
Type=oneshot
User=ubuntu
Group=ubuntu
WorkingDirectory=$root
RuntimeDirectory=$unit
RuntimeDirectoryMode=0700
Environment=HOME=/run/$unit
Environment=NODE_PATH=$NODE_PATH
Environment=PLAYWRIGHT_BROWSERS_PATH=$browserdir
Environment=SHO_QA_STATE_ROOT=$queue
Environment=SHO_QA_GIT_REPO=$repo
Environment=GIT_CONFIG_NOSYSTEM=1
Environment=GIT_CONFIG_GLOBAL=/dev/null
Environment=GIT_NO_REPLACE_OBJECTS=1
Environment=GIT_TERMINAL_PROMPT=0
ExecStartPre=$nodebin $root/project-candidate-observation-worker.mjs --smoke
ExecStart=$nodebin $root/project-candidate-observation-worker.mjs
SuccessExitStatus=2
TimeoutStartSec=3h
UMask=0077
NoNewPrivileges=yes
PrivateTmp=yes
PrivateNetwork=yes
IPAddressDeny=any
ProtectSystem=strict
ProtectHome=tmpfs
BindReadOnlyPaths=$repo/.git $HOME/.local/node $browserdir
BindPaths=$queue
ReadWritePaths=$queue
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
MemoryMax=1G
TasksMax=256
UNIT
cat > "$tmp/$unit.timer" <<UNIT
[Unit]
Description=SHO offline candidate observation cadence
[Timer]
OnBootSec=2min
OnUnitInactiveSec=5min
AccuracySec=15s
Unit=$unit.service
[Install]
WantedBy=timers.target
UNIT
changed=1
sudo install -d -o root -g root -m 755 "$root"
for f in "${files[@]}"; do
 sudo install -o root -g root -m 644 "$src/$f" "$root/$f"
 test "$(git hash-object "$root/$f")" = "$(git -C "$repo" rev-parse "$commit:$rel/$f")" || fail INSTALL_HASH_MISMATCH
done
sudo install -o root -g root -m 644 "$tmp/$unit.service" "$units/$unit.service"
sudo install -o root -g root -m 644 "$tmp/$unit.timer" "$units/$unit.timer"
sudo systemd-analyze verify "$units/$unit.service" "$units/$unit.timer" || fail UNIT_VERIFY_FAILED
sudo systemctl daemon-reload
started="$(date --iso-8601=seconds)"
sudo systemctl start "$unit.service" || { sudo journalctl -u "$unit.service" --since "$started" --no-pager -o cat | tail -n 25; fail RESTRICTED_BROWSER_SMOKE_FAILED; }
test "$(sudo systemctl show "$unit.service" --property=Result --value)" = success || fail SERVICE_FAILED
# The queue must remain empty while the projects are suspended.
test -z "$(find "$queue" -mindepth 1 -maxdepth 1 -print -quit)" || fail QA_QUEUE_CHANGED
sudo journalctl -u "$unit.service" --since "$started" --no-pager -o cat > "$tmp/smoke.log"
grep -Fxq 'CANDIDATE_OBSERVATION_SMOKE=PASS CHROMIUM=REAL ROUTE_ISOLATION=PASS' "$tmp/smoke.log" || fail SMOKE_LOG_MISSING
grep -Fxq 'CANDIDATE_OBSERVATION=IDLE' "$tmp/smoke.log" || fail WORKER_NOT_IDLE
sudo systemctl enable --now "$unit.timer" || fail TIMER_ENABLE_FAILED
sudo systemctl is-active --quiet "$unit.timer" && sudo systemctl is-enabled --quiet "$unit.timer" || fail TIMER_NOT_ACTIVE
sudo systemctl is-active --quiet sho-mc-dynamic-v1 && sudo systemctl is-active --quiet sho-mc-autonomous-observer-v1.timer || fail EXISTING_SERVICES_NOT_ACTIVE
changed=0
echo 'CANDIDATE_QA_DEPLOY=PASS REAL_CHROMIUM=PASS TIMER=ACTIVE MODE=OFFLINE_OBSERVATION'
echo 'PILOTS_SUSPENDED=YES TRUST_KEYS=NOT_CREATED FULL_ACCEPTANCE=NOT_VERIFIED AI_CALLS=NOT_STARTED PRODUCTION_WRITES=NO'
