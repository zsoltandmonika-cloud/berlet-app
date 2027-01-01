#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
UNIT=sho-connect-one-runtime.service
BASE=f2cb49e799f78f588bcc35c2c625d2dc7a059d8f
TARGET=d9b946bf40d9d66f236acd874c67860452c95b00
EXPECTED=0189620ec8979059606fa250b3c00e23941da69d
PID=$(systemctl show "$UNIT" -p MainPID --value)
NODE=$(sudo -n readlink -f "/proc/$PID/exe")
CWD=$(sudo -n readlink -f "/proc/$PID/cwd")
ROOT=$(git -C "$CWD" rev-parse --show-toplevel)
cd "$ROOT"
OLD=$(git rev-parse HEAD)
KEEP=sh9/connect-one/server/hosted-start.mjs
HASH=$(sha256sum "$KEEP")
FILES=(sh9/connect-one/server/gmail-read-performance.mjs sh9/connect-one/server/service.mjs sh9/connect-one/provider-read.test.mjs)
fail(){ echo "DEPLOY_BLOCKED=$1" >&2; exit 1; }
[[ "$OLD" == "$EXPECTED" ]] || fail "unexpected_active_commit:$OLD"
[[ "$CWD" == "$ROOT/sh9/connect-one/server" ]] || fail unexpected_runtime_path
[[ -x "$NODE" ]] || fail node_missing
git diff --cached --quiet || fail staged_changes
DIRTY=$(git diff --name-only)
[[ -z "$DIRTY" || "$DIRTY" == "$KEEP" ]] || fail unexpected_tracked_changes
[[ -z "$(git status --porcelain -- "${FILES[@]}")" ]] || fail target_files_modified
git cat-file -e "$BASE^{commit}" && git cat-file -e "$TARGET^{commit}" || fail candidate_missing
echo PRECHECK=PASS
STAGE=$(mktemp -d "$HOME/sho-gmail-v2.XXXXXX")
cleanup(){ cd "$ROOT"; git worktree remove --force "$STAGE" 2>/dev/null || true; }
trap cleanup EXIT
trap 'echo "DEPLOY_FAILED_LINE=$LINENO" >&2' ERR
git worktree add --detach "$STAGE" "$OLD"
git diff --binary "$BASE" "$TARGET" -- "${FILES[@]}" | git -C "$STAGE" apply --3way --index
cd "$STAGE"
git diff --cached --check
for f in "${FILES[@]}"; do "$NODE" --check "$f"; done
"$NODE" --test sh9/connect-one/provider-read.test.mjs sh9/connect-one/sync-boundary.test.mjs sh9/connect-one/server/http-auth.test.mjs sh9/connect-one/server/mail-full-send.test.mjs sh9/connect-one/server/smart-answer-runtime.test.mjs sh9/ask-lena/shared-task/selected-reply-context.test.mjs sh9/ask-lena/shared-task/reviewed-relay.test.mjs
echo REGRESSION_TESTS=PASS
git -c user.name='SHO Runtime' -c user.email='sho-runtime@localhost' commit -m 'Deploy Gmail Performance V2'
NEW=$(git rev-parse HEAD)
cd "$ROOT"
[[ "$(git rev-parse HEAD)" == "$OLD" ]] || fail active_head_changed
[[ "$(sha256sum "$KEEP")" == "$HASH" ]] || fail hosted_start_changed
git diff --cached --quiet || fail staged_changes
[[ -z "$(git status --porcelain -- "${FILES[@]}")" ]] || fail target_files_modified
git diff --quiet "$OLD" "$NEW" -- "$KEEP" || fail hosted_start_in_candidate
ready(){ for i in $(seq 1 30); do if curl -fsS --max-time 3 http://127.0.0.1:8892/connect-one/health 2>/dev/null | grep -q '"ready":true'; then return 0; fi; sleep 1; done; return 1; }
rollback(){
 rc=$?; trap - ERR; echo "ROLLBACK_START=$rc" >&2
 if [[ "$(git rev-parse HEAD)" == "$NEW" ]]; then
  if git switch --detach "$OLD" && sudo -n systemctl restart "$UNIT" && ready; then echo ROLLBACK_HEALTH=PASS; else echo ROLLBACK_HEALTH=FAIL >&2; fi
 fi
 exit "$rc"
}
trap rollback ERR
git merge --ff-only --no-autostash "$NEW"
test "$(sha256sum "$KEEP")" = "$HASH"
sudo -n systemctl restart "$UNIT"
ready
curl -fsS --max-time 10 https://sho-connect-one.duckdns.org/connect-one/health | grep -q '"ready":true'
trap - ERR
echo GMAIL_V2_BACKEND=PASS
echo HOSTED_START_PRESERVED=PASS
echo PUBLIC_HEALTH=PASS
echo "ACTIVE_COMMIT=$(git rev-parse HEAD)"
echo FRONTEND_ACTIVATED=NO
