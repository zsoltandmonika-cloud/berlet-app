# SHO Golden Standard — Quiet Luxury v1

Status: approved design direction; pilot only, not production release.
Reference: approved Main Page and Family Guard mockups, 2026-12-07.
Original remains default until explicit activation; preserve all original assets, layout and behavior.

## Design tokens (proposed exact values; pending device validation)
| Token | Rose Gold / Mónika | Platinum Silver / Zsolt |
|---|---|---|
| background | #191417 | #111720 |
| surface | #39282B | #303A47 |
| primary | #D4A195 | #C4CDD8 |
| highlight | #F4D6CB | #EEF2F6 |
| edge | #C99B89 | #AEBAC8 |
| glow | #E8B4A0 | #D7E4F2 |
| text | #FFF5F0 | #F4F7FA |
| muted | #D8B8AD | #B9C4D0 |

Semantic colors independent of theme: success #70D99A, warning #F4C76A, danger #F16C78, unknown #9299A3, Bluetooth #79BFFF. Existing RAG meanings and live evidence rules take precedence.

## Approved compact control typography · 2026-12-18

**Status:** user-approved Golden Standard, visually accepted on Samsung Galaxy S24 Ultra portrait in Ask Léna 2.

| Property | Approved value |
|---|---|
| Font size | `clamp(11px, 3vw, 13px)` |
| Font weight | `400` · Regular |
| Compact tile-label line height | `1.15` |
| Search/input line height | `22px` |

- The two lower **Short Version / Long Version** tiles in Ask Léna 2 are the visual reference.
- All other compact action tiles, secondary controls and compact search/input text should match this discreet, readable size.
- **Do not enlarge the two reference tiles** to match larger controls; bring the other compact controls down to the approved reference.
- Preserve existing control heights, hit areas, spacing, shape and theme unless a separate change is explicitly approved. Font size must not be used to reduce touch-target accessibility.
- This compact scale is for concise control labels and compact inputs only. Do not apply it indiscriminately to page headings, hero titles, body paragraphs, long-form reading text or safety/status messages where larger text is needed for legibility.
- Machine-readable source of truth: `sh9/shared/golden-standard-v23.json` → `compactControlTypography`.
- Visual implementation reference: `sh9/ask-lena/index.html`.

## Shared visual library
- Premium 3D smoked glass, translucent gradient surfaces, metallic edges, diffuse glow, layered wave background; restrained lighting.
- Icon source: existing canonical SHO inline SVG assets and handlers. New decorative icons use a shared SVG symbol registry (planned), consistent stroke, optical size and material. Do not invent a replacement navigation icon set. HD artwork uses vector or 2x/3x raster density, WebP/AVIF where appropriate, SVG for scalable symbols.
- Proposed spacing scale: 4, 8, 12, 16, 24 CSS px; radii 8, 12, 18, 24 px; minimum interactive target 44 CSS px where feasible; text contrast WCAG AA target. Typography system/Roboto with tabular numeric metrics.
- Hero: background, icon, title and live controls separated. Identical composition between profiles; only palette/material/light changes. Localized text remains HTML, not baked into artwork. No fictional live metrics.
- Hero registry schema: moduleId, parentId, route, active selector, originalAsset, originalRatio, originalCSS, newAssetByTheme, iconId, aspectRatioByBreakpoint, focalPoint, safeArea, overlaySlots, localeKeys, owner, version, status. Keep original exceptions until audited. Proposed master artwork canvas 1920x1080, not a forced crop rule.
- Universal taskbar: exact approved Main Page component and icon order: Home, Ask Lena, green Smart Connect (SC), Notifications (existing unread badge), Admin. Same glass shell, assets, order, sizing, handlers across modules. Canonical existing shared navigation files sh9/shared/sh9-golden-bottom-nav-v924.{js,css}; audit actual Main Page dock before styling. No alternate navigation.
- Main Page: retain 3x4 grid and actual functional layout; two upper utility/info bars visually consistent with tiles, same height target subject to readable content. Health landing inherits common wave/glass architecture; retain existing actions.
- Family Guard: compact shield emblem instead of decorative photo; full-width prominent Smart Match; exactly 10 dashboard tiles (original eight IDs plus Live Speed and Current Weather); 2 rows x 5 columns on S24 Ultra. Preserve map, search, profile controls, RAG, live route pin, notifications and existing handlers. Future capacity expandable without reducing Smart Match legibility; no new features beyond two tiles.
- Family Guard original IDs: guardianBatteryV841, guardianGpsCardV845, guardianHealthCardV845, guardianPackOtaV1053 (Smart Location slot), guardianPackWifiV1053, guardianPackMobileV1053, guardianPackBluetoothV1053, guardianPackCloudV1053. Smart Match guardianSmartMatchMicroV1. Speed source existing verified owner snapshot in guardian-profile-follow-v837.js; weather source existing MetNet adapter and SHO weather flow. No new location collection; missing/stale readings show dash, not fabricated zero.
- S24 Ultra acceptance: portrait edge-to-edge available viewport, no unnecessary scrolling on landing, no clipping, account for safe areas and keyboard, preserve map interaction; tablet/PC retain responsive architecture. Test both profiles, original rollback, navigation, profile isolation, stale/offline states, notifications, Smart Match, search and map. No production rollout before approval.
- Future extensions: register new module/icon/hero with stable IDs; inherit tokens and shared components; no hardcoded profile colors in modules; seasonal palettes use same contract; version manifest and asset checksums, retain rollback; review visual screenshots at mobile/tablet/desktop breakpoints. Update this document and machine registry with each change.

## Pending
Full module/submodule inventory, final HD asset library and checksums, exact runtime dimensions, final color validation, executable token registry, UI implementation, device regression and OTA. Do not report these as completed.
