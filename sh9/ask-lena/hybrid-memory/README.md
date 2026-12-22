# SHO Hybrid Memory v1 — isolated candidate

## Scope and operation

- Long-term: read the existing approved, profile-scoped shared knowledge catalog through the caller JWT and existing RLS. No new database or duplicate vault.
- Hot: question-specific lexical matches; warm: recent user-turn relevance. These are transient request-context tiers, not additional persistent caches. Broad recall may include additional curated records. Ranking is deterministic, Hungarian accent/suffix aware, not semantic AI classification.
- Lilli candidate preparation: the optional PWA pilot examines completed, authorized private user turns after the answer. Enable per session with `Lilli memória be`, disable with `Lilli memória ki`. Local deterministic rules recognize narrow non-sensitive SHO decisions and produce review-only suggestions; a SHA-256 identity and caller-JWT RLS lookup check the exact existing record. The review button only prepares the existing explicit project-memory command; sending that command is the approval. No automatic write, general personal-fact extraction, or transcript export. Account/profile changes and clearing the conversation invalidate consent.
- Backend candidate patch: reuses existing authorized retrieval, starts preload only after private routing is known, ranks only non-medical results, retains existing medical processing and public paths. No extra paid model call or OTA; the optional PWA review section and candidate-only read are separate.
- The deployed backend remains unchanged. Apply the guarded adapter only to a privately retrieved v25 source; do not commit deployed private source or personal data to this public repository. Ship the module as hybrid-memory-context.mjs alongside the patched index.ts and preserve all other function files.
- Classic: the same private registry/catalog may be consulted when the actual requester and profile rights are verified. A bounded Classic handoff helper validates a single approved project decision. Classic can use the existing registry and explicit project-memory command; authenticated native cross-surface E2E and automatic history access remain unverified. No native ChatGPT history export, no global instruction auto-injection, and no claim that direct access gives a worker access to every chat. No native Voice scope.

## Release gates

1. Synthetic tests pass on exact candidate commit.
2. Independently validate the existing authenticated retrieval, private/public isolation, no service-key widening, current source requirements, profile switch and unavailable-data paths. Use synthetic fixtures; do not publish personal records.
3. Validate a non-production backend candidate and measure time to first text and context size against the current baseline. No paid call without budget authorization.
4. Review the existing source hash, existing cost guard and original regression suite. Do not merge or deploy before these gates.
5. For Classic, confirm a fresh chat can retrieve an approved synthetic project decision with the correct profile. No automatic chat ingestion is implied.
6. Lilli: test enable/disable, completed private response, profile switch and logout before/after review, explicit send, duplicate, dismissal, and blocked/medical/public turns in a real browser. Rules and fingerprints are not a semantic privacy classifier. No background access to private chat history unless separately established and authorized.
