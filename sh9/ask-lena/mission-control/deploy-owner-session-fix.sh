#!/usr/bin/env bash
# Owner-local, fail-closed deployment of the already approved session-cap fix.
# Run as ubuntu from the repository checkout root on the Oracle VM.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
export GIT_TERMINAL_PROMPT=0

fail(){ printf 'SESSION_FIX=HOLD %s\n' "$1" >&2; exit 1; }

readonly candidate_branch='poc/sho-mc-dynamic-personal-20261221'
readonly candidate_head='efeebd83e69fe35819517ecb88bd69e004a11d29'
readonly candidate_server_commit='86c77bd7983077ff0501227977ceb653031dd137'
readonly candidate_server_blob='3d448b2fbf3a79c2cdd05b4222f1ee4bcf343fe0'
readonly candidate_test_blob='484f27f7adc3359497466a89571ff9fcb331d02b'
readonly installed_base_blob='51b60676084b3aefe8aace6af78ea7e5eb8e0eff'
readonly server_rel='sh9/ask-lena/mission-control/personal-mission-server.mjs'
readonly test_rel='sh9/ask-lena/mission-control/personal-mission-server.test.mjs'
readonly service='sho-mc-dynamic-v1'
readonly root="$HOME/.local/share/sho-mc-dynamic-v1"
readonly state="$HOME/.local/state/sho-mc-dynamic-v1/missions.json"
readonly socket='/run/sho-mc-dynamic-v1/mobile.sock'
readonly drop_dir='/etc/systemd/system/sho-mc-dynamic-v1.service.d'
readonly tailnet_drop="$drop_dir/90-tailnet.conf"
readonly pwa_drop="$drop_dir/91-pwa-control.conf"
readonly pwa_origin='https://zsoltandmonika-cloud.github.io'

test "$(id -un)" = ubuntu || fail 'RUN_AS_UBUNTU'
test "$(id -u)" -ne 0 || fail 'DO_NOT_RUN_AS_ROOT'
repo_root="$(git rev-parse --show-toplevel 2>/dev/null)" || fail 'REPOSITORY_CHECKOUT_REQUIRED'
test -d "$repo_root/.git" || test -f "$repo_root/.git" || fail 'INVALID_REPOSITORY_CHECKOUT'
test -f "$root/personal-mission-server.mjs" || fail 'INSTALLED_RUNTIME_FILE_MISSING'
test ! -L "$root/personal-mission-server.mjs" || fail 'INSTALLED_SERVER_MUST_NOT_BE_SYMLINK'
test -f "$root/index.html" || fail 'INSTALLED_RUNTIME_ASSETS_MISSING'
sudo systemctl is-active --quiet "$service" || fail 'DYNAMIC_SERVICE_NOT_ACTIVE'
sudo systemctl show "$service" --property=ExecStart --value |
 grep -Fq "$root/personal-mission-server.mjs" || fail 'DYNAMIC_EXECSTART_MISMATCH'
test -S "$socket" || fail 'PRIVATE_UNIX_SOCKET_MISSING'
test "$(stat -c %a "$socket")" = 600 || fail 'UNIX_SOCKET_MODE_INVALID'
test "$(stat -c %a "$(dirname "$socket")")" = 700 || fail 'UNIX_SOCKET_DIRECTORY_MODE_INVALID'
sudo test -f "$tailnet_drop" || fail 'TAILNET_OWNER_CONFIG_MISSING'
sudo test -f "$pwa_drop" || fail 'PWA_ORIGIN_CONFIG_MISSING'
sudo grep -Eq '^Environment=SHO_MC_TAILNET_HOST=[a-z0-9][a-z0-9.-]*\.ts\.net$' "$tailnet_drop" || fail 'TAILNET_HOST_CONFIG_INVALID'
sudo grep -Eq '^Environment=SHO_MC_TAILNET_OWNER=[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+$' "$tailnet_drop" || fail 'TAILNET_OWNER_CONFIG_INVALID'
sudo grep -Fxq "Environment=SHO_MC_PWA_ORIGIN=$pwa_origin" "$pwa_drop" || fail 'PWA_ORIGIN_CONFIG_INVALID'

# Inspect only the presence of required variable names; never print their values.
sudo systemctl show "$service" --property=Environment --value |
node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{for(const k of ["SHO_MC_TAILNET_HOST","SHO_MC_TAILNET_OWNER","SHO_MC_PWA_ORIGIN"])if(!new RegExp("(?:^|\\s)"+k+"=").test(s))process.exit(1)})' ||
 fail 'SYSTEMD_RUNTIME_ENVIRONMENT_INCOMPLETE'

