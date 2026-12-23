#!/usr/bin/env bash
# Upgrade only the authenticated read-only project progress endpoint to the existing owner VM.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
export GIT_TERMINAL_PROMPT=0
fail(){ printf 'PROJECT_STATUS_DEPLOY=HOLD %s\n' "$1" >&2; exit 1; }
readonly commit='053fbc111f074e1105bb3edc5cb49a14d443cc1b'
readonly server_blob='ad39332e12115b7e62bccdd7221280a0128fe93e'
readonly status_blob='eadc1c82e83265028e374af83ae31868d4f8349a'
readonly prior_status_blob='65793a87ae484aaecf5a79dce3599c1adfee344d'
readonly old_blob='3d448b2fbf3a79c2cdd05b4222f1ee4bcf343fe0'
readonly old_test_commit='efeebd83e69fe35819517ecb88bd69e004a11d29'
readonly old_test_blob='484f27f7adc3359497466a89571ff9fcb331d02b'
readonly rel='sh9/ask-lena/mission-control'
readonly root="$HOME/.local/share/sho-mc-dynamic-v1"
readonly state="$HOME/.local/state/sho-mc-dynamic-v1/missions.json"
readonly execution="$HOME/.local/state/sho-mc-project-execution"
readonly service='sho-mc-dynamic-v1'
readonly socket='/run/sho-mc-dynamic-v1/mobile.sock'
test "$(id -un)" = ubuntu && test "$(id -u)" -ne 0 || fail 'RUN_AS_UBUNTU'
repo="$(git rev-parse --show-toplevel)" || fail 'REPOSITORY_REQUIRED'
test -f "$root/personal-mission-server.mjs" && test ! -L "$root/personal-mission-server.mjs" || fail 'SERVER_FILE_UNSAFE'
sudo systemctl is-active --quiet "$service" || fail 'SERVICE_NOT_ACTIVE'
sudo systemctl show "$service" --property=ExecStart --value | grep -Fq "$root/personal-mission-server.mjs" || fail 'EXECSTART_MISMATCH'
check_private(){
 test -S "$socket" && test "$(stat -c %a "$socket")" = 600 && test "$(stat -c %a "$(dirname "$socket")")" = 700 || return 1
 sudo tailscale serve status --json | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{try{const v=JSON.parse(s);const h=Object.values(v.Web??{}).flatMap(w=>Object.values(w.Handlers??{}));if(Object.values(v.AllowFunnel??{}).some(Boolean)||h.length!==1||h[0].Proxy!=="unix:/run/sho-mc-dynamic-v1/mobile.sock")process.exit(1)}catch{process.exit(1)}})'
}
check_private || fail 'PRIVATE_TAILNET_GATE_FAILED'
idle(){
 test ! -e "$execution/MC-002.lock" && test ! -e "$execution/MC-003.lock" || return 1
 if test -f "$state"; then
  node - "$state" <<'NODE'
const s=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
if(s.version!==1||!Array.isArray(s.missions)||s.missions.some(m=>['running','paused'].includes(m.status)))process.exit(1);
NODE
 fi
}
idle || fail 'ACTIVE_OR_UNVERIFIED_MISSION'
current="$(git hash-object "$root/personal-mission-server.mjs")"
test "$current" = "$old_blob" || test "$current" = "$server_blob" || fail 'SERVER_BASELINE_DRIFT'
test "$current" = "$server_blob" || fail 'SERVER_BASELINE_DRIFT'
test -f "$root/project-control-status.mjs" && test ! -L "$root/project-control-status.mjs" || fail 'STATUS_FILE_UNSAFE'
current_status="$(git hash-object "$root/project-control-status.mjs")"
test "$current_status" = "$prior_status_blob" || test "$current_status" = "$status_blob" || fail 'STATUS_MODULE_BASELINE_DRIFT'
tmp="$(mktemp -d)"
backup=''
status_backup=''
changed=0
status_existed=0
if test -f "$root/project-control-status.mjs"; then status_existed=1; fi
cleanup(){
 rc=$?
 set +e
 if test "$changed" = 1; then
  sudo systemctl stop "$service" >/dev/null 2>&1
  if test -n "$backup" && test -f "$backup"; then
   install -m 600 "$backup" "$root/personal-mission-server.mjs" || rc=1
   if test -n "$status_backup" && test -f "$status_backup"; then install -m 600 "$status_backup" "$root/project-control-status.mjs" || rc=1; else rc=1; fi
   sudo systemctl start "$service"
   if sudo systemctl is-active --quiet "$service"; then echo 'PROJECT_STATUS_DEPLOY=ROLLED_BACK'; else echo 'PROJECT_STATUS_DEPLOY=ROLLBACK_FAILED'; rc=1; fi
  fi
 fi
 rm -rf "$tmp"
 exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
git -C "$repo" fetch --no-tags origin feat/sho-mc-project-dispatcher-v1 || fail 'FETCH_FAILED'
git -C "$repo" show "$commit:$rel/personal-mission-server.mjs" > "$tmp/personal-mission-server.mjs"
git -C "$repo" show "$commit:$rel/project-control-status.mjs" > "$tmp/project-control-status.mjs"
test "$(git hash-object "$tmp/personal-mission-server.mjs")" = "$server_blob" || fail 'SERVER_HASH_MISMATCH'
test "$(git hash-object "$tmp/project-control-status.mjs")" = "$status_blob" || fail 'STATUS_HASH_MISMATCH'
git -C "$repo" show "$old_test_commit:$rel/personal-mission-server.test.mjs" > "$tmp/personal-mission-server.test.mjs"
test "$(git hash-object "$tmp/personal-mission-server.test.mjs")" = "$old_test_blob" || fail 'TEST_HASH_MISMATCH'
for f in index.html dynamic-missions.mjs codex-source-adapter.mjs code-qa.mjs code-qa-harness.mjs dynamic-qa.mjs dynamic-qa-harness.mjs code-task-catalog.mjs; do
 test -f "$root/$f" || fail 'RUNTIME_DEPENDENCY_MISSING'
 cp -p "$root/$f" "$tmp/$f"
done
(cd "$tmp" && node --test personal-mission-server.test.mjs) || fail 'EXISTING_SERVER_REGRESSION_FAILED'
(cd "$tmp" && node --input-type=module <<'NODE'
import {createProjectControlStatus} from './project-control-status.mjs';
const d=createProjectControlStatus().list(),wallet=d.projects.find(p=>p.requestId==='MC-003');
if(d.productionWrites!==false||d.releaseAuthorized!==false||wallet?.pilot?.offlineQa!=='PASS'||wallet?.progress?.m2OfflineQa!=='PASS'||wallet?.progress?.m3OfflineQa!=='PASS'||wallet.progress.generatedBatches!==5||wallet.progress.phase!=='M4')throw Error('M2_M3_EVIDENCE_NOT_VERIFIED');
console.log('PRIVATE_PROJECT_EVIDENCE=PASS M2_OFFLINE_QA=PASS M3_HERO_QA=PASS RELEASE=BLOCKED');
NODE
) || fail 'LOCAL_PROJECT_EVIDENCE_FAILED'
if test "$current_status" != "$status_blob"; then
 idle || fail 'ACTIVE_MISSION_BEFORE_RESTART'
 backup_dir="$HOME/.local/state/sho-mc-backups"
 install -d -m 700 "$backup_dir"
 backup="$(mktemp "$backup_dir/personal-mission-server.pre-project-status.XXXXXX.mjs")"
 cp -p "$root/personal-mission-server.mjs" "$backup"
 chmod 600 "$backup"
 status_backup="$(mktemp "$backup_dir/project-control-status.pre-progress.XXXXXX.mjs")"
 cp -p "$root/project-control-status.mjs" "$status_backup"
 chmod 600 "$status_backup"
 changed=1
 sudo systemctl stop "$service" || fail 'SERVICE_STOP_FAILED'
 idle || fail 'MISSION_STATE_CHANGED'
 install -m 600 "$tmp/project-control-status.mjs" "$root/project-control-status.mjs"
 install -m 600 "$tmp/personal-mission-server.mjs" "$root/personal-mission-server.mjs"
 sudo systemctl start "$service" || fail 'SERVICE_START_FAILED'
fi
ready=0
for _ in $(seq 1 30); do
 if sudo systemctl is-active --quiet "$service" && test -S "$socket"; then
  code="$(curl --max-time 4 --silent --output /dev/null --write-out '%{http_code}' http://127.0.0.1:8792/api/projects || true)"
  if test "$code" = 401; then ready=1; break; fi
 fi
 sleep 1
done
test "$ready" = 1 || fail 'UNAUTHENTICATED_PROJECT_GATE_FAILED'
check_private || fail 'TAILNET_POSTCHECK_FAILED'
node - "$root/personal-mission-server.mjs" <<'NODE' || fail 'AUTHENTICATED_PROJECT_STATUS_FAILED'
const {execFileSync}=require('node:child_process');
(async()=>{
 const origin='http://127.0.0.1:8792';
 const ticket=execFileSync(process.execPath,[process.argv[2],'--issue-ticket'],{encoding:'utf8'}).trim();
 const auth=await fetch(origin+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({ticket}),signal:AbortSignal.timeout(5000)});
 if(!auth.ok)throw Error('login failed');
 const cookie=auth.headers.get('set-cookie')?.split(';')[0];if(!cookie)throw Error('session missing');
 try{
  const r=await fetch(origin+'/api/projects',{headers:{cookie},signal:AbortSignal.timeout(5000)});
  if(!r.ok)throw Error('status denied');
  const d=await r.json(),w=d.projects.find(p=>p.requestId==='MC-003');
  if(w?.pilot?.offlineQa!=='PASS'||w?.progress?.m2OfflineQa!=='PASS'||w?.progress?.m3OfflineQa!=='PASS'||w.progress.generatedBatches!==5||w.progress.phase!=='M4'||d.releaseAuthorized!==false||d.productionWrites!==false)throw Error('status mismatch');
  const forbidden=await fetch(origin+'/api/projects',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000)});
  if(forbidden.status!==405)throw Error('write route enabled');
  console.log('AUTHENTICATED_PROJECT_STATUS=PASS M2_OFFLINE_QA=PASS M3_HERO_QA=PASS GET_ONLY=PASS');
 }finally{await fetch(origin+'/api/logout',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000)})}
})().catch(()=>{console.error('PROJECT_STATUS_SMOKE_FAILED');process.exitCode=1});
NODE
test "$(git hash-object "$root/personal-mission-server.mjs")" = "$server_blob" || fail 'SERVER_READBACK_FAILED'
test "$(git hash-object "$root/project-control-status.mjs")" = "$status_blob" || fail 'STATUS_READBACK_FAILED'
changed=0
echo 'PROJECT_PROGRESS_DEPLOY=PASS DYNAMIC_SERVICE=ACTIVE FUNNEL=OFF'
echo 'PWA_OWNER_BROWSER_UAT=NOT_RUN PRODUCTION_APP_WRITES=NO AI_CALLS=NOT_STARTED RELEASE=BLOCKED'
