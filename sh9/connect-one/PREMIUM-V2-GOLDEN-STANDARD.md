# Connect One Premium v2.0 — Unified Golden Standard

Approved visual reference: 2026-12-28 user-approved Mail widget + PWA composition.

## One design system

The Android home-screen widgets and the Connect One PWA are two surfaces of the same product. Mail and Calendar use the same component language, spacing, account colors, counters, event tags and profile-aware palette.

### Mónika — Quiet Luxury Rosegold
- Cold graphite / anthracite foundation: `#171923`
- Translucent graphite glass surfaces
- Powdery dusty-rose / blush-pink accent: `#E7B8CF`
- Roseglass edge and glow; off-white text
- No brown, bronze, copper, yellow gold, orange or caramel tones

### Zsolt — Silver / Platinum
- Cold graphite foundation: `#111720`
- Translucent graphite glass surfaces
- Silver / platinum accent: `#D6E0EC`
- Platinum edge and glow; off-white text
- Preserve colored service icons and content categories; do not flatten the UI into monochrome grey

## Surfaces and behavior

- Android Mail widget: account chips, unread counters, latest messages and direct open.
- Android Calendar Monthly widget: 6-week month grid with event-color dots and selected-day behavior.
- Android Calendar Agenda widget: chronological upcoming event rows.
- PWA Mail: existing provider connections, account preferences, unread filters, reader, compose, reply and forward remain intact.
- PWA Calendar: profile-scoped account selection with Monthly and Agenda modes. Monthly uses a six-week grid; day selection filters the visible event list. Agenda is chronological and starts at the previous Budapest-local midnight for continuity.
- Event labels and colors remain SHO-only metadata and continue to be scoped to the signed-in profile.
- Provider colors remain recognizable: Gmail red, Outlook blue, Microsoft 365 violet.

## Technical boundary

This batch changes only the PWA presentation/calendar view and the isolated native widget palette/account-chip defaults. It does not change:
- OAuth, tokens, provider grants or account pairing
- Mail read/write backend routes, sending, reply or forwarding
- Supabase schema, RLS or authorization functions
- Family Guard code, GPS, permissions or device registration
- Android permission set or widget pairing lease

The Android source patch remains an isolated Build 70-derived candidate. Its native contract tests and Android debug compile/unit tests pass, but its source branch is 2,012 commits behind current main and broader repository checks expose baseline drift. It is not an OTA release; do not merge or promote it until the native source lineage is reconciled, signed-artifact checks pass and both owner devices accept it.

## Rollback

- PWA pre-batch baseline: `backup/connect-one-unified-v2-prebatch-20261228` at `95b2b91e98b38887b0ed3a45dbd1da13966212cf`.
- PWA work: `feat/connect-one-unified-premium-v2-20261228`.
- Native pre-batch baseline: `backup/connect-one-native-build70-pre-gs-v2-20261228`.
- Native palette work: `feat/connect-one-native-widget-gs-v2-20261228`.

Rollback is a Git revert of the relevant PR, or restoring the corresponding backup ref. The current signed Android OTA remains untouched until a separately verified native candidate is approved.
