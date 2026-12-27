# Connect One consolidated release (v14 baseline)
Owner approved: one combined server/web deployment and one planned Android OTA, not separate releases for each feature.
Baseline backend: 3243e8cfaaed651eed73e544779dbe7c737f15b5; web: c410dd57f1e0292762bf13af0aa23b731a1b4feb. v14 UAT passed by owner report.

## Acceptance checklist
- [ ] Gmail system folders + user labels (read-only navigation; no destructive actions), selected folder unread count from provider, archive count explicitly unavailable unless verified; Outlook folder unread count.
- [ ] Per authenticated owner/profile/account settings: rename, color, signature (compose preview and confirmation; no double append); persistent cross-device settings with authorization.
- [ ] Smart folders: explicit account selection within active profile, cross-account aggregation without identity leakage; preserve partial-result indicators and avoid duplicate messages.
- [ ] Mail notifications with real background delivery, account isolation, explicit permission, deduplication, quiet settings, no subject/body on lock screen unless user chooses.
- [ ] Native Android resizable Mail and Calendar widgets: reuse existing signed host, authenticated data delivery, no raw tokens in widgets, clear data on profile/session switch, device QA. Native pilot located: `feat/sho-connect-one-native-widget-pilot` at `554113d16c673b75deeffb3b07f4c740fb9b1432`, `healthhub/android-bridge`. The separate Lena host branch also exists; installed package/version and signing compatibility remain unverified.
- [ ] Main Panel existing Kapcsolatok tile links to versioned Connect One entry; preserve layout, HU/EN, existing owner theme (Zsolt Silver/Platinum, Mónika Rosegold). Badge only with verified unread count, never invented. Do not activate navigation until complete release.
- [ ] Regression of Gmail/Outlook reading, attachments, send/reply/forward, read/unread; test both owner profiles and S24 device.
- [ ] Single pinned release deployment shell script: preflight clean worktree, backups, migration validation, test suite, restart + health check, rollback to last verified backend on failure. Publish frontend only after compatible backend ready. Android OTA signed and separately installed, coordinated with this release.
- [ ] Live verification and user acceptance before marking complete.

## Current implementation
Gmail and Outlook folder counts, account personalization, signatures and Smart folders passed automated QA (133/133 offline tests on c49c811). Mail notification preferences, generic service-worker presentation and a fail-closed delivery orchestration candidate are implemented; production adapters remain mandatory. Reuse SHO's existing `sho-webpush-v3` subscription/VAPID infrastructure and `sh9/sw.js`. Do not enable a background scheduler until verified device binding, live session/profile ACL checks, provider arrival cursors, durable atomic receipt store and trusted transport are wired. No merge/deployment until agreed release acceptance.


### Notification delivery candidate (not deployed)
- Oracle runtime feature flag: `CO_MAIL_NOTIFICATIONS=true` (default off).
- Deploy `server/sql/mail-notification-delivery-candidate.sql` as part of the coordinated hosted schema migration after state/preferences migrations.
- Deploy only `sho-connect-one-mail-push-v1` with its documented internal HMAC authentication (`verify_jwt=false` for this endpoint only; existing user-facing functions unchanged). Configure the same independent 32-byte random hexadecimal `CO_MAIL_PUSH_SECRET_HEX` on Oracle and this Edge Function. Do not copy the VAPID or service-role key to Oracle.
- The scheduler processes up to four enabled account/device pairs per minute, without overlapping ticks; active SHO session, profile access and tested device are rechecked. The first cursor baseline is silent. Per-account preference and per-device enrollment must both be enabled.
- No new Google/Microsoft OAuth scope is requested. Real provider delta link compatibility, actual Android delivery, device re-registration and session revocation must be verified before marking mail notifications complete. No user JWT persisted. Edge replay receipts are service-role only; operational cleanup is still required.


### Main panel / native widget integration candidate
- Existing Kapcsolatok tile becomes Connect One, with a direct route to `sh9/connect-one/live.html`. Existing grid and dock remain intact. Production main wiring and enabled live configuration must be published together only after compatible backend is ready. Do not copy entire older launcher files over current main; port only the Connect One changes.
- The live shell uses authenticated profile theme, fixed Golden dock and HU/EN primary navigation. Existing detailed forms are still Hungarian; the Calendar tab opens the account-specific 30-day agenda. No fake unread badge on the launcher; a verified global count is a separate outstanding UI task.
- Native candidate branch `feat/sho-connect-one-native-live-candidate` at `4d3b4cdd64bb8d77cd27706c281ef0d154e032fa`. Enable `CO_NATIVE_WIDGETS=true` only after hosted widget-device migration and verification. User manually pairs a hash challenge; a single 30-day read-only lease per profile, bound to active SHO session and current ACL, no browser token in widget. WorkManager requests approximately 15-minute refresh, subject to Android scheduling, and clears old rows before fetching. Revocation is observed on next refresh, not instantaneous. Current widget uses all authorized active profile accounts, not per-widget account filtering. Actual signed build and device UAT are still mandatory.

### Coordinated deployment candidate
- Oracle batch: `server/deploy-consolidated.sh --check <verified-commit>` performs local synthetic QA from a temporary detached worktree without modifying the running service. `--apply` requires explicit operator release gate, creates a private configuration backup, restarts the pinned backend and restores the previous commit if health fails. It does not publish Pages or OTA.
- Hosted administrator migration: `server/sql/consolidated-upgrade-candidate.sql` groups all six additive upgrades in one transaction. Do not execute baseline schema creation again. No destructive rollback; v14 can ignore additive fields.
- Current release gate remains BLOCKED: shared launcher regressions must be isolated against current main, live migration and Edge configuration not applied, signed OTA package/version compatibility unverified. Device UAT still required. Do not create the approval gate until these are verified.
