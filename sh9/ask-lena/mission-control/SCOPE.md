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


## CR-011 — Native Pilot performance telemetry (owner requested)
- Add a Native Performance Telemetry section under Mission Control Settings, using the existing HU/EN language and inherited theme. Keep the approved dashboard, Ask Léna 2 search UI and frozen v0.15 media engine unchanged.
- First stage: import the actual Native Pilot numeric JSON report, validate counts and timing summaries, show P50/P90, sample sizes, errors/cancellations, 25-second target attainment, and per-revision statistics. Imported reports are not live data; keep data in browser memory only, with explicit clear. No fabricated data or provider calls.
- Next stage under M10: optional approved private telemetry sync (existing private storage or authenticated endpoint), explicit destination and access policy; no prompt, answer, URLs, credentials, profile identifiers or public repository logs. No new spend or automatic changes to execution. No new external access or production rollout authorized by this amendment alone.
- Native Pilot metrics are measured server-side unless explicitly named otherwise. Browser-render timing is not inferred. No improvement claim without comparable baseline and quality checks. Browser QA and independent review required before deployment.

## CR-012 — Mission 001: Native Bridge Production Readiness

Owner authorized 2026-12-20: run [Mission 001](missions/MC-001-native-readiness.md) autonomously without routine intermediate approvals. This is a separate project mission, not a change to the approved Mission Control shell or authorization to relax existing release gates. The active engine freeze for Native Pilot is v0.26 (media v0.16); CR-011's v0.15 reference is superseded for Native Pilot only.

The existing Mission Control worker shall read the mission brief and perform eligible independent work on its next execution, while continuing its existing development scope. Mission findings and QA artifacts belong on feature/sho-mission-control; native release and integration branches remain read-only to this worker. Do not mark the mission running or completed merely because its brief is stored. Report only observed execution and evidence.

## CR-013 — cross-device worker status publication (owner-authorized repair)
The existing same-origin Mission Control dashboard reads the deliberately public, minimized worker status JSON from this feature branch every 60 seconds while visible. This is a read-only status publication, not a private project data feed or a live execution/control connection. Preserve the existing approved shell, profiles and navigation. The owner expressly requests visible status across devices.
At the end of each MC-001 worker iteration, read and validate `missions/status.json`, then update that file on feature/sho-mission-control only with actual recorded milestone/check results, observed UTC timestamp and evidence commit. Read the validator/allowlisted codes in `worker-status.mjs`; retain schema 1 and existing mission entries. The progress percentage represents completed milestones, not estimated work. Use queued between runs, blocked where no safe work remains, completed only when all eight milestones pass and blockers are empty. Record actual observed durations or null; no invented timer, no backdated event, no arbitrary personal data, prompts, output, credentials, private URLs, user identifiers or free-text logs. Only approved non-sensitive technical status codes and public evidence refs. Never publish a private mission or expand public data access. If a new public status category is required, record it in the scoped evidence first; do not silently invent codes. Keep status in sync with actual evidence even when a run discovers a blocker; don't claim successful execution from a saved plan. This amendment does not authorize main writes by the worker or any native release change.


## CR-014 — approved visual redesign missions MC-002 and MC-003
Owner authorization 2026-12-20: start both MAX priority, autonomous, design-only missions defined in [MC-002](missions/MC-002-travel-redesign.md) and [MC-003](missions/MC-003-wallet-redesign.md). The latest approved Golden Standard is locked. Separate feature branches per module, derived from verified production baseline; this is a narrow exception to the worker's single-branch restriction, only for the two scoped module redesigns. Main and live data remain untouched until release gates. Preserve MC-001 and all existing scope. Add compatible multi-mission status and separate evidence-based timing to Mission Control on its existing feature branch, test before publishing status entries that the live renderer could reject. No fake running state, time or QA. No extra cost, credentials, personal data or Puter. Record actual start and active/waiting intervals for each mission separately; report blockers. 

## CR-015 — P0 cross-device status synchronization
Owner instruction 2026-12-20: Mission Control synchronization takes priority over all design and other development iterations. Every mission registration, state/milestone transition, blocker, QA result, and measured timing change must be published at the actual event, independently of scheduled worker cadence. Require durable ordered events, authorized realtime subscription/reconnect and a snapshot fallback; no claim of instantaneous or 100% synchronization without end-to-end evidence. Existing public minimized snapshots only; do not expose private project data, prompts or credentials. Preserve all three missions and approved visual shell. Interim candidate uses parallel 5-second visible-client polling, immediate focus/reconnect refresh, per-feed last valid state and explicit stale/offline warning; it is not push and cannot guarantee freshness. Candidate commit 4007b990024cc91527be54c58fe52693b6146157: actual isolated JS tests with real registered snapshot fixtures and mocked transport passed initial 3-mission load, partial feed failure retention, incomplete feed rejection, reconnect and stale timestamp rejection. No browser/physical mobile/independent QA or live rollout verified. Existing main remains unchanged until those release gates pass. No simulated running/elapsed time; currently MC-002/003 are registered/queued, not verified running. Continue the existing worker with P0 first; record blockers and preserve 0 Ft budget.


## CR-016 — P0 Project communication · Léna
Owner-reported missing integration, 2026-12-20. Treat as core Mission Control repair alongside CR-015, before resuming design work. Existing dashboard card, dedicated Léna view and project composer are disabled placeholders; existing dashboard server contract is read-only planning, not chat. Preserve the approved shell, Rosegold/Silver, HU/EN and native PWA.
- Implement actual bidirectional persistent project-scoped messaging with the real authorized Léna/worker execution path, independent of mission execution; select the relevant mission (including MC-001/002/003), preserve history across mobile and desktop, timestamps, order and unread status. Messages and real responses must arrive as events, not wait for the next hourly worker; reconnect with replay and snapshot, deduplicate sends with stable IDs, show pending/delivered/failed states and truthful unavailable/queued state. Never simulate an assistant response, receipt or active worker.
- Use only verified authorized private backend/storage and supported agent integration, zero incremental cost. Same-origin authenticated access, owner/project authorization on every read/write/subscription, private no-store, data minimization. No messages/prompts/credentials in public GitHub feeds or browser logs. No new access grants, undocumented token reuse, or paid calls. Do not equate public status feed with private chat. If actual Léna response path is unavailable, disable that path and report precise blocker.
- Communication must not silently change locked scope, budget, approvals or permissions; route material change requests through existing governance. No automatic financial or external actions from chat without required approval.
- Test real end-to-end send/receive, cross-device same-project sync, isolation between missions/profiles and unauthorized access, reconnect/retry/duplicate delivery, HU/EN, mobile and desktop UI, and regression of existing dashboard and navigation. Verify no private messages in public feeds. Release only after actual QA/release gate. No production modification or false live status before verification.
