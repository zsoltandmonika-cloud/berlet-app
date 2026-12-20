# Ask Léna 2 — Native Local Pilot

## v0.26 release candidate / v0.16 adaptive media

- Original production Ask Léna 2 page and Golden Standard design remain untouched; the pilot uses an in-memory adapter on loopback.
- Adaptive inference: explicit deep/audit tasks request high reasoning, explicit quick/brief requests low, and ordinary requests leave the model's native default in control. No output-token cap. Web research is conditional, with image-oriented source research allowed when useful.
- New media-adaptive.mjs is independent of the installed v0.15 file. Wikimedia/Wikipedia public pages, ordinary URL query parameters, and images with small declared HTML widths are no longer blanket-blocked. HTTPS, public-address validation/DNS pinning, credential checks, allowed MIME types, byte limits and bounded resource use remain.
- Adaptive source/image concurrency, candidate and alternate-source budgets, observed-latency download deadlines, parallel alternate waves and immediate selected-image delivery. The renderer can retain multiple distinct relevant candidates from a source. Unassigned final source images can appear in a clearly labeled separate section; no arbitrary subject association.
- The selected mode and measured phases are recorded locally without question text, answer text, URLs, credentials or profile identifiers. Hosted ingestion compatibility for the new version label must be verified with a live local run.
- One active request per local authenticated account/bridge remains intentional. Concurrent production profiles require independently verified server-side principals; the Rosegold/Silver UI theme is not an authentication boundary.
- No API key, paid fallback, credential export, external listener, or hosted account-token relay.

## Windows launch

From this branch's existing local checkout, stop the old pilot with Ctrl+C and pull fast-forward only. If the launcher backup still exists, use -RestoreOnly before restarting.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\sh9\ask-lena\native-local\Start-NativePilot.ps1 -Mode astra -FastPrep
```

The launcher runs syntax checks and adaptive policy/media, gallery/section, telemetry and Windows SDK preflight checks before patching the SDK. It restores the SDK and checks the original v0.15 file hash on exit. -LegacyMedia selects the old media engine for comparison. Full previous RC: release/ask-lena-native-v0252 (459d112). Do not run another DevKit updater or benchmark while the pilot is active.

## Release state

Local candidate code prepared; a live Windows run of the new candidate is not yet verified. Production/hosted/mobile authorization and end-to-end checks remain separate. See RELEASE-GATE.md.

## Telemetry

```powershell
node .\sh9\ask-lena\native-local\telemetry.mjs --report
```

Records remain in %LOCALAPPDATA%\SHO\NativePilot\Telemetry, UTC date-based, 30 days, numeric metrics only. First-preview time is bridge emission, not browser paint. Media tail is elapsed time after the text, not total parallel media work. Null is unmeasured, not zero.
