# SHO Mission Control — scope baseline v1.1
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

## CR-001 — owner-requested Adaptive Improvement Engine
Requested and authorized by the project owner on 2026-12-19. This versioned amendment adds M9 after the core M0–M8 delivery; all original scope, cost, security, access and QA restrictions remain binding.

### M9 — controlled self-improvement (separate milestone)
- Self-improving software / AI: learn from verified task outcomes and propose improvements to approved workflow strategies, templates and non-security performance parameters.
- Recursive improvement: bounded, reproducible propose–evaluate–compare cycles with explicit termination, baseline comparison and rollback. No autonomous modification of model weights, agent objectives, governance, privileges, evaluation criteria, approval gates, or the improvement controller itself.
- Machine learning: offline evaluation of task-duration and failure patterns using permitted, minimized telemetry; predict bottlenecks and recommend task routing. Start with deterministic heuristics; compare learned models against held-out data before claiming benefit.
- Genetic programming / evolutionary computing: optional offline sandbox experiments over a finite, pre-approved search space of workflow configurations or restricted candidate expressions. No arbitrary executable mutations, external tool access, or autonomous production deployment from experiments.
- No autonomous replication, credential acquisition, or arbitrary external code execution. Use deterministic seeds where applicable and retain experiment history. Distinguish algorithmic optimization from model-weight training.
- All candidates are versioned; evaluate on independent, frozen test cases with fixed budgets and iteration limits. Report quality, time, regressions, and cost. No paid resources without new authorization.
- GUI: an Adaptive Improvement panel showing real experiment state, baseline vs candidate, measured outcomes, iteration count, and rejected candidates; explicit per-project off/on control, disabled until independent QA. Unvalidated recommendations must not change active missions.
- Changes to production execution logic or promotion of learned policies require a separate reviewed release gate; safety controls and scope cannot be altered by the improvement loop. No fabricated evidence.

Acceptance: reproducible offline demonstration of all four techniques within the restricted scope, measurable comparison with an unchanged baseline, independent QA, and safe rejection of regressions. If data, compute or evaluation evidence is insufficient, keep the affected feature experimental/disabled and document the limitation.

## CR-002 — Continuous SHO Improvement and Application Studio
Owner request, 2026-12-19. Adds two subsequent capability milestones, without modifying active mission scope or authorizing production changes, new external access, or additional spend.

### M10 — Continuous SHO Improvement
- Optional standing maintenance mission with separately approved project resources and scope, covering reliability, security, performance, and user experience. Default monitoring only until actual permissions, budgets, and execution gates are verified.
- Collect authorized, minimized measurements from actual tests, logs, performance and user feedback. Prioritize by severity, measurable impact and risk; deduplicate issues and maintain a backlog.
- For each eligible improvement, create a bounded mission with explicit acceptance criteria, isolated branch, baseline and candidate comparisons, independent regression/security QA, audit and rollback. Never change approval gates, permissions, budget, or scope. Production changes follow the approved release policy. No changes to unrelated modules or live data under this development branch.
- Show coverage gaps, real metrics, improvement history and rejected candidates in the responsive GUI. Provide pause/stop and per-category settings. No fake availability or unverified savings.

### M11 — Application Studio (Vibe Coding)
- Natural-language intake for new independent applications, with editable automatic classification, requirement extraction, and at most one or two initial clarification questions by default; ask only when the missing information affects correctness, scope or risk.
- Generate an editable concept brief, mobile/desktop visual proposal, functional workflow, milestones, acceptance criteria, project-specific resource permissions, exclusions, budget and deployment plan. Present one mission-level approval before execution.
- Reuse the same orchestration, live chat, LAP timing, scope guardian, QA, recovery and release gates; separate project context, storage, repository and credentials from SHO and other projects. Do not actually create external repositories or access real accounting records under the current Mission Control development scope.
- For accounting/financial workflows: use synthetic test data by default; require explicit data and integration scope, auditability, calculation verification, and human validation of jurisdiction-specific accounting/tax requirements before operational use. No automatic financial submissions or payments without separate authorization.
- Acceptance: reproducible isolated demonstration from a short natural-language request through classification, clarification, concept/flow review, single approval, implementation and verified handover. Where engine integration or data is unavailable, mark the relevant step blocked instead of simulating execution.

Sequence: finish core M0–M8, then M9–M11. Architecture may account for the extensions now; keep original delivery gates and budget intact.

