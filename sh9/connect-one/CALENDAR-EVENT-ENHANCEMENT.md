# Connect One Premium — Calendar Event Enhancement
Approved 2026-12-28. Target: existing Connect One PWA event detail, no mail or widget redesign.

## Scope
- Read and edit event reminders, supporting multiple reminders where the provider allows it. Google Calendar overrides and Outlook/M365 single provider reminder must not be conflated. Additional SHO reminders require profile-scoped persistence, explicit notification permission, deduplication and cancellation/reschedule support.
- Display and edit event location when authorized; use existing address search/geocoding only after checking its contract. Preserve original text and handle ambiguous results.
- Inline interactive map, expand/collapse, event pin, distance, driving/transit/walking routing, Waze and traffic information where verified.
- Reuse Family Guard location/routing only via a verified profile-scoped interface, never read another profile's GPS or upload current coordinates implicitly.
- Calculate suggested departure from event start minus actual route duration minus configurable buffer (proposed default 10 min); optional departure notification, no estimates displayed as live data.
- Existing calendar labels, provider colors, monthly/agenda views, deep links, native widget modes and mail functions remain unchanged. Both Golden Standard themes and HU/EN.

## Current implementation in this branch
Explicit destination-only Google Maps driving/transit/walking and Waze links in event detail, preserving existing location link. Opening event itself does not contact the map provider. No backend mutations.

## Acceptance / release gates
1. Test events with absent/ambiguous/Unicode locations, recurring/all-day/past events and Europe/Budapest DST; no external location request before explicit action.
2. Google and Outlook/M365 reminder read/write contract verified with correct scopes and profile ownership; unsupported capability clearly disabled.
3. Map, route, traffic, GPS consent/denial and unavailable data tested; no mock durations in production.
4. Departure calculation and notifications tested on edit/cancel, duplicate prevention, permission refusal and device restart.
5. HU/EN, mobile layout and both themes; existing label editing, agenda/monthly view, mail and widget deep links regression pass.
6. Verify published PWA cache/version and native OTA only if native changes are necessary; no release before QA and normal promotion.
7. No private calendar event example or location stored in repository.

## Status
- Navigation links, consent-driven destination map, one-shot fresh device GPS straight-line distance, and profile-bound Family Guard handoff with arrival target and 10-minute buffer implemented in PWA draft #1360.
- Provider reminder read and explicit-confirmation edit UI implemented. Google: up to five popup/email overrides or inherited defaults. Outlook/M365: one native notification. Additional SHO reminders are not yet scheduled.
- Runtime companion draft #1361: read projection, HTTP allowlist, provider-specific reminder-only PATCH, permission checks, provider response confirmation and tests. Calendar writes are default off; no production environment flags or OAuth grants changed. First write pilot excludes attendees, recurring, private, all-day and past events; requires unchanged reminder/start state and ETag. Provider-specific live conditional write behavior must be confirmed before enablement.
- Prior Connect One publication and runtime read QA passed. Latest write/editor changes need new QA. Family Guard baseline regressions must be separated from candidate regressions before release; do not waive or silently alter unrelated tests.
- Smart Departure stage: return explicitly selected verified BKK GTFS timetable departure/arrival and duration to the same freshly fetched event/profile/account/session in Connect One. One-shot same-tab transfer, no persistent route or GPS storage; expired, changed, late-arriving or mismatched plans rejected. Arrival target is event start minus ten minutes; the existing planner supports up to 36 hours ahead. Walking is estimated, not live traffic.
- Optional departure reminder draft uses the existing provider editor. Preserves existing reminders (no silent Outlook replacement), requires separate explicit confirmation and provider capability, and never schedules a push on its own. Google default reminders become copied custom values only if user approves. Route result is not live traffic or an automatically rescheduled alarm.
- Independent SHO background notification delivery, live road traffic, automated re-planning/rescheduling and device UAT remain pending. Latest backend reminder read/write QA passed; new Smart Departure frontend QA is required.
- No main/runtime merge, deployment, OAuth consent or OTA.

## Road route and notification stage
- The deployed hh-sho-taxi-routes-v1 function (version 11, active, verify_jwt=true) was inspected: Google Routes TRAFFIC_AWARE when available, OSRM fallback. No deployed function was changed. Calendar reuses the authenticated endpoint only after an explicit GPS/route button press, passing coordinates rather than calendar titles or identifiers. Google requests may incur existing provider charges.
- Current road estimate, road distance, source, conditional departure scenario and manual refresh implemented; five-minute local expiry, profile/session recheck, no automatic GPS polling, no background paid calls. This endpoint estimates current traffic, not future event departure traffic. OSRM results explicitly lack live traffic.
- Existing Smart Departure BKK publication QA passed before road changes. New tests are included in publication CI; live road request/device UAT pending.
- Existing deployed mail push contract is restricted to signed, deduplicated mail events and authenticated profile/device binding. Do not overload it with departure payloads. A separate departure contract may reuse the same device registry and transport, subject to explicit opt-in, fresh calendar-event validation before delivery, profile/device authorization, cancellation/reschedule, idempotency, short TTL and no event title/location on the lock screen by default. No scheduler, push delivery or automatic background re-planning implemented in this stage. No additional subscriptions or deployment.

## Approved departure audio / Sound OFF
- Approved Lilli Hungarian voice + original two-note chime, master WAV SHA-256 `367ac0320cd1fb20cfbbd0f6251024593d03a1cc2b059098a03bf83b1953a24f`, duration 2.546s. Compressed Opus copy is packaged in frontend `sh9/connect-one/audio/sho_departure_hu_v1.ogg`; no runtime synthesis.
- Per-alert Sound ON is default. OFF is propagated in the authenticated enrollment, private plan, signed delivery payload and service-worker notification `silent:true`; visual inbox remains. Explicit foreground preview is muted by OFF. No claim of background custom sound: browser push uses system sound, not packaged audio. Native authenticated delivery channel and locked-screen physical QA are still release gates. Do not publish an OTA based solely on a successful browser test.
