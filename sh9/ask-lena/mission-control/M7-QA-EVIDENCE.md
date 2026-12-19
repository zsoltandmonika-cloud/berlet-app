# M7 — QA checkpoint and release hold
2026-12-19. Scope v1.1; owner accepted visual design and authorized functional implementation. No production release without verified integration and independent QA.
## Observed regression evidence
- Exact M6 candidate 4a66d1d79571201ff84f8566ae1f0e8e3d60c95a; GitHub Actions https://github.com/zsoltandmonika-cloud/berlet-app/actions/runs/50477175352, job 155752470313 completed SUCCESS. Actual logs show 141/141 Node tests, 0 failures/skips; 8/8 Chromium viewport/theme runs (320x740, 360x800, 412x915, 1280x900; Silver and Rose). Browser test uses synthetic inputs and denies external network. It does not exercise a live authenticated mission.
- M7 added eight cross-module synthetic tests in 7cb617e5863c489f2f1515b9d86f3d9a9ba132a4; CI suite updated in 60e5e6e55108a66306a31dd9c1e6a8e3ec54be26. Retest: https://github.com/zsoltandmonika-cloud/berlet-app/actions/runs/50478277806, job 155754538625 SUCCESS on 60e5e6e55108a66306a31dd9c1e6a8e3ec54be26. Observed logs: 149/149 Node tests, 0 failures; 8/8 Chromium viewport/theme runs. Independent LILLI-012 still READY at readback. This is not live provider E2E.
## Release blockers
- M0: real supported ChatGPT/Codex authentication, entitlement, zero incremental cost and live test unverified. Engine launch stays disabled.
- M2: volatile request registry, not persisted; actual provider authorization/revocation/audit not connected.
- M3–M4: reducers/policies only, no durable authenticated command service, transaction/CAS/outbox, operation-bound approval evidence, independent QA evidence for test_pass, or dispatch adapter.
- M5: derives time from supplied recorded events, no server feed or live dashboard wiring; ETA/recovery duration not fabricated.
- M6: message model only, no authenticated persistence, live AI replies, private attachment storage/scanning or real file upload.
- M8: native same-origin/same-window SHO integration and actual standalone browser regression not tested; current external Alpha launcher stays in place. Current Alpha is an earlier visual build, not the current feature head.
- Lilli independent QA requested separately. No independent PASS claimed. Review trust boundaries: client-supplied verified flags must never be treated as evidence; bind approval, operation and test evidence to exact payload and version, enforce per-project authorization on every read/write and use server-generated identity/time.
## Verdict
RELEASE HOLD. Synthetic regression is useful but not proof of end-to-end execution. No new provider calls, spending, main merge, production deployment, or change to approved visual shell.
