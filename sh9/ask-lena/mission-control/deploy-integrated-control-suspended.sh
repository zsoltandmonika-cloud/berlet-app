#!/usr/bin/env bash
# Install owner-only mobile control status, with pilot activation explicitly disabled.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH" GIT_TERMINAL_PROMPT=0
fail(){ echo "INTEGRATED_CONTROL_DEPLOY=HOLD $1" >&2; exit 1; }
readonly commit='dab655f0c102bfa372526cea91874906bb03605f'
readonly rel='sh9/ask-lena/mission-control'
readonly root="$HOME/.local/share/sho-mc-dynamic-v1"
readonly state="$HOME/.local/state"
readonly service='sho-mc-dynamic-v1'
readonly timer='sho-mc-autonomous-observer-v1.timer'
readonly qa_timer='sho-mc-candidate-observation-v1.timer'
readonly socket='/run/sho-mc-dynamic-v1/mobile.sock'
readonly old_server='ad39332e12115b7e62bccdd7221280a0128fe93e'
readonly new_server='1582fcf879a25d0385abbafeaac91b3f9e65a15c'
readonly old_status='eadc1c82e83265028e374af83ae31868d4f8349a'
readonly new_status='2de07bddad5c41d4a33e68caaca5c8431aceeb05'
test "$(id -un)" = ubuntu && test "$HOME" = /home/ubuntu || fail OWNER_REQUIRED
repo="$(git rev-parse --show-toplevel)" || fail REPOSITORY_REQUIRED
sudo systemctl is-active --quiet "$service" && sudo systemctl is-active --quiet "$timer" && sudo systemctl is-active --quiet "$qa_timer" || fail EXISTING_SERVICES_NOT_ACTIVE
sudo systemctl show "$service" --property=ExecStart --value | grep -Fq "$root/personal-mission-server.mjs" || fail EXECSTART_MISMATCH
test -d "$root" && test ! -L "$root" && test "$(stat -c %u "$root")" = "$(id -u)" || fail RUNTIME_DIRECTORY_UNSAFE
test -f "$root/personal-mission-server.mjs" && test ! -L "$root/personal-mission-server.mjs" && test "$(git hash-object "$root/personal-mission-server.mjs")" = "$old_server" || fail SERVER_BASELINE_DRIFT
check_private(){
 test -S "$socket" && test "$(stat -c %a "$socket")" = 600 && test "$(stat -c %a "$(dirname "$socket")")" = 700 || return 1
 sudo tailscale serve status --json | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{try{const v=JSON.parse(s);const h=Object.values(v.Web??{}).flatMap(w=>Object.values(w.Handlers??{}));if(Object.values(v.AllowFunnel??{}).some(Boolean)||h.length!==1||h[0].Proxy!=="unix:/run/sho-mc-dynamic-v1/mobile.sock")process.exit(1)}catch{process.exit(1)}})'
}
idle(){
 for p in "$state/sho-mc-project-execution/MC-002.lock" "$state/sho-mc-project-execution/MC-003.lock" "$state/sho-mc-autonomous-controller/MC-002.json.lock" "$state/sho-mc-autonomous-controller/MC-003.json.lock"; do test ! -e "$p" && test ! -L "$p" || return 1; done
 for p in "$state/sho-mc-autonomous-controller/MC-002.json" "$state/sho-mc-autonomous-controller/MC-003.json"; do test ! -e "$p" && test ! -L "$p" || return 1; done
 if test -f "$state/sho-mc-dynamic-v1/missions.json"; then
  node - "$state/sho-mc-dynamic-v1/missions.json" <<'NODE'
const s=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
if(s.version!==1||!Array.isArray(s.missions)||s.missions.some(m=>['running','paused'].includes(m.status)))process.exit(1);
NODE
 fi
}
check_private || fail PRIVATE_TAILNET_GATE_FAILED
idle || fail ACTIVE_OR_UNCERTAIN_MISSION
tmp="$(mktemp -d)"
backup=''
status_backup=''
changed=0
added=()
cleanup(){
 rc=$?
 set +e
 if test "$changed" = 1; then
  sudo systemctl stop "$service" >/dev/null 2>&1 || rc=1
  if test -n "$backup" && test -f "$backup"; then
   install -m 600 "$backup" "$root/personal-mission-server.mjs" || rc=1
   if test -n "$status_backup" && test -f "$status_backup"; then install -m 600 "$status_backup" "$root/project-control-status.mjs" || rc=1; fi
   for f in "${added[@]}"; do rm -f -- "$root/$f" || rc=1; done
   sudo systemctl start "$service"
   if sudo systemctl is-active --quiet "$service"; then echo 'INTEGRATED_CONTROL_DEPLOY=ROLLED_BACK'; else echo 'INTEGRATED_CONTROL_DEPLOY=ROLLBACK_FAILED'; rc=1; fi
  else rc=1
  fi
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
(cd "$src" && node --test project-dispatcher.test.mjs project-transaction.test.mjs) || fail REGRESSION_QA_FAILED
# Include the exact transitive runtime modules (no tests, CLI entrypoints, or deploy scripts).
mapfile -t files < <(node --input-type=module - "$src" <<'NODE'
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const root=process.argv[2],seen=new Set();
function walk(name){
 if(!/^project-[a-z0-9-]+\.(?:mjs|cjs)$/.test(name))throw Error('UNEXPECTED_RUNTIME_DEPENDENCY');
 if(seen.has(name))return;
 seen.add(name);
 const text=readFileSync(join(root,name),'utf8');
 for(const m of text.matchAll(/['"]\.\/(project-[a-z0-9-]+\.(?:mjs|cjs))['"]/g))walk(m[1]);
}
walk('project-live-control.mjs');
for(const f of [...seen].sort())console.log(f);
NODE
)
test "${#files[@]}" -ge 20 || fail INCOMPLETE_RUNTIME_DEPENDENCIES
test "$(git hash-object "$src/personal-mission-server.mjs")" = "$new_server" || fail SOURCE_SERVER_HASH_MISMATCH
test "$(git hash-object "$src/project-control-status.mjs")" = "$new_status" || fail SOURCE_STATUS_HASH_MISMATCH
test -f "$root/project-control-status.mjs" && test ! -L "$root/project-control-status.mjs" && test "$(git hash-object "$root/project-control-status.mjs")" = "$old_status" || fail STATUS_MODULE_DRIFT
for f in "${files[@]}"; do
 test -f "$src/$f" && test ! -L "$src/$f" || fail SOURCE_MISSING
 if test -e "$root/$f" || test -L "$root/$f"; then
  test -f "$root/$f" && test ! -L "$root/$f" || fail DEPENDENCY_FILE_UNSAFE
  if test "$f" = project-control-status.mjs; then
   test "$(git hash-object "$root/$f")" = "$old_status" || fail STATUS_MODULE_DRIFT
  else
   test "$(git hash-object "$root/$f")" = "$(git hash-object "$src/$f")" || fail "DEPENDENCY_BASELINE_DRIFT:$f:$(git hash-object "$root/$f")"
  fi
 fi
done
(cd "$src" && node --input-type=module <<'NODE'
import {createProductionProjectControl} from './project-live-control.mjs';
const c=await createProductionProjectControl();
const i=c.integration();
if(i.activationEnabled!==false||i.productionWrites!==false||i.producerOperationVerified!==false||i.enrolledTrustRoles!==0)throw Error('UNEXPECTED_TRUST_OR_ACTIVATION');
if((await c.cycle()).status!=='HOLD')throw Error('SUSPENDED_STACK_NOT_HELD');
if(c.observer().status!=='IDLE'||c.list().some(p=>p.state!=='not-armed'||p.adaptersReady!==false||p.commands.length))throw Error('LIVE_OBSERVER_NOT_READY');
console.log('LIVE_OBSERVER_PREFLIGHT=PASS ACTIVATION=DISABLED');
NODE
) || fail LIVE_OBSERVER_PREFLIGHT_FAILED
idle || fail ACTIVE_MISSION_BEFORE_RESTART
install -d -m 700 "$state/sho-mc-backups"
backup="$(mktemp "$state/sho-mc-backups/personal-mission-server.pre-live-control.XXXXXX.mjs")"
cp -p "$root/personal-mission-server.mjs" "$backup"
chmod 600 "$backup"
status_backup="$(mktemp "$state/sho-mc-backups/project-control-status.pre-integrated.XXXXXX.mjs")"
cp -p "$root/project-control-status.mjs" "$status_backup"
chmod 600 "$status_backup"
test "$(git hash-object "$status_backup")" = "$old_status" || fail STATUS_BACKUP_MISMATCH
changed=1
sudo systemctl stop "$service" || fail SERVICE_STOP_FAILED
idle || fail MISSION_STATE_CHANGED
for f in "${files[@]}"; do
 if test "$f" = project-control-status.mjs; then
  test "$(git hash-object "$root/$f")" = "$old_status" || fail STATUS_CHANGED_BEFORE_INSTALL
  install -m 600 "$src/$f" "$root/$f"
 elif test ! -e "$root/$f"; then added+=("$f"); install -m 600 "$src/$f" "$root/$f"; fi
 test "$(git hash-object "$root/$f")" = "$(git -C "$repo" rev-parse "$commit:$rel/$f")" || fail INSTALLED_DEPENDENCY_MISMATCH
done
install -m 600 "$src/personal-mission-server.mjs" "$root/personal-mission-server.mjs"
sudo systemctl start "$service" || fail SERVICE_START_FAILED
ready=0
for _ in $(seq 1 30); do
 if sudo systemctl is-active --quiet "$service" && test -S "$socket"; then
  code="$(curl --max-time 4 --silent --output /dev/null --write-out '%{http_code}' http://127.0.0.1:8792/api/projects || true)"
  if test "$code" = 401; then ready=1; break; fi
 fi
 sleep 1
done
test "$ready" = 1 || fail UNAUTHENTICATED_GATE_FAILED
check_private || fail PRIVATE_TAILNET_POSTCHECK_FAILED
node - "$root/personal-mission-server.mjs" <<'NODE' || fail AUTHENTICATED_CONTROL_FAILED
const {execFileSync}=require('node:child_process');
(async()=>{
 const origin='http://127.0.0.1:8792',ticket=execFileSync(process.execPath,[process.argv[2],'--issue-ticket'],{encoding:'utf8'}).trim();
 const auth=await fetch(origin+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({ticket}),signal:AbortSignal.timeout(5000)});
 const cookie=auth.headers.get('set-cookie')?.split(';')[0];if(!auth.ok||!cookie)throw Error('LOGIN_FAILED');
 try{
  const r=await fetch(origin+'/api/projects',{headers:{cookie},signal:AbortSignal.timeout(5000)}),d=await r.json(),w=d.projects?.find(p=>p.requestId==='MC-003');
  if(!r.ok||d.observer?.status!=='IDLE'||d.observer.mode!=='observation-only'||d.autonomy?.length!==2||d.autonomy.some(p=>p.state!=='not-armed'||p.adaptersReady!==false||p.commands.length)||w?.progress?.m2OfflineQa!=='PASS'||w?.progress?.m3OfflineQa!=='PASS'||d.releaseAuthorized!==false||d.productionWrites!==false||d.integration?.mode!=='suspended-integration'||d.integration.activationEnabled!==false||d.integration.configured!==false||d.integration.enrolledTrustRoles!==0)throw Error('LIVE_STATUS_MISMATCH');
  for(const id of ['MC-002','MC-003']){
   const denied=await fetch(origin+'/api/projects/'+id+'/command',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({action:'start',revision:null}),signal:AbortSignal.timeout(5000)});
   if(denied.status!==409||(await denied.json()).error!=='LIVE_MILESTONE_ADAPTERS_REQUIRED')throw Error('ACTIVATION_GATE_FAILED');
  }
  console.log('AUTHENTICATED_LIVE_CONTROL=PASS HEARTBEAT=IDLE PILOTS_SUSPENDED=2 START_DENIED=PASS');
 }finally{await fetch(origin+'/api/logout',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
NODE
test "$(git hash-object "$root/personal-mission-server.mjs")" = "$new_server" || fail SERVER_READBACK_FAILED
test "$(git hash-object "$root/project-control-status.mjs")" = "$new_status" || fail STATUS_READBACK_FAILED
sudo systemctl is-active --quiet "$timer" && sudo systemctl is-active --quiet "$qa_timer" || fail OBSERVER_OR_QA_TIMER_NOT_ACTIVE
changed=0
echo 'INTEGRATED_CONTROL_DEPLOY=PASS OBSERVER=ACTIVE QA_WORKER=ACTIVE ACTIVATION=DISABLED'
echo 'PWA_PHYSICAL_UAT=NOT_RUN AI_CALLS=NOT_STARTED PRODUCTION_WRITES=NO RELEASE=BLOCKED'
