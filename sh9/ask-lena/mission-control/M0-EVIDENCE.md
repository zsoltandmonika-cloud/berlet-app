# M0 — engine integration evidence
Checkpoint: 2026-12-19 07:52:14 CET.
Scope start: 2026-12-19 07:50:33 CET. Wall-clock elapsed since scope start: 101 seconds; not a measured active-work duration.
Branch verified: feature/sho-mission-control. Initial compare to main: one added scope file, no other changes. Initial scope commit push workflow runs: none.

## Documentation evidence
- https://developers.openai.com/siwc/quickstart — plan usage for eligible integrations, not unconditional entitlement.
- https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt — documented open-source integration uses protected local runtime.
- https://developers.openai.com/blog/codex-as-a-platform — app-server supports local process, streamed events and thread controls.
- https://help.openai.com/en/articles/10169521-projects-in-chatgpt — describes native project context; no documented personal project import API found in reviewed materials.
- https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data — user-initiated export exists; not a live synchronization interface.

## Implemented
engine-policy.mjs (commit 0a086609e7a260d4b89087e70af88d7c7ad53413) rejects execution unless trusted backend evidence explicitly confirms authentication, supported runtime, entitlement, zero extra cost and a successful live test for each required engine. No actual adapter or server authorization yet.
engine-policy.test.mjs (commit d06d084c767827d3ca6dad5abec3e75bf0a8e799): 10 cases executed against the same pure JavaScript function before commit in a JavaScript runtime; 10 passed. Both committed source and test file read back successfully. Node test runner and independent QA not yet run; no push workflow runs found for test commit. Synthetic fixtures test policy only; they are not integration evidence.

## Blockers
No verified SHO runtime authentication, account entitlement or zero-cost end-to-end inference. ChatGPT/Codex/Hybrid launch must remain disabled until evidence is obtained. Full automatic personal ChatGPT project import remains unverified. No paid calls made; no credentials obtained or stored. These blockers do not prevent independent GUI/workflow development.

## Next iteration
M1 isolated responsive mission setup GUI with explicit unavailable engine states, editable mission and milestone outcomes, then wire trusted runtime evidence later. Keep main and deployment unchanged. No simulated live events.

## 2026-12-19 — local identity preflight, hosted execution still blocked
Rechecked official documentation: https://developers.openai.com/siwc/quickstart ; https://developers.openai.com/siwc/token-sharing-open-source ; https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference ; https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations ; https://developers.openai.com/codex/app-server/ ; https://github.com/openai/sign-in-with-chatgpt-devkit .
A locally hosted open-source client can request ChatGPT plan usage through the documented consent and OAuth flow. Hosted applications require eligibility/approval; existing ChatGPT sign-in, a public repo or the presence of a Plus plan is insufficient. Codex app-server managed authentication is not a hosted-service substitute. Direct plan inference uses the official Responses endpoint; no ordinary API key fallback, no private ChatGPT backend endpoint, no token reuse from another app. Sign-in is not conversation import. Available credits can be used, so plan access alone does not establish a zero incremental cost guarantee. Model listing alone is not proof of inference.
Added codex-account-probe.mjs (f25229ab457d3ded4582618d7904b041c67e006d) and five synthetic protocol/redaction tests (9b93139c6b79590aa1180493f4651cd86eb485da). Exact local native binary must be explicitly selected; only initialize, initialized and account/read with refreshToken=false. Output omits email, tokens and raw RPC. No actual user-device probe or SIWC login performed; no inference or additional cost incurred. CI candidate 3b3fc47e96de030b88668922c2baf70cfc812317, observed workflow [{"id":50482569024,"status":"pending","conclusion":null}]. Next real validation: user's local official Codex login status and approved SIWC registration, verify plan allowance/credits settings before any inference. No automatic charge or repeat call; engine release remains blocked. No remote execution enabled.

## User-reported local CLI authentication — 2026-12-19
Owner supplied terminal output: official npm Codex CLI installation successful, version 0.179.0, login successful, login status: Logged in using ChatGPT. This is user-device CLI evidence, not SHO service authentication. Do not retain the transient OAuth URL, state, account identifiers or credentials. Next: verify current included usage and credit/automatic-reload settings; then a minimal read-only inference test on the local device within approved cost constraints. Hosted SIWC eligibility, SHO transport, remote execution and zero-cost E2E remain unverified. No engine enablement.
