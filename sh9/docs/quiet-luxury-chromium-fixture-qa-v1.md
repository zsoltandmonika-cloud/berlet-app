# Quiet Luxury — Chromium fixture QA — 2026-12-07

Result: **120/120 assertions passed across 12 cases** in a local real Chromium browser using Playwright. This is a controlled synthetic DOM fixture, not the full application, live data or physical S24 Ultra.

Exact source bytes checked against Git blob SHA using git hash-object:
- healthhub/guardian/quiet-luxury-family-v1.js: 7730055b45871e2f1dc2658804cd228d85aa6bc9
- healthhub/guardian/quiet-luxury-family-v1.css: 405c67e9220084de7533af9cc8630eb95af96079

| CSS viewport | Rose Gold | Platinum Silver |
|---|---|---|
| 320 × 640 | 10/10 | 10/10 |
| 360 × 780 | 10/10 | 10/10 |
| 384 × 824 | 10/10 | 10/10 |
| 412 × 915 | 10/10 | 10/10 |
| 768 × 1024 | 10/10 | 10/10 |
| 1280 × 800 | 10/10 | 10/10 |

Per case: 10 tiles; 5 columns/2 rows; full-width Smart Match host; no horizontal page overflow; eight original DOM node identities; fixture speed 42 km/h; fixture zero weather 0°C; Original rollback; wrong-profile speed suppression; no JS exceptions.

The fixture uses the exact two pilot files above, a simplified native dashboard shell, mocked authorized GPS/weather, and placeholder map. It does NOT include the full cascade of production styles, actual map/dock, final artwork, Android safe-area behavior or service worker. Network access to the repository from the local browser runtime was unavailable; source copies were obtained from the GitHub connector and byte-checked. No visual acceptance or real device gate may be declared green from this test.

Hero Registry expanded to 33 entries (14 existing main entries + 19 newly source-read submodules) plus seven directory-listed Shopping candidates pending source audit. The 19 additional entries carry exact source blob SHAs. 12 have static selector candidates; seven need runtime investigation. Full inventory coverage is not yet asserted.

Release decision remains NO-GO. No production merge, OTA or deployment.
