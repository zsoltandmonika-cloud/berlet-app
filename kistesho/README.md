# kisteSHO — SHO Digital Twin v1

The versioned mirror uses the complete tracked client tree of the current main commit, preserving /berlet-app/sh9/ and /berlet-app/healthhub/ paths. It is not a duplicate production backend. Phase 1 is a read-only loopback browser environment: no production credentials, private data sync, live AI calls, native APK access or public endpoint.

## Owner installation

From the authorized checkout on the Oracle VM, fetch the reviewed feature branch, then run the reviewed install.sh at a pinned commit. Installation measures RAM/disk, stages the initial mirror, verifies three client entry points and enables only two user services and a five-minute sync timer. No sudo. The previous release is retained; no production service is restarted. The status includes the actual commit and whether the user systemd instance persists after logout. Do not expose port 8879 externally.

```bash
git fetch origin refs/heads/feat/kistesho-digital-twin-v1:refs/remotes/origin/feat/kistesho-digital-twin-v1
rev="$(git rev-parse refs/remotes/origin/feat/kistesho-digital-twin-v1^{commit})"
git show "$rev:kistesho/install.sh" > /tmp/kistesho-install.sh
bash -n /tmp/kistesho-install.sh && bash /tmp/kistesho-install.sh "$rev"
```

Only after installation succeeds, run browser QA:
```bash
bash "$HOME/.local/share/kistesho-tools/run-qa.sh"
```
Requires an existing compatible Playwright (routeWebSocket support) and Chromium/browser runtime. If the repository cannot resolve Playwright, set KISTESHO_PLAYWRIGHT_MODULE to the existing approved absolute module location. Screenshots, labels and reports remain owner-local under ~/.local/state/kistesho/qa. Do not publish these artifacts to the public repository. Network requests outside the loopback origin are blocked by the test runner; service workers and WebSocket connections are disabled. The browser runner enumerates known module entry points, links and static onclick routes, using sequential desktop/mobile contexts. Profile fragments are requested, not proof of actual profile switching. Login-dependent pages may not render their normal view until synthetic fixtures are integrated. The browser report is inventory/screenshot QA, not proof of full functional parity. Actual AI test runner, Mission Control trigger/result bridge, synthetic authenticated backend and built-in browser recovery are subsequent stages.

## Operations

```bash
systemctl --user status kistesho-mirror.service kistesho-sync.timer --no-pager
systemctl --user start kistesho-sync.service
curl -fsS http://127.0.0.1:8879/__kistesho/status
```

Stop just the mirror:
```bash
systemctl --user disable --now kistesho-sync.timer kistesho-mirror.service
```
This leaves the private local files in place. If user linger is disabled, automatic operation after logout is not established; do not enable linger or modify the existing Mission Control services without the owner's approval.


## Autonomous QA control bridge v1

The owner-local worker uses the existing enrolled Mission Control Ed25519 machine key, with a separate signature domain, timestamp and replay-protected nonce. The key is not copied, printed or transferred. Only the two fixed actions `latest_report` and `qa_inventory` are accepted; no remote shell, arbitrary arguments, production writes or AI calls. A single queued or running job per owner is permitted, with an expiring lease. The database control tables have RLS enabled, no anonymous/authenticated grants, and a service-role-only exchange function. The endpoint must validate the signature before accessing the database. Only numeric results, public routes, fixed view identifiers, and release/run identifiers are returned; page text, labels, screenshots and secrets stay on Oracle. The browser inventory does not yet test signed-in application interactions, and image retrieval is not part of this phase.

After the mirror and Playwright are installed, use the reviewed pinned revision of `install-control.sh` from the existing repository. The installer syntax-checks and self-tests the worker, starts a signed exchange, and enables the owner-local timer. No production service is modified. The bridge polls every minute when idle. Stop it with `systemctl --user disable --now kistesho-control.timer`. If a test is running, `systemctl --user stop kistesho-control.service` stops its local process group; the job lease will expire rather than being silently re-run.

Deployment of the database and Edge Function is separate from repository publication. A successful authenticated heartbeat plus a completed report job is required for end-to-end acceptance.
