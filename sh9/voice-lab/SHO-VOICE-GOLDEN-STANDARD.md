# SHO Voice Golden Standard — owner approved 2026-12-29

- One logical central service for all SHO modules. No module-specific speech engines or voice selectors.
- Output: Rebel Léna 2 Signature Voice, existing privately configured voice ID, GPT-Live 1.2. Design metadata: pitch 70, loudness 50, speech rate 60, distinctiveness 70. Do not generate a replacement voice.
- Input: one shared OpenAI transcription path for HU/EN; preserve existing field controls and explicit manual submit. No parallel browser Web Speech fallback in the final release.
- Reuse the existing readback and microphone controls; no duplicate buttons. No automatic robotic TTS fallback. If the unified service is unavailable, explain the error and retain text/manual typing.
- Use the existing Live Credit Bridge; enforce authorization, bounded sessions, explicit actions and shared credit protection. No new provider or subscription. Native Android Mail/Calendar widgets are not in scope.
- Initial verified signature audition: owner confirmed audible playback; database recorded completed, 13 usage seconds. This is not a full voice integration acceptance.
- Rollout: verify Ask Léna 2 readback and transcription separately; migrate module by module after tests. Keep current production paths until their replacement passes acceptance. Temporary legacy code outside the opt-in canary is migration scaffolding only, not the target architecture.
- Current readback canary: existing Felolvasás button, Zsolt profile, one attempt, max 260 characters, explicit consent; excludes private/medical/family/attachment contexts. No silent fallback inside canary. Staged server and SQL not deployed. Longer answers, shared budget reservation, both-profile access, input transport, full module integration and real-world acceptance remain open.

## Mandatory migration scope — confirmed by owner
Replace every existing SHO microphone/voice input with the same central OpenAI transcription service, retaining each field's existing UI and action behavior (except no automatic send). Add the new Connect One email dictation.
| Integration | Verified source or field |
|---|---|
| Ask Léna 2 | sh9/ask-lena/index.html, cognitive-max.html, hybrid-v15-test.html; audit any reachable lab routes |
| Cookbook / Recipe Studio | recepttar-studio/index.html, both recipe input fields |
| Family Guard / Trip Planner | healthhub/guardian/guardian-map-search-v819.js and any reachable origin/destination variants |
| Smart Travel / Taxi | sh9/smart-travel/taxi/taxi-route-v8-fare-map.js; verify current route and other reachable variants |
| Smart Notes | sh9/smart-notes/index.html |
| Smart Shopping / Smart List | sh9/shopping/smart-list-v1.js |
| Family Hub | sh9/family-hub/family-tasks-v880.js; tasks and notes |
| HealthHub Ask Léna | healthhub/live-v331.js; audit reachable legacy entrypoints |
| HealthHub medication search | healthhub/smart-medication-search-core-v1.js |
| Nutrition | healthhub/nutrition/hh-favorites-search-v1172.js, hh-manual-intake-v1130.js; confirm current wiring |
| Connect One | sh9/connect-one/mail-compose.mjs and mail-existing-draft-editor.mjs; subject where editable, message body for new/reply/forward/edit draft; preserve signatures and selection, trigger existing input validation |
Search for all reachable SpeechRecognition, webkitSpeechRecognition, SpeechSynthesisUtterance, speechSynthesis, microphone controls, and voice entrypoints before final acceptance; historical versions are not assumed active. Audit Road Travel and Smart Trip AI if they expose existing dictation; do not activate unrelated unfinished modules.
Each field: one microphone, explicit start/stop, bounded capture, clear recording indicator, cancel on profile/session/navigation change, never persist raw audio, insert recognized text at selection without overwriting existing text/signatures, dispatch input event, no auto-send/save/search unless the existing behavior is separately reviewed and approved. No hidden/browser fallback in the final release. Manual text input remains available. Connect One native widgets are excluded.
Acceptance requires actual HU/EN audio tests and regression coverage for every reachable integration, both profiles, permissions denied, empty recognition, network/credit failure, stop/cancel, stale response, and all send/save guards. Temporary coexistence only during tested migration; no duplicate visible controls.

