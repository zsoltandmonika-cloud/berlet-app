# Smart Departure Background Intelligence — candidate
Status: staged code only; no production changes.
## Implemented
- Worker for fixed BKK departure or road travel estimate; 10-minute arrival buffer; exact BKK departure preserved.
- Default-off 60-second scheduler, bounded batch, non-overlapping ticks, cancellation and shutdown.
- Private PostgreSQL candidate state with RLS and broker-only access, atomic revision compare, one-time per-event/device receipt, global UTC daily probe budget and pruning.
- Initial policy: max 4 traffic probes per plan; min 15-minute spacing; start monitoring 90 minutes before event or 15 minutes before planned departure, whichever is earlier. Default 8 probes/day across the candidate worker; configurable 0–24. No provider request on exhausted budget. These are engineering defaults, not user-approved billing thresholds.
- Fresh authenticated provider event comparison before claiming and again before sending; no stale/cancelled/changed event alerts; no automatic retry after uncertain push.
- Signed separate departure delivery contract; generic notification payload without event title, location or GPS.
- Browser calendar HTTP location metadata omission fixed; unit and disposable PostgreSQL integration tests added.
## Release gates still open
1. Add authenticated explicit enrollment/status/cancel/reschedule UI and API. Bind plan to fresh provider event, active owner/session/profile/account and tested device; verify route source, chosen origin and consent to paid monitoring. Never trust raw client plan or store bearer JWT. No enrollment when permission is absent.
2. Implement trusted background event reader and authorization adapter against the existing broker and live ACL/session/device checks, including after claim. Verify event changes, private masking and revoked grant. Implement server-authenticated traffic provider with separate credentials/quotas; existing browser-authenticated Taxi endpoint must not receive persisted browser JWTs. Fixed origin only, no continuous GPS by default.
3. Deploy separate signed departure push receiver only after replay protection, current live session/profile/device authorization and device subscription validation. Integrate service worker / Notification Center with generic Hungarian/English notification, lock-screen privacy and click routing. Confirm actual device delivery, cancellation, expiry, no duplicates and no mail regression.
4. Verify latest CI, disposable database and mobile UAT; validate all Family Guard regression failures against baseline; verify exact Oracle deployment revision; explicitly approve migration, provider cost limits and rollout.
No DB migration, scheduler, secret, push receiver, provider traffic query, notification, main/runtime merge or OTA has been activated.
