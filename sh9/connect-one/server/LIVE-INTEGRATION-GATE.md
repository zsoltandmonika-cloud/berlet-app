# Connect One live read-only integration gate — owner runtime handoff

The live page and client are staged, disabled by default (live-config.mjs). No production OAuth consent, database schema, mail access, or deployment has been changed. Prior complete web QA 51895450807 and native QA 51895425342 passed. The new live pilot QA must also pass.

## 1. Inspect the existing Oracle runtime
Use the existing owner-controlled SSH connection, not a new hosting service. Run a read-only preflight: Node version, service active states, PostgreSQL client availability, whether TCP 80/443 is listening, and existence of the native gateway socket. Do not dump environment variables, systemd Environment, secret files, full process arguments or credentials. Verify the actual trusted HTTPS public origin/callback route separately; the documented Native Gateway Unix socket is not itself a public OAuth endpoint.

## 2. Establish the exact deployment configuration
- One approved HTTPS backend origin and exact callback URL. Mount the protected API and callback page; ensure proxy logs redact callback query strings, and verify browser opener interoperability with providers.
- Existing SHO Auth session and profile ACL. Implement and verify the mandatory live session check and rate limiter.
- Dedicated PostgreSQL login and reviewed private schema migration, encrypted key in the server secret store, transaction expiry cleanup. Do not use database superuser or browser-visible credentials.
- Google OAuth web app registration: exact callback URL; openid, email, gmail.readonly, calendar.readonly; offline consent. Verify existing app status, granted scopes and long-lived refresh capability.
- Microsoft confidential OAuth web app registration: exact callback URL; supported account types; openid, profile, offline_access, User.Read, Mail.Read, Calendars.Read. Explicit permitted organization tenant IDs for M365. Existing consumer calendar SPA consent is not interchangeable.
- Client IDs/secret values belong in existing server-side configuration, never issue comments or client source. Only public origins/redirect URLs may be set in live-config.mjs after authorization and validation.

## 3. Activation acceptance
One expressly consented account per provider; read-only account listing, inbox and primary timed-calendar snapshot; owner/profile separation, cancellation, revoke/reconnect, refresh and logout. No live sending, deletion, calendar edits, or native widget content until their separate implementation and tests. No new subscription or OTA promotion. Do not enable the client merely because offline CI passes.

If runtime access or registration metadata is unavailable, the gate is HOLD. A read-only local owner preflight is the next actionable step; additional demo work does not close this gate.
