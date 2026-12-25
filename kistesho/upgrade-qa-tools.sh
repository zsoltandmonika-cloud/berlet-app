#!/usr/bin/env bash
# Explicit owner-approved upgrade of the two installed QA tools only.
set -Eeuo pipefail
umask 077
export GIT_TERMINAL_PROMPT=0
[[ "$(id -u)" != 0 && $# == 1 && "$1" =~ ^[0-9a-f]{40}$ ]] || { echo KISTESHO_UPGRADE=HOLD_INVALID_REVISION; exit 1; }
rev="$1"
tools="$HOME/.local/share/kistesho-tools"
[[ -d "$tools" && ! -L "$tools" && -f "$tools/repository.path" ]] || exit 1
IFS= read -r repo < "$tools/repository.path"
cd "$repo"
case "$(git remote get-url origin)" in
 https://github.com/zsoltandmonika-cloud/berlet-app.git|https://github.com/zsoltandmonika-cloud/berlet-app|git@github.com:zsoltandmonika-cloud/berlet-app.git|ssh://git@github.com/zsoltandmonika-cloud/berlet-app.git) ;;
 *) echo KISTESHO_UPGRADE=HOLD_ORIGIN; exit 1 ;;
esac
git cat-file -e "$rev^{commit}"
tmp="$(mktemp -d "$tools/.qa-upgrade-XXXXXX")"
restore_timer=0
cleanup(){ if [[ "$restore_timer" == 1 ]]; then systemctl --user start kistesho-control.timer || true; fi; rm -rf "$tmp"; }
trap cleanup EXIT
for f in browser-qa.mjs control-worker.mjs; do
 git show "$rev:kistesho/$f" > "$tmp/$f"
 node --check "$tmp/$f"
done
node "$tmp/control-worker.mjs" --self-test
if systemctl --user is-active --quiet kistesho-control.timer; then
 restore_timer=1
 systemctl --user stop kistesho-control.timer
fi
if systemctl --user is-active --quiet kistesho-control.service; then echo KISTESHO_UPGRADE=HOLD_JOB_RUNNING; exit 1; fi
exec 8>"$HOME/.local/share/kistesho/sync.lock"
flock -x -w 15 8 || { echo KISTESHO_UPGRADE=HOLD_LOCK; exit 1; }
# Both files validated before replacement. Existing installation and browser packages remain.
for f in browser-qa.mjs control-worker.mjs; do
 chmod 600 "$tmp/$f"
 mv -f "$tmp/$f" "$tools/$f"
done
printf '%s\n' "$rev" > "$tools/qa-tool-revision"
flock -u 8
echo KISTESHO_UPGRADE=PASS
