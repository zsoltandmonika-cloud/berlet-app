# Connect One durable server foundation — staged, not deployed

This Phase 1 server-only foundation composes OAuth authorization, confidential provider token exchange, encrypted credentials, refresh locking and bounded read snapshots. No new paid service is required for development. It is not a production-ready deployment and does not implement bidirectional mail/calendar writes.

## Run the isolated QA

The dedicated SHO Connect One QA workflow creates a disposable PostgreSQL 16 database, applies `sql/private-schema.sql` as its test administrator, creates a restricted broker test login, and runs Node.js integration tests with synthetic provider responses. It never uses live mail, calendars, OAuth registrations, database credentials or private keys.

## Production integration gate

1. Confirm available capacity and the exact existing SHO server runtime and authenticated owner/profile authorization mechanism. Never trust the client-side profile switch as authorization.
2. Review the private SQL schema and adapt it to a separately approved migration. Do not execute it against production as-is. Ensure the private schema is not exposed by the Data API; grant membership only to an isolated non-superuser runtime login. Use a securely configured PostgreSQL connection; test both permitted and denied roles.
3. Configure distinct confidential OAuth registrations as appropriate for Google, personal Microsoft and organizational Microsoft accounts. Register exact HTTPS callback URLs. Request only the read permissions currently implemented. Verify provider consent and organizational policy independently; the existing Drive/Outlook grant is not automatically reusable.
4. The server now has a default OIDC verifier (RS256 signature, pinned public key endpoints, issuer, audience, nonce, expiry, optional access-token hash and tenant validation). Test against live providers before production. Configure explicit organizational tenant IDs; an empty allowlist denies Microsoft 365. Implement an authenticated owner/session/profile adapter and protected server HTTP routes. No token, authorization code, verifier, client secret, or full OAuth callback query in logs or client persistence. The service module intentionally depends on these verified adapters.
5. Provision a randomly generated 32-byte AES key through the existing server secret mechanism; retain previous keys for rotation. Do not put keys in GitHub or browser code. Protect the short-lived OAuth transaction table; schedule expiry cleanup. Do not grant the broker role to generic API roles.
6. Connect the server routes to the SHO UI, then test one authorized account per provider with explicit consent and read-only access. Confirm isolation across profiles, reconnect behavior, token refresh, cancellation and logout. Verify no real writes or existing authorization changes occur.
7. Resolve outstanding SHO regression failures before any merge or production rollout. Next scope remains mail/calendar only.

## Recoverable mail delete (provider-gated)
- Gmail uses `users.messages.trash` and requires the delegated `gmail.modify` scope.
- Outlook and Microsoft 365 use Microsoft Graph `message: move` with destination `deleteditems` and require `Mail.ReadWrite`.
- Permanent deletion is not implemented.
- The server-side switches default off: set `CO_GMAIL_MAIL_DELETE=true`, `CO_OUTLOOK_MAIL_DELETE=true`, and/or `CO_M365_MAIL_DELETE=true` only after backup and provider QA. Delete is an independent opt-in and does not require `CO_<PROVIDER>_MAIL_WRITE=true`.
- The delete switch grants only the recoverable delete action when paired with the provider's `gmail.modify` or `Mail.ReadWrite` consent. Send, reply, forward and mark-read remain separately controlled by `CO_<PROVIDER>_MAIL_WRITE=true` (and the Gmail mark-read switch where applicable).
- Existing Gmail or Outlook connections that lack the required delete scope must be reconnected after the feature is enabled so the user can grant the additional scope. The PWA receives a delete capability and will ask for reconnection when it is absent.
- Keep the PWA `mailDeleteEnabled` flag off until the Oracle gateway is deployed and verified.

## Remaining work

Verified production authorization adapter and live OIDC interoperability, server routes, deployment configuration, provider permissions, all-day and multi-calendar support, delta synchronization, write operations, user interface and Android integration. No production OAuth or storage claim is made by the staged implementation.
