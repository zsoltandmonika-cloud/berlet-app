#!/usr/bin/env bash
# Prepare and activate ONLY the separate Connect One Gmail read-only registration.
# Existing Outlook configuration, database and proxy are untouched.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
unit=sho-connect-one-runtime.service
dir="$HOME/.config/sho-connect-one"
drop="/etc/systemd/system/$unit.d/40-connect-one-gmail.conf"
[[ "$(id -un)" == ubuntu && "$HOME" == /home/ubuntu ]]
sudo -n true
systemctl is-active --quiet "$unit"
[[ ! -e "$dir/gmail.env" && ! -L "$dir/gmail.env" ]]
sudo -n test ! -e "$drop" && sudo -n test ! -L "$drop"
"$node" --check setup-gmail.mjs
"$node" --test ../provider-read.test.mjs ../sync-boundary.test.mjs oauth-vault.test.mjs oidc-verifier.test.mjs http-auth.test.mjs
read -r -p 'Google OAuth Web client ID: ' client_id
read -r -s -p 'Google OAuth client secret (hidden): ' client_secret
printf '\n'
tmp=$(mktemp -d)
stored=0
installed=0
success=0
cleanup(){
 unset client_id client_secret
 if (( ! success )); then
  if (( installed )); then
   sudo -n rm -f "$drop"
   sudo -n systemctl daemon-reload
   sudo -n systemctl restart "$unit" || true
   echo GMAIL_DROPIN_ROLLED_BACK
  fi
  if (( stored )); then rm -f "$dir/gmail.env"; fi
  echo GMAIL_ACTIVATION_FAILED
 fi
 rm -rf -- "$tmp"
}
trap cleanup EXIT
"$node" "$PWD/setup-gmail.mjs" 3< <(printf '%s' "$client_id") 4< <(printf '%s' "$client_secret")
[[ -f "$dir/gmail.env" && ! -L "$dir/gmail.env" && "$(stat -c '%u:%a' "$dir/gmail.env")" == "$(id -u):600" ]]
stored=1
unset client_id client_secret
printf '[Service]\nEnvironmentFile=%s/gmail.env\n' "$dir" > "$tmp/gmail.conf"
sudo -n install -d -m 0755 "/etc/systemd/system/$unit.d"
sudo -n install -m 0644 "$tmp/gmail.conf" "$drop"
installed=1
sudo -n systemctl daemon-reload
sudo -n systemctl restart "$unit"
ready(){ "$node" -e 'try{const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.service!=="connect-one"||r.ready!==true||r.mode!=="read-only")process.exit(1)}catch{process.exit(1)}'; }
for i in {1..20}; do
 if curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:8892/connect-one/health 2>/dev/null | ready; then break; fi
 sleep 1
done
curl --noproxy '*' -fsS --max-time 5 http://127.0.0.1:8892/connect-one/health | ready
# Check only presence of loaded environment keys, never display their values.
pid="$(systemctl show -p MainPID --value "$unit")"
[[ "$pid" =~ ^[1-9][0-9]*$ ]]
sudo -n "$node" -e 'const e=require("fs").readFileSync("/proc/"+process.argv[1]+"/environ","utf8").split("\0");for(const k of ["CO_GMAIL_CLIENT_ID","CO_GMAIL_CLIENT_SECRET"])if(!e.some(v=>v.startsWith(k+"=")&&v.length>k.length+1))process.exit(1)' "$pid"
success=1
echo GMAIL_RUNTIME=PASS
echo OUTLOOK_CONFIG=UNCHANGED
echo GOOGLE_PROVIDER_CONSENT=NOT_TESTED
