# SHO Mission Control project dispatcher · current-main integration

This branch ports the bounded multi-file transaction candidate from
`poc/sho-mc-project-transaction-20261221` onto the current `main` lineage
without merging the old, substantially diverged POC branch.

The dispatcher is restricted to the two owner-scoped approved requests:
- MC-002 · Smart Travel Golden Standard UI refresh
- MC-003 · Digital Wallet Golden Standard UI refresh

It verifies the registry canonical SHA-256, canonical JSON versus the RLS-returned
scope, explicit owner approval, six milestones, exact active route inventory,
zero extra budget, MAX execution profile, release policy and safety stop rules.

It resolves the active HTML routes and their module-local CSS imports from the
original pinned commit. Every editable HTML/CSS file is read again at the current
target commit and compared by SHA-256. Any source drift blocks dispatch and
requires review. Shared SHO CSS, JavaScript, APIs, tests, auth, storage, worker
code, workflows and unrelated modules remain read-only. Editable paths are partitioned into bounded 2–12 file batches for the existing
multi-file patch engine. The live pinned-source inventory currently resolves to
53 Travel text files (9 HTML + 44 module CSS, 5 batches) and 11 Wallet text files
(1 HTML + 10 module CSS, 1 batch). The approved hero image targets are tracked
separately and both are absent from current `main`.

## Verified boundaries

The approved base is `f03b73c06f5acbf903253916c802f3f8ff94ae14`; current `main`
was `df904e7c406722d4eb65d6a1736f99a8493ed852`. GitHub compare reports only
three intervening commits and no changes anywhere under `sh9/smart-travel/` or
`sh9/wallet/`, so the route and module-file baseline is unchanged. This check is
repeated per editable file at dispatch time, not trusted as a permanent result.

- The older project-transaction POC has four passing synthetic tests.
- The new dispatcher tests exercise owner approval, scope tampering, zero spend,
  route/CSS resolution, batch bounds, baseline drift, hero-target collision and
  cross-module CSS rejection.
- This branch does not write to Supabase, call Codex, create production branches,
  merge, deploy, or install anything on Oracle.
- The existing publisher is still a candidate: its current QA binding is generic,
  its synthetic tests do not prove project-specific live browser acceptance, and
  a trusted rollback/release verifier is not yet complete.
- PWA dispatch, persistent multi-batch orchestration, binary image generation and
  upload, project-specific independent browser QA, rollback, and Oracle service
  installation remain gated.

No production behavior changes in this iteration.
