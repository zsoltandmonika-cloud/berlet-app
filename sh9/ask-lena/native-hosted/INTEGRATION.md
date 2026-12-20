# Native v0.26 production integration contract

Status: presentation staged; hosted transport not connected. Do not treat this branch as a working remote deployment.

Frozen user-accepted local release: `67da5c97b1783a3baf860017a1092251e726de1b`, branch `release/ask-lena-native-v026`.
Observed 2026-12-20 00:59 UTC: completed, UI 114.78 s (user report), bridge 114.631 s, first preview emitted 15.227 s, 76 source images, output 5076 tokens, media tail 2.098 s. User requested no further engine or presentation changes. Central telemetry's mediaVersion label still says v0.15 despite the v0.26 revision and new engine path; do not use that label alone to identify the release.

## Staged UI
The existing production page is retained as the baseline. The frozen renderer factory and premium CSS are copied verbatim (the module export wrapper is removed for the classic script). The native-specific header, timer, partial-result notice and completion cue are selected only for an authenticated server response marked `engine: "Native Hosted"` with section and media arrays. Existing search request transport, default engine, profile selection, private workflows and taskbars are unchanged. Static syntax and renderer/CSS parity checks passed; this is not a browser or mobile end-to-end pass.

## Hosted connection still required
Use an explicitly authorized hosted plan-usage integration with per-account consent and an independently verified SHO session. No local OAuth-token relay, external exposure of the Windows bridge, or billed API fallback. Do not infer permission from the UI profile or an identity-only sign-in.

The approved backend must provide the established v0.26 response semantics:
- SSE preview: `type: "preview", engine: "Native Hosted", text, sections, media`, including an initial empty preview if needed.
- SSE progress: the existing work-progress event contract.
- SSE final: `type: "final", data: { engine: "Native Hosted", answer, sections, media, validation, ... }`. Preserve partial responses and honest completion status.
- Sections and media use the frozen section-flow/editorial output; image entries retain sectionId, source, label, and image URL. The staged renderer recognizes the same-origin `/__native/image/<32-hex-request-id>/<index>` contract. The server must authenticate/authorize media access independently for the request owner; an opaque request ID is not a substitute for authorization. If a different authorized media transport is selected, adapt only that transport, not image selection or rendering. Keep media bytes out of SSE.
- No native endpoint is called by the staged UI today. The existing production route must remain unchanged until the approved endpoint is available, tested, and intentionally selected.

Reference: https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt (Usage policy and terms), https://developers.openai.com/siwc/website, https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites.
