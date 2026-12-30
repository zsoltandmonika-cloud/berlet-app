# SHO Natural Narration v4 — acceptance gate
## v3.1 acceptance rejected
User-device test: search completed, voice started, but speech was mechanically segmented, read screen decoration/source material, and stopped for seconds as the audio queue ran dry. The user judged it unnatural and not representative of the approved character. Server claims show completed segments taking approximately 16–23 seconds and an additional failed segment (~26 seconds); exact audible underrun timing was not instrumented. Do not equate transport-streaming unit tests with voice UX acceptance.

## Required separation
- Ask Léna answer narration: derive a speech-ready narrative from the authoritative answer, excluding citation IDs, source appendix, URLs, image placeholders, UI labels and code syntax; preserve actual findings, caveats, quantities and meaningful table/chart/KPI data. No unrequested abridgement. Supplement separately rendered verified offer data when it is relevant. The visible answer and its citations remain unchanged. The new source preparation module is a deterministic first step, not an AI rewrite.
- Books, email and document reading: keep an exact-text mode with paragraph boundaries and reading position. Do not use the search-specific source filter for them.
- Critical/private health, legal, finance and personal content: do not expand the public canary until fidelity and privacy checks are validated. If conversational narration paraphrases, identify it as narration, not exact transcription.

## Persistent session architecture
Retain the existing approved private Voice ID, GPT-Live 1.2 and character settings. No new voice or provider. Replace the 180-character restart cycle with one ongoing speaking session per coherent answer whenever the provider and runtime allow. A long document may span logical passages, not arbitrary 180-character fragments; preserve context and voice continuity. No user-facing length/time cap.
- Current Live API supports initial text history (default rendered context limit 8,192 tokens) and context append events. Start by validating a single multi-paragraph initial input. session.commentary.append permits paraphrase; do not treat it as a guaranteed exact-text streaming synthesizer. Check whether append behavior can continue the narrative in a controlled manner before adopting it.
- Prototype a persistent session transport with actual audio consumption and bounded buffer. Measure input-to-first-audio, playback start, buffer occupancy, underrun count/duration, session overhead, exact usage. Choose adaptive initial buffer and refill policy from those measurements. Do not hide seconds-long stalls with a bigger fixed delay.
- Long-lived audio requires cancellation and billing controls across the whole session, not a series of 30-second reservation records with a larger unreviewed timeout. Review runtime wall-clock constraints; if Supabase Edge limits are unsuitable, evaluate existing Oracle gateway, without changing its mail service. Close idle or cancelled sessions and settle usage. Keep the existing credit bridge and $10 monthly planning budget; no additional subscriptions or automatic top-ups.
- Natural prompt: warm, lively and confident, expressive but not theatrical, distinctive Rebel Léna cadence; pronounce numbers clearly; use meaningful pauses, connect paragraphs; do not read URLs/markup aloud. Never add unsupported facts or opinions. Preserve source language. No robotic fallback. Character and voice identity unchanged.
- Strict transcript equality is not an adequate standalone test of natural speech; punctuation and spoken numerals may differ. Separate factual fidelity validation from transcription formatting. Never label paraphrase as word-for-word verified. For exact mode, require a validated source fidelity strategy before rollout.

## Gate
1. Zero-credit fixture tests for source content and long-answer ordering.
2. Controlled multi-paragraph provider audition with existing voice, normal language and numerical facts. No repeated paid experiments or automatic retries.
3. Real device long answer: first audio target ≤2 seconds median under normal conditions, no audible multi-second underruns, natural intonation and continuity, complete substantive content, no citations/markup spoken, pause/resume/stop, actual cost recorded. User judges the character and naturalness.
4. Only after pass, integrate the normal Ask Léna search button; then other modules and both profiles. No forced rollover to v3.1 or browser speech during the pilot.

References:
- https://developers.openai.com/api/docs/guides/live-conversations
- https://developers.openai.com/api/reference/resources/live/primary-websocket
- https://developers.openai.com/api/reference/resources/live/methods/create

Status: source-preparation draft only. Persistent session and naturalness acceptance remain open. No v4 production deployment, paid test or voice change.

## 2026-12-30 — offline transport checkpoint
Adaptive PCM scheduling fixture tests and prior Edge QA passed at 275162021c050c54fe5ff9388721e326283b2c88. The new shared narration-session v4 contract prepares one coherent multi-paragraph startup passage without changing the configured signature voice. It checks session identity and PCM format, accumulates audio/transcript in order, rejects delegation and over-budget/invalid events, and requires explicit close plus final usage. The 8192 UTF-8 byte and 10–120 second bounds are **prototype per-session** limits; they are not user-facing document limits or verified provider limits. The caller must implement an independent hard deadline, cancellation, graceful close/drain, bounded buffering, and atomic reservation/settlement before any real connection. The current v3 short-session claim must not be reused for a longer session without validating its reservation semantics. Transcript mismatch is explicitly marked unverified, never auto-retried or accepted as exact. Provider transcript events do not prove audio completion or audible fidelity. Do not send private content, use dynamic commentary as exact text synthesis, or deploy this isolated prototype. No live call, no new voice, no production changes in this checkpoint.
