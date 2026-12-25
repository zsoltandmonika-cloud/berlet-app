#!/usr/bin/env bash
# Install only owner-local kisteSHO services; no sudo and no production services touched.
set -Eeuo pipefail
umask 077
export GIT_TERMINAL_PROMPT=0
fail(){ printf 'KISTESHO=HOLD %s\n' "$1" >&2; exit 1; }
[[ "$(id -u)" != 0 ]] || fail RUN_AS_OWNER
[[ $# == 1 && "$1" =~ ^[0-9a-f]{40}$ ]] || fail PINNED_COMMIT_REQUIRED
revision="$1"
repo="$(git rev-parse --show-toplevel)" || fail REPOSITORY_REQUIRED
git cat-file -e "$revision^{commit}" || fail REVISION_MISSING
case "$(git remote get-url origin)" in
  https://github.com/zsoltandmonika-cloud/berlet-app.git|https://github.com/zsoltandmonika-cloud/berlet-app|git@github.com:zsoltandmonika-cloud/berlet-app.git|ssh://git@github.com/zsoltandmonika-cloud/berlet-app.git) ;;
  *) fail ORIGIN_MISMATCH ;;
esac
command -v python3 >/dev/null || fail PYTHON_REQUIRED
python3 -c 'import sys; assert sys.version_info >= (3,12)' || fail PYTHON_312_REQUIRED
command -v curl >/dev/null || fail CURL_REQUIRED
systemctl --user show-environment >/dev/null 2>&1 || fail USER_SYSTEMD_UNAVAILABLE
tools="$HOME/.local/share/kistesho-tools"
state="$HOME/.local/state/kistesho"
units="$HOME/.config/systemd/user"
mkdir -p "$tools" "$state" "$units"
[[ ! -L "$tools" && ! -L "$state" && ! -L "$units" ]] || fail UNEXPECTED_SYMLINK
tmp="$(mktemp -d "$tools/.stage-XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
for file in mirror.py browser-qa.mjs sync-local.sh run-qa.sh; do
  git show "$revision:kistesho/$file" > "$tmp/$file" || fail SOURCE_MISSING
done
python3 -m py_compile "$tmp/mirror.py" || fail PYTHON_SYNTAX
bash -n "$tmp/sync-local.sh" "$tmp/run-qa.sh" || fail SHELL_SYNTAX
if command -v node >/dev/null; then node --check "$tmp/browser-qa.mjs" || fail NODE_SYNTAX; fi
python3 "$tmp/mirror.py" audit | tee "$state/audit.json"
# The initial mirror is staged before touching any existing service.
python3 "$tmp/mirror.py" sync "$repo" | tee "$state/install-release.json"
for file in mirror.py browser-qa.mjs sync-local.sh run-qa.sh; do
  install -m 600 "$tmp/$file" "$tools/$file"
done
printf '%s\n' "$repo" > "$tools/repository.path"
printf '%s\n' "$revision" > "$tools/tool-revision"
cat > "$tmp/kistesho-mirror.service" <<'UNIT'
[Unit]
Description=kisteSHO isolated loopback client mirror
[Service]
Type=simple
ExecStart=/usr/bin/python3 %h/.local/share/kistesho-tools/mirror.py serve
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true
[Install]
WantedBy=default.target
UNIT
cat > "$tmp/kistesho-sync.service" <<'UNIT'
[Unit]
Description=kisteSHO atomic main client sync
[Service]
Type=oneshot
ExecStart=/bin/bash %h/.local/share/kistesho-tools/sync-local.sh
TimeoutStartSec=600
UMask=0077
NoNewPrivileges=true
UNIT
cat > "$tmp/kistesho-sync.timer" <<'UNIT'
[Unit]
Description=kisteSHO automatic client sync
[Timer]
OnStartupSec=90s
OnUnitInactiveSec=5min
AccuracySec=30s
[Install]
WantedBy=timers.target
UNIT
for unit in kistesho-mirror.service kistesho-sync.service kistesho-sync.timer; do
  install -m 600 "$tmp/$unit" "$units/$unit"
done
systemctl --user daemon-reload
systemctl --user enable --now kistesho-mirror.service
systemctl --user restart kistesho-mirror.service
for i in 1 2 3 4 5; do
  if curl --fail --silent --max-time 3 http://127.0.0.1:8879/__kistesho/status > "$state/status.json"; then break; fi
  sleep 1
done
python3 - "$state/status.json" <<'PY' || fail MIRROR_HEALTH_CHECK_FAILED
import json,sys
d=json.load(open(sys.argv[1]))
assert d["schema"]=="kistesho.release/1" and len(d["commit"])==40
PY
for entry in sh9/ healthhub/ sh9/ask-lena/; do
  curl --fail --silent --max-time 10 "http://127.0.0.1:8879/berlet-app/$entry" -o /dev/null || fail CLIENT_ENTRYPOINT_FAILED
done
systemctl --user enable --now kistesho-sync.timer
cat "$state/status.json"
printf '\nKISTESHO=MIRROR_ACTIVE\n'
printf 'USER_LINGER=%s\n' "$(loginctl show-user "$(id -un)" -p Linger --value 2>/dev/null || true)"
printf 'QA_RUNNER=%s\n' "$tools/run-qa.sh"
printf 'QA_BROWSER_EXECUTION=NOT_STARTED\n'