# Tailscale Serve must remain a single private Unix-socket route with Funnel disabled.
sudo tailscale serve status --json |
node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{try{const v=JSON.parse(s);const h=Object.values(v.Web??{}).flatMap(w=>Object.values(w.Handlers??{}));if(Object.values(v.AllowFunnel??{}).some(Boolean)||h.length!==1||h[0].Proxy!=="unix:/run/sho-mc-dynamic-v1/mobile.sock")process.exit(1)}catch{process.exit(1)}})' ||
 fail 'TAILSCALE_SERVE_SCOPE_INVALID'

# Do not restart while a mission may be in flight or paused.
if test -f "$state"; then
 node - "$state" <<'NODE' || fail 'ACTIVE_OR_UNVERIFIED_MISSION_STATE'
const fs=require('node:fs');
const s=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(s.version!==1||!Array.isArray(s.missions)||s.missions.some(m=>['running','paused'].includes(m.status)))process.exit(1);
NODE
fi

current_blob="$(git hash-object "$root/personal-mission-server.mjs")"
already_current=0
if test "$current_blob" = "$candidate_server_blob"; then
 already_current=1
elif test "$current_blob" != "$installed_base_blob"; then
 fail 'INSTALLED_SERVER_BASELINE_MISMATCH'
fi

tmpdir="$(printenv TMPDIR 2>/dev/null || true)"
test -n "$tmpdir" || tmpdir=/tmp
tmp="$(mktemp -d "$tmpdir/sho-mc-session-fix.XXXXXX")"
chmod 700 "$tmp"
backup=''
deployed=0
rollback(){
 set +e
 sudo systemctl stop "$service" >/dev/null 2>&1
 if test -n "$backup" && test -f "$backup"; then
  install -m 600 "$backup" "$root/personal-mission-server.mjs" >/dev/null 2>&1
  sudo systemctl start "$service" >/dev/null 2>&1
  if sudo systemctl is-active --quiet "$service"; then
   printf 'SESSION_FIX=ROLLED_BACK\n' >&2
  else
   printf 'SESSION_FIX=ROLLBACK_FAILED BACKUP_PRESERVED\n' >&2
  fi
 fi
 deployed=0
}
on_exit(){
 rc=$?
 if test "$deployed" = 1; then rollback; fi
 rm -rf "$tmp"
 exit "$rc"
}
trap on_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Fetch one pinned candidate branch without checking it out or changing the worktree.
git -C "$repo_root" fetch --no-tags origin \
 "refs/heads/$candidate_branch:refs/remotes/origin/$candidate_branch" >/dev/null 2>&1 ||
 fail 'CANDIDATE_FETCH_FAILED'
fetched_head="$(git -C "$repo_root" rev-parse "refs/remotes/origin/$candidate_branch^{commit}")"
test "$fetched_head" = "$candidate_head" || fail 'CANDIDATE_BRANCH_MOVED'
git -C "$repo_root" merge-base --is-ancestor "$candidate_server_commit" "$candidate_head" ||
 fail 'CANDIDATE_COMMIT_NOT_IN_APPROVED_BRANCH'

git -C "$repo_root" show "$candidate_server_commit:$server_rel" > "$tmp/personal-mission-server.mjs" ||
 fail 'CANDIDATE_SERVER_SOURCE_MISSING'
test "$(git -C "$repo_root" hash-object "$tmp/personal-mission-server.mjs")" = "$candidate_server_blob" ||
 fail 'CANDIDATE_SERVER_HASH_MISMATCH'
git -C "$repo_root" show "$candidate_head:$test_rel" > "$tmp/personal-mission-server.test.mjs" ||
 fail 'CANDIDATE_TEST_SOURCE_MISSING'
test "$(git -C "$repo_root" hash-object "$tmp/personal-mission-server.test.mjs")" = "$candidate_test_blob" ||
 fail 'CANDIDATE_TEST_HASH_MISMATCH'

# Run the candidate's actual HTTP, owner-gate, PWA CORS and session tests against
# the already installed dependencies in an isolated temporary directory.
for f in index.html dynamic-missions.mjs codex-source-adapter.mjs code-qa.mjs \
         code-qa-harness.mjs dynamic-qa.mjs dynamic-qa-harness.mjs code-task-catalog.mjs; do
 test -f "$root/$f" || fail 'RUNTIME_DEPENDENCY_MISSING'
 cp -p "$root/$f" "$tmp/$f"
done
node --check "$tmp/personal-mission-server.mjs" || fail 'CANDIDATE_SYNTAX_FAILED'
(cd "$tmp" && node --test personal-mission-server.test.mjs) || fail 'CANDIDATE_INTEGRATION_QA_FAILED'

