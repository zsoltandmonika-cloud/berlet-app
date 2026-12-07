# SHO Theme Studio – isolated preview

Baseline: fb112cf4fff51d8b63eb7c5d69dc44d471806046

Original is a reference to the complete Git snapshot (not a standalone assets archive). Browser save/export preserves the exact reference, not live data. The separate backup branch is `backup/sho-standard-main-20261207`. Candidate tokens come from the current Quiet Luxury pack. `Deploy to Preview` changes only the studio's namespaced browser state. Static iframe disables all application JavaScript; no production settings or deployment. Visual acceptance requires a separately hosted branch, and administrator confirmation. No new dependencies. Admin link is not a server authorization boundary; the sandbox contains only public design assets and no account data. Production integration and secure publishing are intentionally absent.

Core checks (in-memory browser-storage substitute):
- PASS default original
- PASS draft before baseline blocked
- PASS baseline exact after reopen
- PASS activate before restore blocked
- PASS preview candidate after reopen
- PASS rollback exact baseline
- PASS revision retained
- PASS invalid pack rejected
- PASS corrupt store original fallback

Independent fallback: `original-safe.html` loads a script-stripped static copy of the exact baseline Startpage in a sandbox without running studio or production JS. The preview import checks the original Git blob SHA-1 over fetched HTML bytes. Admin must explicitly restore before confirming restore. This is a static design fallback, not a live-app production rollback.

S24 Ultra reference: 412 × 915 CSS px (approximate usable viewport); tablet and desktop presets. Live preview controls change the isolated draft, not the saved/active theme. The separate preview window follows the same namespaced local-storage draft on the same origin; no cross-device synchronization. Fullscreen supported where browser allows. Effects are optional per-profile saved tokens. Static Startpage only; dynamic components and full module previews are not yet certified.
