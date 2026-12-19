# SHO Mission Control — scope baseline v0.2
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

## Approved extension — bounded self-improvement (2026-12-19)
User requested Self-improving Software / AI, Recursive Self-improvement, Machine Learning, Genetic Programming / Evolutionary Computing. Integrate as M3/M7 work, not a separate production deployment.
- Recursive improvement: iterative candidate changes to project-scoped code and workflow heuristics, evaluated against frozen acceptance criteria and independent regression tests; bounded iteration and rollback.
- ML: learn task routing and retry recommendations from sanitized, project-scoped performance measurements; begin with local lightweight models, holdout evaluation, no paid training or external data transfer.
- Evolutionary computing: generate and score bounded candidate configurations or code variants in an isolated test environment; deterministic seeds, fixed population and evaluation budgets, no execution of arbitrary generated code outside sandbox.
- Immutable external governance: improvement cannot modify its own permission checks, budget locks, scope, QA gates, shutdown controls or evaluator; no autonomous permission escalation, credential acquisition, replication, or production promotion. Candidate acceptance requires independent evidence and existing deployment gates.
- UI: expose enabled methods, baseline versus candidate metrics, experiment budget, history, stop and rollback. Distinguish algorithmic optimization from actual model-weight training; no claim of general recursive intelligence or training without evidence.

## CR-001 — owner-requested Adaptive Improvement Engine
Requested and authorized by the project owner on 2026-12-19. This versioned amendment adds M9 after the core M0–M8 delivery; all original scope, cost, security, access and QA restrictions remain binding.

### M9 — controlled self-improvement (separate milestone)
- Self-improving software / AI: learn from verified task outcomes and propose improvements to approved workflow strategies, templates and non-security performance parameters.
- Recursive improvement: bounded, reproducible propose–evaluate–compare cycles with explicit termination, baseline comparison and rollback. No autonomous modification of model weights, agent objectives, governance, privileges, evaluation criteria, approval gates, or the improvement controller itself.
- Machine learning: offline evaluation of task-duration and failure patterns using permitted, minimized telemetry; predict bottlenecks and recommend task routing. Start with deterministic heuristics; compare learned models against held-out data before claiming benefit.
- Genetic programming / evolutionary computing: optional offline sandbox experiments over a finite, pre-approved search space of workflow configurations or restricted candidate expressions. No arbitrary executable mutations, external tool access, or autonomous production deployment from experiments.
- All candidates are versioned; evaluate on independent, frozen test cases with fixed budgets and iteration limits. Report quality, time, regressions, and cost. No paid resources without new authorization.
- GUI: an Adaptive Improvement panel showing real experiment state, baseline vs candidate, measured outcomes, iteration count, and rejected candidates; explicit per-project off/on control, disabled until independent QA. Unvalidated recommendations must not change active missions.
- Changes to production execution logic or promotion of learned policies require a separate reviewed release gate; safety controls and scope cannot be altered by the improvement loop. No fabricated evidence.

Acceptance: reproducible offline demonstration of all four techniques within the restricted scope, measurable comparison with an unchanged baseline, independent QA, and safe rejection of regressions. If data, compute or evaluation evidence is insufficient, keep the affected feature experimental/disabled and document the limitation.
