# Connect One consolidated release (v14 baseline)
Owner approved: one combined server/web deployment and one planned Android OTA, not separate releases for each feature.
Baseline backend: 3243e8cfaaed651eed73e544779dbe7c737f15b5; web: c410dd57f1e0292762bf13af0aa23b731a1b4feb. v14 UAT passed by owner report.

## Acceptance checklist
- [ ] Gmail system folders + user labels (read-only navigation; no destructive actions), selected folder unread count from provider, archive count explicitly unavailable unless verified; Outlook folder unread count.
- [ ] Per authenticated owner/profile/account settings: rename, color, signature (compose preview and confirmation; no double append); persistent cross-device settings with authorization.
- [ ] Smart folders: explicit account selection within active profile, cross-account aggregation without identity leakage; preserve partial-result indicators and avoid duplicate messages.
- [ ] Mail notifications with real background delivery, account isolation, explicit permission, deduplication, quiet settings, no subject/body on lock screen unless user chooses.
- [ ] Native Android resizable Mail and Calendar widgets: reuse existing signed host, authenticated data delivery, no raw tokens in widgets, clear data on profile/session switch, device QA. Locate Android Host repository/build and OTA signing route first; not identified in accessible repositories yet.
- [ ] Main Panel existing Kapcsolatok tile links to versioned Connect One entry; preserve layout, HU/EN, existing owner theme (Zsolt Silver/Platinum, Mónika Rosegold). Badge only with verified unread count, never invented. Do not activate navigation until complete release.
- [ ] Regression of Gmail/Outlook reading, attachments, send/reply/forward, read/unread; test both owner profiles and S24 device.
- [ ] Single pinned release deployment shell script: preflight clean worktree, backups, migration validation, test suite, restart + health check, rollback to last verified backend on failure. Publish frontend only after compatible backend ready. Android OTA signed and separately installed, coordinated with this release.
- [ ] Live verification and user acceptance before marking complete.

## Current implementation
Gmail folder list, custom label selection, selected-folder unread count, and browser/backend integration are first work-in-progress module. No merge/deployment of this branch until agreed release acceptance. No claim that native OTA or notification infrastructure exists yet.
