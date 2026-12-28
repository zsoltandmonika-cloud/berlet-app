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
## Fixed-time activation and push stage
- Fixed-time pilot now has explicit opt-in, authenticated status and cancel endpoints, provider event verification, existing live session/profile/account/tested-device resolver, and a default-off hosted scheduler. The browser proposes the chosen BKK departure clock; the server verifies the event and time bounds, not an independently calculated GTFS route. It schedules a one-time reminder; no continuous monitoring. Same event/device cannot be re-enrolled after cancellation in this pilot.
- Trusted provider event reader and Google traffic adapter are staged. Automatic road enrollment and traffic configuration are not wired into hosted-start; no paid background calls can be initiated by the fixed-time pilot.
- Dedicated Edge receiver candidate in departure-push-edge-candidate: HMAC, separate enabled flag, request expiry, current session/device check twice, device key revalidation, separate replay receipt, existing VAPID transport. The receiver adds only authenticated profile to the generic notification payload. A separate restricted verifier login and dedicated HMAC secret must be provisioned; candidate SQL not applied.
- Companion frontend #1360: existing service worker and Notification Center support fixed generic departure push, addressed-profile history, no duplicate chime, persistent replay receipt and same-origin calendar route. The event UI requires an already registered and tested push device; no implicit permission request.
## Remaining release gates
1. Latest runtime, browser and notification CI; isolate baseline Family Guard failures. Verify actual deployed runtime revision, private role privileges, Edge dependency bundling/lock, TLS and receipt retention.
2. Apply candidate schemas in reviewed rollout, provision restricted verifier login and dedicated HMAC secret; deploy receiver disabled, verify deny paths, enable only after smoke tests. Configure Oracle flag and verify actual device delivery with consent on both profiles; test cancellation, expiry, revoked sessions, lock screen and no mail regression.
3. Add reschedule/re-enrollment semantics and road enrollment with server-validated route estimates and explicit budget consent before enabling traffic monitoring. The current fixed-time pilot does not automatically replan or alter reminders. Notification Center history is profile-addressed; its local preferences are not a server opt-in replacement.
No production migration, runtime restart, Edge deployment, paid routing, notification, main/runtime merge or OTA performed.

## Approved departure audio / Sound OFF
- Approved Lilli Hungarian voice + original two-note chime, master WAV SHA-256 `367ac0320cd1fb20cfbbd0f6251024593d03a1cc2b059098a03bf83b1953a24f`, duration 2.546s. Compressed Opus copy is packaged in frontend `sh9/connect-one/audio/sho_departure_hu_v1.ogg`; no runtime synthesis.
- Per-alert Sound ON is default. OFF is propagated in the authenticated enrollment, private plan, signed delivery payload and service-worker notification `silent:true`; visual inbox remains. Explicit foreground preview is muted by OFF. No claim of background custom sound: browser push uses system sound, not packaged audio. Native authenticated delivery channel and locked-screen physical QA are still release gates. Do not publish an OTA based solely on a successful browser test.
