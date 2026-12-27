# Connect One AI
**SHO Intelligence Roadmap v1.0 | 2026-12-27 | PLANNED / 0% | Design record, not implementation**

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

All stages PLANNED; no dates committed. Acceptance: core mail/calendar regression pass (Gmail and Outlook, both authorized profiles), mobile UX, AI-off and worker-failure operation, zero unapproved paid calls, no unauthorized writes/data leakage, rollback tested, user acceptance recorded. A documentation commit does not imply coding, CI, deployment or live acceptance.
