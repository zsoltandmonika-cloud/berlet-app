# Mission 001 — Native Bridge Production Readiness
Owner approval: 2026-12-20. Autonomous execution without routine intermediate approvals. Status: APPROVED / QUEUED; execution evidence required for RUNNING or DONE.
Goal: hardware-independent, cloud-native SHO mobile integration at zero incremental cost, preserving the accepted v0.26 engine and existing production search. No Puter. No new infrastructure or registration without explicit approval.
Read-only references:
- Frozen release branch release/ask-lena-native-v026, commit 67da5c97b1783a3baf860017a1092251e726de1b.
- Integration branch feature/ask-lena-native-sho-integration, commit fb6c2e23a560f754866c60a67ac6b09d6f8c7bd6, PR #1280; check actual current state.
- sh9/ask-lena/native-hosted/INTEGRATION.md.
- Existing Supabase project and Vercel/Cloudflare infrastructure: inspect authorized nonsecret metadata only.
Evidence: accepted local v0.26 run 114.78 s UI, 76 images, bridge 114.631 s, first preview emitted 15.227 s, 5076 output tokens. Cloud telemetry media version label is stale; no causal speed claim. Do not reproduce private prompts or credentials.
Milestones:
1. Verify frozen commit and renderer/CSS parity; record hashes.
2. Check documented supported hosted authentication and existing cloud runtime compatibility, resource limits and free-tier feasibility. The user has approved plan usage for the local test; hosted eligibility remains unverified. Do not relay local credentials or bypass provider rules.
3. Inspect existing integration contract and legacy request path; identify minimal remaining transport work. No live paid calls or speculative OAuth endpoints.
4. Execute isolated synthetic SSE and renderer tests on mobile/desktop when tools allow, including early preview, progressive images, completion, partial result, abort, cross-profile isolation, and legacy search behavior. Fixtures must be clearly marked synthetic.
5. Check security: authorization, media ownership, private-data routing, no token exposure, SSRF, resource and cost boundaries. No new access grants.
6. Regression QA, independent checks when available, record real results and untested areas.
7. Prepare minimal release checklist and rollback plan; do not merge/deploy production or activate native routing under this worker. Preserve existing search and main.
8. Write timestamped results and blocker/next-action summary. Do not invent progress.
Write only on feature/sho-mission-control, within sh9/ask-lena/mission-control/missions/MC-001/ (evidence, test fixtures, reports); do not change frozen v0.26, image selection or design, integration branch, existing mission shell, production data or unrelated tasks. Existing scope and release gates remain binding. Continue independent work where a dependency is blocked. No user interaction required for routine tests; stop at real authorization/cost boundaries. On subsequent runs read prior evidence and avoid repeating completed work; report final readiness truthfully.
