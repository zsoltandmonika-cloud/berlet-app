# SHO Hybrid Memory v1 — isolated candidate

## Scope and operation

- Long-term: read the existing approved, profile-scoped shared knowledge catalog through the caller JWT and existing RLS. No new database or duplicate vault.
- Hot: question-specific lexical matches; warm: recent user-turn relevance. These are transient request-context tiers, not additional persistent caches. Broad recall may include additional curated records. Ranking is deterministic, Hungarian accent/suffix aware, not semantic AI classification.
- Lilli candidate preparation: explicit non-sensitive project-decision command only; candidate output is review-required and has no write side effects. Existing server RPC remains authoritative. Automatic free-form conversation extraction and background worker integration are not implemented.
- Backend candidate patch: reuses existing authorized retrieval, starts preload only after private routing is known, ranks only non-medical results, retains existing medical processing and public paths. No new external request, API call, UI or OTA.
- The deployed backend remains unchanged. Apply the guarded adapter only to a privately retrieved v25 source; do not commit deployed private source or personal data to this public repository. Ship the module as hybrid-memory-context.mjs alongside the patched index.ts and preserve all other function files.
- Classic: the same private registry/catalog may be consulted when the actual requester and profile rights are verified. No native ChatGPT history export, no global instruction auto-injection, and no claim that direct access gives a worker access to every chat. No native Voice scope.

## Release gates

1. Synthetic tests pass on exact candidate commit.
2. Independently validate the existing authenticated retrieval, private/public isolation, no service-key widening, current source requirements, profile switch and unavailable-data paths. Use synthetic fixtures; do not publish personal records.
3. Validate a non-production backend candidate and measure time to first text and context size against the current baseline. No paid call without budget authorization.
4. Review the existing source hash, existing cost guard and original regression suite. Do not merge or deploy before these gates.
5. For Classic, confirm a fresh chat can retrieve an approved synthetic project decision with the correct profile. No automatic chat ingestion is implied.
6. Lilli follow-up: propose long-term memory only from explicitly provided, authorized context, include provenance and approval, deduplicate before writes, reject sensitive details, and allow correction/deletion. No background access to private chat history unless separately established and authorized.
