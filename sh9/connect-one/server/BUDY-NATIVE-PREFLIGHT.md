# Budy native pilot: Oracle/Firebase preflight (#1473)

Status: candidate only. Do not execute against production until reviewed and approved. Normal runtime and Web Push remain unchanged with the native flag unset.

## Required outside GitHub
- Dedicated Firebase project (record the non-secret project ID), FCM HTTP v1 enabled.
- Android app registered as `hu.zsoltmonika.healthhubbridge.budypilot` for the isolated debug build. Signed production package is a separate registration after approval.
- Dedicated sender identity with only the required FCM send permission on this project. Prefer keyless ADC / Workload Identity Federation. Keep credentials outside Git, Android resources, logs and chat. Do not reuse the existing broad Google OAuth or Web Push credentials.
- Configure Google Application Default Credentials for the actual Oracle service account. Install the official Node google-auth-library using the runtime's approved private dependency installation process, with a reviewed version and lockfile. The optional module is dynamically imported only when the feature is enabled. No automatic dependency installation in the hosted process.
- Confirm the three candidate SQL migrations have run in a disposable database using the existing restricted runtime role before approving any live migration: budy-mail-events-candidate.sql, budy-mail-preferences-candidate.sql, budy-native-device-candidate.sql.

## Private environment (example only)
CO_MAIL_NOTIFICATIONS=true
CO_BUDY_MAIL_ENABLED=true
CO_BUDY_NATIVE_ENABLED=true
CO_BUDY_FIREBASE_PROJECT_ID=<registered-project-id>

Do not copy example flags to production yet. If CO_BUDY_NATIVE_ENABLED is unset/false, no Google auth module is loaded, native enrollment is unavailable and ordinary Web Push is retained. The candidate checks table access and Google SDK configuration before startup; real ADC access/token exchange is exercised only when sending. No secrets are logged.

## Release gate
1. Latest backend QA + disposable DB route isolation, native isolated pilot QA, asset packaging.
2. Owner-controlled Firebase and private Oracle configuration; build debug pilot separate from HH One.
3. Pair current profile's tested browser push device; receive real test notification; explicitly activate.
4. Verify exact message opening, selected/unselected accounts, quiet mode, revoke, token rotation, duplicate suppression and fallback on both phones. Confirm custom chime audibility.
5. Native cross-app overlay must still be wired and tested with explicit consent and screen eligibility. The current receiver posts a normal notification only.
6. Review existing failed native regressions, signed build preflight, coordinated web/backend release and signed OTA approval.

Rollback: disable native mode first; keep ordinary Web Push enabled. Revoke test devices and tickets. No production migration, release, or credentials provisioned by this branch.
