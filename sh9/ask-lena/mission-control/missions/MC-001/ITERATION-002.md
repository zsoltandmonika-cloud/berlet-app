# MC-001 — iteration 002
Observed 2026-12-20T03:57:26Z.
Feature HEAD before iteration: 8c8ee949bb950a09ffad6508a01ed5aa61e6d612; scope v1.1 CR-013 verified. Integration HEAD fb6c2e23a560f754866c60a67ac6b09d6f8c7bd6 unchanged.

## Evidence
- Main PWA run 50568395164 (checkout 8306ef104ce5725a0db2341b7fab092b700b3992) and integration run 50567090691 both fail the same three assertions: service worker registration regex, HealthHub fallback hyperlink, native navigation CSS regex. Both 2 pass / 3 fail. This confirms shared failing baseline, not proof of runtime safety. No gate changes.
- Feature HEAD QA run 50568460468: unit/integration and PostgreSQL pass; responsive bilingual browser step fails. Job 156034660559 expects a disconnected message at `[data-i18n="backendUnavailable"]`, but element not found. Investigate actual disconnected-state behavior versus selector contract before changing any test. This is a new release blocker, not a native mobile test result.
- Integration contract read: native transport not connected; legacy path remains default. Hosted eligibility remains unverified. Official https://developers.openai.com/siwc/token-sharing-open-source distinguishes self-hosted OSS from remotely hosted apps requiring access request. No credentials transferred or inference invoked.

Next: isolate browser failure, test actual disconnected behavior and native synthetic SSE in approved sandbox. No production changes, no paid calls, no new infrastructure. Native milestones unchanged; browser QA not passed.