## CR-003 — Simple interface, powerful engine (cross-cutting UX requirement)
Owner request, 2026-12-19. Applies to M1, M5–M6 and M9–M11 without changing existing security, QA or budget limits.
- Default home: three clear entry points, Improve SHO, Build an Application, Active Missions. Show plain-language state, elapsed time, next milestone and exceptions.
- Default creation flow: describe the desired outcome, clarify only material ambiguities, review an editable concept and workflow, approve once and start. Do not require manual configuration of individual technical tasks.
- Progressive disclosure: engine routing, provider permissions, workflow tuning, logs, experiments and diagnostics remain available in advanced views; no technical jargon or unnecessary switches in the default journey. Authorized users retain explicit control over project grants, scope, cost, stop and rollback.
- Mobile-first, equivalent functionality on desktop; large touch targets, accessible typography, responsive cards, fixed safe-area-aware primary navigation, Silver/Platinum and Rosegold themes.
- Keep orchestration, state, adapters, audit, QA and optimization behind stable service interfaces; never trade real evidence, consent or security for apparent simplicity. Clearly expose unavailable capabilities.
- UX acceptance: a nontechnical user can prepare a new mission without knowing repositories, databases or API terminology; after the required clarification and one informed approval, no routine intermediate approvals are required. Live status and controls remain accessible throughout. Validate on real mobile and desktop browser tests.

## CR-004 — English / Hungarian language switch (mandatory)
Owner request, 2026-12-19. Cross-cutting requirement for all Mission Control views, including M1 and M9–M11.
- Persistent, easily accessible EN / HU language selector in the top navigation on both mobile and desktop. Respect the existing SHO profile language preference when available; otherwise use Hungarian as the initial default.
- Switch interface language immediately without a reload, loss of draft, chat context, active mission state, or timer reset. Keep selected language across sessions and devices through authorized profile settings where available.
- Central translation dictionaries with stable keys; cover all menus, buttons, forms, validation messages, settings, status and QA labels, notifications, accessibility labels, and user-facing explanations.
- Localize generated briefs, workflows and AI replies to the selected language where supported; preserve original user input, source code, raw logs, and technical identifiers. Do not silently translate or change approved mission requirements.
- Locale-aware dates, numbers and durations; timestamps and underlying canonical data remain unchanged.
- Acceptance: test both languages and switching during draft and active mission views at mobile and desktop widths; no missing translation keys, clipped labels, or disruption to execution. No new paid service or external data transfer required for UI localization.

## CR-005 — owner visual acceptance and integrated pre-release preview
Owner feedback, 2026-12-19. Refines CR-003; all original security, budget and QA gates remain.
- The approved dark premium Mission Control dashboard concept is the default screen, not the three-card technical landing. Match its compact hierarchy, mission header, progress, milestones, live activity, LAP timer, event monitor, timeline, communication and fixed navigation; adapt for desktop and S24 Ultra. Preserve Silver/Platinum and Rosegold profiles and HU/EN.
- A prominent + button opens exactly two creation choices: Improve SHO and Build an Application. A separate Active Missions status entry opens the active mission view. This replaces the original three-card landing without removing its capabilities.
- When the visual interface is ready, provide a clearly labelled Mission Control preview accessible from an isolated Ask Léna 2 preview environment, so the owner can review the integrated experience before production release. The preview must not modify the live Ask Léna 2 navigation, use live private data, or invoke unverified engines. No main merge or production rollout before acceptance and independent QA.
- Unavailable data and controls remain explicitly unavailable. No example progress or fictional live timing masquerading as actual execution.
- Acceptance: real browser checks at mobile and desktop widths; owner visual review against the supplied approved concept in the Ask Léna 2 preview. Preserve draft contents, language and safe launch gating. No extra cost.

## CR-006 — owner-approved preview launcher on existing Ask Léna 2 page
Owner request, 2026-12-19. Narrow exception to CR-005 live-navigation restriction: add only a clearly labelled Mission Control Preview launcher to the current Ask Léna 2 page on main, pointing to the existing isolated, browser-tested Alpha deployment. Preserve the existing Ask Léna entry point, existing chat, demo and drawer behavior. Use a simple external link without data, credentials, query parameters, or opener/referrer sharing. No merge of the Mission Control feature branch, no engine enablement, no other production changes. The worker remains restricted to feature/sho-mission-control. Full Mission Control release remains subject to visual acceptance and independent QA.

