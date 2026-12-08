# Family Guard reference correction
Reference: user-approved 2026-12-08 Family Guard phone design. Target: coherent luminous rose-gold glass, platinum-silver counterpart, full-width native Smart Match, 2x5 native tiles, real map and harmonized internal/global docks. Native functions, labels and semantics remain authoritative; rendered mock values are not real values. This CSS pass covers lower BKK/admin panels and search, metallic highlights and dock. No claim of visual parity until actual device screenshots are compared. Base 805e90bbd4012f4c80a8c48f945461186685a679; do not overwrite concurrent main edits. Original and standalone transit excluded. No new service, no OTA, no production deployment.

Map-first revision: portrait phones only. 48px heading, 124px minimum Smart Match, 56px status rows, 48px quick launch, 54px global dock; 18–22px icons. Native map-fit measurement unchanged; test visible map after subtracting search overlay. No production update. New geometry checks and offline browser run pending.


Round 1 (47977758259): 16 cases, 158 passing checks, 6 failures, zero blocked. All six failed only noHeaderDeadSpace, both profiles, all three portrait viewports. Raw map boxes measured 326, 396 and 461px respectively (before search overlay). Shared controls hide native profile via visibility rather than display; earlier Quiet Luxury rule put it into flex flow. Remove its layout box only in compact Quiet Luxury when the real shared Quick Launch is present; preserve button and its delegated click. Add native delegation presence check and measured quick/search geometry. Retest pending; do not promote stale branch over current main.

Release 2026-12-08: focused QA run 47992666502 passed 170/170, 16 cases, zero blocked. Native-first legacy QA 47992666640 failed one assertion in unchanged guardian-live code. Owner requested production rollout; visual device acceptance still pending. Copy only five tested retrofit files onto latest main, preserve intervening BKK updates. Backout branch backup/pre-family-guard-map-first-20261208.


First-paint hotfix: legacy Hero background and photo pseudo-elements previously remained visible until qlFamilyReady. Disable only obsolete decorative layers at initial theme selection; shell palette also available before readiness. Keep native controls and all data logic intact, Original and transit unaffected. Add before/after readiness CSS assertions to offline QA. User reported underlying old layer; actual device validation pending.


Mobile screenshot 2026-12-08: corrected fullscreen double surface (legacy purple ::before over themed outer button), tightened right controls to 74×36 without removing labels, preserved 44px fullscreen hit area, aligned dashboard edges and capped tram glyph 22px. RAG and live map retained. User annotations interpreted as width/controls corrections; visual acceptance pending. Earlier first-paint QA and legacy suites not fully green at authoring.


Upper reference v6: 52px header with metallic ribbon and real settings shortcut to existing accordion. Smart Match departure-first simple state places genuine urgency capsule between the two times, tram centered with correct glyph. Green capsule indicates actual departure readiness, not a fabricated delay of zero. Other states keep native secondary text. Map geometry unchanged. Owner screenshot reference used; no pixel-parity claim.


V7 approved reference: removed V6 absolute footer layout entirely; use native three-column grid for times and tram and normal-flow centered RAG status beneath it for all detail states. Preserve existing labels, urgency, timetable and map logic. Added synthetic DOM geometry checks for green/amber/red × details on/off. Test and physical visual acceptance pending. No static mockup is substituted for live data.


V8 user-requested compact reference: for promoted journeys with tram and real RAG status, replace V7 middle row with centered tram directly under route, then shared bottom row of left time, status, right time. Target 108px simple / 118px detail card track versus 124px before; preserve 56px status tiles and native map fit. Other journeys keep V7. Updated offline synthetic geometry tests for centered non-overlapping status, labels and compact height. No fabricated time or status. Device acceptance pending.


V9 explicit user request: remove duplicate upper Back and integrate Family Guard title, emblem, subtitle and native settings shortcut inside the Smart Match tile, outside its clickable link. Remove redundant Smart Match heading. Compact portrait tile target 130/140px including the 34px brand versus previous 52px separate heading plus 108/118px tile. Preserve native schedule state and original rollback. Test and device validation pending.


V10 approved lower-row reference: metallic bus, actual origin-specific home/office pictograms, thin separators, centered RAG and unchanged tile heights. CSS-only decorative glyphs; one derived origin attribute from already validated native direction. V9 QA 48000442054: 362 pass, 18 compact-height assertions fail, no blocked cases; the revised test checks actual containment rather than arbitrary minimum blank height, with new icon and time overflow assertions. V10 tests and device verification pending.


V11 user-approved front-facing bus glyph with solid metallic body, cutout windscreen and headlights; distinct office-building glyph for Irodából, existing house for Otthonról. All lower-row icons use 27×30px boxes across both text lines without increasing panel height. Existing route and RAG semantics unchanged. New geometry checks; device validation pending.