if test "$already_current" = 0; then
 backup_dir="$HOME/.local/state/sho-mc-backups"
 install -d -m 700 "$backup_dir"
 backup="$backup_dir/personal-mission-server.pre-session-fix.$(date -u +%Y%m%dT%H%M%SZ).mjs"
 cp -p "$root/personal-mission-server.mjs" "$backup"
 chmod 600 "$backup"

 deployed=1
 sudo systemctl stop "$service" || fail 'SERVICE_STOP_FAILED'
 install -m 600 "$tmp/personal-mission-server.mjs" "$root/personal-mission-server.mjs" ||
  fail 'CANDIDATE_INSTALL_FAILED'
 sudo systemctl start "$service" || fail 'SERVICE_START_FAILED'
fi

# Check service recovery and expected unauthenticated gates without creating
# a session, reading a token, or making any Codex/AI request.
ready=0
for _ in $(seq 1 30); do
 if sudo systemctl is-active --quiet "$service" && test -S "$socket"; then
  root_code="$(curl --max-time 4 --silent --output "$tmp/root.body" --write-out '%{http_code}' http://127.0.0.1:8792/ || true)"
  api_code="$(curl --max-time 4 --silent --output /dev/null --write-out '%{http_code}' http://127.0.0.1:8792/api/missions || true)"
  if test "$root_code" = 200 && grep -q 'sho-mc-personal' "$tmp/root.body" && test "$api_code" = 401; then
   ready=1
   break
  fi
 fi
 sleep 1
done
test "$ready" = 1 || fail 'LOOPBACK_SMOKE_FAILED'

# Local Unix-socket probes validate route/CORS behavior only. They are not
# proof of a real Tailscale owner login; that remains a browser UAT.
host="$(sudo sed -n 's/^Environment=SHO_MC_TAILNET_HOST=//p' "$tailnet_drop" | head -n1)"
owner="$(sudo sed -n 's/^Environment=SHO_MC_TAILNET_OWNER=//p' "$tailnet_drop" | head -n1)"
[[ "$host" =~ ^[a-z0-9][a-z0-9.-]*\.ts\.net$ ]] || fail 'TAILNET_HOST_VALUE_INVALID'
[[ "$owner" =~ ^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+$ ]] || fail 'TAILNET_OWNER_VALUE_INVALID'

pwa_preflight_code="$(
 curl --max-time 5 --silent --dump-header "$tmp/pwa-preflight.headers" --output /dev/null --write-out '%{http_code}' \
  --unix-socket "$socket" \
  -X OPTIONS \
  -H 'Host: localhost' \
  -H "X-Forwarded-Host: $host" \
  -H 'X-Forwarded-Proto: https' \
  -H "Tailscale-User-Login: $owner" \
  -H "Origin: $pwa_origin" \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type,authorization' \
  -H 'Access-Control-Request-Private-Network: true' \
  http://localhost/pwa-api/login
)"
test "$pwa_preflight_code" = 204 || fail 'PWA_CORS_PREFLIGHT_FAILED'
tr -d '\r' < "$tmp/pwa-preflight.headers" | grep -Fxi "access-control-allow-origin: $pwa_origin" >/dev/null ||
 fail 'PWA_ORIGIN_HEADER_MISSING'

pwa_unauth_code="$(
 curl --max-time 5 --silent --output /dev/null --write-out '%{http_code}' \
  --unix-socket "$socket" \
  -H 'Host: localhost' \
  -H "X-Forwarded-Host: $host" \
  -H 'X-Forwarded-Proto: https' \
  -H "Tailscale-User-Login: $owner" \
  -H "Origin: $pwa_origin" \
  http://localhost/pwa-api/missions
)"
test "$pwa_unauth_code" = 401 || fail 'PWA_BEARER_GATE_FAILED'

sudo tailscale serve status --json |
node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{try{const v=JSON.parse(s);const h=Object.values(v.Web??{}).flatMap(w=>Object.values(w.Handlers??{}));if(Object.values(v.AllowFunnel??{}).some(Boolean)||h.length!==1||h[0].Proxy!=="unix:/run/sho-mc-dynamic-v1/mobile.sock")process.exit(1)}catch{process.exit(1)}})' ||
 fail 'TAILSCALE_SERVE_POSTCHECK_FAILED'

final_blob="$(git hash-object "$root/personal-mission-server.mjs")"
test "$final_blob" = "$candidate_server_blob" || fail 'INSTALLED_SERVER_HASH_MISMATCH'
deployed=0

if test "$already_current" = 1; then
 printf 'SESSION_FIX=ALREADY_CURRENT\n'
else
 printf 'SESSION_FIX=DEPLOYED\n'
fi
printf 'SERVER_HASH=%s\n' "$final_blob"
printf 'DYNAMIC_SERVICE=ACTIVE\nLOOPBACK_AUTH_GATE=PASS\nPWA_CORS_PREFLIGHT=PASS\nPWA_BEARER_GATE=PASS\nFUNNEL=OFF\nOWNER_BROWSER_LOGIN=NOT_RUN\nAI_CALLS=NOT_STARTED\n'
