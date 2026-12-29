# Connect One AI Voice Phase 1 – isolated voice proof
No production change, no OTA, no private mail, no key creation. Existing `OPENAI_API_KEY` environment variable only. Node 22.24+. One invocation = one paid short Realtime call, 45-second timeout, 40-second PCM cap, 512 output tokens, no automatic retry. Audio is AI-generated. No claim of original Sol: not listed as a built-in Realtime voice.
 
```sh
node probe.mjs --self-test
node probe.mjs marin ./voice-poc-output
# Optional second voice, only after first succeeds:
node probe.mjs coral ./voice-poc-output
```

Acceptance: valid WAV with completed provider response, transcript compared to exact synthetic Hungarian sample, subjective user approval (naturalness, pronunciation, pauses, tone), measured usage. Offline test is NOT a live API test. Realtime output is generative; verbatim accuracy must be checked before using it for exact mail reading. Stop if model/key not allowed. No real mail or credentials in logs. Voice quality before dictation/UI. No auto-send. 
