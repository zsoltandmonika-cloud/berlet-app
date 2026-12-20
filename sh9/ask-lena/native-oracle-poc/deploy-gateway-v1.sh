#!/usr/bin/env bash
# Install the owner-only pilot and run one explicit synthetic live check.
set -euo pipefail
umask 077
[[ $(id -un) == ubuntu && $HOME == /home/ubuntu ]] || { echo 'USER=HOLD'; exit 1; }
node="$HOME/.local/node/bin/node"
parent="$HOME/sho-native-oracle-poc"
target="$parent/gateway-v1"
unit=sho-native-gateway.service
unitpath="/etc/systemd/system/$unit"
sock=/run/sho-native-gateway/gateway.sock
[[ -x $node && -d $HOME/.config/sho-runtime/siwc && -f $parent/credential-encryption.mjs && ! -L $parent/credential-encryption.mjs ]] || { echo 'PREREQUISITES=HOLD'; exit 1; }
[[ $(git hash-object "$parent/credential-encryption.mjs") == 6636232aa5e95c52903a90a478e74b23daa0a0f7 ]] || { echo 'ADAPTER_INTEGRITY=HOLD'; exit 1; }
base='https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/00d3da8bf65d1fdde74faa1da7d4af0076e37f28/sh9/ask-lena/native-oracle-poc'
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
fetch() {
  local name=$1 hash=$2
  curl --proto '=https' --tlsv1.2 --fail --silent --show-error --location --max-time 60 "$base/$name" -o "$tmp/$name"
  [[ $(git hash-object "$tmp/$name") == "$hash" ]] || { echo 'INTEGRITY=FAIL'; exit 1; }
}
fetch gateway-core.mjs e03e9aeae13acfeadfd498cb3b8ec4a0bd0917f0
fetch gateway-core.test.mjs 4e22987f071a76cda0c76f137504e3cf94ca4d35
fetch gateway-service.mjs 9249103d835443437bc47a34e3a6866d42a95971
fetch sho-native-gateway.service b704f60492a4b1731ba7c41b2ad73a39a7120bf7
"$node" --test "$tmp/gateway-core.test.mjs"
"$node" --check "$tmp/gateway-service.mjs"
[[ ! -L $target ]] || { echo 'TARGET=HOLD'; exit 1; }
mkdir -p -m 700 "$target"
chmod 700 "$target"
for name in gateway-core.mjs gateway-core.test.mjs gateway-service.mjs; do
  if [[ -e $target/$name || -L $target/$name ]]; then
    [[ -f $target/$name && ! -L $target/$name ]] && cmp -s "$tmp/$name" "$target/$name" || { echo 'EXISTING_FILE=HOLD'; exit 1; }
  else
    install -m 600 "$tmp/$name" "$target/$name"
  fi
done
sudo systemd-analyze verify "$tmp/$unit"
if sudo test -e "$unitpath" || sudo test -L "$unitpath"; then
  sudo test ! -L "$unitpath" && sudo cmp -s "$tmp/$unit" "$unitpath" || { echo 'EXISTING_UNIT=HOLD'; exit 1; }
else
  sudo install -o root -g root -m 644 "$tmp/$unit" "$unitpath"
fi
sudo systemctl daemon-reload
sudo systemctl start "$unit"
ready=false
for i in {1..20}; do
  if [[ -S $sock ]] && curl --silent --fail --max-time 2 --unix-socket "$sock" http://localhost/health | grep -q '"status":"ready"'; then ready=true; break; fi
  sleep 1
done
if [[ $ready != true ]] || ! systemctl is-active --quiet "$unit"; then
  echo 'GATEWAY_SERVICE=HOLD'
  sudo journalctl -u "$unit" -n 15 --no-pager
  exit 1
fi
[[ $(stat -c '%a:%U' "$sock") == 600:ubuntu && $(stat -c '%a:%U' "$(dirname "$sock")") == 700:ubuntu ]] || { echo 'SOCKET_PERMISSIONS=HOLD'; sudo systemctl stop "$unit"; exit 1; }
echo 'GATEWAY_SERVICE=ACTIVE PRIVATE_SOCKET=0600'
# Exactly one live synthetic text request. No fallback or automatic retry.
curl --fail --silent --show-error --max-time 100 --unix-socket "$sock" \
  -H 'Content-Type: application/json' --data '{"prompt":"Reply with exactly SHO_GATEWAY_OK and no other text."}' \
  http://localhost/v1/stream > "$tmp/stream.ndjson"
"$node" --input-type=module - "$tmp/stream.ndjson" <<'JS'
import { readFileSync } from 'node:fs';
const events=readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse);
const done=events.pop();
if(done?.type!=='done'||!events.length||events.some(x=>x.type!=='delta'||typeof x.text!=='string'))throw Error('STREAM=HOLD');
const answer=events.map(x=>x.text).join('');
if(answer.trim()!=='SHO_GATEWAY_OK'||answer.length!==done.chars||!Number.isFinite(done.ttft_ms)||!Number.isFinite(done.total_ms))throw Error('STREAM=HOLD');
console.log('PERSISTENT_GATEWAY_LIVE=PASS DELTAS='+events.length+' TTFT_MS='+done.ttft_ms+' TOTAL_MS='+done.total_ms);
JS
sudo systemctl enable "$unit"
systemctl is-enabled --quiet "$unit"
echo 'BOOT_AUTOSTART=ENABLED PUBLIC_TCP_PORT=NONE PWA=NOT_CONNECTED'