## CR-007 — inherit active SHO profile appearance automatically
Owner accepted responsive layout and usability, 2026-12-19. Remove manual theme selectors from Mission Control and its isolated Ask Léna 2 preview. Inherit the active SHO profile theme: Silver/Platinum for Zsolt, Rosegold for Mónika. The existing production launcher may transfer only a validated cosmetic theme enum in the URL fragment (no profile identifiers, credentials, personal or health data, or query parameters). Preserve the selected theme within each isolated preview tab across navigation/reload; a fresh launch from SHO overrides the prior preview theme. Direct entry without a theme defaults to Silver/Platinum. Cross-origin tabs do not share profile state; reopen via the SHO launcher after changing profiles. No changes to the existing Ask Léna appearance or other controls. Retain the language selector. Test both profiles, invalid input, navigation/reload, and mobile/desktop layout before preview deployment.

## CR-008 — premium Rosegold visual refinement
Owner request, 2026-12-19. Keep the approved responsive layout, controls and interaction unchanged. Refine the inherited Rosegold profile using warm metallic rose/champagne highlights, restrained glassmorphism, translucent layered surfaces, soft backdrop lighting, realistic inset highlights and shadows, coherent gradient buttons and navigation, and readable contrast. Do not recolor the Rosegold interface into brown or generic gold. Preserve Silver/Platinum as a separate coherent theme. No new external assets, requests, services or costs. Verify mobile and desktop no-overflow, usability, profile-specific styles and existing functional QA. Owner visual acceptance remains required.

## CR-009 — visual acceptance and functional implementation authorization
Owner acceptance, 2026-12-19: responsive GUI, appearance and usability accepted. Freeze approved visual shell; implement and release the scoped functionality without routine intermediate approvals. Release only capabilities that have actual integration evidence, passing tests and independent QA; M0 eligibility, project-specific authorization, cost, scope and security gates remain binding. No extra cost, no unrelated production changes, and no fabricated live status. Continue M2–M8 and approved subsequent milestones in sequence, or independent tasks where a prerequisite is blocked. Existing preview remains isolated until functional release gates are met.

## CR-010 — native SHO PWA integration
Owner confirmed 2026-12-19: separate-origin Alpha is temporary. M8 release must open Mission Control within the existing SHO PWA's origin and manifest scope, in the same window, without a second installation. Use existing SHO navigation and inherited profile appearance; preserve the accepted visual shell and existing Ask Léna controls. Profile theme is cosmetic only, never authentication. Test in standalone PWA and mobile/desktop browsers, including return navigation, session boundaries and cache isolation. Keep live launcher on the isolated preview until the release gates pass.

