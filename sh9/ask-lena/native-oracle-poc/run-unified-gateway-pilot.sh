#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$HOME/sho-native-oracle-poc"
base=https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/7d8fe8267ec50e72caf8dfd1cb5b020cd00e51ac/sh9/ask-lena/native-oracle-poc/
stage=$(mktemp -d "$PWD/.unified-gateway-pilot.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
node="$HOME/.local/node/bin/node"
fetch(){
  curl -fsSL --retry 2 --max-time 60 "$base$1" -o "$stage/$1"
  test "$(git hash-object "$stage/$1")" = "$2"
  "$node" --check "$stage/$1"
}
fetch unified-gateway-core.mjs b778e019fa4affc4696ded98c480318224e17022
fetch unified-gateway-core.test.mjs 7b3c0ee45873d93476b3ea21ff646f41ef214861
fetch unified-sdk-adapter.mjs 89273975357c7ea4613a9fe3e5f1c8fd61e4e5dd
fetch unified-gateway-live-pilot.mjs f0c90174bee43f4f3e87f88ba656f001349c2a4b
"$node" --test "$stage/unified-gateway-core.test.mjs"
if systemctl is-active --quiet sho-native-gateway.service; then
  curl -fsS --max-time 5 --unix-socket /run/sho-native-gateway/gateway.sock http://localhost/health | "$node" -e 'let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{const r=JSON.parse(s);if(r.status!=="ready"||r.busy!==false)process.exitCode=1;});'
fi
sudo systemd-run --wait --pipe --collect --property=User=ubuntu --property=NoNewPrivileges=yes --property=RuntimeMaxSec=480 --property=LoadCredentialEncrypted=sho-siwc-key:/etc/credstore.encrypted/sho-siwc-key --setenv=HOME=/home/ubuntu "$node" "$stage/unified-gateway-live-pilot.mjs"
printf '%s\n' 'PILOT_COMPLETE=YES PRODUCTION_SERVICE_UNCHANGED=YES'
