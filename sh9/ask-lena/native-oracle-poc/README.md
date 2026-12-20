# SHO Native Oracle PoC — isolated, not production
Status: adapter synthetic regression PASS (Node 22 local sandbox, Git blobs 6636232aa5e95c52903a90a478e74b23daa0a0f7 and 6066ce2904752a5c7440a5a11515202439871c0e). Oracle Node 24/systemd integration and live SIWC still HOLD.

## VM preflight
Prerequisites: existing SSH access as ubuntu, audited SIWC DevKit built under ~/sign-in-with-chatgpt-devkit, existing ~/.config/sho-runtime/host-id. Copy this directory from the dedicated PoC branch to ~/sho-native-oracle-poc after reviewing files. Do not copy Windows credential/host files as-is.

As ubuntu, run node --test ~/sho-native-oracle-poc/credential-encryption.test.mjs. Then provision the service credential exactly once:
```bash
sudo install -d -m 0700 /etc/credstore.encrypted
sudo sh -c 'umask 077; p=/etc/credstore.encrypted/sho-siwc-key; if [ ! -e "$p" ]; then head -c 32 /dev/urandom | systemd-creds encrypt --with-key=host --name=sho-siwc-key - "$p"; fi'
sudo systemd-run --wait --pipe --collect \
  --property=User=ubuntu \
  --property=NoNewPrivileges=yes \
  --property=LoadCredentialEncrypted=sho-siwc-key:/etc/credstore.encrypted/sho-siwc-key \
  /home/ubuntu/.local/node/bin/node /home/ubuntu/sho-native-oracle-poc/oracle-preflight.mjs
```
Expected without imported state: HOST_ID=READY SDK=READY ENCRYPTION=READY, SESSION=disconnected PLAN_SHARING=DISABLED; exit 2 is intentional HOLD. No public listener, no sign-in, no AI request. The runtime key must not be overwritten or shared.

## Authentication gate
Use the official OpenAI self-hosted VM procedure: https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms
Complete OAuth locally for the same selected registration; move only its protected credential state via SSH, re-encrypt using the VM's OS-backed provider, preserve the VM's chatgpt-host.json, and let the VM alone own refreshes. Existing Windows DPAPI ciphertext cannot be copied directly. A reviewed migration implementation and explicit owner authorization are still required; no export or migration mechanism is included here. Do not copy tokens to logs, chats, git, or shell history. Host-specific usage attribution/revocation is not yet available per OpenAI's documentation. No paid API fallback.

After authenticated state has been safely imported and the VM is the sole refresher, the same command with --live appended to the script arguments performs one public synthetic AI smoke test. Keep QA HOLD until actual VM logs establish PASS. No PWA changes, deployment, or Mission Control migration is authorized by this PoC.