## Mandatory system-wide voice output — owner approved 2026-12-29
Wherever SHO displays readable content, provide readback. This is a platform-wide standard, including future modules. Use one accessible, context-appropriate readback control for selected text, a logical section or the full readable content, not a speaker button next to every label or navigation element.
| Module | Examples of required readback surfaces |
|---|---|
| Ask Léna 2 | Full answers, explanations, conversation history |
| Cookbook Studio | Recipes, ingredients, quantities, preparation steps |
| Family Guard / Trip Planner | Route instructions, transfers, departure guidance |
| Smart Travel / Taxi | Journey details, addresses, estimates |
| Smart Notes | Notes, checklists |
| Smart Shopping | Shopping lists, quantities, product information |
| Family Hub | Tasks, reminders, shared notes |
| HealthHub | Selected medical reports, answers, medication information |
| HealthHub Nutrition | Meal details, nutritional values, daily summaries |
| Connect One | Emails, drafts, calendar events, descriptions |
| Book Studio / Smart Entertainment | E-books, selected passages, pages, chapters, news and other readable content |
| All other existing and future SHO modules | Meaningful readable text, detail cards, descriptions and accessible text selections |
Use exactly the approved Rebel Léna 2 Signature Voice, not browser TTS, per-module narrators or automatic fallback. User-triggered play/pause/resume/stop; HU/EN; preserve text and profile. Long-text continuation must not omit content. Protect private text and authorize before external processing, never persist raw content/audio by default. Numeric/medical facts require fidelity checks. No surprise playback or generation. Preserve frozen native widgets.
### Book Studio e-book readback
Read legally accessible and permitted e-book text aloud, including selected passages, current page and whole chapters. Do not circumvent DRM. Provide play/pause/resume/stop, playback rate, chapter navigation, reading position/bookmarks, and continuation across chunks without skipped text. Investigate background/lock-screen media support on Android PWA; do not promise it until tested. Before long reading sessions, show estimated cost and use shared credit protection. Generate incrementally under bounded limits, reuse authorized buffered audio without unnecessary new calls, protect reading position/profile, and stop on credit exhaustion. No automatic creation of persistent audiobook files or external distribution. Validate actual EPUB/PDF/text support against existing Book Studio code; do not imply all formats are supported.
Acceptance requires actual device tests for every eligible module, both profiles, and long-text continuity, cost controls and authorization. The current short-answer Zsolt canary does not satisfy full-system acceptance.

- Default Book Studio mode is silent visual reading. Optional listening starts from the current reading position; optionally offer 5/10/15/30 minute listening presets, never a mandatory limit and resume visual reading from the corresponding verified position. Driving: prepare before departure, use audio/media controls, no visual interaction while driving. Test Bluetooth routing, media session and screen-lock support before claiming availability.

## Continuous readback v2 — owner correction
No user-facing text length, chapter length, character count, one-use latch, or total playback time limit. Split internally into lossless bounded provider requests; sequence, pause, resume, stop, and surface any failure without skipping text. Shared credit protection remains. The v2 request reservation is a conservative operational estimate against the existing credit bridge, not a second balance or a provider-enforced budget. Ask Léna 2 Zsolt opt-in canary first; full private, medical and family readback and all other modules require separate permission/fidelity tests. Long-text queue and transport are staged; no live end-to-end playback claim until user acceptance. Synchronous per-chunk generation may introduce pauses between chunks; continuous gapless streaming and lock-screen playback are not yet verified.

## Streaming v3 acceptance (issue #1413)
Retain current approved private Voice ID and GPT-Live model. Deliver incremental PCM to Web Audio before session closure; prepare subsequent segments while prior audio is playing, with bounded lookahead. Measure first scheduled audio (not independently measured audible playback) and report specific transport failure category. No forced document limit, no fallback voice, no silent paid retry. Streaming audio is provisionally unverified until final transcript comparison; restricted to explicitly approved non-private, nonmedical Zsolt pilot. Failed partially audible segment may be repeated only on explicit request; retain earlier verified buffered audio. New short internal segment size reduces timeout risk but gapless performance and exact content still need real device QA. No additional DB schema or voice creation.
