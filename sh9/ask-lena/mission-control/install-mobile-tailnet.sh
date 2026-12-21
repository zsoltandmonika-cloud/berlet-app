#!/bin/bash
# Signed Tailscale stable packages for the existing Ubuntu 24.04 personal VM.
# No public endpoint, exit node, subnet routing or Tailscale SSH.
set -euo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(dirname "$0")"
bash prepare-mobile-runtime.sh
if ! command -v tailscale >/dev/null; then
 . /etc/os-release
 test "$ID" = ubuntu && test "$VERSION_CODENAME" = noble
 sudo install -d -m 755 /usr/share/keyrings
 curl -fsSL https://pkgs.tailscale.com/stable/ubuntu/noble.noarmor.gpg | sudo tee /usr/share/keyrings/tailscale-archive-keyring.gpg >/dev/null
 curl -fsSL https://pkgs.tailscale.com/stable/ubuntu/noble.tailscale-keyring.list | sudo tee /etc/apt/sources.list.d/tailscale.list >/dev/null
 sudo apt-get update -qq
 sudo apt-get install -y --no-install-recommends tailscale
fi
sudo systemctl enable --now tailscaled
if ! sudo tailscale status --json | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{if(JSON.parse(s).BackendState!=="Running")process.exit(1)})'; then
 echo "Complete owner login using the URL provided by Tailscale. Do not paste login links in chat."
 sudo tailscale up --accept-dns=false
fi
bash enable-private-tailnet.sh
