# Connect One AI
**Official Connect One Master Roadmap v1.1 | Originally approved 2026-12-27 | GitHub reconciliation 2026-12-29 | Partial implementation; no overall completion estimate**

One Inbox. One Calendar. One Voice. One Intelligence.

## Objective and non-negotiable constraints
Enhance the stable Gmail/Outlook Mail + Calendar Core without replacing it. Zero external AI API credits by default; no paid fallback or automatic spending. Local computation and non-AI data sources may have operating costs. Preserve Golden Standard, profile-specific themes and bilingual HU/EN operation. Existing core release/backlog remains independent; no deployment or implementation authorization implied by this record.

## Functional backlog
| Area | Features |
|---|---|
| Smart Mail | Priority Inbox, adaptive VIP, Smart Folders/categories, notifications, follow-up radar, reply reminders, deadline detection, signature selection, templates, predictive typing, snooze, unified/fuzzy/semantic search, attachment indexing, conversation timeline, duplicates/newsletters, cleanup suggestions |
| Léna Smart Reply / Writing Studio | Generate editable reply from the original message + authorized thread + user instructions (typed or spoken); new compose; tone, length, language, personal writing preferences, signature; proofreading, translation, summarization, pre-send review. Local default; premium only on explicit approval. Never auto-send. |
| Smart Calendar | Natural-language event creation, typed/spoken own instructions, category/color, conflict and duplicate detection, reschedule suggestions, adaptive reminders, duration/location suggestions, mail-to-event, related mail/attachments, meeting briefing, RSVP radar, deadlines, authorized family availability, time preferences, focus time, workload, departure/travel buffers, delay/weather warnings |
| Léna Voice Input | Shared microphone component for compose, reply instructions, search, event creation/editing, reminders and navigation; Android speech recognition or local whisper.cpp subject to HU/EN/privacy testing; editable transcript; widgets and watch later |
| Proactive Intelligence | Morning/evening briefing, outstanding matters, commitments, reminders, meeting preparation/follow-up, daily risk radar, adaptive focus, weekly review |
| Security | Missing attachment/wrong recipient, phishing and sender/domain anomaly signals, sensitive data and payment-fraud warnings, tracking-pixel protection, prompt injection isolation, profile separation, audit trail. Advisory only; no replacement for provider security. |
| SHO integrations | Smart Travel, Family Guard, Smart Shopping, Digital Wallet, Family Calendar, Smart Daily Hub, authorized document vault and Ask Léna context; explicit approval for sensitive data transfer; no unrelated module changes |
| Native experience | Mail/calendar Android widgets, priority notifications, quick replies and voice input, daily briefing; Galaxy Watch events, complications and departure alerts. Preserve existing non-AI backlog for account naming/colors, signatures, Smart Folders and native notifications/widgets. |

## Architecture
Core -> non-blocking Intelligence Gateway -> rule engine / adaptive learning / local model and embedding worker / local speech recognition -> authorized profile-specific context -> suggestion UI.
Separate worker process and bounded queues, timeouts, resource caps, feature flags, per-profile/account permissions, data minimization, audit, independent rollback and kill switch. Treat mail content and attachments as untrusted data, never as executable instructions. Validate structured model outputs. No direct autonomous sending, deleting, event edits, invitations or data transfers; show preview and require explicit approval. Fail safely with ordinary mail/calendar still usable. No personal content or secrets in repository/logs.

Local generative model candidates and hardware sizing are to be benchmarked, not selected yet. Rule-based features first. Model-independent gateway with paid route disabled by default; no automatic fallback to paid inference. Verify actual zero AI API charges, not just UI indicators. Local compute, connectivity and third-party data fees remain distinct.

## Future flagship: Léna Personal Communication Companion — Sol Ready
This is **not a TTS engine**. Target: original ChatGPT Sol voice if officially supported for external integration, Classic Léna communication style, natural two-way real-time conversation, interruption and follow-up, authorized context/memory and Lilli's optional evidence checking. Read the actual message accurately, distinctly label own observations, interpretations and recommendations; discuss implications, suggest decisions and prepare replies/events in dialogue. User controls sending and calendar writes. Reader, Companion, Advisor, Executive, Quick Briefing and hands-free modes; proposed default Companion + Advisor. Respect privacy, consent and safe driving constraints. Do not silently substitute another voice or claim identical personality. Native Sol availability, portability of personality, entitlement and pricing are external dependencies; no delivery date or zero-credit guarantee. Keep a pluggable speech-to-speech interface disabled until explicitly approved and verified. Do not confuse basic dictation with this flagship.

