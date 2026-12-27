# Build 69 — Connect One settings persistence and compact premium widgets

Status: signed candidate only until the exact-device OTA acceptance gate passes.

## Included
- Settings Save is a local, durable operation. It writes the per-widget configuration, reads it back, verifies it, and rolls back both config and profile-scoped appearance options if verification fails.
- Save triggers a replacement one-time refresh so an older queued refresh cannot render stale settings. It does not create, clear, or renew the device pairing lease.
- The Save action reports success or failure to the user.
- Preserve existing mask and account-color values when the settings form is saved.
- Four account chips fit in one compact horizontal row; compact header, profile line, switch and chips return space to mail/calendar content.
- Darker glass surface and one-time migration of only untouched 75% legacy opacity to 92%; explicit opacity choices are preserved.
- Hungarian is the default unless SH9 explicitly selects English.
- Calendar event titles and mail subjects remain consent-gated, but hidden titles are clearly labelled rather than shown as the generic "Event".
- Build version 0.15.42 / versionCode 69.

## Acceptance and privacy
- Existing pairing lease, device owner, profile scope, server-side consent and permissions remain unchanged.
- Private titles, senders, previews and locations remain behind their explicit options.
- The OTA candidate must use the same package and signing certificate as the installed Build 68 and the current published baseline.
- Initial rollout is Zsolt-only. No Mónika rollout until separate real-device acceptance.
- Test Save without re-pairing, close/reopen settings, reboot-safe persistence, refresh, account switching, Agenda/Month switching, HU/EN, direct item opening and the compact layout on the Galaxy S24 Ultra.
- Do not claim pixel parity from compilation; compare the actual device screenshot with the approved Mail and Calendar masters.
