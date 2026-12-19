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
