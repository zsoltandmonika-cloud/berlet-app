#!/usr/bin/env bash
# One owner-local preflight, not a deployment or project activation.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH" GIT_TERMINAL_PROMPT=0
fail(){ echo "M1_OFFLINE_PREFLIGHT=HOLD $1" >&2; exit 1; }
readonly commit='b1af2b84ada86c3d646642d612ffaef312a6b627'
readonly repo="$HOME/sho-mc-dynamic.jtRHhd"
readonly rel='sh9/ask-lena/mission-control'
readonly state="$HOME/.local/state"
readonly unit='sho-mc-m1-offline-preflight-v1'
test "$(id -un)" = ubuntu && test "$HOME" = /home/ubuntu || fail OWNER_REQUIRED
test "$(git -C "$repo" rev-parse --show-toplevel)" = "$repo" || fail REPOSITORY_REQUIRED
nodebin="$(command -v node)"
export NODE_PATH="$(npm root -g)"
browserdir="$HOME/.cache/ms-playwright"
test "$nodebin" = "$HOME/.local/node/bin/node" && test "$NODE_PATH" = "$HOME/.local/node/lib/node_modules" && test -d "$browserdir" && test ! -L "$browserdir" || fail BROWSER_RUNTIME_UNVERIFIED
for u in sho-mc-dynamic-v1 sho-mc-autonomous-observer-v1.timer sho-mc-candidate-observation-v1.timer; do systemctl is-active --quiet "$u" || fail SERVICE_UNAVAILABLE; done
exec 9>"$state/sho-mc-m1-offline-preflight.lock"
flock -n 9 || fail M1_PREFLIGHT_BUSY
git -C "$repo" fetch --no-tags origin feat/sho-mc-project-dispatcher-v1 main
tmp="$(mktemp -d)"
code=''
work=''
cleanup(){
 rc=$?
 set +e
 if test -n "$code"; then sudo rm -rf -- "$code"; fi
 rm -rf "$tmp"
 if test "$rc" = 0 && test -n "$work"; then rm -rf "$work"; fi
 if test "$rc" != 0 && test -n "$work"; then echo "M1_DIAGNOSTIC_REPORT_RETAINED=$work"; fi
 exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
git -C "$repo" archive "$commit" "$rel" | tar -x -C "$tmp"
src="$tmp/$rel"
(cd "$src" && "$nodebin" --test project-dispatcher.test.mjs project-transaction.test.mjs) || fail REGRESSION_QA_FAILED
code="$(sudo mktemp -d /run/sho-mc-m1-code.XXXXXX)"
sudo chmod 755 "$code"
for f in "$src"/project-*.mjs; do
 name="$(basename "$f")"
 sudo install -o root -g root -m 644 "$f" "$code/$name"
 test "$(git hash-object "$code/$name")" = "$(git -C "$repo" rev-parse "$commit:$rel/$name")" || fail SOURCE_HASH_MISMATCH
done
work="$(mktemp -d "$state/sho-mc-m1-preflight.XXXXXX")"
install -d -m 700 "$work/input" "$work/evidence"
"$nodebin" "$code/project-m1-offline-preflight.mjs" prepare "$work" "$repo" || fail APPROVED_PLAN_PREPARATION_FAILED
# The browser subprocess cannot see the registry machine key, credentials or
# other state. Only the exact Git object store, runtime and prepared inputs.
measure_rc=0
sudo systemd-run --wait --pipe --collect --unit="$unit" --service-type=exec --uid=ubuntu --gid=ubuntu \
 --property=PrivateNetwork=yes --property=IPAddressDeny=any --property=ProtectHome=tmpfs \
 --property=ProtectSystem=strict --property=NoNewPrivileges=yes --property=PrivateTmp=yes \
 --property=ProtectKernelTunables=yes --property=ProtectKernelModules=yes --property=ProtectControlGroups=yes \
 --property=RestrictSUIDSGID=yes --property=MemoryMax=1G --property=TasksMax=256 \
 --property=RuntimeMaxSec=3h --property=UMask=0077 \
 --property="RuntimeDirectory=$unit" --property=RuntimeDirectoryMode=0700 \
 --property="BindReadOnlyPaths=$repo/.git $HOME/.local/node $browserdir $work" \
 --property="BindPaths=$work/evidence" --property="ReadWritePaths=$work/evidence" \
 --setenv="HOME=/run/$unit" --setenv="NODE_PATH=$NODE_PATH" --setenv="PLAYWRIGHT_BROWSERS_PATH=$browserdir" \
 --setenv=GIT_CONFIG_NOSYSTEM=1 --setenv=GIT_CONFIG_GLOBAL=/dev/null --setenv=GIT_NO_REPLACE_OBJECTS=1 --setenv=GIT_NO_LAZY_FETCH=1 --setenv=GIT_TERMINAL_PROMPT=0 \
 "$nodebin" "$code/project-m1-offline-preflight.mjs" measure "$work" "$repo" || measure_rc=$?
test "$measure_rc" = 0 || test "$measure_rc" = 2 || fail ISOLATED_BROWSER_EXECUTION_FAILED
verify_rc=0
"$nodebin" "$code/project-m1-offline-preflight.mjs" verify "$work" "$repo" || verify_rc=$?
test "$measure_rc" = 0 && test "$verify_rc" = 0 || fail BASELINE_FINDINGS_OR_CHANGED_PLAN
echo 'M1_OFFLINE_PREFLIGHT=PASS PROJECTS=2 REAL_BROWSER=YES ACTIVATION=DISABLED'
