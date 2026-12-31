#!/usr/bin/env bash
# Execute from the existing Oracle checkout. Default is read-only preflight.
# Family schema migration, runtime role QA and signed OTA are external
# release gates; never collect administrator credentials on the runtime host.
set -Eeuo pipefail
umask 077
mode="$(printf '%s' "${1:---check}")"
target="${2:-}"
baseline=920c67cf389e29c7e5528c281845ca491bc3fd2d
unit=sho-connect-one-runtime.service
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
root="$HOME/sho-connect-one"
cd "$root"
[[ "$mode" == --check || "$mode" == --apply ]] || exit 2
[[ "$target" == bd8709285cd5dc61b0ce2510f19c0527a880eddb ]] || { echo PINNED_RELEASE_SHA_REQUIRED; exit 2; }
test -x "$node"
test -z "$(git status --porcelain --untracked-files=no)"
old="$(git rev-parse HEAD)"
[[ "$old" == "$baseline" || "$old" == "$target" ]] || { echo UNEXPECTED_BASELINE; exit 2; }
git cat-file -e "$target^{commit}"
git merge-base --is-ancestor "$baseline" "$target"
while IFS= read -r changed; do
 case "$changed" in
  sh9/connect-one/calendar-holiday.mjs|sh9/connect-one/provider-read.mjs|sh9/connect-one/provider-read.test.mjs|sh9/connect-one/server/service.mjs|sh9/connect-one/server/sql/widget-family-read-candidate.sql|sh9/connect-one/server/widget-family-read.mjs|sh9/connect-one/widget-live.mjs) ;;
  *) echo UNEXPECTED_RELEASE_SCOPE; exit 2 ;;
 esac
done < <(git diff --name-only "$baseline" "$target")
health() {
  curl --noproxy '*' -fsS --max-time 3 http://127.0.0.1:8892/connect-one/health |
    "$node" -e 'try{const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.service!=="connect-one"||r.ready!==true||r.mode!=="mail-write-pilot")process.exit(1)}catch{process.exit(1)}'
}
health
echo BASELINE_HEALTH=PASS
echo TARGET="$target"
# Check without checking out or changing the running service.
tmp="$(mktemp -d)"
trap 'git worktree remove --force "$tmp/tree" >/dev/null 2>&1 || true; rmdir "$tmp" 2>/dev/null || true' EXIT
git worktree add --detach "$tmp/tree" "$target" >/dev/null
# Oracle's sparse checkout can omit fixtures outside the runtime directory.
# Materialize the exact pinned blobs inside the disposable worktree only.
for fixture in sh9/sw.js supabase/functions/sho-connect-one-mail-push-v1/contract.mjs; do
  mkdir -p "$tmp/tree/$(dirname "$fixture")"
  git show "$target:$fixture" > "$tmp/tree/$fixture"
done
cd "$tmp/tree/sh9/connect-one"
"$node" --check server/hosted-start.mjs
"$node" --check live-page.mjs
"$node" --test account-model.test.mjs provider-read.test.mjs sync-boundary.test.mjs server/oauth-vault.test.mjs server/connection-broker.test.mjs server/oidc-verifier.test.mjs server/http-auth.test.mjs widget-model.test.mjs widget-transfer-notification.test.mjs live-client.test.mjs widget-premium-v2.test.mjs
cd "$root"
echo RELEASE_LOCAL_TESTS=PASS
if [[ "$mode" == --check ]]; then
 echo PREFLIGHT=PASS_NO_DEPLOYMENT
 exit 0
fi
# Explicit release gate file is created by the release operator only AFTER
# verifying family migration, runtime role QA, native visual QA and OTA
# signing readiness. It is not created by this script and is not a security token.
gate="$HOME/.config/sho-connect-one/build75-runtime-release-approved"
[[ -f "$gate" && "$(cat "$gate")" == "$target" ]] || { echo RELEASE_GATES_NOT_APPROVED; exit 3; }
sudo -n systemctl is-active --quiet "$unit"
backup="$HOME/.config/sho-connect-one/release-backups/$(date -u +%Y%m%dT%H%M%SZ)-$$"
mkdir -p "$backup"
printf '%s\n' "$old" > "$backup/previous-commit"
# The batch does not alter credentials or configuration files.
for f in database.env outlook.env gmail.env; do
 if [[ -f "$HOME/.config/sho-connect-one/$f" ]]; then cp -p "$HOME/.config/sho-connect-one/$f" "$backup/$f"; fi
done
rollback() {
 rc=$?
 trap - ERR
 if git switch --detach "$old" && sudo -n systemctl restart "$unit"; then
   for i in {1..20}; do if health; then echo ROLLBACK=PASS; exit "$rc"; fi; sleep 1; done
 fi
 echo ROLLBACK_HEALTH_FAILED >&2
 exit 1
}
trap rollback ERR
git switch --detach "$target"
sudo -n systemctl restart "$unit"
ready=false
for i in {1..20}; do if health; then ready=true; break; fi; sleep 1; done
[[ "$ready" == true ]]
trap - ERR
echo CONNECT_ONE_BACKEND=DEPLOYED
echo FRONTEND_AND_OTA_NOT_PUBLISHED_BY_THIS_SCRIPT