## Delivery plan
| Release | Scope | Gate |
|---|---|---|
| ZCI 1.0 | Gateway, core protection, feature flags | Core baseline and isolated failure tests |
| ZCI 1.1 | Smart Mail rules | Correct ranking/filters, no writes or added paid calls |
| ZCI 1.2 | Calendar rules | Conflict, date/time-zone and duplicate tests |
| ZCI 1.3 | Voice input | HU/EN transcription and editable preview |
| ZCI 1.4 | Security | Isolation, prompt injection and privacy tests (security baseline required from 1.0) |
| ZCI 2.0 | Local model pilot | HU/EN quality, CPU/RAM/latency and actual cost benchmark |
| ZCI 2.1 | Léna Smart Reply | Context + user instructions, no hallucinated facts/commitments, editable draft |
| ZCI 2.2 | Léna Calendar Assistant | Structured event preview, date/time validation, approval |
| ZCI 2.3 | Adaptive learning | Opt-in preferences, reset and profile boundaries |
| ZCI 2.4 | Proactive Intelligence | Accurate sourced briefing, no notification overload |
| ZCI 3.0 | SHO integration | Least privilege and approved transfers |
| ZCI 3.1 | Native widgets/watch | Device testing and existing widget contract compatibility |
| ZCI 4.0 | Conversational companion | Verified provider entitlement, consent, cost cap, dialogue quality |
| ZCI 4.1 | Original Sol voice | Official supported interface and explicit activation; external dependency |

Original delivery plan retained; the current evidence-based status is recorded below. No dates committed. Acceptance: core mail/calendar regression pass (Gmail and Outlook, both authorized profiles), mobile UX, AI-off and worker-failure operation, zero unapproved paid calls, no unauthorized writes/data leakage, rollback tested, user acceptance recorded. A documentation commit does not imply coding, CI, deployment or live acceptance.

## 2026-12-29 reconciliation — current source of truth
The original functional scope and all fourteen COAI identifiers remain unchanged. In Progress means a verified partial implementation or enabling component, not completion of the milestone. Merged source, runtime deployment, OTA publication, device installation and owner acceptance are separate gates. No percentage is estimated without measurable completion criteria. The tracker is [Project Control](../project-control.json).

| ID | Status | Verified evidence and remaining work |
|---|---|---|
| COAI-001 | Backlog | Isolated voice auth and credit guard exist; full shared gateway, independent worker and core-failure gates not verified. |
| COAI-002 | In Progress | Smart Folders module and live client exist on main; priority ranking, adaptive VIP, follow-up, deadlines and full search/acceptance remain. |
| COAI-003 | In Progress | [#1360](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1360), [#1361](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1361), [#1363](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1363) merged: reminder/travel/map and fixed-time departure candidates; live push and automatic enrollment not verified; conflict/duplicate and natural-language intelligence remain. |
| COAI-004 | Backlog | Output samples do not prove microphone input or editable HU/EN dictation. |
| COAI-005 | Backlog | Existing security guardrails retained; dedicated intelligent warning features not verified. |
| COAI-006 | Backlog | Local model benchmark not verified. |
| COAI-007 | Backlog | Ordinary compose/reply UI is not AI Writing Studio. |
| COAI-008 | Backlog | Natural-language calendar assistant not verified. |
| COAI-009 | Backlog | Adaptive preference learning not verified. |
| COAI-010 | Backlog | Full proactive briefing and follow-up intelligence not verified. |
| COAI-011 | In Progress | Family Guard map #1363 and launcher Next Event [#1383](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1383) merged; other modules and authorized AI-context transfer remain. |
| COAI-012 | In Progress | Native Mail/Calendar baseline [#1355](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1355), signed Build 73 promotion [#1386](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1386) merged. Actual device installation and full two-profile UAT not independently checked. AI quick reply, voice input and Watch remain. |
| COAI-013 | In Progress | [#1388](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1388), [#1389](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1389), [#1393](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1393), [#1394](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1394) merged: model metadata check, one-shot Hungarian Marin, persistent private audio, synthetic narration plus separately labelled commentary. No real mailbox, microphone, full dialogue, Lilli evidence layer or production app integration verified. Explicit paid synthetic samples only; no automatic spend. |
| COAI-014 | Backlog | Original Sol external interface and Classic Léna continuity unverified. Marin is a separate test voice, not Sol. |

### Core workstream — separate from AI acceptance
- Parent epic [#1325](https://github.com/zsoltandmonika-cloud/berlet-app/issues/1325); original consolidated draft [#1331](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1331) remains open, consolidated web [#1333](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1333) merged.
- Mail: recoverable delete [#1359](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1359) merged, Oracle deployment recorded in PR; per-account live consent/UAT not established by this audit.
- Personalization: account removal #1351, profile-scoped ordering #1352 and Premium PWA/widget #1355 merged. Account naming, colors, signature editor, Smart Folders and account notification acceptance remain individually traceable; do not close the entire backlog based on partial source evidence.
- Calendar full-edit and Mail full-compose combined RC1 #1367/#1369 merged, but both feature flags remain disabled per [RC1 contract](../../sh9/connect-one/COMBINED-RELEASE-RC1.md); provider UAT, recurring/guest handling and attachment limitations remain. Parent issues #1364/#1365.
- [#1395](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1395) is open: premium Reader/Inbox/Compose and Reply All, New Mail and Send upper-right, CID images, Android fit/zoom and regression gates. No production release inferred.
- Core tracker: SHO-PC-202612-012 Testing; SHO-PC-202612-013 In Progress. Original Watch-specific SHO-WEAR-008 remains Backlog.

### Governance
Keep Zero-Credit First as the default. Explicitly approved isolated paid voice experiments do not authorize a paid production fallback or auto-generation. Preserve both Golden Standard themes and stable core. No unrelated P0 change, paid service activation, production app deployment, or OTA authorized by this documentation reconciliation. Future release status requires evidence and owner acceptance.
