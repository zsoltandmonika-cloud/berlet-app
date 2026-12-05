# Smart Arrival Universal · candidate 1

Production 260 and its device-bound control, scheduler, push payload and SW are unchanged. This branch is offline only.

The existing v1106 routing snapshot discards raw trip_id/direction_id/stop_sequence; v859 has only eight short names and omits raw sequences, and bus/tram 41 share a short name. Do not use either to guess universal trip identity.

Candidate: one bounded raw GTFS route index (exact mode:line, raw route IDs, trip IDs, static direction, service calendar, raw stop_sequence and stop ID) with strict RT matching, no inferred arrivals and no new provider calls. Scheduled non-frequency trips only. A complete raw feed is needed to detect contradictory vehicle/trip assignments. All active route shards must come from the same verified official ZIP publication and be integrity/freshness checked before use. Current builder takes iterable parsed CSV rows; no ZIP download or workflow wiring is implemented here.

Test: node healthhub/tests/smart-arrival-universal-resolver-v1.test.mjs. Fixtures use known BKK 17/19/41 mappings but are synthetic trips. Direct official ZIP download from the assistant environment failed. Next gate: use the existing verified official ZIP pipeline to publish the first two bounded shards, validate real RT coverage in read-only shadow mode, then extend server allowlists and notification payloads in a controlled pilot. No production enablement, no recurring task, no extra infrastructure.

Phase 2 candidate: one branch-only GitHub Actions run reuses the v1106 official ZIP URLs, table reader and size envelope. It uses no secrets, no write permissions and no recurring schedule; only the two verified static shards plus hash manifest are retained for 1 day. It does NOT integrate with production publishing, consume real-time data, alter the 260, or enable alerts. Real GTFS may omit direction_id; such trips are excluded, and zero active trips in either direction blocks the artifact. The next gate requires verified live vehicle coverage, not just this static check.
