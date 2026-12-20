# Image stability QA — 2026-12-20

Scope: branch `fix/sho-image-stability-20261220`, code commit `4c2ede8c91fd8ae6017455bfeae477a7b79e5f46`. No production deployment.

Local Chromium (412 × 892 CSS px, DPR 3.5), Python Playwright, manually copied functions from the pinned commit (not full application). Provider endpoints and image HTTP responses mocked; no external image queries or AI requests, no additional provider charges. DOM and actual Chromium image decoding exercised.

| Test | Result |
|---|---|
| HTTP 404 thumbnail, valid original PNG | PASS; original decoded, answer visible |
| Both image URLs fail | PASS; source and answer retained |
| Stream-only image survives final merge | PASS |
| Duplicate image removed | PASS |
| Private merge excludes media | PASS |
| Both mocked providers stall | PASS; 6501 ms deadline |
| Abort during image search | PASS; 50 ms |

Limitations: full-page/PWA integration, actual provider availability and permissions, CSP, real image relevance and rendering on physical device not verified. Do not mark live visual reliability green or merge solely on this fixture QA. Existing production engine and Oracle V2 unchanged.

Next gate: full app browser regression on pinned branch, using mocked authenticated SSE; verify early media survives final rendering, then controlled real image search within existing zero-extra-cost policy. Hosted Plan Sharing approval remains a separate release blocker for the new native engine.
