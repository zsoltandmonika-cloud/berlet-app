# Smart Arrival Universal · release closure

Status: **Pilot milestone closed; implementation frozen.** This closes the bounded 17/19 Android notification pilot, not the wider HealthHub/SHO repository QA.

## Released components

- GitHub main release commit: `1810fd835a45bd393cda19aa0924c659af8f6c69`
- Supabase Edge Function: `hh-bkk-live-v793-preview`, version 36
- Database migration: `20261205090929_sho_arrival_control_bounded_tram_v2`
- Notification Center: Pilot UI v6
- Service Worker: distinct `sho-arrival-tram-v1` payload and capability handshake
- Scope: Zsolt profile only; 17 Savoya Park direction (direction 1) and 19 Kelenföld direction (direction 0); Váradi utca F00590; arrival-only; one-shot; bounded expiry 2026-12-05 13:00 Europe/Budapest.

The legacy 260 control RPC and `sho-arrival-v1` push payload remain unchanged. The shared background tick handles bus and tram batches independently and isolates resolver failure by mode.

## Verified evidence · 2026-12-05

1. Read-only live shadow identified 17 and 19 at the exact Váradi utca stop and direction. Earlier shadow sample totals were 179/185 resolved records for 17 and 134/138 for 19 across 20 observations; these are record observations, not unique vehicles.
2. Both tram activations were created successfully and independently.
3. Server event times:
   - 17: observed 12:22:37 CET; state `provider-accepted`.
   - 19: observed 12:26:56 CET; state `provider-accepted`.
4. The user confirmed that both Android notifications physically arrived.
5. The 15-second database scheduler recorded 32 successful ticks and 0 failed ticks during the observed pilot window. Once no armed activation remained, the scheduler self-unscheduled.
6. Final database read: 0 live armed activations; 0 active Smart Arrival cron jobs; both tram rows terminal at `provider-accepted`. No test activation was left running.
7. Authorization check: anon cannot execute the public v2 control RPC or select the activation table. Direct table reads are denied to anon and authenticated; the server role performs background reads. The authenticated RPC remains profile- and device-bound.

## Targeted test evidence

- Mixed bus/tram background tick: 31 targeted checks passed in the development harness.
- Notification Center pilot scope/window: 9 checks passed.
- Service Worker capability and push routing simulation: 6 checks passed.
- Database scope, retry, conflict, isolation and rollback: 16 transactional checks reported PASS; test rows were rolled back.
- Focused BKK live-map workflow: passed.
- End-to-end Android push: both 17 and 19 confirmed by the user and matched to server `provider-accepted` records.

## Explicitly not claimed

- Physical arrival accuracy during normal, non-replacement tram service has not yet been revalidated. The pilot ran while the user reported tram replacement service.
- A locked-screen / app-closed Android test has not been separately confirmed in the evidence available for this closure.
- The entire repository CI is not green: the HealthHub Level 3 Guard failed in the separate Universal BKK favorites/watchlist check, and the SH9 installable-PWA QA failed in its broader manifest/icon/cache/navigation suite. These remain separate QA items; no unrelated modules were changed as part of this closure.
- Supabase project-wide advisor findings remain outside this scoped release; no global schema, security or performance cleanup was attempted.

## Stabilization decision

- No further feature work or route expansion in this release.
- Keep the 260 path intact.
- Do not extend the tram pilot expiry or create a permanent schedule without a separate reviewed change.
- Next acceptance check, when normal tram service is restored: one real 17 arrival and one real 19 arrival at F00590 with the app backgrounded/phone locked, then inspect the server event and device notification together.
- Any future modification requires a separate change, focused tests, regression review and rollback plan.

## Rollback notes

The bounded tram rules are time-limited and terminal after provider acceptance. If a rollback is required before changing source, first cancel any still-armed tram activations. Revert the Notification Center and Service Worker tram branch, revoke authenticated execute on `sho_arrival_control_v2`, and restore the prior Edge source. Do not remove or rewrite valid 260 activation records.
