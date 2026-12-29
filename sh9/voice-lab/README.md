# Rebel Léna Signature Voice – design lab v1

The three original adult synthetic voice designs are prepared, not created at the provider. No voice ID, audio, or listening score is asserted.

- A / Rebel Silk: smoother
- B / Rebel Velvet: warm light husky grain (initial preference, not acceptance)
- C / Rebel Edge: more textured

Only texture changes; the native-like Hungarian target, pitch, pacing, identical script and behavior rules stay constant. The speech style and assistant intelligence are separate from voice design. The sample contains synthetic test content, not mailbox data.

Official documentation: https://developers.openai.com/api/docs/guides/custom-voices . Prompt-created voices use GPT-Live only; creating them is free, listening uses paid GPT-Live sessions. Voice creation is not ZDR-compatible. No real person or existing voice is imitated.

Dry-run (no API calls): `node sh9/voice-lab/create-voice-candidate-v1.mjs`

One explicit creation on a trusted server using the existing project key: `node sh9/voice-lab/create-voice-candidate-v1.mjs --create-one lena-rebel-b /private/voice-receipts`

Never copy keys into the repository or browser. Receipts stay private; retain the attempt marker and reconcile ambiguous results before any retry. The runner does not generate audio or spend inference credits. Before actually running it, verify project credentials and data retention requirements. Actual GPT-Live playback must use a separate bounded, authorized test session with AI disclosure and no automatic retry. No deployment or production selection from this lab.

## Selected signature voice v2 — 2026-12-29

The owner has selected an existing prompt-generated voice in the Playground and supplied its ID privately. The reported audition settings were pitch 70, loudness 50, speech rate 60, distinctiveness 70; these are design metadata, not runtime API controls. The exact selected voice ID is authoritative. Do not recreate the voice or commit its ID to this public repository.

`signature-voice-v2.mjs` builds the GPT-Live startup payload from a server-side `SHO_LENA_SIGNATURE_VOICE_ID` configuration value. Its isolated audition accepts an authenticated server-owned WebSocket factory and explicit approval, allows no microphone, rejects unexpected delegation or mismatched resolved voice, limits local connection time and audio size, and never retries. It does not own the production credit reservation or authentication. The owner must listen to the result; a provider acknowledgement and PCM receipt alone are not quality acceptance. No deployed configuration, real inference, or production connection is asserted. Use the existing Ask Lena 2 project key with api.voices.read; do not generate another key.
