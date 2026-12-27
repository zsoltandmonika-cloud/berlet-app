# SHO Live Credit Bridge v1

The isolated authenticated Edge Function reports organization-wide OpenAI Costs API data and estimates remaining prepaid credit from a manually verified anchor and subsequent provider-reported cost changes. It never presents an estimate as a direct provider credit reading. Billing reports may lag or be revised.

## Server-side configuration
- `OPENAI_ADMIN_KEY`: organization administrator credential authorized for Costs.
- `OPENAI_ORGANIZATION_ID`: matching billing organization.
- `SHO_BILLING_ALLOWED_USER_IDS`: explicitly authorized Supabase user UUIDs, comma-separated.
- `SHO_BILLING_ORIGIN`: exact trusted application origin.
- Standard Supabase URL, anon and service role keys are provided by the runtime.
Do not commit credentials, user UUIDs or billing data. Deploy with JWT verification enabled. The handler also validates the authenticated user against the allowlist.

## Operations
POST JSON to the function with an authenticated session. Default `cost_status` returns the last seven closed UTC days. `ledger_probe` tests partial-day coverage without writing. `ledger_status` returns a shared estimated balance, or UNAVAILABLE. `ledger_anchor` accepts `id` (UUID) and `balanceNano` (nano-USD, manually verified current balance). `ledger_adjust` accepts `id`, `anchorId`, `kind` (topup or adjustment), and `amountNano`. Both authorized users can manage the shared ledger. Anchor creation supersedes the prior anchor and its adjustments.

The append-only schema is in ledger-schema.sql; it has been applied to the production project. RLS denies direct client access; the service role has only SELECT and INSERT on this table. The function uses a five-minute instance-local cost cache; this is not a persistent background job. Re-anchor after credit topups, expiration, or billing adjustments not otherwise recorded, and approximately every 30 days due to the bounded provider reporting window. Reported costs may be incomplete on the open UTC day; the adapter retries with an aligned end and refuses missing coverage.

## Verification
- Run `node --test supabase/functions/sho-live-credit-bridge-v1/*.test.mjs`.
- Adapter and ledger tests passed 21/21 using isolated JavaScript fixtures.
- Production function v7 deployed with JWT verification. User's authenticated console probes returned HTTP 200 / PROVIDER_REPORTED for closed-day and open-day reporting.
- Live anchor creation, shared balance comparison across both profiles, and end-to-end indicator browser checks are still required.
- Do not compare the 5 USD reference bar to a monthly budget or claim a verified prepaid balance. The displayed value is an estimate based on provider costs and manual balance inputs.

Reference: https://developers.openai.com/api/reference/python/resources/admin/subresources/organization/subresources/usage/methods/costs
