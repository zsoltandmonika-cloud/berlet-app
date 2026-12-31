> Historical pilot notes only. For Build 76 follow BUDY-GOLDEN-STANDARD-BUILD76.md. The pilot package is retired.

# Budy Mail native pilot (#1473)

Baseline: exact signed Build 74 source de203c36d2876a78b35c6c91a7f93a06ee6af03c. No version bump, manifest permission change, signing or OTA. Existing SYSTEM_ALERT_WINDOW and POST_NOTIFICATIONS are still governed by the user's Android settings.

- BudyMailEvent: strict opaque event parsing and first-party browser route.
- BudyMailNotification: high importance dedicated versioned sound channels (normal, silent and system fallback), generic privacy-safe lockscreen text, immutable click, owner profile and explicit consent checks. Respect OS channel settings and DND.
- BudyMailOverlay: opt-in 5 second image, only if permission granted, device interactive and unlocked, and trusted caller explicitly confirms safe screen. Defaults to no overlay if this cannot be confirmed. No new polling or foreground service.
- Sh9WebActivity opens the existing authenticated system-browser session via opaque event fragment; server resolver still authorizes each lookup.

Assets: stage only the two approved files under app/src/budyFirebasePrivate/res in the private release job. It includes drawable-nodpi/budy_postman.webp and raw/budy_mail_chime_loud.wav. Not embedded in this public branch; no production artwork substitution. Without raw audio the generic system-sound channel is separate; without artwork the optional overlay is skipped. Do not approve the custom sound until both physical S24 Ultra phones pass listening test.

BLOCKER: Build 74 has no authenticated native mail push subscription/receiver. Existing Chrome Web Push cannot silently invoke this APK. The FamilyTaskFloatingNote source also explicitly notes its FCM delivery is not configured. Do not use notification-listener access, location service, or frequent polling to work around it. Native delivery needs a separately authorized profile/device registration, exclusive route selection with web fallback, revocation and end-to-end testing. Until then do not call deliver/show from live code. Also keep web and runtime feature flags disabled until coordinated deployment and QA.

Validation: unsigned debug compile and unit tests via candidate workflow; no signed APK or release generated. Device permission, actual chime volume, tap from background/locked screen, duplicate suppression, profile switch and overlay fallback require UAT.

## Isolated Firebase pairing pilot (2026-12-31)

The optional unsigned debug build is separate from the signed HH One package:
`gradle :app:assembleDebug :app:testDebugUnitTest -PshoBudyFirebasePilot=true`
Package: `hu.zsoltmonika.healthhubbridge.budypilot`. Do not use this flag for an OTA or Samsung-integrated build. Normal debug and signed production dependency/manifest behavior is unchanged by the flag.

Private Firebase configuration required:
1. Create/use a dedicated Firebase project for Budy, register the exact pilot package, and enable FCM HTTP v1. No Analytics is required. Do not copy the Web Push sender/VAPID key or use the broad default Firebase admin credential.
2. Keep the Firebase Android configuration outside public Git. For this optional source set put Android SDK resources under `app/src/budyFirebasePrivate/res/values/` (google_app_id, gcm_defaultSenderId, google_api_key, project_id from the registered app's config). Never put server IAM credentials in Android resources.
3. Runtime must be supplied private, scoped FCM OAuth credentials by the owner (prefer short-lived credentials/Workload Identity Federation); inject separate normal and test FCM senders into createConnectOneService, after the candidate DB migrations and release review. Production hosted-start does NOT enable native pairing yet.
4. Existing Connect One account notifications and tested Web Push device are prerequisites. Browser Budy panel issues a one-time code, native pilot app pairs using its own Keystore-protected notification credential, browser requests a test, native acknowledges only after posting test notification, owner explicitly activates after listening. No live exclusive native route before test proof. Rotation requires repair/revocation. Use browser revoke to restore ordinary Web Push.
5. Extract approved native assets into the candidate tree before device test. Test both profiles, notification permissions, DND, custom sound, exact message deep link, failed/revoked route, token rotation, and no duplicates. Cross-app avatar is NOT invoked by Firebase receiver yet; safe-screen eligibility and device overlay consent are still required.

No Firebase project has been provisioned and no signed build/OTA has been issued. Do not put keys or pairing codes in this issue/repository/chat.
