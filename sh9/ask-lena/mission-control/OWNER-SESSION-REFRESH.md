# Oracle owner-session refresh · deployment handoff

## Why this change exists

The owner-local dynamic service was previously installed from
**fc0064523486051b5fd70e45ccc3534213f34990** and its server blob was
**51b60676084b3aefe8aace6af78ea7e5eb8e0eff**. That version imposed a hard
12-session cap and did not renew active sessions.

The already owner-approved candidate changes exactly one file:
- Server fix commit: **86c77bd7983077ff0501227977ceb653031dd137**
- Candidate server blob: **3d448b2fbf3a79c2cdd05b4222f1ee4bcf343fe0**
- Candidate branch head: **efeebd83e69fe35819517ecb88bd69e004a11d29**
- Behavior: idle-session renewal plus bounded LRU reclamation at 128 entries.
- Existing exact Tailscale owner, HTTPS, host, origin, private Unix socket,
  CORS and bearer-session checks are retained.

The compare from the installed baseline to the server-fix commit contains one
modified file only. Candidate QA run **50756264113** completed successfully,
including the authenticated private-browser smoke with synthetic inference.
That CI result is not proof of installation on the Oracle VM.

## Deployment helper

Run on the Oracle VM as ubuntu, from the existing repository checkout root:

    bash sh9/ask-lena/mission-control/deploy-owner-session-fix.sh

The helper:
1. Requires the installed server blob to match the exact known baseline, or
   reports ALREADY_CURRENT if the exact candidate is already installed.
2. Fetches the pinned candidate branch without checking it out.
3. Verifies both candidate file hashes and runs the candidate HTTP/session tests
   in a temporary directory against the installed dependencies.
4. Refuses to proceed if a mission is running/paused, the private socket,
   tailnet/PWA drop-ins, service environment, or Serve/Funnel scope is unexpected.
5. Saves a mode-0600 backup, replaces only personal-mission-server.mjs,
   restarts only sho-mc-dynamic-v1.service, and automatically restores the
   backup if post-deployment checks fail.
6. Verifies loopback auth, the private PWA CORS preflight and bearer gate.
   It does not create a login session or expose environment values.

No credentials, cookies, tokens or credential files are printed. No AI/Codex
request, inference, extra cost, mission start, PWA login, other service restart,
or production GitHub deployment is performed.

## Remaining live verification

After the helper reports SESSION_FIX=DEPLOYED or SESSION_FIX=ALREADY_CURRENT,
the owner must open the existing SHO Mission Control PWA while connected to
the same Tailscale account and use **Csatlakozás · Tailscale**. That is the
actual browser owner-login test. Confirm the missions list loads, then test
reconnect after closing/reopening the PWA. Do not treat the local Unix-socket
CORS fixture or synthetic CI browser smoke as live owner UAT.

This fix only stabilizes the owner session. It does not enable the missing
multi-file UI executor and does not change MC-002/MC-003 from draft.
