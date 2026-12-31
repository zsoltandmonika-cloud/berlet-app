# Shared Task Controller V1 — engineering candidate (COAI-007 / #1446)

Owner-approved direction, 2026-12-31: reuse Ask Léna 2 for Smart Answer, one active task globally across both modules and both profiles. No separate model, new subscription, Oracle model install or parallel module-level model calls. Léna drafts; Lilli validates within the same admitted task. The existing Ask Léna search behavior must be preserved, with only admission/release wrapped around it. A busy client gets a neutral busy state; a fresh user gesture can retry when available. No persisted mail queue or automatic retry.

## Verified baseline
The current Ask Léna 2 frontend routes ask/status/history to deployed Supabase Edge Function `sho-lena-ulc-v1`, inspected read-only at version 50. Its deployed source is newer than the checked-in ultra-low-cost snapshot. It uses authenticated profile resolution, `sho_lena2_server`, `sho_lena_ulc_v1_guard` reservations and a project credential for paid Responses API calls. Single-task scheduling prevents overlapping jobs but does not make these calls free. The existing RC3 zero-credit, retention, private-mail consent and binding requirements remain hard gates; no approved production authorizer yet.

## Candidate
- controller.mjs: server-only lifecycle contract, reauthorization before dispatch, strict zero-credit mail policy, no task content in coordinator, fail closed. The trusted worker must establish terminal provider quiescence. Abort/timeout/error alone cannot release a slot.
- slot.review.sql: review-only durable global singleton, transaction-atomic claim, exact fenced release, private schema/RLS and server-only grants. No automatic expiry: uncertain completion intentionally blocks further work until a trusted operator verifies quiescence. No task text, credentials, recipient or message identifiers stored. No live migration executed.
- controller.test.mjs: synthetic coordinator tests, including competing profiles/modules, paid-denial, revocation, cancellation, stale release, uncertain completion and RPC failures. Mock tests do not establish production cross-isolate behavior.

## Integration gates (not completed)
1. Review exact deployed v50 bundle and pin it as integration base without modifying search logic. Wrap the entire `ask` model-work lifetime including stream completion; status/history and non-model UI remain available. Audit other potential model entry points before claiming global coverage. Do not release in a generic finally/cancel handler if any remote request is unconfirmed.
2. Review and test SQL in an isolated database with simultaneous transactions, privileges, forced RLS, identity swap, failed RPC and stale fencing. Test service-role profile access and server-side session revocation. No production migration/Edge deployment in this branch.
3. Add a dedicated `smart_reply` action via the approved RC3 one-use authorization boundary, not the existing search/history prompt. Use bounded mail text and instruction only, no tools, memory, attachments, model logging, training or retention. Revalidate exact binding and entitlement; default deny. Shared Cost Gauge remains source of truth; paid inference requires separate owner approval and change to the RC3 cost contract. No automatic fallback.
4. Synthetic cross-module E2E and physical S24 UAT; independently evaluate bilingual quality. Zsolt pilot first, then Mónika opt-in. All flags false, authorizer null, no live mail or inference until gates pass. Existing Connect One release remains independent.

Rollback: no production changes in this candidate. Future enablement must be independently reversible, and a lock must never be cleared simply because a client disconnected.
