# Mission Control — persistent runtime deployment gate

2026-12-20 · R1/R2 / CR-020, CR-023, CR-024.

## Verified baseline and boundary
- The owner previously completed a local SIWC plan-usage inference test. This is evidence for that local request only, not for a hosted runtime or continuous execution.
- Current scheduled ChatGPT fallback is hourly. No attached persistent host or verified remote connection is available in this implementation session. Do not represent an interval preference as an effective runtime schedule.
- Chat data schema, readiness and realtime publication are deployed, channels closed. Client candidate QA passed with synthetic fixtures; real owner/agent/device round trip not yet proven.
- No paid API, credit purchases, new billable hosting, Puter, token extraction, or fallback to an API key.

## Supported deployment target
Owner-controlled, existing Windows host for a bounded pilot, or a separately verified zero-incremental-cost self-hosted VM for 24/7 operation. A VM must be reachable and its cost/limits verified before provisioning or running workloads. Do not use shared hosted services as though they are self-hosted. Official SIWC overview and VM instructions:
- https://developers.openai.com/siwc/token-sharing-open-source
- https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms
- https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions
- https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server

## Activation sequence
1. Establish owner-authorized host access, with local tools or SSH. No credentials in chat, git, browser storage or logs. For a VM, persist a distinct opaque host ID; complete official OAuth locally and transfer only the selected SIWC registration over the documented secure path. VM owns its token refresh; do not race refreshes across hosts.
2. On the target, run a harmless bounded inference using the authorized ChatGPT plan. Check actual completion, not just a model catalog, and confirm plan/credit policy and no API-key fallback. Fail closed on missing permission, usage limits, expired consent or unknown billing. Record redacted evidence and measured duration privately.
3. Connect a dedicated least-privilege worker identity to the private durable mission queue. Implement atomic leased claim, fencing, command acknowledgment, idempotency, crash recovery and bounded retry. Do not grant the worker unrestricted health database credentials.
4. Implement requested interval (5/10/15/20/30/60, default 15) and persistent event-driven scheduling on the target. Acknowledge actual applied mode and interval; idle waits, no busy loop. Persist owner commands for pause/resume/stop, enforce them at safe task boundaries; rollback only to an independently verified authorized version, never automatic destructive production changes.
5. First MC-002 bounded real iteration: acquire lease, create scoped candidate, independent QA, persist evidence and elapsed intervals. Repeat for three consecutive authorized iterations without user trigger; verify actual worker/CI activity and device sync. MC-003 implementation remains gated by pilot evidence.
6. For chat, authenticate the actual owner, test one real send with a genuine agent answer and readback on mobile/desktop. Enable channels only after release gate; heartbeat expiry closes send. ChatGPT native history is not mirrored. No simulated answers.
7. Deploy production only after release gates. Keep hourly fallback until handover is verified; fence duplicate execution between fallback and own runtime. Never report LIVE from a commit, fixture or configuration alone.

## Current blocker
A persistent host connection is missing. Do not repeat the successful local sign-in just to produce more evidence. Establish the target host and perform step 2 there. No further visual changes needed for this prerequisite.
