# Budy Mail native pilot (#1473)

Baseline: exact signed Build 74 source de203c36d2876a78b35c6c91a7f93a06ee6af03c. No version bump, manifest permission change, signing or OTA. Existing SYSTEM_ALERT_WINDOW and POST_NOTIFICATIONS are still governed by the user's Android settings.

- BudyMailEvent: strict opaque event parsing and first-party browser route.
- BudyMailNotification: high importance dedicated versioned sound channels (normal, silent and system fallback), generic privacy-safe lockscreen text, immutable click, owner profile and explicit consent checks. Respect OS channel settings and DND.
- BudyMailOverlay: opt-in 5 second image, only if permission granted, device interactive and unlocked, and trusted caller explicitly confirms safe screen. Defaults to no overlay if this cannot be confirmed. No new polling or foreground service.
- Sh9WebActivity opens the existing authenticated system-browser session via opaque event fragment; server resolver still authorizes each lookup.

Assets: extract the owner-session Budy_Android_Assets.zip into repo root on this candidate branch before private build. It includes drawable-nodpi/budy_postman.webp and raw/budy_mail_chime_loud.wav. Not embedded in this public branch; no production artwork substitution. Without raw audio the generic system-sound channel is separate; without artwork the optional overlay is skipped. Do not approve the custom sound until both physical S24 Ultra phones pass listening test.

BLOCKER: Build 74 has no authenticated native mail push subscription/receiver. Existing Chrome Web Push cannot silently invoke this APK. The FamilyTaskFloatingNote source also explicitly notes its FCM delivery is not configured. Do not use notification-listener access, location service, or frequent polling to work around it. Native delivery needs a separately authorized profile/device registration, exclusive route selection with web fallback, revocation and end-to-end testing. Until then do not call deliver/show from live code. Also keep web and runtime feature flags disabled until coordinated deployment and QA.

Validation: unsigned debug compile and unit tests via candidate workflow; no signed APK or release generated. Device permission, actual chime volume, tap from background/locked screen, duplicate suppression, profile switch and overlay fallback require UAT.
