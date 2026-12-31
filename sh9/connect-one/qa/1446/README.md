# COAI-007 · Léna AI-Assisted Reply

**[Engineering RC3 and independent review handoff](RC3.md)** · Release on hold. The following record preserves RC2 evidence.

## Engineering RC2

[Issue #1446](https://github.com/zsoltandmonika-cloud/berlet-app/issues/1446) and Direct Codex handoff of 2026-12-30. **Synthetic acceptance only. Feature OFF. Live inference and product acceptance are blocked.** No deployment, mailbox access, real messages, purchases, training or Mission Control changes.

## Reconciled scope

RC2 addresses [Léna’s source review](https://github.com/zsoltandmonika-cloud/berlet-app/pull/1449#issuecomment-8229605843) of RC1 `c0c52bfd`. Current reviewed base **58e5652c7fffd0c4461ddecd972355e10d1ad8d8** includes mark-on-open (`d3405edd`), local sender brands, premium Inbox, calendar updates and their original checks. Reviewed the checked-in PWA and authenticated client. Physical device validation is outstanding.

The current reader has Reply and Forward. PR #1395 deferred provider-backed Reply All to [#1399](https://github.com/zsoltandmonika-cloud/berlet-app/issues/1399). Multiple verified targets are preserved. No Reply All simulation or recipient expansion.

All app paths below are relative to `sh9/connect-one/`.

| Milestone | Files | Boundary |
| --- | --- | --- |
| M1 | `mail-reply-facts.mjs`, `mail-assisted-reply-v1.mjs`, `mail-assisted-reply-v1.test.mjs` | Lilli text extraction and deterministic validation |
| M2 | `live-config.mjs`, `mail-reply-gateway.mjs`, `mail-reply-gateway.test.mjs` | Permissions, cost, isolation and cancellation |
| M3 | `live.html`, `live-page.mjs`, `mail-compose.mjs`, `mail-reply-dialog.mjs`, `preview.css` | Versioned entry, verified Reply, modal and scoped styles |
| M4 | `mail-assisted-reply.browser.test.py`, this report, [SHO adapter inventory](SHO-AI-OPTIONS.md) and seven screenshots below, repository `.github/workflows/sho-connect-one-publication-qa.yml` | Synthetic QA added to existing read-only job without removing any gates |

Run these commands from the repository root to inspect the exact diff.

```sh
git diff --stat 58e5652c7fffd0c4461ddecd972355e10d1ad8d8...HEAD
git diff 58e5652c7fffd0c4461ddecd972355e10d1ad8d8...HEAD
```

## RC2 approval rules

- An explicit unread open retains the existing permission-checked mark-read operation. Background previews, already-read opens, assistance and returning to the reader do not mark a message again. The synthetic fixture deliberately returns stale unread data on Back to catch duplicate writes.
- A small HU/EN grammar recognizes one unambiguous owner instruction and a matching proposed statement. It distinguishes availability from attendance and normalizes weekdays. For example, “Erősítsd meg, hogy a hétfő megfelel.” permits a preview saying “Monday works for me.” It cannot authorize attending a meeting, paying an invoice or accepting Tuesday. Other detected commitments require a single matching owner statement.
- An unchecked box restates the proposed commitment in the interface language. The owner must approve the exact preview before Insert. The provider cannot set the approval. A preview edit resets approval and rechecks the text. Settings or instruction changes invalidate Insert until the inputs match a successful generation. Each refinement discards the prior approval, including after failure. Session, sender, target and message checks still apply. Inserting a draft clears the separate composer Send confirmation.
- Preserve adjacent calendar pairs, clock periods and numeric units. The limited vocabulary supports common currency forms such as 125,50 EUR and EUR 125.50. Detected negated prices, mismatched days, switched currencies, altered units and nonliteral scaled or periodic prices fail closed. These rules can reject legitimate prose and miss unfamiliar wording. They cannot establish semantic truth. Inspect the source and preview manually.
- Read the [SHO adapter inventory and release gate](SHO-AI-OPTIONS.md) before considering any product integration. The production authorizer remains absent.

## Trust and review flow

1. A writable, non-draft reader can offer assistance when the profile gate passes. The action enters the existing Reply flow. It uses exactly the usual authenticated `mail-identity` and `reply-target` reads before opening the dialog. No AI action makes a mailbox request. Ordinary Reply works independently if the optional module fails to load.
2. The authorization envelope is separate from the generation request. The trusted authorizer must verify the live owner/session, profile, provider, connection, message, folder, sender and exact ordered targets. A single-use grant must echo the binding, version and random request ID, establish draft-only permission, independent generation entitlement, authorized zero budget, no paid fallback and no retries. There is **no approved authorizer** in this build. A flag, Codex subscription, user-entered key or public config cannot supply one. No model URL, transport, or provider credentials were added.
3. `MAIL_ASSISTED_REPLY_V1` passes only a request ID, version, operation, instruction (1–1,200 UTF-16 units), language (auto/hu/en), tone (neutral/warm/formal), length (brief/standard/detailed), explicit preview on Refine, and untrusted opened text (1–8,000 units) plus derived dates, numbers and question indicator. No composer text, headers, recipient list, signature, history lookup, contact search, attachment or token is sent to generation. HTML is parsed in an inert template. Common quotes are excluded and the extracted source can be inspected. Empty, oversized and truncated contexts fail closed.
4. Only an explicit gesture requests a draft. Authorization plus generation has a 15-second deadline. Navigation, sign-out, profile change, cancellation and stale responses invalidate the operation. A binding mismatch during refinement also locks out the prior suggestion until a new reply is verified. Response fields are exactly `version`, `requestId`, `draft` (1–6,000 units) and `missingFacts` (date/amount/decision/details/verification codes). Warnings are separate from editable text. Common injection patterns, ungrounded dates/numbers and detected commitments outside the rules above are rejected. These heuristics cannot guarantee semantic accuracy or detect every disguised quote, injection or promise. An approved adapter must isolate untrusted data from instructions, have no tools or mail permissions, prohibit retention/training and undergo independent quality and cost validation.
5. The dialog offers typed instructions and the existing explicit browser dictation when supported. Audio may be processed by the browser's provider. No substituted readback voice. Insert prepends to the unchanged composer value, rejects duplicates, repeated signature blocks and overflow, and resets confirmation. Only the original composer can construct the outbound action after manual re-confirmation. Existing draft save/send, Ask Léna search, client API permissions, dock and release controls are unchanged.

## Independent QA evidence

Synthetic captures only. [HU instruction → EN reply](m-412-confirmation.png) · [EN instruction → HU reply](z-412-confirmation.png) · [Compact reader](z-412-reader.png) · [Silver/Platinum EN](z-412-preview.png) · [Quiet Luxury Rosegold HU](m-412-preview.png) · [Desktop EN](z-1280-preview.png) · [Desktop HU](m-1280-preview.png).

| Check | Local result |
| --- | --- |
| Node 24.22 syntax, live-client import, diff whitespace | Passed |
| Connect One unit tests plus calendar labels contract | 114 passed, 0 failed, 0 skipped. Includes 24 assisted reply contract and gateway cases. Separate Edge/PWA suite passed 13/13 |
| Independent Playwright flow on system Chromium 156 | 23 passed using Playwright 1.62 and repeated with CI's Python Playwright 1.57. Local fixtures intercept requests, inject synthetic grants in memory only, and assert zero extra HTTP traffic during assistance |
| Independent contract probes | 48/48 through both generated response and edited preview validation, including the four financial qualifier and negation regressions. Supported paraphrases passed and ambiguous qualified prices can require manual reply. |
| Visual and interaction review | Gmail EN and Outlook HU at 412×915 and 1280×800. Additional offline probes across widths 320–1280, both profiles, no horizontal overflow, 44px actions, no speech support, Escape, cancellation during dictation and oversized merge |
| Existing browser suites | HTML fit, sender brand, recipient history, Outlook folders and calendar editor passed |
| Publication browser suite | System Chromium blocked the unrelated native widget custom URI at line 598 on **both** base and candidate. Playwright's browser CDN returned 403. Supplemental run simulated the native handoff in memory, checked the exact synthetic ticket URI and passed the remaining assertions. This is not a native-device pass |
| Existing exact-base regression comparator | 58 commands / 672 tests on each revision, **zero count or failing-name differences**. 76 failures shared with base. Used the unmodified comparator with a git archive of the exact base |

Independent review reproduced decimal and polarity errors, date splicing, time and currency changes, rate and scale changes, folded quotes, hidden content, repeated signatures and stale refinements. Fixes and regression checks are included. Browser cases cover Generate, Refine, edit, manual synthetic Send, exact targets, attachment bytes, subject and signature preservation, prior confirmation reset, repeated insertion, AI off, no approved route, no budget, malicious input, mismatched recipients, timeout, cancellation, profile change, sign-out and navigation. The synthetic accepted Send never leaves the browser fixture.

Reproduce from the repository root with Node 22+ and Python Playwright with Chromium installed:

```sh
node --test sh9/connect-one/*.test.mjs supabase/functions/sho-connect-one-calendar-labels-v1/contract.test.mjs
python3 sh9/connect-one/mail-assisted-reply.browser.test.py
```

Set `CO_SCREENSHOTS` to an existing scratch directory to capture new synthetic screenshots. Full gates are in `sho-connect-one-publication-qa.yml`, `sho-connect-one-native-dictation-qa.yml` and `sho-connect-one-release-base-qa.yml`.

## Release prerequisites and rollback

- Keep `mailAssistedReplyEnabled` false. Obtain owner approval for a supported inference route, independently verify entitlement, zero incremental cost, privacy and revocation enforcement, then integrate the trusted authorizer in a separate reviewed change. An enabled UI with no grant offers manual Reply and cannot generate.
- Require green current-head CI and independent live-quality evaluation before release. Validate the installed S24 Ultra, actual keyboard and dictation, real inference quality in both languages and the manual-send boundary in an owner-authorized test environment. No live acceptance is claimed here.
- Pilot Zsolt only first. Mónika additionally requires recorded Zsolt acceptance, her separate opt-in (`mailAssistedReplyZsoltAccepted` and `mailAssistedReplyMonikaOptIn`) and her own authorized scope. Do not enable either automatically.
- Roll back by revoking grants at the authorizer and keeping the feature off, refreshing versioned assets and closing active views. For full removal revert this branch through normal review. No database, service worker, mailbox migration, secret or OTA change to unwind.
