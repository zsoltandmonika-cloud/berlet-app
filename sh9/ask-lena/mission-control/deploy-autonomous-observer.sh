#!/usr/bin/env bash
# Install only the scheduler observer; never enable project execution or modify the PWA runtime.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
export GIT_TERMINAL_PROMPT=0
fail(){ echo "AUTONOMOUS_OBSERVER_DEPLOY=HOLD $1" >&2; exit 1; }
readonly commit='99b870fd032501fc199e261e83aa2a0ce6b65ecd'
readonly rel='sh9/ask-lena/mission-control'
readonly root='/opt/sho-mc-autonomous-observer-v1'
readonly unit='sho-mc-autonomous-observer-v1'
readonly units='/etc/systemd/system'
readonly state="$HOME/.local/state"
test "$(id -un)" = ubuntu && test "$HOME" = /home/ubuntu && test "$(id -u)" -ne 0 || fail OWNER_LOCAL_LINUX_REQUIRED
repo="$(git rev-parse --show-toplevel)" || fail REPOSITORY_REQUIRED
nodebin="$(command -v node)"
case "$nodebin" in /home/ubuntu/.local/node/bin/node|/usr/bin/node|/usr/local/bin/node) ;; *) fail NODE_PATH_UNVERIFIED;; esac
test ! -e "$root" && test ! -L "$root" && test ! -e "$units/$unit.service" && test ! -L "$units/$unit.service" && test ! -e "$units/$unit.timer" && test ! -L "$units/$unit.timer" || fail EXISTING_INSTALL_REVIEW_REQUIRED
sudo systemctl is-active --quiet sho-mc-dynamic-v1 || fail EXISTING_RUNTIME_NOT_ACTIVE
for d in sho-mc-autonomous-controller sho-mc-autonomous-scheduler sho-mc-project-execution; do
 test -d "$state/$d" && test ! -L "$state/$d" && test "$(stat -c %u "$state/$d")" = "$(id -u)" && test "$(stat -c %a "$state/$d")" = 700 || fail PRIVATE_STATE_UNVERIFIED
done
for p in "$state/sho-mc-project-execution/MC-002.lock" "$state/sho-mc-project-execution/MC-003.lock" "$state/sho-mc-autonomous-scheduler/scheduler.lock" "$state/sho-mc-autonomous-controller/MC-002.json.lock" "$state/sho-mc-autonomous-controller/MC-003.json.lock" "$state/sho-mc-autonomous-observer/observer.lock"; do
 test ! -e "$p" && test ! -L "$p" || fail ACTIVE_OR_UNCERTAIN_PROJECT_LOCK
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
  echo 'AUTONOMOUS_OBSERVER_DEPLOY=ROLLED_BACK'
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
# An initial local run can only observe suspended projects.
"$nodebin" "$src/project-autonomous-observer.mjs" || fail OBSERVER_PREFLIGHT_FAILED
cat > "$tmp/$unit.service" <<UNIT
[Unit]
Description=SHO Mission Control autonomous scheduler observer (no execution)
After=local-fs.target
[Service]
Type=oneshot
User=ubuntu
Group=ubuntu
WorkingDirectory=$root
Environment=HOME=/home/ubuntu
ExecStart=$nodebin $root/project-autonomous-observer.mjs
TimeoutStartSec=45
UMask=0077
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=$state/sho-mc-autonomous-observer $state/sho-mc-autonomous-scheduler
RestrictAddressFamilies=AF_UNIX
IPAddressDeny=any
MemoryMax=256M
TasksMax=64
UNIT
cat > "$tmp/$unit.timer" <<UNIT
[Unit]
Description=SHO Mission Control scheduler observer cadence
[Timer]
OnBootSec=45s
OnUnitInactiveSec=60s
AccuracySec=5s
Unit=$unit.service
[Install]
WantedBy=timers.target
UNIT
# Install an explicit dependency closure only, not tests or unrelated application files.
files=(project-autonomous-observer.mjs project-autonomous-runtime.mjs project-autonomous-controller.mjs project-autonomous-scheduler.mjs project-autonomous-m2-adapter.mjs project-control-status.mjs project-registry-reader.mjs project-dispatcher.mjs project-workspace.mjs project-executor.mjs project-wallet-chunk-plan.mjs)
for f in "${files[@]}"; do test -f "$src/$f" && test ! -L "$src/$f" || fail SOURCE_MISSING; done
changed=1
sudo install -d -m 755 "$root"
for f in "${files[@]}"; do
 sudo install -o root -g root -m 644 "$src/$f" "$root/$f"
 test "$(git hash-object "$root/$f")" = "$(git -C "$repo" rev-parse "$commit:$rel/$f")" || fail INSTALL_HASH_MISMATCH
done
sudo install -o root -g root -m 644 "$tmp/$unit.service" "$units/$unit.service"
sudo install -o root -g root -m 644 "$tmp/$unit.timer" "$units/$unit.timer"
sudo systemd-analyze verify "$units/$unit.service" "$units/$unit.timer" || fail SYSTEMD_UNIT_INVALID
sudo systemctl daemon-reload
sudo systemctl start "$unit.service" || fail OBSERVER_SERVICE_FAILED
test "$(sudo systemctl show "$unit.service" --property=Result --value)" = success || fail OBSERVER_SERVICE_NOT_SUCCESSFUL
"$nodebin" --input-type=module - "$state/sho-mc-autonomous-observer/heartbeat.json" <<'NODE'
import {lstatSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const p=process.argv[2],s=lstatSync(p),x=JSON.parse(readFileSync(p,'utf8')),v=JSON.parse(x.payload);
if(!s.isFile()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0||createHash('sha256').update(x.payload).digest('hex')!==x.sha256||v.mode!=='observation-only'||v.status!=='IDLE'||v.executionAdaptersReady!==false||v.productionWrites!==false||v.releaseAuthorized!==false||v.projects?.length!==2||v.projects.some(p=>!['not-armed','paused'].includes(p.state))||Date.now()-v.observedAt>60000||Date.now()<v.observedAt)throw Error('OBSERVER_HEARTBEAT_INVALID');
console.log('PRIVATE_OBSERVER_HEARTBEAT=PASS PROJECTS_SUSPENDED=2');
NODE
sudo systemctl enable --now "$unit.timer" || fail OBSERVER_TIMER_FAILED
sudo systemctl is-active --quiet "$unit.timer" && sudo systemctl is-enabled --quiet "$unit.timer" || fail OBSERVER_TIMER_NOT_ACTIVE
sudo systemctl is-active --quiet sho-mc-dynamic-v1 || fail EXISTING_RUNTIME_NOT_ACTIVE
changed=0
echo 'AUTONOMOUS_OBSERVER_DEPLOY=PASS TIMER=ACTIVE CADENCE_SECONDS=60 MODE=OBSERVATION_ONLY'
echo 'PILOTS_SUSPENDED=YES EXECUTION_ADAPTERS=NOT_READY AI_CALLS=NOT_STARTED PRODUCTION_WRITES=NO'
