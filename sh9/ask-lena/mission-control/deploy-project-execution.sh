#!/usr/bin/env bash
# Explicit owner activation of development execution, not auto-start or release.
# Owner confirms app credit use and automatic credit purchases remain disabled.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH" GIT_TERMINAL_PROMPT=0
fail(){ echo "PROJECT_EXECUTION_DEPLOY=HOLD $1" >&2; exit 1; }
readonly target='4f0130df3847de0c27c3bec88f8d2bd84f384852'
readonly old='dab655f0c102bfa372526cea91874906bb03605f'
readonly v2='2177350d5fb3ebb3ff192fe70e5dda02a63fd84e'
readonly rel='sh9/ask-lena/mission-control'
readonly repo="$HOME/sho-mc-dynamic.jtRHhd"
readonly root="$HOME/.local/share/sho-mc-dynamic-v1"
readonly state="$HOME/.local/state"
readonly worker='/opt/sho-mc-candidate-observation-v1'
readonly unit='sho-mc-candidate-observation-v1'
readonly server='sho-mc-dynamic-v1'
readonly observer='sho-mc-autonomous-observer-v1.timer'
readonly socket='/run/sho-mc-dynamic-v1/mobile.sock'
readonly config="$HOME/.config/sho-mc-independent-sources"
readonly policy="$config/owner-plan-policy.json"
readonly queue="$state/sho-mc-candidate-observations"
test "$(id -un)" = ubuntu && test "$HOME" = /home/ubuntu || fail OWNER_REQUIRED
test "$(git -C "$repo" rev-parse --show-toplevel)" = "$repo" || fail REPOSITORY_REQUIRED
for p in "$root" "$worker" "$config" "$queue"; do test -d "$p" && test ! -L "$p" || fail UNSAFE_DIRECTORY; done
test "$(stat -c %u "$root")" = "$(id -u)" && test "$(stat -c %u "$worker")" = 0 && test "$(stat -c %u:%a "$config")" = "$(id -u):700" && test "$(stat -c %u:%a "$queue")" = "$(id -u):700" || fail DIRECTORY_OWNER_MISMATCH
test ! -e "$policy" && test ! -L "$policy" || fail EXISTING_POLICY_REVIEW_REQUIRED
exec 9>"$state/sho-mc-project-execution-deploy.lock"
flock -n 9 || fail DEPLOYMENT_BUSY
idle(){
 for id in MC-002 MC-003; do
  for p in "$state/sho-mc-autonomous-controller/$id.json" "$state/sho-mc-autonomous-controller/$id.json.lock" "$state/sho-mc-project-execution/$id.lock"; do test ! -e "$p" && test ! -L "$p" || return 1; done
 done
 for p in "$state/sho-mc-provider-circuit/provider-intent.json" "$state/sho-mc-autonomy-stack/stack.lock" "$state/sho-mc-autonomous-scheduler/scheduler.lock"; do test ! -e "$p" && test ! -L "$p" || return 1; done
 test -z "$(find "$queue" -mindepth 1 -maxdepth 1 -print -quit)" || return 1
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
for u in "$server" "$observer" "$unit.timer"; do systemctl is-active --quiet "$u" || fail "SERVICE_NOT_ACTIVE:$u"; done
idle || fail ACTIVE_OR_UNCERTAIN_PROJECT
private_gate || fail PRIVATE_GATE_FAILED
hardening || fail WORKER_HARDENING_CHANGED
git -C "$repo" fetch --no-tags origin feat/sho-mc-project-dispatcher-v1 main
tmp="$(mktemp -d)"
backup=''
changed=0
modified=()
added=()
cleanup(){
 rc=$?
 set +e
 if test "$changed" = 1; then
  sudo systemctl stop "$unit.timer" "$unit.service" "$server" || rc=1
  ok=1
  rm -f -- "$policy" || ok=0
  for f in "${modified[@]}"; do install -m 600 "$backup/runtime/$f" "$root/$f" || ok=0; done
  for f in "${added[@]}"; do rm -f -- "$root/$f" || ok=0; done
  sudo install -o root -g root -m 644 "$backup/worker/project-m1-browser-baseline.mjs" "$worker/project-m1-browser-baseline.mjs" || ok=0
  sudo systemctl start "$server" "$unit.timer" || ok=0
  if test "$ok" = 1 && systemctl is-active --quiet "$server" && systemctl is-active --quiet "$unit.timer"; then echo 'PROJECT_EXECUTION_DEPLOY=ROLLED_BACK'; else echo 'PROJECT_EXECUTION_DEPLOY=ROLLBACK_FAILED'; rc=1; fi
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
# The existing integrated server installed this exact transitive dependency set.
mapfile -t files < <(node --input-type=module - "$src" <<'NODE'
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const root=process.argv[2],seen=new Set();
function walk(name){
 if(!/^project-[a-z0-9-]+\.(?:mjs|cjs)$/.test(name))throw Error('UNEXPECTED_RUNTIME_DEPENDENCY');
 if(seen.has(name))return;
 seen.add(name);
 for(const m of readFileSync(join(root,name),'utf8').matchAll(/['"]\.\/(project-[a-z0-9-]+\.(?:mjs|cjs))['"]/g))walk(m[1]);
}
walk('project-live-control.mjs');
for(const f of [...seen].sort())console.log(f);
NODE
)
test "${#files[@]}" -ge 20 || fail INCOMPLETE_RUNTIME_DEPENDENCIES
files+=(personal-mission-server.mjs)
old_ref(){
 case "$1" in
 project-independent-candidate-observation.mjs|project-m1-browser-baseline.mjs|project-oracle-execution-sources.mjs) echo "$v2";;
 *) echo "$old";;
 esac
}
verify_file(){
 local p="$1" ref="$2" f="$3" owner="$4"
 test -f "$p" && test ! -L "$p" && test "$(stat -c %u "$p")" = "$owner" || fail "UNSAFE_MODULE:$f"
 test "$(git hash-object "$p")" = "$(git -C "$repo" rev-parse "$ref:$rel/$f")" || fail "MODULE_DRIFT:$f:$(git hash-object "$p")"
}
for f in "${files[@]}"; do
 verify_file "$src/$f" "$target" "$f" "$(id -u)"
 if test "$f" = project-plan-authorization.mjs; then
  test ! -e "$root/$f" && test ! -L "$root/$f" || fail UNEXPECTED_POLICY_MODULE
  added+=("$f")
 else
  verify_file "$root/$f" "$(old_ref "$f")" "$f" "$(id -u)"
  if test "$(git hash-object "$root/$f")" != "$(git hash-object "$src/$f")"; then modified+=("$f"); fi
 fi
done
verify_file "$worker/project-m1-browser-baseline.mjs" "$v2" project-m1-browser-baseline.mjs 0
idle || fail PROJECT_STATE_CHANGED
install -d -m 700 "$state/sho-mc-backups"
backup="$(mktemp -d "$state/sho-mc-backups/project-execution.XXXXXX")"
install -d -m 700 "$backup/runtime" "$backup/worker"
for f in "${modified[@]}"; do
 install -m 600 "$root/$f" "$backup/runtime/$f"
 verify_file "$backup/runtime/$f" "$(old_ref "$f")" "$f" "$(id -u)"
done
install -m 600 "$worker/project-m1-browser-baseline.mjs" "$backup/worker/project-m1-browser-baseline.mjs"
verify_file "$backup/worker/project-m1-browser-baseline.mjs" "$v2" project-m1-browser-baseline.mjs "$(id -u)"
changed=1
sudo systemctl stop "$unit.timer" "$unit.service" "$server"
idle || fail PROJECT_STATE_CHANGED
for f in "${modified[@]}"; do verify_file "$root/$f" "$(old_ref "$f")" "$f" "$(id -u)"; install -m 600 "$src/$f" "$root/$f"; done
for f in "${added[@]}"; do install -m 600 "$src/$f" "$root/$f"; done
for f in "${files[@]}"; do verify_file "$root/$f" "$target" "$f" "$(id -u)"; done
sudo install -o root -g root -m 644 "$src/project-m1-browser-baseline.mjs" "$worker/project-m1-browser-baseline.mjs"
verify_file "$worker/project-m1-browser-baseline.mjs" "$target" project-m1-browser-baseline.mjs 0
# This is owner authorization, not a forged provider billing receipt.
node --input-type=module - "$root" "$policy" <<'NODE'
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const {ownerPlanPolicy,readOwnerPlanAuthorization}=await import(pathToFileURL(join(process.argv[2],'project-plan-authorization.mjs')));
writeFileSync(process.argv[3],JSON.stringify(ownerPlanPolicy),{mode:0o600,flag:'wx'});
const p=readOwnerPlanAuthorization(process.env.HOME);
if(p.authorizationVerified!==true||p.providerBillingVerified!==false||p.extraSpendHuf!==null)throw Error('OWNER_POLICY_INVALID');
NODE
hardening || fail WORKER_HARDENING_CHANGED
sudo systemctl start "$unit.service" || fail QA_WORKER_SMOKE_FAILED
test "$(systemctl show "$unit.service" --property=Result --value)" = success || fail QA_WORKER_SMOKE_FAILED
sudo systemctl start "$server" "$unit.timer" || fail SERVICE_START_FAILED
ready=0
for _ in $(seq 1 30); do
 if systemctl is-active --quiet "$server" && test -S "$socket" && test "$(curl --max-time 4 --silent --output /dev/null --write-out '%{http_code}' http://127.0.0.1:8792/api/projects || true)" = 401; then ready=1; break; fi
 sleep 1
done
test "$ready" = 1 || fail OWNER_GATE_FAILED
private_gate || fail PRIVATE_GATE_FAILED
node - "$root/personal-mission-server.mjs" <<'NODE' || fail AUTHENTICATED_EXECUTION_CONTROL_FAILED
const {execFileSync}=require('node:child_process');
(async()=>{
 const origin='http://127.0.0.1:8792',ticket=execFileSync(process.execPath,[process.argv[2],'--issue-ticket'],{encoding:'utf8'}).trim();
 const auth=await fetch(origin+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({ticket}),signal:AbortSignal.timeout(5000)});
 const cookie=auth.headers.get('set-cookie')?.split(';')[0];if(!auth.ok||!cookie)throw Error('LOGIN_FAILED');
 try{
  const r=await fetch(origin+'/api/projects',{headers:{cookie},signal:AbortSignal.timeout(5000)}),d=await r.json();
  if(!r.ok||d.integration?.mode!=='development-execution'||d.integration.activationEnabled!==true||d.integration.providerBillingVerified!==false||d.integration.releaseAuthorized!==false||d.productionWrites!==false||d.releaseAuthorized!==false||d.observer?.mode!=='development-execution'||d.observer.status!=='IDLE'||d.autonomy?.length!==2||d.autonomy.some(p=>p.state!=='not-armed'||p.adaptersReady!==true||p.releaseStage!=='not-started'||JSON.stringify(p.commands)!=='["start"]'))throw Error('EXECUTION_STATUS_MISMATCH');
  const denied=await fetch(origin+'/api/projects/MC-002/command',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({action:'start',revision:null}),signal:AbortSignal.timeout(5000)});
  if(denied.status!==401)throw Error('UNAUTHENTICATED_COMMAND_NOT_DENIED');
  console.log('AUTHENTICATED_EXECUTION_CONTROL=PASS START_AVAILABLE=2 SCHEDULER=IDLE');
 }finally{await fetch(origin+'/api/logout',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
NODE
idle || fail PROJECT_STATE_CHANGED
for u in "$server" "$observer" "$unit.timer"; do systemctl is-active --quiet "$u" || fail "SERVICE_NOT_ACTIVE:$u"; done
changed=0
echo 'PROJECT_EXECUTION_DEPLOY=PASS ACTIVATION=ENABLED START_AVAILABLE=YES'
echo 'PLAN_ONLY_POLICY=OWNER_AUTHORIZED PROVIDER_BILLING_VERIFIED=NO AUTO_ARM=NO AI_CALLS=NOT_STARTED PRODUCTION_WRITES=NO RELEASE=BLOCKED'
