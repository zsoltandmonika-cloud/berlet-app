#!/usr/bin/env bash
# Installs only the isolated, pinned SHO PoC. No tokens, OAuth, or AI calls.
set -euo pipefail
umask 077
[[ $(id -un) == ubuntu && $HOME == /home/ubuntu ]] || { echo 'Run as ubuntu on the SHO VM'; exit 1; }
node="$HOME/.local/node/bin/node"
sdk="$HOME/sign-in-with-chatgpt-devkit"
target="$HOME/sho-native-oracle-poc"
[[ -x $node && -f $sdk/packages/local/dist/index.js && -s $HOME/.config/sho-runtime/host-id ]] || { echo 'PREREQUISITES=HOLD'; exit 1; }
base='https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/5a02e6832c9e39dec79338099f7fb80701f9a2f4/sh9/ask-lena/native-oracle-poc'
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
fetch() {
  local name=$1 hash=$2
  curl --proto '=https' --tlsv1.2 --fail --silent --show-error --location --max-time 60 "$base/$name" -o "$tmp/$name"
  [[ $(git hash-object "$tmp/$name") == "$hash" ]] || { echo 'INTEGRITY=FAIL'; exit 1; }
}
fetch credential-encryption.mjs 6636232aa5e95c52903a90a478e74b23daa0a0f7
fetch credential-encryption.test.mjs 6066ce2904752a5c7440a5a11515202439871c0e
fetch oracle-preflight.mjs 69248d284461ed26fed648869ac24387aa63d426
"$node" --test "$tmp/credential-encryption.test.mjs"
"$node" --check "$tmp/oracle-preflight.mjs"
[[ ! -L $target ]] || { echo 'TARGET=HOLD'; exit 1; }
mkdir -p -m 700 "$target"
chmod 700 "$target"
for name in credential-encryption.mjs credential-encryption.test.mjs oracle-preflight.mjs; do
  if [[ -e $target/$name || -L $target/$name ]]; then
    [[ -f $target/$name && ! -L $target/$name ]] && cmp -s "$tmp/$name" "$target/$name" || { echo 'EXISTING_FILE=HOLD'; exit 1; }
  else
    install -m 600 "$tmp/$name" "$target/$name"
  fi
done
sudo install -d -m 0700 /etc/credstore.encrypted
sudo flock /etc/credstore.encrypted/.sho-siwc-key.lock bash -c 'set -euo pipefail; umask 077; p=/etc/credstore.encrypted/sho-siwc-key; if [[ -e $p || -L $p ]]; then [[ -f $p && ! -L $p ]]; else d=$(mktemp -d /etc/credstore.encrypted/.sho-key.XXXXXX); trap '\''rm -rf -- "$d"'\'' EXIT; head -c 32 /dev/urandom | systemd-creds encrypt --with-key=host --name=sho-siwc-key - "$d/key"; install -m 600 "$d/key" "$p"; fi'
set +e
output=$(sudo systemd-run --wait --pipe --collect --property=User=ubuntu --property=NoNewPrivileges=yes --property=LoadCredentialEncrypted=sho-siwc-key:/etc/credstore.encrypted/sho-siwc-key --setenv=HOME=/home/ubuntu "$node" "$target/oracle-preflight.mjs" 2>&1)
rc=$?
set -e
printf '%s\n' "$output"
if [[ $rc == 2 ]] && grep -Fxq 'HOST_ID=READY SDK=READY ENCRYPTION=READY' <<< "$output" && grep -Fxq 'SESSION=disconnected PLAN_SHARING=DISABLED' <<< "$output"; then
  echo 'VM_PREFLIGHT=PASS AUTHENTICATION=HOLD NO_AI_CALLS'
  exit 0
fi
if [[ $rc == 0 ]] && grep -Fxq 'HOST_ID=READY SDK=READY ENCRYPTION=READY' <<< "$output" && grep -Fxq 'SESSION=connected PLAN_SHARING=ENABLED' <<< "$output"; then
  echo 'VM_PREFLIGHT=PASS SESSION=CONNECTED LIVE_TEST=NOT_RUN'
  exit 0
fi
echo 'VM_PREFLIGHT=HOLD'
exit 1
