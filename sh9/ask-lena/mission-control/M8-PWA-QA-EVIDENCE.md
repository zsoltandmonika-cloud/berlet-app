# M8 — Native SHO PWA integration QA evidence

**Run date:** 2026-12-19 (CET)  
**QA commit:** `58554c1f8f81502b27642a6ec65a0500bbb3ec42`  
**GitHub Actions:** [SHO Mission Control QA #77](https://github.com/zsoltandmonika-cloud/berlet-app/actions/runs/50500429850)  
**Result:** PASS — browser and PostgreSQL jobs completed successfully.

## Verified in CI

- Mission Control launcher is in the persistent Ask Léna header and is not moved into the collapsed mobile drawer.
- Launcher opens `./mission-control/index.html` in the same tab and same origin; it has no `target="_blank"`.
- Only the cosmetic theme enum is handed off in the URL fragment: `#theme=rose` or `#theme=silver`. No profile identifier, credential, personal data or query parameter is passed.
- Mission Control loads the existing SHO manifest; manifest ID, start URL, `display: standalone`, and `/berlet-app/` scope were checked.
- The existing service worker is registered at `/berlet-app/sh9/`; Mission Control is within that scope.
- Return navigation opens the existing Ask Léna page in the same tab and restores the corresponding cosmetic profile theme.
- Silver/Platinum and Rosegold were tested, including direct entry defaulting to Silver/Platinum.
- Mission Control and `/api/` resources do not enter the existing shell cache. The protected dashboard endpoint fails closed with HTTP 401 in the isolated test.
- No horizontal overflow in the tested viewports.

## Test matrix

- Responsive bilingual browser suite: 320×740, 360×800, 412×915 and 1280×900, both themes — 8/8 PASS.
- Native route integration using the actual repository Ask Léna HTML, Mission Control module, manifest and service worker — 412×915 and 1280×900 — 2/2 PASS.
- Unit/integration suite — PASS.
- Disposable PostgreSQL persistence/RLS test — PASS.

The browser test serves the checked-out application files from an ephemeral local HTTP server. Cross-origin network requests are blocked and no private account data is loaded. The minimal local shell only registers the repository's real service worker.

## Explicit limitations / release gates

- This is real Chromium browser QA against the actual checked-out application files, **not** an OS-installed PWA test on a physical Samsung device. Android/Edge installed-app UAT remains outstanding.
- The live SHO is hosted at GitHub Pages. The Mission Control feature branch has not been merged into `main`; production remains unchanged.
- A Vercel preview attempt was not available because the Vercel account reports that no GitHub account is connected. No production deployment or alias change was made.
- Mission Control remains an Alpha/preview capability: live mission telemetry, project chat and verified ChatGPT/Codex execution are not enabled. M0 eligibility and zero-incremental-cost feasibility remain unverified.
- The owner requested skipping the Lilli-specific review; no Lilli review is claimed in this evidence.

## Rollback

Keep the release as a dedicated, isolated change. If a later production merge causes a regression, revert that dedicated merge commit on `main` and allow the existing GitHub Pages deployment to restore the prior version. Do not revert unrelated SHO commits.

**Disposition:** Native same-origin route implementation and CI browser QA pass. Physical installed-PWA UAT and production release remain separate, not-yet-completed steps.


## Release-branch reconciliation

- 2026-12-19: merged the current `main` tree into the approved feature branch using a two-parent merge commit; only the 47 inspected Mission Control/PWA paths were overlaid onto the current main tree.
- Main's seven intervening commits and their unrelated HealthHub/Family Guard data remain preserved; no files outside the approved Mission Control scope were changed by the reconciliation.
- Reconciled feature head: `959f611e0887aa102d3dce9e9e18366a079c4859`.
- Re-run the full QA suite against this reconciled head before merge.
