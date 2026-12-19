# SHO Mission Control — scope baseline v0.1
Mission start (CET): 2026-12-19 07:50:33
Status: M0 integration validation; no production deployment authorized until QA gates pass.

## Objective
Add an isolated, mobile-first Ask Léna submodule for autonomous project delivery with one mission-level approval, strict scope, observable milestones, and nonblocking project communication.

## Required milestones
- M0: verify supported ChatGPT and Codex adapters, entitlement, project context import limitations, and zero incremental cost feasibility. No undocumented session-token reuse. Record actual test evidence and blockers.
- M1: responsive GUI, existing Golden Standard, Silver/Platinum and Rosegold themes; mobile and desktop feature parity. Mission brief, expected outcome per milestone, settings, engine selector (ChatGPT/Codex/Hybrid).
- M2: project registry and access manager; requested and effective permissions shown separately; per-project read/write grants, explicit resource scope, revocation, provider audit. Default requested read/write for connected providers within project scope, but no access beyond actual grants. Credentials server-side only.
- M3: durable event-driven workflow, milestone transitions, retries, recovery, idempotency, pause/resume/stop.
- M4: immutable approved scope and acceptance criteria; out-of-scope parking lot; change request and budget lock; no unapproved spending.
- M5: server-derived LAP timing, active/wait/blocked/recovery states, real events/test evidence, no simulated live status.
- M6: persistent project chat independent of execution; user chat cannot silently change locked scope; attachments, decision log.
- M7: independent QA, unit/integration and mobile/desktop tests, regression, authorization and security checks; evidence before deployment.
- M8: isolated integration into Ask Léna navigation, staged deployment with rollback and documented handover.

## Constraints
No additional paid usage; no secrets, tokens, private project transcripts or personal data in this public repository. Existing modules and production data are out of scope except approved navigation integration. Third-party operations restricted to explicitly scoped project resources, actual provider grants and reversible changes; destructive operations, permission escalation and spending require separate approval. No fake connectors, metrics or QA passes. Keep evidence and implementation status current; if a provider is unavailable, mark blocked and continue independent milestones where safe.

## M0 documentation review
Official OpenAI docs: https://developers.openai.com/siwc/quickstart ; https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt ; https://developers.openai.com/blog/codex-as-a-platform
Codex app-server provides a documented event/thread interface. ChatGPT plan usage is eligibility-dependent, particularly for remotely hosted apps. Sign-in does not grant conversation access. Actual SHO runtime authentication, project import and no-incremental-cost execution remain unverified. Prefer supported local or approved integration; do not assume public repository alone establishes eligibility.

## Definition of done
Real end-to-end mission with verifiable events, locked scope, approved resource access, tested recovery, independent QA and no regression or incremental cost. Unverified adapters are disabled and identified as such.
