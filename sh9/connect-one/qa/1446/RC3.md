# COAI-007 · ZCI 2.1 · Engineering RC3

**Draft for Léna’s independent review. Release on hold.** All three pilot flags remain false. The production authorizer remains absent. Ordinary Reply is available without assistance. Synthetic results establish the client behavior only.

[Issue and Direct Codex handoff](https://github.com/zsoltandmonika-cloud/berlet-app/issues/1446#issuecomment-8227122403) · [Review on #1449](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1449#issuecomment-8229605843) · [RC2 evidence](https://github.com/zsoltandmonika-cloud/berlet-app/tree/625a10203c97df5cc16c3a308b29eb0e3bd8480d/sh9/connect-one/qa/1446) · [RC3 code and test delta](https://github.com/zsoltandmonika-cloud/berlet-app/compare/625a10203c97df5cc16c3a308b29eb0e3bd8480d...28083b34e5c97410e5b2bacae98d3ce896a1fb53)

Main at `58e5652c7fffd0c4461ddecd972355e10d1ad8d8` was already an ancestor of RC2. No reconciliation was necessary. RC3 changes the gateway and dialog, two existing test files and the module versions in `live.html` and `live-page.mjs`. The mail contract, HU/EN fact checks, composer, manual Send, mark-on-open, dictation, themes, Ask Léna and release workflows are unchanged.

## What changed at the mail boundary

1. **Authorize each gesture.** The trusted authority receives the authenticated view binding, version, fresh ID, Generate or Refine operation, deadline and cancellation signal. It receives no message body, instructions or preview. Missing or inherited policy fields fail closed. Explicit mail consent, generation entitlement, a zero-forint allowance and draft-only permission are mandatory. Credits, automatic purchases or resets, retries, paid fallback, tools, external context, content logging, retention and training must all be excluded.
2. **Consume before sharing content.** The authority must recheck policy and identity and atomically redeem one grant. The gateway rejects a reused grant object, changed binding or operation, stale expiry, revocation and unverified consumption. It calls the returned function without the grant as its receiver, with only the bounded V1 request and a separate cancellation signal. A tracing property on the authority signal cannot carry sender or target details into this call. Free text can itself contain identifying information, so an approved private route is still essential.
3. **Reject late results.** The earlier of the grant expiry and the existing 15-second request limit covers authorization, consumption, generation and response validation. Wall and elapsed time checks cover delayed timers. The client signals cancellation and discards late results even when a mock worker ignores the signal. The authority must enforce expiration and cancellation on its side too.
4. **Protect the preview.** Local editing can continue after the request deadline. The authority must signal withdrawal through the lifetime of the uninserted draft. Withdrawal clears the preview, warnings and approval, stops any dependent refinement, announces a localized manual fallback and moves focus to Cancel. A superseded grant cannot erase a newly authorized result. After explicit Insert the normal composer owns the text and separately confirmed Send.

These checks reduce accidental disclosure. Browser comparisons, booleans and a local weak set cannot establish provider entitlement, stop remote processing, detect a copied capability across clients or guarantee billing. The trusted authority must enforce these conditions independently and propagate loss of authorization. No transport, model, credential, service or database change was added.

## Further SHO integration evidence

The [RC2 inventory](SHO-AI-OPTIONS.md) covers the existing search, Universal Input, health, voice and Codex paths. RC3 examined the following additional source snapshots read-only. No branch switch, bridge execution, sign-in, model catalog, balance check or inference was used. Current external plan terms and account eligibility remain unverified.

| Candidate and pinned source | Finding for private mail |
| --- | --- |
| [SHO native zero-cost pilot](https://github.com/zsoltandmonika-cloud/berlet-app/blob/2a977c0d5b6970eacf908e1e9cc644845dc126e4/pilots/sho-native-ai-zero-cost/pilot.mjs) | CLI/server pilot with four fixed synthetic tasks and a four-attempt batch. The free router uses a separate key and checks reported cost after transmission. The lock on unknown or positive cost cannot authorize disclosure in advance. No permission for arbitrary mail, stable bilingual model or retention guarantees. |
| [Ask Léna native local v0.26](https://github.com/zsoltandmonika-cloud/berlet-app/blob/67da5c97b1783a3baf860017a1092251e726de1b/sh9/ask-lena/native-local/RELEASE-GATE.md) and [hosted integration](https://github.com/zsoltandmonika-cloud/berlet-app/blob/fb6c2e23a560f754866c60a67ac6b09d6f8c7bd6/sh9/ask-lena/native-hosted/INTEGRATION.md) | The local bridge is restricted to its local use. Hosted presentation is staged without an authorized transport. No relay of OAuth tokens, tunnel, cloud credential copy or shared account. Hosted usage rights, consent and verified per-user SHO sessions remain open. |
| [Android Sign in with ChatGPT proof of concept](https://github.com/zsoltandmonika-cloud/berlet-app/blob/d86c0fd67f507a27c23913cafc5f99a648afb7b8/sh9/ask-lena/android-native-poc/README.md) | Isolated app with a manually confirmed fixed public test. A sign-in or a public prompt gives no permission to forward email or inherit private model access in the Connect One PWA. |
| [Connect One roadmap](../../../../healthhub/docs/SHO_CONNECT_ONE_AI_ROADMAP_2026-12-27.md#L22-L25) and [COAI-006](../../../../healthhub/project-control.json#L3086-L3100) | An already provisioned, approved local worker would be the first candidate to evaluate for privacy. Model selection, installed capability, HU/EN quality, latency, resource costs and approval remain unverified. No model was installed or selected. |

**Decision.** None of the reviewed routes establishes permission for zero-additional-cost private mail generation. Keep the production authorizer null. A future integration needs evidence for the exact route, service terms, incremental compute and quota behavior, private data handling, one-use redemption, cancellation and revocation. A balance, development subscription or successful public prompt is insufficient.

## Targeted evidence on code commit 28083b34

| Check | Result |
| --- | --- |
| Node contract and gateway | 31/31 passed. Includes 14 gateway tests covering identity isolation, consent and cost, operation and grant replay, late changes, short expiry, revocation, uncooperative workers and suspended tabs. |
| Playwright Chromium with local synthetic responses | 27/27 passed. Includes the 23 RC2 scenarios plus denial for logging, withdrawal after approval, withdrawal during dependent refinement and revocation during generation. The original edit flows also retire an older grant after a valid refinement. |
| Adversarial checks | A separate probe demonstrated that a shared signal could carry authority trace data and that inherited consent could pass. Regression tests now require separate signals and explicitly owned fields. |
| Static checks | Syntax of the changed JavaScript and whitespace checks passed. |

The browser intercepts all traffic, injects only synthetic grants and checks for unexpected requests, writes and RPCs. Existing reader and user-confirmed synthetic Send operations remain isolated to the fixture. The RC2 screenshots, independent 48-probe review, broad regression comparison and device caveats remain historical evidence. See [PR #1449](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1449) for checks tied to the exact RC3 head.

From the repository root with Node 22+ and the existing Playwright Chromium installation, reproduce the changed paths with

```sh
node --test sh9/connect-one/mail-assisted-reply-v1.test.mjs sh9/connect-one/mail-reply-gateway.test.mjs
python3 sh9/connect-one/mail-assisted-reply.browser.test.py
git diff --check 625a10203c97df5cc16c3a308b29eb0e3bd8480d...HEAD
```

## Handoff for Léna

- Inspect the pinned delta above and the final PR head. Confirm that the default authorizer is null and all pilot flags are off. Check that the host page has no path to set an authorizer from storage, a query parameter or a global.
- Independently challenge missing, inherited, stale, swapped and replayed grants. Change authorization during consumption and after dispatch. Confirm no request body reaches the authority, and no binding, signal metadata, provider error or credential reaches the draft or worker payload.
- With synthetic fixtures only, withdraw permission after approving a bilingual commitment and during Refine. Verify late results stay discarded, Cancel returns to an unchanged editable composer and no Send, save, delete or extra mark-read occurs. Review RC2’s weekday grammar limitations separately from actual generation quality.
- Keep the release hold until an owner-approved route enforces the controls, independent HU/EN quality is demonstrated with separate approval for live inference, and the physical S24 Ultra passes. Zsolt pilot first. Mónika requires Zsolt acceptance and her own opt-in. Provider-backed Reply All remains [#1399](https://github.com/zsoltandmonika-cloud/berlet-app/issues/1399). No substitute voice.

**Rollback.** Keep all flags off and the authorizer absent. If a pilot is ever authorized, revoke active grants, disable the pilot, close active views and refresh versioned assets. A reviewed revert of the RC3 commits restores RC2. No data migration or credential rotation is required for this change.
