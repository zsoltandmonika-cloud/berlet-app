# Recovery: PWA release gate audit — 2026-12-20

## Verified baseline
Main Mission Control chat release f603c155b82792727fd5e787b5086e856404bc8a; Edge PWA QA run 50593435406 failed three checks. The same three failures are present in pre-chat main run 50590081382 (d320af0c6861ef60604d7194c70a242553ce9876). They are not caused by the chat shortcut. The chat-specific browser/postgres run 50593039758 passed. Production browser publication has not been verified.

| Check | Observed cause | Proposed safe repair |
|---|---|---|
| edge-install.test.cjs:63 | Test expects literal unversioned ./sw.js, launcher now registers ./sw.js?v=3-calendar-handoff with the same scope. Existing cache allowlist and exclusion logic are unchanged in inspected code. | Update assertion to explicitly allow the approved version, retain cache and OAuth safety assertions; run complete suite. |
| native-nav-fallback-v1064.test.cjs:5 | Current sh9/index.html has JS-only buttons for HealthHub, Family Guard, Smart Travel. This is a genuine no-JS fallback regression. | Restore real first-party href links for these three existing destinations without changing appearance, profile, navigation destinations or behavior. |
| native-nav-fallback-v1064.test.cjs:15 | Test expects previous .wrap .grid markup and obsolete selectors; current home uses .module-grid and data-module. | Verify actual anchor styling and default navigation using current markup; retain equivalent regression coverage, not just remove assertions. |

Observed baseline sh9/index.html blob 6bb2348face0bd11e0c9216077cfa095aa463b39; launcher 38807ea16c55acd62fde3b528e50390f91d3dcd7; sw.js 7cc0ecee96964e94d370f3a84d57c485923bb1c7. Do not copy an old home or replace current Golden Standard to satisfy old selectors. No root changes made by this audit. Repair in an isolated branch from current main, independently test mobile/desktop and no-JS navigation, and do not waive PWA gate. Live Activity candidate 96d4e070b96fb6e67daeb35868d421f147fd4ce0 and browser QA 3034b2ebcf7a2889ab7cc6c85a9e7a44e0b34b78 provide recorded snapshot evidence only, not realtime push. 
