# Smart Arrival Alert v1 – gated proof of concept (2026-12-04)

## Scope and status
Isolated development branch, not imported by the application, not deployed, no live push, no database changes. Existing Smart Match, Place Alert, BKK API and Notification Center remain untouched. No new dependencies, subscriptions or user-device installation.

Pilot: bus 260 towards Harsánylejtő, Bóbita utca, one explicit activation, one intended registered Android device, first confirmed approach (INCOMING_AT) or stopped (STOPPED_AT). Resolve exact directional stop ID from official static GTFS, not stop name. The numeric direction and stop ID in tests are synthetic. Optional exact trip lock. Later extend to other routes and configured time windows; do not make a recurrent rule active without express user configuration.

## Verified audit
- Supabase Edge deployments hh-bkk-live-v793-preview v27 and sho-webpush-v3 v8 are active.
- Deployed BKK function uses authenticated upstream vehicle/trip data and caches in the worker for 12.5 seconds; public normalized vehicle rows currently omit explicit current_status, current_stop_sequence, direction and service trip identity. Existence of raw GTFS fields in the BKK feed is not yet demonstrated.
- Push v3 is a generic test sender; sh9/sw.js accepts only the test push kind. Registration aggregate showed 2 enabled, previously tested devices for the target profile. Provider acceptance is not evidence that a specific phone displayed the notification. Do not send to both by default.
- Current BKK fetch is request-driven; a closed application cannot be guaranteed to generate a request. Need shared server-side poller only when rules armed; no duplicate BKK poller or per-device polling.

## Completed
Pure selectArrival evaluator and raw GTFS normalization adapter, with 25 and 11 deterministic synthetic assertions executed in isolated JavaScript. No live evidence claimed. A real authoritative service-date trip/stop/direction resolver is still required. 30-second freshness limit is a proposed pilot setting; measure observed BKK update cadence before choosing a production threshold. Never infer approach from delay, schedule or inherited protobuf enum defaults.

## STOP/GO gates
1. Read-only feed coverage: confirm the selected directional stop and service trip instance from current GTFS; measure explicit stop status/sequence, observation freshness and missed stop observations across actual 260 arrivals. If absent or too sparse, design separately validated route-progress GPS crossing fallback, not a generic circular proximity guess. No automatic late or false alert.
2. Before server changes, validate existing quota, poll cadence and cost. At a 15-second interval, a two-hour window is 480 polling cycles, with up to 2 upstream BKK feed requests per cycle if both feeds are fetched. Do not start new billing or a new always-on service. Cost target zero marginal invoice increase; not verified. Validate quota and existing cost ceiling.
3. Persist profile-scoped opt-in activation, target device, expiry and unique claim plus transactional outbox. Check profile authorization on every action and at delivery, device binding, retry TTL and disable. Atomic claim must precede delivery; distinguish push-provider acceptance from actual receipt. Use short TTL and notification tag to mitigate duplicate display, and do not claim exactly-once across external retries. Reuse existing push keys and service worker, add a separate server-generated allowlisted kind, no free-form client payload; generic lock-screen text by default (detailed text only via explicit opt-in).
4. End-to-end test: first run shadow logging on real data (no push). Confirm one actual 260 event and no wrong-direction or duplicate alerts. Then test one real notification on intended S24 Ultra while SHO is closed and phone locked; measure observation-to-display delay. Test offline/stale input, missed stop, wrong direction, cancellation, re-arm, service day, vehicle replacement, revoked access, no subscription, and worker rollback. 99% and 15–30 seconds remain quality targets, not verified claims.
5. Universal route/direction/stop chooser and one-tap opt-in only after successful live pilot. UI state: off / armed / data unavailable / sent; no stale data marked as live.

Rollback: discard isolated feature branch before integration; after integration disable flag and scheduler, expire activations, stop sends; leave original BKK and push behavior intact. No user laptop changes.

