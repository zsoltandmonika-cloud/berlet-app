# SHO Live Credit Bridge v1 — isolated pilot
Status: staged only; not connected to production Ask Léna 2. Existing search, budget guard and RAG UI are untouched.

This endpoint reports organization-wide OpenAI Costs API data for the last seven closed UTC days. Provider-reported costs may lag and may be adjusted. They are NOT prepaid credits. No balance or percentage is inferred, and missing days or failed calls are never represented as zero. The pilot has an instance-local five-minute successful-result cache, not persistent scheduling.

## Activation prerequisites (server-side secrets only)
- OPENAI_ADMIN_KEY: an organization administrator credential authorized for Costs.
- OPENAI_ORGANIZATION_ID: the matching billing organization.
- SHO_BILLING_ALLOWED_USER_IDS: explicit comma-separated authenticated Supabase user UUIDs authorized to see this organization's aggregate billing data. Never infer authorization from a cosmetic profile.
- SHO_BILLING_ORIGIN: the exact trusted application origin.
- Standard Supabase URL and anon key are provided by the runtime.
Do not commit any credential, user UUID, or billing data. Deploy with JWT verification enabled; the handler also verifies the user and allowlist. A regular project API key does not replace the admin credential.

## Acceptance gates
1. Run node --test supabase/functions/sho-live-credit-bridge-v1/provider-costs.test.mjs.
2. Deploy isolated pilot only after reviewing configuration. Verify missing/invalid JWT, unauthorized user, missing key and authorized request; compare the exact UTC reporting interval to the provider dashboard.
3. Validate shared billing organization and access for both authorized profiles. Persist and schedule reconciliation only after validating provider data.
4. Prepaid balance remains unavailable until a supported balance source exists or a manually verified anchor and complete credit ledger are reconciled. A reconciled calculation must still be labeled estimated, never direct/verified credit. Include top-ups, grants, expiry, adjustments and reporting delay.
5. Connect the existing compact indicator only after acceptance; leave its design and search path unchanged. Never silently substitute monthly or weekly spending for remaining credits.

Reference: https://developers.openai.com/api/reference/python/resources/admin/subresources/organization/subresources/usage/methods/costs
