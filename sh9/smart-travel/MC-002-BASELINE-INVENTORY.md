# MC-002 — initial source inventory
Baseline: d320af0c6861ef60604d7194c70a242553ce9876. Visual-only; no production files changed in this iteration.

Verified files (baseline blob):
- index.html cf8754a6f95136f2b85d869be353df1ab7e659e8
- README.md 5925eb0c6263f4c540fc9da4de5767eb5ec0cfaf (historical context; actual routes override)
- public-transport/index.html d48aafaf34ed02db8e367243f440f63209837f1f
- public-transport/smart-trip/index.html 23cd77c1a64a80a45fdc1cecccb94622bc5eb9ab
- taxi/index.html 42c19183774ef60b75c276fc7e14afe823e741a
- my-trips/index.html 4a193f718f7acf8135581beba038ca76932aaab6

Root references existing approved hero, weather/world clock scripts, public transport, Smart Trip, Taxi and My Trips, plus external Family Guard planner/favorites and flight tracker. Preserve those external routes and all behavior. Public Transport points to BKK grand-concept, MÁV and Volán; audit those recursively next. Smart Trip has result, map, trip pack and import dialogs; Taxi route/fare/map/favorite workflow; My Trips files and secure reader dialogs, ticket transfer to Wallet and tracking. Preserve APIs and handlers; shared styles and assets are read-only unless separately scoped. Search also located Smart Trip v5/AI variants and native pilot docs; determine active descendants vs historical experiments before any redesign. No exhaustive route claim yet.

Golden Standard baseline candidates: sh9/shared/golden-standard-v23.json (21b28d955e9a42b1d07d8432069e245bd4e28d93), sh9/docs/quiet-luxury-design-standard-v1.md (c5f0ea4c4bc54c4cea5a6e1639d43d1114e70815), approved compact controls, inherited profile themes. Validate most recent live activity/HealthHub reference and exact current 11-character assets before visual changes. Do not mix earlier proposed palettes with approved production tokens.

Next: complete recursive route inventory, map current CSS/DOM and handlers; use synthetic QA only. No full inventory pass or visual QA yet. Active interval was not separately measured, durations remain null; GitHub records the actual evidence publication time. No additional cost.
