# SHO Unified Voice Service v1 — Foundation (2026-12-29)

Status: development branch only. No deployment, no paid inference, no changes to main, widget, existing search, data, or billing.

Backups: backup/sho-pre-unified-voice-20261229 (05bc94965519f392fe38eec150b419fde26d5f66); backup/connect-one-oracle-pre-unified-voice-20261229 (beac4b7b3199175c3bef5eb1eac88b39c79b43b1). These are source snapshots, not full database, vault or VM backups. Full recovery readiness must be verified before production changes.

## Delivered in foundation
- Read-only authenticated model availability handler, fixed allowlist, existing authorized project credential retrieved server-side through the existing SHO RPC. No inference and no secret disclosure.
- Dedicated realtime transcription protocol adapter (24 kHz mono PCM16, manual commit, item correlation, maximum 60 seconds per turn). Transport, microphone acquisition, and server-side session reservation are not wired yet. Do not treat this helper alone as a billing limit.
- Pure text insertion helper preserving text outside selection; no automatic sending or searching.
- Offline unit tests.

## Release gates
1. Confirm backups and actual project entitlement via authenticated status check; no new API key.
2. Implement server-controlled transport with atomic shared allowance reservation, one active session per authorized profile, hard duration cap, no background capture or auto retry, server kill switch. Billing reports may lag; the existing Live Credit Bridge remains source for displayed balance and may not enforce a hard limit. 10 USD/month is a planning allowance, not a verified hard provider limit.
3. Connect One pilot: subject/body dictation, explicit start/stop, editable transcript, no automatic send, explicit audio disclosure and consent, no raw audio persisted by SHO. Fallback only after user choice. Output read-aloud must not reinterpret the mail; separate commentary mode. Existing Marin pilot reused before evaluating custom voice.
4. GPT-Live prompt-generated voices only supported by GPT-Live, not the Realtime or TTS API; choose original adult voice descriptions. Verify model access and actual synthesis before any claims of working.
5. Tests: HU/EN mixed language, offline/denied microphone, profile change, abort/navigation, no duplicates, normal save/send, cross-profile authorization, billing attribution, actual Android touch and mic.
6. Roll out to Ask Léna 2, Cookbook, Family Guard/Trip Planner, Taxi, Smart Notes, Smart List, Family Hub, HealthHub, Nutrition after verification; Road Planner and Smart Trip AI only after actual route and integration audit. No native widget or OTA changes for this stage.

Official docs: https://developers.openai.com/api/docs/guides/realtime-transcription ; https://developers.openai.com/api/docs/guides/custom-voices ; https://developers.openai.com/api/docs/models/gpt-live-1.2 .
