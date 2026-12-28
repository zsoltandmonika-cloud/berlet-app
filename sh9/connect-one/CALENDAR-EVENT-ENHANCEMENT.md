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
Navigation links and explicit opt-in inline MapLibre destination preview implemented. The map uses the same pinned MapLibre / OpenFreeMap and Photon technology as Family Guard, not the live Guardian routing service. Address confirmation required before displaying a pin. No GPS, provider writes, or implicit external location requests. Unit test source added to publication QA; results and browser/device QA not yet verified. Provider reminders, live Family Guard route/ETA, distance, traffic and departure alerts remain pending. The current account-model calendar normalization exposes only start/end/location/title/id, so reminders require a separate provider/backend contract. Draft PR only; no main merge or OTA.