## CR-011 — Zero-Credit Recursive Self-Improvement pilot (SHO-RSI-001)
Owner request, 2026-12-29. Register a low-complexity feasibility pilot under existing M9/M10, not a new platform or authorization to deploy. Full specification and acceptance checklist: [GitHub issue #1397](https://github.com/zsoltandmonika-cloud/berlet-app/issues/1397). Reuse Lilli Technology Radar, Léna proposal review, Mission Control scoped execution and independent Guardian QA. An authenticated, expiring MEHET approval binds the exact proposal, scope, cost and version; routine implementation steps need no additional prompts within scope, but production release remains separately authorized.
- V0: deterministic, finite local propose/evaluate/compare controller in existing runtime, no additional model, paid API or subscription. Synthetic tests, fixed independent acceptance baseline and auditable results.
- Optional later candidates, not selected: MIT-licensed Optuna for allowlisted parameter search, Apache-2.0 Qwen2.5-Coder-7B-Instruct via local-only Ollama for coding proposals. Benchmark hardware, quality, latency, energy and actual incremental cost before choosing. No automatic external paid fallback. Existing hardware/CI cost is not guaranteed zero.
- Proposed pilot bounds: three trials, ten minutes, one concurrent run, zero paid API calls; verify and approve actual limits before enabling. No controller, evaluator, approval, privilege, budget, objective or model-weight self-modification. Candidate cannot modify independent tests or access live personal data, secrets, or production tools. Stop/rollback and separate release approval remain mandatory.
- Status: Backlog / 0%. All M0–M8 dependencies and prior scope gates unchanged; no installation, inference, or application changes authorized by this record.

## CR-012 — Next development: restore Mission Control, Adaptive Intelligence Router & Usage Dashboard
Owner decision, 2026-12-29: Mission Control is not currently working for the owner. Prioritize [SHO-MC-AIR-001 / #1400](https://github.com/zsoltandmonika-cloud/berlet-app/issues/1400) before new Mission Control capabilities and RSI experiments; retain other existing safety-critical P0 gates. Actual live root cause is UNKNOWN.
- P0 recovery: verify owner-local Oracle host, transport/session, current Mission Runner prepare/execute/verify adapter, queue and real receipts; verify plan entitlement and zero incremental cost. Reconcile #1303 draft helper against installed baseline before applying. Prove an explicitly approved minimal real sandbox mission, independent QA, isolated patch/PR, Start/Pause/Resume, reconnect and idempotency. Synthetic evidence is not live execution.
- Adaptive router: supported model/effort/speed allowlist, Economy/Balanced/Adaptive (default)/Maximum, RSI Optimized only after independent benchmark. Standard speed, no paid fallback, proposed maximum two effort escalations, actual usage and quality comparisons. Do not reduce required QA or override scope/budget/approval. No private session token reuse.
- Usage Dashboard: compact remaining-percent and reset countdown strip plus premium expanded HU/EN dashboard, S24 Ultra and desktop, both Golden Standard themes. Provider-reported 5h/weekly and any actual additional windows; local daily/weekly consumption history distinct from reset periods; purchased credits, banked resets, API estimated balance from Live Credit Bridge displayed separately. Exact reset timestamps, freshness, actual per-mission/model/effort breakdown when available, explicit estimated forecast, optional configurable 25% reserve warning. At confirmed exhaustion wait for reset and recheck; no auto-purchase, redemption or paid-credit use. Shared plan quota is not a token or cash balance. Missing/stale data UNKNOWN; never assume refill at countdown zero.
- Read-only documented Codex app-server account/rateLimits/read and account/rateLimits/updated, version/entitlement verification required on owner runtime; no inference for polling, no scraping or credential extraction. Compare same-account official usage settings and test window variability, account isolation, stale data and safe resume. Full acceptance in #1400.
- This record schedules the next development; no runtime activation, spending, production deployment or changes to prior release gates. RSI #1397 remains follow-up.


## CR-013 — Continuous Evolution: proactive Léna & Lilli (SHO-RSI-001 extension)
Owner-requested roadmap extension, 2027-01-02. Build on M9/M10, CR-011 and issue #1397; no duplicate agent platform or change to existing P0 ordering. Goal: continuously identify and propose improvements to SHO intelligence, quality, usability, reliability, latency, resource efficiency and cost, including agents' approved prompts, personality behavior and workflows.
- Observe → Understand → Propose → Approve → Experiment → Independently validate → Release approval → Measure → Learn. Lilli uses authorized, minimized read-only operational evidence, test results, Technology Radar and explicit feedback; Léna prioritizes proposals with baseline, benefit, risk, cost and rollback; independent Guardian QA remains outside candidate control.
- Deduplicate opportunities; retain accepted, rejected and rolled-back experiments in an evidence ledger to avoid repeating mistakes. Reuse Agent Bridge/Radar and Mission Control only after runtime/entitlement verification. Standing monitoring is optional, separately scoped and revocable; no new recurring jobs activated by this record.
- First proposed benchmark: Email Concierge / Rebel Smart Reply (draft PR #1543, not live proof). Synthetic HU/EN scenarios for adaptive length, context-appropriate cheerful/clever/kind personality, completeness, constructive review, false rejection, factual fidelity, manual sending and completion feedback. No private mail, health/GPS data or cross-profile learning; no personal identifiers in QA artifacts.
- Scorecard: task success, human-rated usefulness/style, false rejection and unsupported-claim rates, regression count, p50/p95 latency, incremental cost, resource usage and rollback success. Freeze baseline, holdout tests and thresholds before trials. No fabricated targets/results. Zero additional paid calls in RSI pilot; separately approved existing inference usage remains under its existing ledger.
- Owner-approved bounded mission before candidate writes; isolated branch and fixed independent acceptance tests; separate explicit approval for production merge/deployment/OTA. No changes to permissions, evaluator, thresholds, safety gates, objectives, cost limits, credentials, controller or model weights by the learning loop. No autonomous replication or open-ended execution. Respect owner stop/pause/revoke and preserve rollback.
- Status: Backlog, 0%; documentation only. Existing #1400 recovery dependency and CR-011 trial bounds remain. No implementation, autonomous monitoring, paid activation or release implied.