V12: user-supplied close-up reference rounded solid front-facing bus, single wide windscreen, destination slit, two round headlights and feet; redrawn as metallic SVG mask. Bus only enlarged 30% (27×30 to 35.1×39 CSS px), origin icon and tile height unchanged. Redistribute column widths to accommodate bus; overflow checks retained. Publication and device acceptance pending.


V13: portrait Quiet Luxury map-first compact controls requested by owner. Quick Launch 48→42px, bottom dock 54→46px, address input/button height 40→36px with reduced tray padding, map top margin 4→2px. Map control stack 68×32px right 2px, top 3/37/71px; zoom column moved above search and slimmed. Native functions, approved Smart Match and original/fullscreen layouts untouched. Expected ~22px additional map height before live measurements. V12 focused QA 48002694695: 470 passed, 18 compactMatch checks failed in simple synthetic state; still unresolved. V13 QA and publication not yet verified.


V14: common three-state glossy RAG material, remove exact duplicated urgency words from the secondary note only in valid Quiet Luxury RAG states (retain meaningful schedule detail), align status capsule at bottom of time row. Neutralize good Energy tile border only, leave meaningful warning states and icon colors. Lower dock contents down; 32px address controls and explicit normal-mode dock adjacency, typing unaffected. V13 QA 482 pass/24 fail (6 search height, 18 compactMatch); revised V14 not yet verified. No change to urgency calculation or GPS.


V15 user annotation: tram number placed before tram icon, departure time larger (16–20px), all on one row inside same 27px capsule. Lower dock contents bottom-aligned without resizing the dock. Existing status, route data, map, and approved bus/home icons unchanged. V14 focused QA failed (details not yet reviewed); V15 publication and geometry verification pending.


V16 user-requested optical balance: bus 35.1×39 → 31×34px, origin glyph 27×30 → 33×36px (outline needs slightly more area than solid bus); route title raised 3px without changing layout tracks. Preserve approved icon silhouettes, tram layout, RAG, map and taskbars. Updated geometry assertions; publication and visual acceptance pending.


V17: user-requested larger lower captions 8→11px, map top margin 2→0px; resting search tray 36→24px and bottom edge raised 12px relative to dock. Focused search retains previous 32px controls and keyboard positioning; minimum resting control height 24px, no removed actions. Taskbar and approved icon/route design unchanged. Reducing the tray and raising its bottom by equal amounts leaves its upper edge approximately unchanged (12px separation below); map top gains 2px. V16 focused QA 48009526418: 602 pass, 18 existing compactMatch simple-state failures, zero blocked. V17 publication and geometry verification pending.


V18: owner-requested narrower/smaller right-hand MapLibre zoom/compass stack, group width 32→28px, button height 30→27px, bottom inset 44→52px (8px up). Existing MapLibre behavior, colors and full-screen/original views retained. Offline geometry assertion conditional on actual controls being present; real map/device validation pending. V17 caption and search adjustments retained.


V19: user-requested resting search height 24→25px and bottom edge 1px lower (58→57px inset). Upper edge unchanged; focused search and all other controls unchanged. QA expectations updated; publication/device verification pending.


V20: user-requested resting search height 25→26px and bottom edge 1px lower (57→56px inset). Upper edge, focused search and all other controls unchanged. QA expectations updated; publication/device verification pending.


V21: user-requested resting search height 26→28px and bottom edge 2px lower (56→54px inset). Upper edge, focused search and all other controls unchanged. QA expectations updated; publication/device verification pending.


V22: user-requested resting search height 28→29px and bottom edge 1px lower (54→53px inset). Upper edge, focused search and all other controls unchanged. QA expectations updated; publication/device verification pending.


V23: approved portrait Quiet Luxury status tiles 56→52px in both rows; vertical padding 3→2px and gap 2→1px, preserving width, icon sizes, text styling, tile actions, Smart Match header and search/dock geometry. Target map gain 8px total; mobile visual and geometry verification pending.


V24: approved portrait Quiet Luxury status tiles 52→48px in both rows; vertical padding 2→1px, preserving width, icon sizes, text styling, tile actions, Smart Match header and search/dock geometry. Target map gain another 8px (16px versus V22); mobile visual and geometry verification pending.


V25: user-requested resting search height 29→31px and bottom edge 2px lower (53→51px inset). Upper edge, focused search, 48px status tiles and all other controls unchanged. QA expectations updated; publication/device verification pending.


V26: normal portrait map maximize button top/left inset set to 2px; preserve existing button hitbox, glass material, glyph and full-screen exit positioning. Existing bus (31×34px) and origin (33×36px) icon boxes remain as approved optical balance. QA expectations updated; publication/device verification pending.


V27: owner designated middle Quick Launch bar as canonical per-profile glass reference. Alias card material to existing bar gradient, apply same gradient and exact shadow token to Smart Match hero, ten status tiles, search tray/input/buttons and global dock. Preserve reference bar itself, Rose Gold/Platinum Silver profile distinction, all sizes, native map, RAG and listening state. Resting search edge uses inset outline rather than an extra shadow so geometry stays fixed. Added computed material/shadow equality tests; publication and device appearance pending.


