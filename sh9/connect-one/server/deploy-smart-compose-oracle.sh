#!/usr/bin/env bash
# Additive Smart Compose rollout. Profile policies stay disabled.
set -Eeuo pipefail
umask 077
TARGET=77af9fbeda0bac53626513a8713fa99353735c23
UNIT=sho-connect-one-runtime.service
GATEWAY=sho-connect-one-https-preview.service
CFG=/etc/sho-connect-one-https-preview/Caddyfile
CADDY=/usr/local/libexec/sho-connect-one-https-preview/caddy
DROP=/etc/systemd/system/$UNIT.d/90-smart-compose.conf
NODE="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
DOMAIN=sho-connect-one.duckdns.org
ORIGIN=https://zsoltandmonika-cloud.github.io
BASE=https://$DOMAIN
[[ "$(id -un)" == ubuntu && "$HOME" == /home/ubuntu ]]
test -x "$NODE"
sudo -n true
sudo -n systemctl is-active --quiet "$UNIT"
sudo -n systemctl is-active --quiet "$GATEWAY"
WORK="$(systemctl show "$UNIT" -p WorkingDirectory --value)"
ROOT="$(git -C "$WORK" rev-parse --show-toplevel)"
cd "$ROOT"
git cat-file -e "$TARGET^{commit}"
HOST=sh9/connect-one/server/hosted-start.mjs
PID="$(systemctl show "$UNIT" -p MainPID --value)"
python3 - "$PID" "$ROOT/$HOST" <<'PY'
import os,sys
pid,expected=sys.argv[1:]
with open('/proc/'+pid+'/cmdline','rb') as f:
 args=f.read().decode().split('\0')
