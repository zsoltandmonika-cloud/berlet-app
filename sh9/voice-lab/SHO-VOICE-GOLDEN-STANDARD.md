# SHO Voice Golden Standard — owner approved 2026-12-29

- One logical central service for all SHO modules. No module-specific speech engines or voice selectors.
- Output: Rebel Léna 2 Signature Voice, existing privately configured voice ID, GPT-Live 1.2. Design metadata: pitch 70, loudness 50, speech rate 60, distinctiveness 70. Do not generate a replacement voice.
- Input: one shared OpenAI transcription path for HU/EN; preserve existing field controls and explicit manual submit. No parallel browser Web Speech fallback in the final release.
- Reuse the existing readback and microphone controls; no duplicate buttons. No automatic robotic TTS fallback. If the unified service is unavailable, explain the error and retain text/manual typing.
- Use the existing Live Credit Bridge; enforce authorization, bounded sessions, explicit actions and shared credit protection. No new provider or subscription. Native Android Mail/Calendar widgets are not in scope.
- Initial verified signature audition: owner confirmed audible playback; database recorded completed, 13 usage seconds. This is not a full voice integration acceptance.
- Rollout: verify Ask Léna 2 readback and transcription separately; migrate module by module after tests. Keep current production paths until their replacement passes acceptance. Temporary legacy code outside the opt-in canary is migration scaffolding only, not the target architecture.
- Current readback canary: existing Felolvasás button, Zsolt profile, one attempt, max 260 characters, explicit consent; excludes private/medical/family/attachment contexts. No silent fallback inside canary. Staged server and SQL not deployed. Longer answers, shared budget reservation, both-profile access, input transport, full module integration and real-world acceptance remain open.
