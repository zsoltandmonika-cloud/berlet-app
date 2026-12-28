# Connect One Premium v2.0 — Build 71

Status: signed candidate only until the coordinated PWA + OTA release gate passes.

## Unified Golden Standard

Both native Android widgets and the Connect One PWA use the same profile palette.

### Mónika — Quiet Luxury Rosegold
- Cold graphite / anthracite glass surfaces: `#171C25`, `#252B36`, `#363541`.
- Dusty rose / blush metallic accents: `#D9A8B8`, highlight `#F0C9D7`.
- No brown, bronze, copper, yellow gold, orange or caramel tones.

### Zsolt — Silver / Platinum
- Cold graphite and steel glass surfaces: `#151C25`, `#26313D`, `#39485A`.
- Platinum accents: `#D5DEE8`, highlight `#E6EDF5`.

Provider identity colors and user-selected account colors remain distinct. Only untouched legacy defaults migrate to the current provider palette; custom account colors are preserved.

## Included
- Native Connect One Mail widget with latest-message preview, unread counter and existing account selection.
- Native Calendar Monthly widget and Agenda widget remain supported.
- Both profiles automatically receive their own visual theme from the existing device-owner profile.
- Profile-specific glass frame, count pill, list surface, selected day and important/star markers.
- Existing avatar source, widget pairing lease, refresh schedule, OAuth, direct message/event handoff and server authorization are unchanged.
- Version 0.15.44 / versionCode 71, same application ID, signing certificate and Android permission set as Build 70.

## Explicit non-scope
No Oracle runtime, Supabase function, OAuth, mail send/reply, calendar write, HealthHub, Family Guard, GPS, sensor, or permission changes.

## Release and rollback
- Stable Android source snapshot: `backup/connect-one-widget-build70-source-20261228`.
- Stable PWA snapshot: `backup/connect-one-premium-v2-baseline-20261228`.
- Build 70 signed APK remains the known-good Android binary.
- Android cannot safely downgrade versionCode. If Build 71 needs rollback, build version 0.15.45 / versionCode 72 from the immutable Build 70 source snapshot, with the same OTA signing key, then publish it through the signed OTA manifest. This restores the Build 70 widget appearance while retaining the complete Build 70 application feature set.
- PWA rollback is a revert of the Premium v2.0 PWA release commit and a normal Pages redeploy.
- The OTA manifest is not changed by this candidate workflow. Promotion is a separate, exact-artifact, checksum- and signer-gated workflow.

## Acceptance
- Both Mónika and Zsolt profiles render the approved Rosegold / Silver-Platinum theme.
- Mail widget still opens the correct authenticated PWA and exact message.
- Monthly and Agenda widgets still navigate and open the correct event.
- Existing pairing, account selection, refresh, settings, and profile isolation remain intact.
- Debug compile, JVM unit tests, static regression tests, signed artifact verification and exact-device acceptance pass before OTA promotion.
