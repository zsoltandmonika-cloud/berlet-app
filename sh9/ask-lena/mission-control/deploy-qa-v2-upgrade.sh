#!/usr/bin/env bash
# Upgrade only known deployed QA/runtime modules; keep all unit hardening unchanged.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH" GIT_TERMINAL_PROMPT=0
fail(){ echo "QA_V2_DEPLOY=HOLD $1" >&2; exit 1; }
readonly old_worker='47f44115d59969b191e8a576101fbc0dad50b8e0'
readonly old_runtime='dab655f0c102bfa372526cea91874906bb03605f'
readonly target='2177350d5fb3ebb3ff192fe70e5dda02a63fd84e'
readonly rel='sh9/ask-lena/mission-control'
readonly repo="$HOME/sho-mc-dynamic.jtRHhd"
readonly worker='/opt/sho-mc-candidate-observation-v1'
readonly runtime="$HOME/.local/share/sho-mc-dynamic-v1"
readonly state="$HOME/.local/state"
readonly queue="$state/sho-mc-candidate-observations"
readonly unit='sho-mc-candidate-observation-v1'
readonly server='sho-mc-dynamic-v1'
readonly observer='sho-mc-autonomous-observer-v1.timer'
readonly socket='/run/sho-mc-dynamic-v1/mobile.sock'
test "$(id -un)" = ubuntu && test "$HOME" = /home/ubuntu || fail OWNER_REQUIRED
test "$(git -C "$repo" rev-parse --show-toplevel)" = "$repo" || fail REPOSITORY_REQUIRED
for d in "$runtime" "$worker" "$queue"; do test -d "$d" && test ! -L "$d" || fail UNSAFE_RUNTIME_DIRECTORY; done
test "$(stat -c %u "$runtime")" = "$(id -u)" && test "$(stat -c %u "$worker")" = 0 && test "$(stat -c %a "$queue")" = 700 && test "$(stat -c %u "$queue")" = "$(id -u)" || fail OWNER_DIRECTORY_MISMATCH
exec 9>"$state/sho-mc-qa-v2-upgrade.lock"
flock -n 9 || fail DEPLOYMENT_BUSY
idle(){
 test -z "$(find "$queue" -mindepth 1 -maxdepth 1 -print -quit)" || return 1
 for id in MC-002 MC-003; do
  for p in "$state/sho-mc-autonomous-controller/$id.json" "$state/sho-mc-autonomous-controller/$id.json.lock" "$state/sho-mc-project-execution/$id.lock"; do test ! -e "$p" && test ! -L "$p" || return 1; done
 done
 if test -f "$state/sho-mc-dynamic-v1/missions.json"; then
  node - "$state/sho-mc-dynamic-v1/missions.json" <<'NODE'
const s=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
if(s.version!==1||!Array.isArray(s.missions)||s.missions.some(m=>['running','paused'].includes(m.status)))process.exit(1);
NODE
 fi
}
private_gate(){
 test -S "$socket" && test "$(stat -c %a "$socket")" = 600 && test "$(stat -c %a "$(dirname "$socket")")" = 700 || return 1
 sudo tailscale serve status --json | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{try{const v=JSON.parse(s);const h=Object.values(v.Web??{}).flatMap(w=>Object.values(w.Handlers??{}));if(Object.values(v.AllowFunnel??{}).some(Boolean)||h.length!==1||h[0].Proxy!=="unix:/run/sho-mc-dynamic-v1/mobile.sock")process.exit(1)}catch{process.exit(1)}})'
}
hardening(){
 for pair in PrivateNetwork=yes ProtectHome=tmpfs ProtectSystem=strict NoNewPrivileges=yes User=ubuntu; do
  test "$(systemctl show "$unit.service" --property="${pair%%=*}" --value)" = "${pair#*=}" || return 1
 done
 systemctl show "$unit.service" --property=IPAddressDeny --value | grep -Eq 'any|0\.0\.0\.0/0|::/0' || return 1
}
idle || fail ACTIVE_OR_UNCERTAIN_PROJECT
private_gate || fail PRIVATE_GATE_FAILED
hardening || fail WORKER_HARDENING_CHANGED
for u in "$server" "$observer" "$unit.timer"; do systemctl is-active --quiet "$u" || fail "SERVICE_NOT_ACTIVE:$u"; done
git -C "$repo" fetch --no-tags origin feat/sho-mc-project-dispatcher-v1
tmp="$(mktemp -d)"
backup=''
changed=0
wf=(project-candidate-observation-queue.mjs project-independent-candidate-observation.mjs project-m1-browser-baseline.mjs project-cumulative-candidate.mjs)
rf=(project-independent-candidate-observation.mjs project-m1-browser-baseline.mjs project-oracle-execution-sources.mjs)
cleanup(){
 rc=$?
 set +e
 if test "$changed" = 1; then
  sudo systemctl stop "$unit.timer" "$unit.service" "$server"
  ok=1
  for f in "${wf[@]}"; do sudo install -o root -g root -m 644 "$backup/worker/$f" "$worker/$f" || ok=0; done
  for f in "${rf[@]}"; do install -m 600 "$backup/runtime/$f" "$runtime/$f" || ok=0; done
  sudo systemctl start "$server" "$unit.timer" || ok=0
  if test "$ok" = 1 && systemctl is-active --quiet "$server" && systemctl is-active --quiet "$unit.timer"; then echo 'QA_V2_DEPLOY=ROLLED_BACK'; else echo 'QA_V2_DEPLOY=ROLLBACK_FAILED'; rc=1; fi
 fi
 rm -rf "$tmp"
 exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
git -C "$repo" archive "$target" "$rel" | tar -x -C "$tmp"
src="$tmp/$rel"
(cd "$src" && node --test project-dispatcher.test.mjs project-transaction.test.mjs) || fail REGRESSION_QA_FAILED
verify_file(){
 local path="$1" ref="$2" name="$3" owner="$4"
 test -f "$path" && test ! -L "$path" && test "$(stat -c %u "$path")" = "$owner" || fail "UNSAFE_MODULE:$name"
 test "$(git hash-object "$path")" = "$(git -C "$repo" rev-parse "$ref:$rel/$name")" || fail "MODULE_DRIFT:$name:$(git hash-object "$path")"
}
for f in "${wf[@]}"; do verify_file "$worker/$f" "$old_worker" "$f" 0; done
for f in "${rf[@]}"; do verify_file "$runtime/$f" "$old_runtime" "$f" "$(id -u)"; done
for f in project-candidate-observation-worker.mjs project-dispatcher.mjs project-workspace.mjs; do verify_file "$worker/$f" "$target" "$f" 0; done
for f in personal-mission-server.mjs project-candidate-observation-queue.mjs project-cumulative-candidate.mjs project-live-control.mjs; do verify_file "$runtime/$f" "$target" "$f" "$(id -u)"; done
idle || fail PROJECT_STATE_CHANGED
install -d -m 700 "$state/sho-mc-backups"
backup="$(mktemp -d "$state/sho-mc-backups/qa-v2.XXXXXX")"
install -d -m 700 "$backup/worker" "$backup/runtime"
for f in "${wf[@]}"; do install -m 600 "$worker/$f" "$backup/worker/$f"; verify_file "$backup/worker/$f" "$old_worker" "$f" "$(id -u)"; done
for f in "${rf[@]}"; do install -m 600 "$runtime/$f" "$backup/runtime/$f"; verify_file "$backup/runtime/$f" "$old_runtime" "$f" "$(id -u)"; done
changed=1
sudo systemctl stop "$unit.timer" "$unit.service" "$server"
idle || fail PROJECT_STATE_CHANGED
for f in "${wf[@]}"; do verify_file "$worker/$f" "$old_worker" "$f" 0; sudo install -o root -g root -m 644 "$src/$f" "$worker/$f"; verify_file "$worker/$f" "$target" "$f" 0; done
for f in "${rf[@]}"; do verify_file "$runtime/$f" "$old_runtime" "$f" "$(id -u)"; install -m 600 "$src/$f" "$runtime/$f"; verify_file "$runtime/$f" "$target" "$f" "$(id -u)"; done
hardening || fail WORKER_HARDENING_CHANGED
started="$(date --iso-8601=seconds)"
sudo systemctl start "$unit.service" || fail RESTRICTED_BROWSER_SMOKE_FAILED
test "$(systemctl show "$unit.service" --property=Result --value)" = success || fail WORKER_SMOKE_FAILED
sudo journalctl -u "$unit.service" --since "$started" --no-pager -o cat > "$tmp/smoke.log"
grep -Fxq 'CANDIDATE_OBSERVATION_SMOKE=PASS CHROMIUM=REAL ROUTE_ISOLATION=PASS' "$tmp/smoke.log" || fail SMOKE_LOG_MISSING
grep -Fxq 'CANDIDATE_OBSERVATION=IDLE' "$tmp/smoke.log" || fail WORKER_NOT_IDLE
sudo systemctl start "$server" "$unit.timer"
ready=0
for _ in $(seq 1 30); do
 if systemctl is-active --quiet "$server" && test -S "$socket" && test "$(curl --max-time 4 --silent --output /dev/null --write-out '%{http_code}' http://127.0.0.1:8792/api/projects || true)" = 401; then ready=1; break; fi
 sleep 1
done
test "$ready" = 1 || fail OWNER_GATE_FAILED
private_gate || fail PRIVATE_GATE_FAILED
node - "$runtime/personal-mission-server.mjs" <<'NODE' || fail AUTHENTICATED_CONTROL_FAILED
const {execFileSync}=require('node:child_process');
(async()=>{
 const origin='http://127.0.0.1:8792',ticket=execFileSync(process.execPath,[process.argv[2],'--issue-ticket'],{encoding:'utf8'}).trim();
 const auth=await fetch(origin+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({ticket}),signal:AbortSignal.timeout(5000)});
 const cookie=auth.headers.get('set-cookie')?.split(';')[0];if(!auth.ok||!cookie)throw Error('LOGIN_FAILED');
 try{
  const r=await fetch(origin+'/api/projects',{headers:{cookie},signal:AbortSignal.timeout(5000)}),d=await r.json();
  if(!r.ok||d.integration?.activationEnabled!==false||d.productionWrites!==false||d.releaseAuthorized!==false||d.observer?.status!=='IDLE'||d.autonomy?.length!==2||d.autonomy.some(p=>p.state!=='not-armed'||p.commands.length))throw Error('SUSPENDED_STATE_REQUIRED');
  console.log('AUTHENTICATED_CONTROL=PASS ACTIVATION=DISABLED');
 }finally{await fetch(origin+'/api/logout',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
NODE
idle || fail QUEUE_OR_PROJECT_CHANGED
for u in "$server" "$observer" "$unit.timer"; do systemctl is-active --quiet "$u" || fail "SERVICE_NOT_ACTIVE:$u"; done
changed=0
echo 'QA_V2_DEPLOY=PASS REAL_CHROMIUM_SMOKE=PASS TIMER=ACTIVE'
echo 'PILOTS_SUSPENDED=YES FULL_ACCEPTANCE=NOT_VERIFIED AI_CALLS=NOT_STARTED PRODUCTION_WRITES=NO'