cwd=os.readlink('/proc/'+pid+'/cwd')
assert any(os.path.realpath(os.path.join(cwd,a))==os.path.realpath(expected) for a in args if a.endswith('hosted-start.mjs')), 'ACTIVE_RUNTIME_PATH_MISMATCH'
PY
ADDR="$(ip -4 route get 1.1.1.1 | awk '{for(i=1;i<NF;i++) if($i=="src"){print $(i+1);exit}}')"
[[ "$ADDR" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]
local_health(){
 curl --noproxy '*' -fsS --max-time 3 http://127.0.0.1:8892/connect-one/health |
 "$NODE" -e 'try{const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.service!=="connect-one"||r.ready!==true||r.mode!=="mail-write-pilot")process.exit(1)}catch{process.exit(1)}'
}
public_health(){
 curl --noproxy '*' --resolve "$DOMAIN:443:$ADDR" -fsS --max-time 5 "$BASE/connect-one/health" |
 "$NODE" -e 'try{const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.service!=="connect-one"||r.ready!==true||r.mode!=="mail-write-pilot")process.exit(1)}catch{process.exit(1)}'
}
status(){
 curl --noproxy '*' --resolve "$DOMAIN:443:$ADDR" -sS -o /dev/null -w '%{http_code}' --max-time 8 "$@"
}
local_health; public_health
BEFORE="$(status -X POST -H "Origin: $ORIGIN" -H 'Content-Type: application/json' --data '{}' "$BASE/connect-one/v1/smart-answer")"
[[ "$BEFORE" == 401 ]] || { echo "EXISTING_SMART_ANSWER_NOT_READY=$BEFORE"; exit 2; }
if sudo -n test -e "$DROP" || sudo -n test -L "$DROP"; then echo SMART_COMPOSE_DROPIN_ALREADY_PRESENT; exit 2; fi
echo BASELINE_HEALTH=PASS
BACKUP="$HOME/.config/sho-connect-one/release-backups/smart-compose-$(date -u +%Y%m%dT%H%M%SZ)-$$"
mkdir -p "$BACKUP"
TMP="$(mktemp -d)"
changed=0
caddy_changed=0
drop_changed=0
success=0
NEW=(
 sh9/ask-lena/shared-task/smart-compose-http.mjs
 sh9/ask-lena/shared-task/smart-compose-relay.mjs
 sh9/ask-lena/shared-task/smart-compose-relay.test.mjs
 sh9/ask-lena/shared-task/smart-compose-worker.mjs
 sh9/connect-one/mail-smart-compose.mjs
 sh9/connect-one/server/smart-compose-runtime.mjs
)
DEPS=(
 sh9/ask-lena/shared-task/reviewed-relay.mjs
 sh9/ask-lena/shared-task/controller.mjs
 sh9/ask-lena/shared-task/stream-lifecycle.mjs
 sh9/ask-lena/shared-task/reply-grant-authority.mjs
 sh9/ask-lena/shared-task/smart-reply-service.mjs
 sh9/ask-lena/shared-task/existing-pool-draft-worker.mjs
 sh9/connect-one/mail-assisted-reply-v1.mjs
 sh9/connect-one/mail-reply-facts.mjs
 sh9/connect-one/reviewed-standard-privacy.mjs
 sh9/connect-one/mail-reply-policy.mjs
)
cleanup(){
 rc=$?
 trap - EXIT
 set +e
 if (( !success && changed )); then
  restore_ok=1
  cp -p "$BACKUP/hosted-start.mjs" "$HOST" || restore_ok=0
  for f in "${NEW[@]}"; do
   if [[ -f "$BACKUP/original/$f" ]]; then cp -p "$BACKUP/original/$f" "$f" || restore_ok=0
   else rm -f -- "$f" || restore_ok=0; fi
  done
  if (( drop_changed )); then sudo -n rm -f "$DROP" || restore_ok=0; sudo -n systemctl daemon-reload || restore_ok=0; fi
  if (( caddy_changed )); then sudo -n install -m 0644 "$BACKUP/Caddyfile" "$CFG" || restore_ok=0; sudo -n systemctl restart "$GATEWAY" || restore_ok=0; fi
  sudo -n systemctl restart "$UNIT" || restore_ok=0
  ready=0
  for i in {1..20}; do if local_health 2>/dev/null && public_health 2>/dev/null; then ready=1; break; fi; sleep 1; done
  if (( restore_ok && ready )); then echo ROLLBACK=PASS; else echo ROLLBACK_REQUIRES_OPERATOR; fi
 fi
 rm -rf -- "$TMP"
 exit "$rc"
}
trap cleanup EXIT
for f in "${DEPS[@]}"; do
 git show "$TARGET:$f" > "$TMP/dependency"
 cmp -s "$TMP/dependency" "$f" || { echo "DEPENDENCY_DRIFT=$f"; exit 2; }
done
for f in "${NEW[@]}"; do
 mkdir -p "$TMP/tree/$(dirname "$f")"
 git show "$TARGET:$f" > "$TMP/tree/$f"
 if [[ -e "$f" || -L "$f" ]]; then
  [[ -f "$f" && ! -L "$f" ]] && cmp -s "$f" "$TMP/tree/$f" || { echo "NEW_FILE_CONFLICT=$f"; exit 2; }
  mkdir -p "$BACKUP/original/$(dirname "$f")"; cp -p "$f" "$BACKUP/original/$f"
 fi
done
cp -p "$HOST" "$BACKUP/hosted-start.mjs"
sudo -n cat "$CFG" > "$BACKUP/Caddyfile"
python3 - "$HOST" "$TMP/hosted-start.mjs" "$BACKUP/Caddyfile" "$TMP/Caddyfile" <<'PY'
from pathlib import Path
import re,sys
src,dst,cfg,out=map(Path,sys.argv[1:])
s=src.read_text()
edits=[
("import {mountSmartAnswer} from './smart-answer-runtime.mjs';","import {mountSmartAnswer} from './smart-answer-runtime.mjs';\nimport {oracleSmartComposeOptions} from './smart-compose-runtime.mjs';\nimport {createSmartComposeHttp} from '../../ask-lena/shared-task/smart-compose-http.mjs';"),
(" let handler=smartHandler;\n"," let composeAnswer=null;\n if(process.env.CO_SMART_COMPOSE_ENABLED==='true'){\n  try{composeAnswer=oracleSmartComposeOptions({pool,service,authorizeProfile,supabaseUrl,publishableKey:requireEnv('CO_SUPABASE_PUBLISHABLE_KEY')});}catch{console.error('CONNECT_ONE_SMART_COMPOSE_UNAVAILABLE')}\n }\n const composeHandler=createSmartComposeHttp({enabled:!!composeAnswer,allowedOrigin:shoOrigin,rateLimit,answer:composeAnswer,existingHandler:smartHandler});\n let handler=composeHandler;\n"),
("configurePrivateOta({existingHandler:smartHandler,","configurePrivateOta({existingHandler:composeHandler,"),
]
for a,b in edits:
 if s.count(a)!=1: raise SystemExit('HOSTED_START_ANCHOR_MISMATCH')
 s=s.replace(a,b)
dst.write_text(s)
c=cfg.read_text()
lines=c.splitlines(keepends=True)
if not any('/connect-one/v1/smart-compose' in l.split() for l in lines if not l.lstrip().startswith('#')):
 candidates=[i for i,l in enumerate(lines) if not l.lstrip().startswith('#') and 'path' in l.split() and '/connect-one/v1/smart-answer' in l.split()]
 if len(candidates)!=1: raise SystemExit('CADDY_ROUTE_ANCHOR_MISMATCH')
 i=candidates[0]
 lines[i]=re.sub(r'(?<!\S)/connect-one/v1/smart-answer(?!\S)', '/connect-one/v1/smart-answer /connect-one/v1/smart-compose',lines[i],count=1)
out.write_text(''.join(lines))
PY
"$NODE" --check "$TMP/hosted-start.mjs"
if ! cmp -s "$BACKUP/Caddyfile" "$TMP/Caddyfile"; then
 sudo -n "$CADDY" validate --config "$TMP/Caddyfile" --adapter caddyfile
fi
echo PREFLIGHT=PASS
changed=1
for f in "${NEW[@]}"; do
 mkdir -p "$(dirname "$f")"; cp "$TMP/tree/$f" "$f"
done
cp "$TMP/hosted-start.mjs" "$HOST"
"$NODE" --check "$HOST"
"$NODE" --test sh9/ask-lena/shared-task/smart-compose-relay.test.mjs sh9/ask-lena/shared-task/reviewed-relay.test.mjs sh9/ask-lena/shared-task/selected-reply-context.test.mjs
echo LOCAL_REGRESSION_TESTS=PASS
printf '[Service]\nEnvironment=CO_SMART_COMPOSE_ENABLED=true\n' > "$TMP/dropin"
sudo -n install -d -m 0755 "$(dirname "$DROP")"
drop_changed=1
sudo -n install -m 0644 "$TMP/dropin" "$DROP"
sudo -n systemctl daemon-reload
sudo -n systemctl restart "$UNIT"
ready=0
for i in {1..20}; do if local_health 2>/dev/null; then ready=1; break; fi; sleep 1; done
(( ready ))
if ! cmp -s "$BACKUP/Caddyfile" "$TMP/Caddyfile"; then
 caddy_changed=1
 sudo -n install -m 0644 "$TMP/Caddyfile" "$CFG"
 sudo -n systemctl restart "$GATEWAY"
fi
ready=0
for i in {1..20}; do if public_health 2>/dev/null; then ready=1; break; fi; sleep 1; done
(( ready ))
[[ "$(status -X OPTIONS -H "Origin: $ORIGIN" "$BASE/connect-one/v1/smart-compose")" == 204 ]]
[[ "$(status -X POST -H "Origin: $ORIGIN" -H 'Content-Type: application/json' --data '{}' "$BASE/connect-one/v1/smart-compose")" == 401 ]]
[[ "$(status -X POST -H 'Origin: https://example.invalid' -H 'Content-Type: application/json' --data '{}' "$BASE/connect-one/v1/smart-compose")" == 403 ]]
[[ "$(status -X POST -H "Origin: $ORIGIN" -H 'Content-Type: application/json' --data '{}' "$BASE/connect-one/v1/smart-answer")" == "$BEFORE" ]]
success=1
echo SMART_COMPOSE_ORACLE=PASS
echo SMART_ANSWER_ROUTE=PASS
echo PROFILE_ACTIVATION=NOT_PERFORMED
echo BACKUP="$BACKUP"
