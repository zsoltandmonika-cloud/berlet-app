# M1 — simple home and browser QA checkpoint
Date: 2026-12-19, 09:39 CET (CI timestamps in UTC below). Scope v0.5 and previous M0/M1 evidence read before changes. Initial branch comparison: 16 commits ahead of main, no out-of-scope paths. M0 live engine entitlement remains unverified; no launch enabled.

## Implemented
- 9d9be7a572562bb5fe2e6817ff1d95bd6bfa7b53: expand central HU/EN dictionaries to 87 keys.
- e2b1f1a78da0b0a4ed4b19e9c15e2d7e781fd3d7: three-entry responsive landing, Improve SHO / Build an Application / Active Missions, progressive disclosure of advanced settings, explicit unavailable backend states.
- 1594f9bcc15ad98152a3a78e0c773eb963e4e0ea: navigation preserves unsaved draft fields, invalidates review on mission type change, opens collapsed sections containing invalid inputs. No generated concept or live mission is claimed.
- ab9c62a68ae077f98c0098fe90601978bc8f1c3a: reproducible Chromium browser test for 320, 360, 412, 1280 CSS pixel viewports, bilingual navigation, draft preservation, and disabled live execution.
- d6cc908009ed897292cc3787ffcaf72d698395c3: dedicated QA-only GitHub Actions workflow, limited to this branch, public standard runner, contents: read, no persisted credentials, no deployment.
- 1806262473786ec035e83e51f8fb920cc7d84aff: pin Ubuntu 24.04 after actual runner incompatibility; documentation-only changes excluded from QA trigger.

## Evidence
Read back committed UI and dictionaries. Eight source checks passed: unique IDs, translation references, three entry points, view headings, collapsed advanced settings, disabled start, no network requests, scoped diff. JS body syntax parsed.
Actual GitHub Actions run 50466335860 / job 155717225598: checkout successful; Node test runner 10/10 passed (237ms test duration reported). Browser dependency installation failed at 08:39:21 UTC because ubuntu-latest resolved to Ubuntu 26.04, unsupported by Playwright 1.57.0. Browser step skipped, not a browser pass. Runner switched to Ubuntu 24.04; retest not yet observed at checkpoint. Link: https://github.com/zsoltandmonika-cloud/berlet-app/actions/runs/50466335860
Standard public GitHub-hosted compute documented as free: https://docs.github.com/en/actions/concepts/billing-and-usage . No larger runner, artifact upload, cache, paid inference, or production operation requested. The single workflow file outside the module folder is dedicated test infrastructure within M1/M7 scope; all source changes are inside the module. Main unchanged.

## Next
Read actual retry run and fix browser failures if any. M1 remains partial until successful browser checks and independent QA. M2 provider registry/effective permission model may proceed independently. M0 launch remains fail-closed. No scope or cost changes.
