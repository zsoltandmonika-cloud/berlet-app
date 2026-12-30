# SHO Voice IN – isolated pilot (2026-12-30)

Input-only reconciliation of #1409 at 689166de0173d5a90b284cf8c3c37a13f2d04d3f onto main 683ecf905b772dd95a0edb06e0e0dff19028abfe. No Voice OUT changes, no runtime deployment, no database mutation, no new API key.

- Existing microphone remains the default; explicit `?voiceInputPilot=1` selects the shared client on a separately hosted QA candidate only. This flag is not an authorization boundary: the authenticated server must enforce profile entitlement, feature kill switch and credit reservation. No silent fallback or auto-submit in the pilot.
- Current transport is one bounded recording per turn: the browser buffers up to 60 seconds and sends it after Stop; the server uses a provider WebSocket. This is not live partial dictation. No raw audio persisted by SHO. Provider handling remains subject to its data policies.
- Validate the current provider protocol, real model entitlement, CORS/authentication, server claim behavior and actual S24 Ultra mic before claiming functionality. The test suite is synthetic.
- Preserve the full backup/restore release gate, default-off kill switch and Zsolt-only enablement for any first approved live test; no automatic retry or unauthorized paid request. Do not merge or deploy before review.
- Next: actual HU/EN opt-in test, latency measurement, then Connect One subject/body and reply integration using the shared client. No automatic mail sending. Expand other SHO microphone controls only after acceptance.
