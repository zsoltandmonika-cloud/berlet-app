# Connect One Native Widget — Golden Standard v2.0

This is a narrowly scoped visual patch on the existing Build 70 native widget source.

## Approved profile palette
- Mónika: graphite glass with powder Rosegold accent `#E7B8CF`; no copper, bronze, brown or gold.
- Zsolt: graphite glass with Silver / Platinum accent `#D6E0EC`.
- Gmail, Outlook and Microsoft 365 account chips retain distinct recognizable provider colors.

## Scope
Changed only:
- `PremiumWidgetChrome.kt`: profile palette and metallic highlight.
- `ConnectOneWidgetProvider.kt`: default provider/account chip colors.
- Native contract test for the approved palette.

Unchanged:
- Widget modes (Mail, Calendar Monthly, Calendar Agenda, legacy Combined).
- Paired-device authorization, refresh lease, account scoping and event-label metadata.
- Android manifest, permissions, package identity, signing, Family Guard and GPS.
- OTA manifest and published releases.

## Release gate
Source-only candidate. No APK was signed, published or offered through OTA by this patch. Native contract tests and Android debug compile/unit tests pass. The Build 70-derived branch is 2,012 commits behind current main; repository-wide Family Guard / Unified Native checks therefore fail against obsolete baseline expectations. Do not merge this branch into main or promote a Build 71 OTA until the native source lineage is reconciled, then complete signed-artifact comparison and owner-device acceptance.

## Rollback
- Pre-batch native source: `backup/connect-one-native-build70-pre-gs-v2-20261228`.
- Candidate source: `feat/connect-one-native-widget-gs-v2-20261228`.
- If any gate fails, keep the currently installed signed Build 69 / Build 70 APK and discard/revert this candidate branch.
