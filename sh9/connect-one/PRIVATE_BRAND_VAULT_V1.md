# Connect One · SHO Private Brand Vault v1

Owner-approved direction: expand the sender-logo catalog without reducing the current visual quality, stability or speed. This PR is an isolated foundation only. It adds a pure manifest validator and synthetic unit tests, not a live service, asset upload or deployment.

## Architecture / next implementation gates
- Retain the current bundled brand resolver and existing avatar CSS unchanged. Built-ins take precedence; private catalog collisions are rejected. Monogram remains the default on any failure. No mail-provider or Auto Read changes.
- Reuse the existing authenticated Connect One runtime after verifying its profile/session authorization. Server-controlled shared household catalog only for authorized profiles; no anonymous access, no trusting a client-supplied profile. Prefer private runtime storage behind that service; exact storage backend pending architecture review. No credentials, real logos or household data in this public repository.
- Curated ingestion only: source, rights/permission and domain association documented separately in private admin metadata. Exact domains only; no wildcard, display-name matching, arbitrary URL fetching or third-party per-message requests. No public redistribution merely because an image is in a private catalog. Review existing bundled assets separately.
- Normalize approved assets to inert PNG/WebP with preserved aspect ratio, original authorized colors, transparency and safe padding; server decodes/re-encodes and verifies actual dimensions, size and digest. No SVG, remote URL, animation, script or metadata in the private transport. Source quality and legal permission are distinct gates.
- Authenticated manifest request asynchronously after first usable mail screen, once per authorized session with coalesced revalidation and conditional ETag. Manifest contains only content-addressed asset metadata and exact domains. Fetch bounded revision pack asynchronously, verify SHA-256/MIME/decoded dimensions; atomically activate only a complete validated revision. No sender addresses or mail payloads in requests or logs. No new provider requests.
- In-memory O(1) domain lookup; optional versioned, bounded session/profile-scoped cache after isolation review. Do not cache authenticated assets in the public service-worker cache; no persistent shared-origin cache before profile isolation is proven. Clear/revoke object URLs on sign-out/profile change; reject stale async results. Offline fallback is current bundled logos and monograms; private cached offline reuse only if profile authorization can be preserved.
- Rollback/kill switch disables private catalog only, without modifying mail, widget, login or themes. Existing logos and fallback continue independently. Server supports revoke/remove and revision rollback with explicit invalidation.
- Logo is a decorative domain hint, never a verified sender mark.

## Release acceptance
1. Manifest validation (this PR): malformed input, collisions, active MIME, external URLs, excessive counts/bytes, exact domain matching. No partial activation.
2. Runtime integration: unauthorized/other-profile/expired access fails closed; no private data in public assets; logout clears private state; revocation, tampered bytes, timeout, malformed catalog, bad image, offline and stale responses safely fall back.
3. Mail and PWA regression: preserve Auto Read, read/send/reply/forward, Gmail/Outlook, existing 7 logos, widget contracts, current asset sizes and cache behavior. No mail-list network wait or per-row fetch.
4. Performance: compare baseline and candidate on identical fixtures; first usable mail-list p95 regression at most 5% across repeated controlled runs, no added provider calls, bounded requests and bytes. Test 500 entries and warm/cold/failed network.
5. Visual: both existing theme profiles; unchanged avatar geometry and border, no clipping or stretching, readable at actual list/detail size, no flash of broken images. Real-device acceptance before enabling pilot.
6. Rollout: disabled by default; test synthetic assets, then explicitly authorized private assets, then controlled opt-in pilot; release independently of routine catalog updates. Actual UAT and security review required.

## Current implementation boundary
The module is intentionally not imported by the live page. No backend/storage/auth changes, cache changes, real assets, or activation. Test execution must be verified before any merge.
