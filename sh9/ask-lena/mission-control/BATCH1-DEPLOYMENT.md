# Batch 1 (M0–M8): isolated local integration candidate

This is **not a production deployment**. Existing Mission Control appearance,
published PWA navigation, cancelled missions and unrelated SHO modules are unchanged.
No hosted endpoint or billing fallback is enabled.

- Native V2 client: existing owner-local Unix socket, text only; validates private
  socket permissions, current host-side authorization and strict NDJSON receipts.
- Private planning service: persistent project access requests, listing, deletion,
  locked-scope task runner, independent verifier contract, measured completed
  intervals and explicit pending/answered/uncertain chat receipts.
- Coding execution remains disabled until a real trusted Codex/GitHub execution
  adapter and independent QA verifier are configured. Synthetic test adapters
  are not production engines.
- Native chat is a separate private per-mission ledger, not the native ChatGPT
  project conversation. It requires current verified personal runtime entitlement
  and zero incremental cost, an owner-local private policy and an approved mission.
- Local check, from the authorized VM: `node personal-runtime.mjs --check`.
  This checks the existing gateway transport only, without inference.
- Local service: `node personal-runtime.mjs --serve`, with private environment
  variables SHO_MC_DATA_DIR and SHO_MC_LOCAL_TOKEN; optionally SHO_MC_PORT and
  SHO_MC_NATIVE_POLICY_FILE. Data directory must be outside the repository and
  private. Generate the local token on the host; never commit or paste it.
  The optional policy is owner-owned mode 0600, JSON version 1, approved,
  personalLocalRuntime, planEntitlement and zeroExtraCost all true **only
  after verification**, expiresAt (epoch ms, no more than 24h ahead) and
  missionIds (exact approved local mission IDs). Without policy the service
  starts planning-only. Do not expose loopback through a tunnel or public proxy.
- QA: `node --test batch-core.test.mjs local-service.test.mjs`; branch CI also
  runs existing regression and browser suites. Fixtures do not prove live AI,
  billing, production authorization, or physical-device UAT.
- Release gates: real authorized owner-host turn and cost check; verified coding
  adapter and independent execution/CI evidence; real chat round trip; supported
  hosted PWA authentication/transport or explicitly approved personal local
  client; mobile/PC UAT. Keep production unchanged until those gates pass.