V28: thinner canonical Quick Launch and global dock rim (1.5→1px); soften shared inset rim and glow without changing gradient, direction, dimensions, or profile hues. All V27 matched surfaces use the same refined shadow. Publication and mobile verification pending.


V29: Rose Gold shared material key light moved from 17% to 50% at top; complementary bottom reflected glow from 78% to 50% for a symmetric vertical lighting axis. Preserve existing color stops, intensity, shadow token, rim thickness, geometry and Platinum Silver palette. All V27 matched surfaces inherit the same source. Publication/device verification pending.


## Startup cleanup V30 (2026-12-08)
Owner explicitly requested removing the retired presentation, not merely hiding it. Modern Quiet Luxury no longer instantiates original monitor/overlay/logo DOM; original markup is an inert template mounted only for Original. Smart Match now depends on the live header initialization flag rather than an obsolete image. Optional legacy GPS status dot is guarded. Prevent intermediate Original layout paint during native assembly without changing measurable geometry; after 8 seconds of failed initialization offer explicit Original recovery, no automatic fallback flash. Existing map, state sources, route links and original artwork retained. This commit addresses startup only; canonical Main Page palette audit and full CSS consolidation remain separate tasks. QA pending. Baseline rollback c30151906db472d76a45e145201faea5e7f61c56.


V31: user-requested single-unit search matching Quick Launch. Replaced the prior compact search overrides in place; one 42px shared height token, same radius, rim, glass and shadow, transparent borderless inner controls with 1px shared dividers. Existing portal aligns resting search to the measured Quick Launch width/x on mobile and retains keyboard positioning; zoom rail raised 11px to avoid overlap. Original and transit presentation unchanged. Tests now check actual equality and transparent inner components instead of obsolete individually glassed buttons. No new stylesheet. Syntax check and browser QA pending; startup concealment and palette consolidation are separate open issues.


V32: mobile portrait status tiles 48→42px, use existing Quick Launch height token for both grid rows and all ten cards. Glyph dimensions scaled by 42/48 (20→17.5px, Bluetooth holder 22→19.25px, Bluetooth SVG 18→15.75px, battery 15×9→13.125×7.875px). Keep text, state sources, layout outside status grid and desktop unchanged. Expected 12px vertical map space gain. Browser QA pending.


V33: exact Main Page material restoration. Verified shared golden-standard-v23.css against final Main Page declarations (13 token values per profile, plus category gradient). Remove Family Guard V29 local brown palette and V28 shadow replacement; remove V27 card→bar alias. Status tiles now inherit Main Page category glass (70/73% base opacity, 29/20% radial glows, 145°) and category shadow. Hero/Smart Match, Quick Launch, Search and Taskbar use Main Page bar material, including original Rose Gold rim highlights as additional background gradient rather than a DOM overlay. Main Page 42% quick divider and 31% taskbar divider. 42px geometry, semantic RAG colors and handlers unchanged. Main Page itself unchanged. Startup mask is separate unresolved issue. Browser QA pending. Rollback 9cae33e8beb7b83156782711c27f3c8f477fd096.


V34: remove both inset and external box-shadow from Family Guard hero/Smart Match host only, in existing base and reference declarations. Other surfaces retain Main Page materials and shadows. Hero artwork is not yet replaced in this commit. Browser QA pending.


V35: approved compact Family Guard banner, profile-specific local WebP assets, same existing host and layout. Artwork is a CSS background sized contain, no new DOM/image row or hero shadow. Existing settings, Smart Match, status tiles, search and map unchanged. Existing title remains accessible, visually replaced by title in artwork; lower background gradient preserves live text contrast. No grid sizing changes. Mobile visual QA pending. Rollback 660003092e099d09dafb608e01d1bd8688120162.


V36: snug-fit hero artwork; replace contain with center top/cover in existing declarations for both profiles. Preserves artwork aspect ratio and host geometry; excess image edges may crop, top title is prioritized. No new layers, assets or sizing changes. Mobile visual QA pending. Rollback 69e7a58d888dfdb247be907f07eedce6e939f0e6.


V37: remove redundant Family Guard logo SVG, title and subtitle creation from Quiet Luxury header, not CSS concealment. The artwork owns branding; accessible header group label and existing settings button remain. Delete unused logo-only CSS declarations. Preserve the existing header slot, panel geometry, Smart Match, original theme and all functions. Browser QA pending. Rollback bd86150a4958a1bc19442f03453dfaa39613ffa9.


V38: apply the existing RAG pill's 3D optical recipe to the tram badge (top-center 40% white radial highlight, 180° gradient, upper and lower inset reflections, diffuse outer glow), retaining teal base colors, gold rim, existing text/icon colors, geometry and data behavior. No new CSS layer; replace the existing tram surface declaration. Browser QA pending. Rollback afedcb9a02114a0c87874b052d67cbf7cbfbca44.
