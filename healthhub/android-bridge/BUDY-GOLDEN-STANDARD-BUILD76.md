# Budy Build 76: internal Golden Standard OTA
Exact signed baseline: Build 75 source 79b2e957392b8324cb9c1cb040ad5621457dab1b.
- One installed HH One package, original launcher, existing deep links and signer. Separate Budy pilot retired.
- Native Firebase receiver and pairing activity not exported; existing owner profile reused. No new app chooser entry, permission auto-grant, background overlay service, access to other apps, or notification-listener access.
- Ordinary web push remains the only live route during test-only QA. Do not activate exclusive FCM delivery until real device UAT, exact-mail resolution and token rotation/revocation verified.
- Existing Samsung-integrated release flags/signing checks preserved. Build 76 release requires correct production Firebase config for hu.zsoltmonika.healthhubbridge and approved private artwork/audio. Never use pilot app ID or service-account private key in APK.
- CI compile-only debug APK is never uploaded. It is not suitable for updating the installed release.
- Signed release approval gates: exact Build 75 signer and package, strictly greater version, explicit normal permission delta review, original exported activities/intents unchanged, preserved Samsung/Family Guard/Voice/widgets/OTA, physical test on existing S24 Ultra without duplicate app or permission changes to other apps. No full-screen overlay until safe opt-in.
- No production OTA manifest change from this branch. Existing private Firebase project must register the production package; GitHub/Supabase tools cannot perform Google Firebase app registration. Private media and config must be supplied to signing CI via an authorized private source.
