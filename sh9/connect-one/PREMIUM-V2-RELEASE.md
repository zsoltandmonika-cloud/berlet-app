# Connect One Premium v2.0 — release and rollback

## Unified product
One visual system across the Android home-screen widgets and the Connect One PWA.

- Mónika: Quiet Luxury Rosegold, cold graphite glass with dusty-rose/blush metallic accents.
- Zsolt: Silver / Platinum, cold graphite and steel glass with cool silver/platinum accents.
- Mail: account header, provider tiles, unread counts, five-message inbox preview, sender/subject/time and direct message opening.
- Calendar: Monthly and Agenda views in PWA; existing Monthly and Agenda Android widget modes.
- Provider colors and explicitly selected account colors remain distinct.

## Release order
1. PWA branch: feat/connect-one-premium-mail-widget-v2-20261228, PR #1355.
2. Native Android Build 71 source: feat/sho-premium-widgets-build71, exact Build 70 application lineage.
3. PWA QA and Android signed-candidate QA must pass.
4. Merge the PWA PR. GitHub Pages publishes the PWA; the separate Build 71 promotion workflow publishes the exact signed APK and updates the OTA manifest for both profiles.
5. Android OTA remains user-approved; no silent install.

## Backups
- PWA baseline: backup/connect-one-premium-v2-baseline-20261228.
- Android Build 70 source: backup/connect-one-widget-build70-source-20261228.
- Build 70 signed APK remains immutable at healthhub-connect-ota-v0.15.43.

## Rollback
- PWA: revert the Premium v2.0 merge commit; normal Pages deployment restores the baseline UI.
- Android: run the manual workflow "HH One — emergency rollback to Build 70 Connect One widget visuals", enter ROLLBACK_CONNECT_ONE_WIDGET and a reason. It builds the immutable Build 70 native source as version 0.15.45 / versionCode 72, checks signing and permissions against Build 71, publishes a new immutable APK and offers it to both profiles. Android cannot install a lower versionCode, so rollback is always a new higher-version signed build.
- The Android rollback does not change OAuth, mail/calendar data, backend services or Family Guard.
