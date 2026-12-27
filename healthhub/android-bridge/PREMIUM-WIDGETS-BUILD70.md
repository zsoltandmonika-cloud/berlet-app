# Build 70 — Connect One authenticated browser widget handoff

Status: signed candidate only until the exact-device acceptance gate passes.

## Problem and root cause
The native home-screen widget is refreshed through its device pairing lease. A widget tap previously opened a fresh HH One WebView, which has a separate browser storage context from the user's Chrome/Edge SHO PWA. The new WebView therefore could not read the existing browser-owned SHO Supabase session and showed the sign-in-required screen.

## Included
- Mail and Calendar widget headings open the system browser/PWA, where the existing SHO session is already stored.
- A row tap uses the existing internal activity only as a validated handoff trampoline, then opens the same system browser.
- The selected row metadata (profile, provider, connection ID, item ID, kind and timestamp) is carried in a short-lived URL fragment. It contains no access token, refresh token, provider credential, subject, sender or message body.
- Connect One consumes and immediately removes the fragment before boot, then performs its existing fresh authenticated server read.
- `Sh9WebActivity` is singleTop so legacy widget intents and native return intents reuse the existing activity safely.
- Pairing and OAuth-return flows remain unchanged.
- Build version 0.15.43 / versionCode 70.

## Security and scope
- URL fragments are not sent in the HTTP request to GitHub Pages or Connect One API.
- Existing profile, connection ownership, server-side authorization and consent checks remain authoritative.
- No Supabase session settings or token transfer is changed.
- No Oracle endpoint, pairing lease, HealthHub, Family Guard GPS/sensors, Android permissions or native data refresh behavior is changed.
- Same HH One package, signing certificate and Android permission set as Build 69.

## Acceptance
- On both profiles, tapping the widget heading opens the correct Mail or Calendar overview in the authenticated browser/PWA.
- Tapping a mail row opens that exact message; tapping a calendar row opens that exact event.
- Cold start and warm start both work.
- Fragment is removed from the address bar/history after page startup.
- A mismatched profile or invalid item does not open data.
- Pairing, refresh, account selection, Month/Agenda controls and widget settings remain unchanged.
- Signed OTA is not promoted until the exact artifact and device behavior are verified.
