#!/usr/bin/env bash
# Read-only preflight for a separate public Connect One HTTPS ingress.
set -eu
printf 'CONNECT_ONE_PUBLIC_PREFLIGHT\n'
printf '\n--- TCP listeners (80/443/8443/8891 only) ---\n'
ss -H -ltn '( sport = :80 or sport = :443 or sport = :8443 or sport = :8891 )'
printf '\n--- IPv4 egress address (not proof of static ingress assignment) ---\n'
curl --noproxy '*' -4 -fsS --max-time 8 https://api.ipify.org || printf 'UNAVAILABLE'
printf '\n--- Host firewall status ---\n'
if command -v ufw >/dev/null; then sudo -n ufw status || true; else printf 'UFW_NOT_INSTALLED\n'; fi
printf '\n--- Existing HTTPS services ---\n'
for svc in nginx caddy apache2 certbot.timer sho-connect-one-preview sho-native-gateway-v2 sho-mc-worker-v1 sho-mc-code-v1; do
 printf '%s: ' "$svc"; systemctl is-active "$svc" || true
done
printf '\n--- Certificate tooling ---\n'
for bin in caddy nginx certbot; do
 if command -v "$bin" >/dev/null; then "$bin" --version 2>&1 || "$bin" -v 2>&1 || true; fi
done
printf '\nPREFLIGHT=COMPLETE (NO CHANGES)\n'
