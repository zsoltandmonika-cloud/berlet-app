#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
tools="$HOME/.local/share/kistesho-tools"
IFS= read -r repo < "$tools/repository.path"
exec /usr/bin/python3 "$tools/mirror.py" sync "$repo"
