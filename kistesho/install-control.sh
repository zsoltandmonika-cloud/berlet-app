#!/usr/bin/env bash
# Owner-local signed QA bridge. No root, no production service changes.
set -Eeuo pipefail
umask 077
export GIT_TERMINAL_PROMPT=0
[[ "$(id -u)" != 0 && $# == 1 && "$1" =~ ^[0-9a-f]{40}$ ]] || { echo KISTESHO_CONTROL=HOLD_INVALID_INSTALL; exit 1; }
rev="$1"
case "$(git remote get-url origin)" in
 https://github.com/zsoltandmonika-cloud/berlet-app.git|https://github.com/zsoltandmonika-cloud/berlet-app|git@github.com:zsoltandmonika-cloud/berlet-app.git|ssh://git@github.com/zsoltandmonika-cloud/berlet-app.git) ;;
 *) echo KISTESHO_CONTROL=HOLD_ORIGIN; exit 1 ;;
esac
key="$HOME/.config/sho-mc-project-reader/identity.pem"
[[ -f "$key" && ! -L "$key" ]] || { echo KISTESHO_CONTROL=HOLD_MACHINE_KEY_MISSING; exit 1; }
tools="$HOME/.local/share/kistesho-tools"
units="$HOME/.config/systemd/user"
[[ -f "$tools/run-qa.sh" && -d "$HOME/.local/share/kistesho-browser/node_modules/playwright" ]] || { echo KISTESHO_CONTROL=HOLD_BROWSER_REQUIRED; exit 1; }
systemctl --user is-active --quiet kistesho-mirror.service
node="$(command -v node)"
[[ "$node" == /* && -x "$node" && "$node" != *" "* ]] || exit 1
tmp="$(mktemp -d "$tools/.control-XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
git show "$rev:kistesho/control-worker.mjs" > "$tmp/control-worker.mjs"
"$node" --check "$tmp/control-worker.mjs"
"$node" "$tmp/control-worker.mjs" --self-test
install -m 600 "$tmp/control-worker.mjs" "$tools/control-worker.mjs"
mkdir -p "$units"
cat > "$tmp/kistesho-control.service" <<UNIT
[Unit]
Description=kisteSHO signed owner-local QA worker
After=kistesho-mirror.service
[Service]
Type=oneshot
ExecStart=$node %h/.local/share/kistesho-tools/control-worker.mjs
TimeoutStartSec=31min
Nice=10
MemoryHigh=500M
MemoryMax=800M
MemorySwapMax=1G
UMask=0077
NoNewPrivileges=true
KillMode=control-group
UNIT
cat > "$tmp/kistesho-control.timer" <<'UNIT'
[Unit]
Description=kisteSHO authenticated control polling
[Timer]
OnStartupSec=10s
OnUnitInactiveSec=60s
AccuracySec=5s
[Install]
WantedBy=timers.target
UNIT
install -m 600 "$tmp/kistesho-control.service" "$units/kistesho-control.service"
install -m 600 "$tmp/kistesho-control.timer" "$units/kistesho-control.timer"
systemctl --user daemon-reload
systemctl --user start kistesho-control.service
systemctl --user enable --now kistesho-control.timer
systemctl --user is-active kistesho-control.timer
echo KISTESHO_CONTROL=ACTIVE
journalctl --user -u kistesho-control.service -n 8 --no-pager -o cat
