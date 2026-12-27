# Build 70 — Connect One event color sync

Status: signed OTA candidate only until the S24 Ultra acceptance gate passes.

## Canonical visual master
- The two user-approved Mail and Calendar widget demo images remain the only visual masters.
- Do not redesign, simplify, recolor or rearrange the widget shell in this build.
- Mail and Calendar retain the same profile-aware premium shell and compact spacing.
- Use the existing real SHO profile photos; do not substitute generated portraits or monograms for the profile avatar.
- Mónika remains Quiet Luxury Rosegold; Zsolt remains Silver / Platinum.
- Mini Kommunikátor must keep the same profile palette and premium surface family. No unrelated interaction or microphone behavior changes.

## Build 70 / 0.15.43
- Pull profile-scoped custom event color/assignment metadata from sho-connect-one-calendar-labels-v1 using the existing paired-device secret.
- Apply per-event colors to Agenda time blocks and to Month view day dots.
- Show the assignee (Zsolt / Mónika / Közös) and custom label in the event caption when the existing title/details consent allows it.
- When titles/details are not consented, preserve color and assignee coding but suppress the custom text label.
- No event title, location, attendee, description, email or provider content is returned by the metadata endpoint.
- No provider calendar write scope, Android permission, pairing lease or re-pair flow changes.
- Settings Save remains local, durable and refreshes without re-pairing.

## Security
- Device secret is SHA-256 hashed in the native client request and validated against the active profile-bound widget_devices lease in the service-role-only RPC.
- Edge Function is verify_jwt=false only because it uses the existing high-entropy 256-bit pairing secret as its own authentication.
- Function rejects browser-origin requests, bounds request/response sizes, sends no-store responses and never logs the secret.
- Labels are returned only for the paired profile; label text additionally requires stored device consent plus current title/details settings.

## Acceptance
- Unit and native browser/contract tests pass.
- Same signing certificate, package and Android permission set as Build 69.
- Zsolt-only pilot rollout. No Mónika rollout until separate real-device acceptance.
- On Galaxy S24 Ultra verify: Agenda event color/assignee, Month dots, direct event open, profile photo, settings Save without re-pairing, Agenda/Month switch, HU/EN, compact content utilization.
- Compare screenshots against the accepted masters. Compilation is not pixel-parity proof.
