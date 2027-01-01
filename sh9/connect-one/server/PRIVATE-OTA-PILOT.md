# Private OTA transport candidate — no deployment

Build 75 pins the exact public GitHub release URL; profile rollout is eligibility, not confidentiality. No server change can turn that unchanged client into a private downloader. Build 76 / 0.15.49 remains independently verified, encrypted and unpublished.

This branch implements a standalone, default-off, private ticket/download transport. The hosted startup mount is now explicitly default-off (`CO_PRIVATE_OTA_ENABLED=true` required). It has not been activated on Oracle. No APK, Firebase file, signing key or device credential is in Git. The release loader/operator must verify the exact APK signer, application ID, code, SHA-256 and approved owner allowlist before supplying the immutable in-memory release object. The included digest gate does not replace Android signer verification.

Protocol: on explicit owner tap, the future native OTA bridge generates a fresh 32-byte random proof; the authenticated trusted web page requests a 60-second ticket using the proof hash, profile and installed build code. The native app receives the one-time ticket via a reviewed trusted in-app bridge; POSTs ticket + native-only proof, profile and exact version/digest. A server-side allowlist, current profile access and live session recheck are mandatory. The server stores hashes and identifiers only; the APK response is no-store, without redirects or public URL. Android must reverify the SHA-256 and original signing identity and require system installer approval. Widget credentials must not authorize OTA.

The client bootstrap is a separate release decision. A public-safe bridge can be built from the existing public Build 75 baseline with no new private resources; it would need a higher version code (76), and the actual Budy APK would then need a new signed code (77), because the updater rejects equal/older version codes. Alternatively, explicitly approved one-time private in-place bootstrap preserves the existing signed 76 but is not the ordinary OTA path. Neither path is published or selected for release here. Do not silently downgrade, change the public manifest, publish the private package, or enable live Budy delivery.

Remaining: real Node CI, review native/web handshake, release storage and signer verification, private deployment and two-phone UAT. This is a transport candidate, not an installed update.

## Private operator staging

The candidate loader accepts only absolute paths to same-UID, non-symlink, owner-only regular files, bounded reads, the approved original signer declaration and exact APK digest. Configure `CO_PRIVATE_OTA_APPROVED_MANIFEST` and `CO_PRIVATE_OTA_APPROVED_APK` only after independently verifying the actual signer with apksigner and checking package/version. The manifest contains applicationId, version, versionCode, sha256, signerSha256, and explicit ownerId/profile grants; never commit it. The signer declaration is not cryptographic verification by the Node loader. Current ACL/session is checked again via the existing restricted SQL function at redemption, not by accepting a widget bearer. If preparation fails, normal mail/calendar remains available. Do not activate without the native bridge and end-to-end acceptance.

## Batch connection

Native branch feat/private-ota-native-batch and web PR #1491 use the exact same fixed POST routes. The cross-branch CI imports the pinned actual web module and exercises a real loopback Node runtime adapter, ticket, native-shaped download, digest, replay and revocation with synthetic bytes. The local operator staging script private_ota_stage.py verifies the signed candidate with apksigner and apkanalyzer, exact digest and version and owner-only file modes before generating the loader manifest. It accepts a private grants file, never commits identities or publishes APKs. Bridge 76 and private Budy 77 are the proposed signed pair; previous Build 76 is preserved. No production flag or manifest changed.

## Gateway preparation (offline only)

The original gateway template allows specific paths and returns 404 for the rest. Do not rerun the initial service installer on an existing machine. Inspect the active configuration first. If the two paths already work, no gateway change is needed.

For the known single-site layout, use a reviewed copy of the active Caddyfile and a new filename in an owner-only directory. Run `python3 prepare-private-ota-gateway.py SOURCE OUTPUT` with Caddy on PATH. The tool inserts the contents of private-ota.caddy ahead of the fallback, runs Caddy adapt and refuses to overwrite an existing output. Review the diff and validate with the deployed Caddy version before any separately authorized rollout. Do not share full configs. Adaptation does not establish live readiness. If the layout differs, stop for review. Keep the original file for rollback.

Test with `node --test private-ota-gateway.test.mjs` using Caddy on PATH or CADDY_BIN. The test only binds loopback, uses mock authorization, mock SQL and synthetic bytes. The two exact paths accept POST and OPTIONS. No public APK path, service restart or runtime flag change is part of preparation.