## 2026-12-04 – device and transport checkpoint
- User confirmed successful phone test notification on Zsolt's S24 Ultra. Read-only DB aggregate independently confirms one enabled Zsolt registration with a successful provider-side test timestamp (08:24:09 UTC). This does not yet verify locked-screen delivery.
- Branch contains a fixed-message, expiring, allowlisted arrival receiver in the existing SH9 service worker. Existing test kind preserved; mock worker fixtures verified rendering, invalid/expired payload rejection and old test notification. No OTA/deployment performed.
- Branch contains internal exact-device dispatch orchestration, with six synthetic gate assertions passed. The durable atomic claim, real permission/device binding adapters, scheduler and transport are still absent. No automatic push send has occurred.
- Pilot static resolver: current BKK data has 20/20 target-stop instances resolved during 17–19h over four service days; 158/166 across all hours under the conservative daytime bounds. No raw live arrival evidence yet.
- Live feed needs explicit service date, direction, stop ID, sequence and status coverage measurement. Do not start a parallel live poller or repurpose unrelated cron credentials. Existing live function exposes sanitized rows, not enough raw observations to establish these fields. No live server change or extra billing initiated.

## 10:36 CET checkpoint – shared live feed shadow adapter
- Active BKK Edge Function v27 source is exactly equal to the pre-change GitHub source. Push v8 and BKK v27 remain active and unchanged.
- Direct one-time upstream audit could not be completed: security validation blocked the invocation. No diagnostic function was deployed (verified active list), no result inferred. Existing log query did not yield matching entries for the checked interval.
- Staged a default-off, aggregate-only diagnostic hook on the existing BKK fetch path, behind HH_ARRIVAL_SHADOW_V1. No extra upstream fetch, no user or vehicle identifiers in logs, no push, no scheduler. Ten synthetic assertions passed in JS. Reproducible Node fixture added; full CI not run in this session.
- Still STOP for live activation: actual explicit status/stop/date/direction coverage and device-locked delivery not proven. Enable only via reviewed deployment of the existing function, with feature-flag rollback; do not activate a new polling service or expose credentials.

## Cloud rollback preflight checkpoint
- GitHub Actions run 47416830018: CLI v2.122.1 installed successfully; all 9 Node tests passed, including 20 static-backed simulated integrated instances. No deployment took place.
- The CLI source download step stopped before contacting the Management API because SUPABASE_ACCESS_TOKEN was unavailable. The connector does not expose a GitHub Actions secret creation or Supabase PAT issuance action. No existing secrets were read, replaced or transferred.
- Preferred next step is a read-only manual download via the authenticated Supabase dashboard, function hh-bkk-live-v793-preview, Download. Validate downloaded source against the pinned baseline, dependencies and configuration; this is not in itself proof of a successful rollback deployment. If dashboard download also fails, use a short-lived narrowly scoped read-only PAT for a dedicated cloud preflight, with separate approval for any deployment permissions. Do not copy tokens into chat or repository files. No local installation or commands required.

## Dashboard recovery archive validation – 2026-12-04
- User provided dashboard archive hh-bkk-live-v793-preview.zip (8,990 bytes). ZIP CRC integrity passes; exactly one entry source/index.ts (25,671 bytes). SHA-256 of archive: 19a20c900073f2c399f739a5ac29bf01d04f48dcb86096177fcd40249d12f7a9.
- Entrypoint SHA-256 d3351af88c6520fbc4203d007b11e2f479ea3e5cb9bf7374ad0c951e4e345f4a; Git blob c794ca3ffdbe2449080ed19acb8bdee6ce95fc90 matches both current main and pinned baseline 7475f5d22b899bb720a26a5ea076685b0a64a748 byte-for-byte. Active function metadata independently confirms v27 ACTIVE and verify_jwt=false (existing internal getUser authentication unchanged).
- Removing only the staged diagnostic import and gated logging hook from the pilot entrypoint produces exactly the baseline source. Direct dependencies are explicitly pinned (gtfs-realtime-bindings 2.2.0 and supabase-js 2.95.0). Archive contains no transitive dependency lockfile or bundled dependency snapshot. Recovery source verified; successful restoration deployment and runtime dependency equivalence not tested.
- Dashboard download resolved the source retrieval blocker, without introducing GitHub credentials. No production changes. Retain the original ZIP as rollback evidence; continue only with an explicitly bounded shadow rollout and a documented stop/restore procedure.
