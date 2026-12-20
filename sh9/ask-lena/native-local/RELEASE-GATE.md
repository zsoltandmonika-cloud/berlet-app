# SHO Ask Léna 2 — Native Release Gate

Status: RELEASE HOLD for hosted production — v0.26 local candidate / v0.16 adaptive media, assessed 2026-12-20.
Scope: local Native Pilot; no production deployment authorized by this record.

## Verified baseline

- Windows local Astra run at 2026-12-20 00:24:39 UTC: completed; browser 129.60 s, bridge 129.478 s, first preview emitted 18.991 s, 11 displayed source images, 9 citation URLs, 4 web calls, 5709 output tokens. Numeric central telemetry and user report agree.
- User visual rating 4.2/5, previously 3.5/5.
- Local adapter syntax, CRLF parity, citation handling and partial-payload fixture checks passed. These are not physical-phone or live fault-injection tests.
- Existing production Ask Léna 2 HTML unchanged in pilot branch (blob `373669a5bc1070add6dbc78f65a96fd9fb233e39`).
- Loopback binding 127.0.0.1, exact host/origin and CSRF validation, public-query restriction, no API key or paid fallback. Keep these controls intact.
- Existing v0.15 image research engine retained as rollback baseline. Subsequent user-approved optimization permits an independent adaptive v0.16 successor, without modifying installed v0.15.

## Authorization gate — HOLD

The 2026-12-19 account-access notification names SHO Native Bridge Local Test. It is not approval for remotely hosted plan usage. No hosted approval was found in the checked Outlook search on 2026-12-20. Do not equate absence in that search with rejection.

Official references checked 2026-12-20:
- https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt — local open-source and personal projects; paid or remotely hosted apps request access before offering integration.
- https://developers.openai.com/siwc/website — partner website authorization flow.
- https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites — separate plan-usage consent for eligible participating apps.

No exposing local bridge via LAN/public proxy/tunnel, no copying protected OAuth credentials into cloud, no sharing account tokens between users, and no substituting a billed API. Hosted access and approved registration must be established separately.

## v0.26 implementation update

The user approved the audit optimizations and subsequent release. The candidate removes forced low reasoning and unconditional web research, allows relevant image-oriented searches, adaptively presents several source images, expands reliable section binding, supports Wikimedia and ordinary source query parameters, removes the HTML width cutoff, and adapts source/candidate/alternative/time budgets. Original HTTPS/public-network/credential and memory safeguards remain. Separate authenticated production-profile concurrency remains a hosted integration item, not implemented in the one-account loopback transport.

## Release checklist

- [x] Actual local v0.25.2 completed run with images and elapsed label.
- [ ] New v0.26 Windows launch/preflight and live representative searches; no content disappearance.
- [ ] Physical Galaxy S24 Ultra: Rosegold and Silver Platinum, responsive answer, tables, links, scroll position, haptic and audible success cue (where browser/device allows).
- [ ] Hosted approval with eligible plan usage for intended deployment and users, including documented credential/consent model.
- [ ] Authorized hosted backend validation: server-side protected credentials, OAuth state/PKCE, identity and scope validation, user isolation, revocation, usage limits, HTTPS, no paid fallback. No personal SHO data sent to public search.
- [ ] Staging integration: keep existing taskbars, theme, search dock, introduction and all existing private workflows; UI stays independent of transport. Feature flag default OFF; isolated read-only status and explicit opt-in. Preserve source/section/stream contract.
- [ ] Authorized mobile end-to-end staging, rollback and production release gate.

## Next allowed engineering work

Continue local UX regression tests and prepare a transport-independent renderer/staging contract without opening remote access or changing the production page. After hosted approval, use the authorized website/partner integration instead of relocating the Windows test credentials. Main remains unchanged until gates are satisfied.

Performance: 129.60 s is a successful but slow run, not the latency target. No matched-trial evidence of speed improvement. Maintain content depth and compare adaptive image selection with the rollback baseline. Avoid treating the 4.2/5 user score as a physical-device verification.
