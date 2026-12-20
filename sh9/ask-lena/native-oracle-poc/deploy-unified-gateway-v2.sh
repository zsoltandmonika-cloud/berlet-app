#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $(id -un) == ubuntu && $HOME == /home/ubuntu ]] || exit 1
node="$HOME/.local/node/bin/node"
parent="$HOME/sho-native-oracle-poc"
target="$parent/gateway-v2"
v1=sho-native-gateway.service
v2=sho-native-gateway-v2.service
unitpath="/etc/systemd/system/$v2"
sock=/run/sho-native-gateway-v2/gateway.sock
base=https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/bcf39b2fb525bcd6ecd1b4a2130ecc9a7ef479b3/sh9/ask-lena/native-oracle-poc
tmp=$(mktemp -d)
switched=0
committed=0
cleanup(){
  rc=$?
  trap - EXIT
  if [[ $switched == 1 && $committed == 0 ]]; then
    sudo systemctl disable --now "$v2" >/dev/null 2>&1 || true
    if sudo systemctl enable --now "$v1" >/dev/null 2>&1 && systemctl is-active --quiet "$v1"; then
      echo 'ROLLBACK_V1=ACTIVE'
    else
      echo 'ROLLBACK_V1=HOLD MANUAL_CHECK_REQUIRED'
      rc=1
    fi
  fi
  rm -rf -- "$tmp"
  exit "$rc"
}
trap cleanup EXIT
[[ -x $node && -d $parent && -f $parent/credential-encryption.mjs && ! -L $parent/credential-encryption.mjs ]]
test "$(git hash-object "$parent/credential-encryption.mjs")" = 6636232aa5e95c52903a90a478e74b23daa0a0f7
systemctl is-active --quiet "$v1"
systemctl is-enabled --quiet "$v1"
if systemctl is-active --quiet "$v2" || systemctl is-enabled --quiet "$v2"; then echo 'V2_ALREADY_CONFIGURED=HOLD'; exit 1; fi
fetch(){
  curl --proto '=https' --tlsv1.2 -fsSL --max-time 60 "$base/$1" -o "$tmp/$1"
  test "$(git hash-object "$tmp/$1")" = "$2"
}
fetch unified-gateway-core.mjs b778e019fa4affc4696ded98c480318224e17022
fetch unified-gateway-core.test.mjs 7b3c0ee45873d93476b3ea21ff646f41ef214861
fetch unified-sdk-adapter.mjs 89273975357c7ea4613a9fe3e5f1c8fd61e4e5dd
fetch unified-gateway-service.mjs 7998252a3e8fdb232380c267df423956f0949d9c
fetch prepare-unified-sdk.mjs bafe6577ffac3da1bff8502fa7a5a47935f2e247
fetch sho-native-gateway-v2.service 28a142772b7540b39969341fbe60cb79eb1f28bd
for f in "$tmp"/*.mjs; do "$node" --check "$f"; done
"$node" --test "$tmp/unified-gateway-core.test.mjs"
[[ ! -L $target ]]
mkdir -p -m 700 "$target"
chmod 700 "$target"
for f in unified-gateway-core.mjs unified-gateway-core.test.mjs unified-sdk-adapter.mjs unified-gateway-service.mjs prepare-unified-sdk.mjs; do
  if [[ -e $target/$f || -L $target/$f ]]; then
    [[ -f $target/$f && ! -L $target/$f ]] && cmp -s "$tmp/$f" "$target/$f"
  else
    install -m 600 "$tmp/$f" "$target/$f"
  fi
done
"$node" "$target/prepare-unified-sdk.mjs"
sudo systemd-analyze verify "$tmp/$v2"
if sudo test -e "$unitpath" || sudo test -L "$unitpath"; then
  sudo test ! -L "$unitpath" && sudo cmp -s "$tmp/$v2" "$unitpath"
else
  sudo install -o root -g root -m 644 "$tmp/$v2" "$unitpath"
fi
sudo systemctl daemon-reload
curl -fsS --max-time 5 --unix-socket /run/sho-native-gateway/gateway.sock http://localhost/health | "$node" -e 'let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{const r=JSON.parse(s);if(r.status!=="ready"||r.busy!==false)process.exitCode=1;});'
switched=1
sudo systemctl stop "$v1"
sudo systemctl start "$v2"
ready=0
for i in {1..25}; do
  if [[ -S $sock ]] && curl -fsS --max-time 2 --unix-socket "$sock" http://localhost/health > "$tmp/health.json" 2>/dev/null; then ready=1; break; fi
  sleep 1
done
[[ $ready == 1 ]]
systemctl is-active --quiet "$v2"
if systemctl is-active --quiet "$v1"; then exit 1; fi
[[ $(stat -c '%a:%U' "$sock") == 600:ubuntu && $(stat -c '%a:%U' "$(dirname "$sock")") == 700:ubuntu ]]
"$node" --input-type=module - "$tmp/health.json" <<'JS'
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const r=JSON.parse(readFileSync(process.argv[2],'utf8'));
assert.equal(r.status,'ready');
assert.equal(r.version,2);
assert.deepEqual(r.modes,['text','web','visual']);
assert.equal(r.externalFallback,false);
JS
curl -fsS --max-time 130 --unix-socket "$sock" -H 'Content-Type: application/json' --data '{"prompt":"Reply with exactly SHO_V2_OK and no other text."}' http://localhost/v1/stream > "$tmp/text.ndjson"
curl -fsS --max-time 130 --unix-socket "$sock" -H 'Content-Type: application/json' --data '{"prompt":"Find the official IANA Example Domains page using web search. Give one short sentence and cite the official source.","mode":"web","publicSearch":true}' http://localhost/v1/stream > "$tmp/web.ndjson"
"$node" --input-type=module - "$tmp/text.ndjson" "$tmp/web.ndjson" <<'JS'
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for(const [mode,path] of [['text',process.argv[2]],['web',process.argv[3]]]){
  const events=readFileSync(path,'utf8').trim().split('\n').map(JSON.parse);
  const done=events.at(-1),ev=events.find(e=>e.type==='evidence');
  const answer=events.filter(e=>e.type==='delta').map(e=>e.text).join('');
  assert.equal(done.type,'done');assert.equal(done.mode,mode);assert.equal(done.answerReady,true);assert.equal(done.chars,answer.length);assert.ok(answer.trim());
  if(mode==='text'){assert.equal(answer.trim(),'SHO_V2_OK');assert.equal(ev.sources.length,0);assert.equal(done.searchStatus,'not_requested');}
  else {assert.equal(done.searchStatus,'verified_events');assert.ok(ev.sources.length>0);}
  console.log('PERSISTENT_V2_'+mode.toUpperCase()+'=PASS TTFT_MS='+done.ttft_ms+' TOTAL_MS='+done.total_ms);
}
JS
sudo systemctl disable "$v1"
sudo systemctl enable "$v2"
systemctl is-enabled --quiet "$v2"
systemctl is-active --quiet "$v2"
committed=1
echo 'PERSISTENT_V2=ACTIVE BOOT_AUTOSTART=ENABLED V1=STANDBY PRIVATE_SOCKET=0600 PUBLIC_TCP=NONE PWA=NOT_CONNECTED'
