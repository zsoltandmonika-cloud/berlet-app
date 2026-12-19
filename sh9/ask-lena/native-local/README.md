# Ask Léna 2 — Native Local Pilot

Purpose: test actual user-submitted questions in the existing Ask Léna 2 UI on Zsolt's Windows PC, without a new benchmark page or a cloud deployment.

- The existing `sh9/ask-lena/index.html` is served on a randomly assigned `127.0.0.1` port. The production file is unchanged; a fail-closed in-memory adapter replaces only the local search transport and relevant status/media handling.
- One GPT-6.2 Sol request per explicit search, with web search and Markdown rendering. Existing DPAPI-protected DevKit account and current plan consent are checked per request. No API key, no paid fallback and no additional AI image search.
- The existing `sho-native-media-v015.mjs` is imported unchanged into a fresh worker per request. Media research overlaps the text stream; downloaded media are displayed in the existing answer gallery after the module completes. One image per source in the presentation layer, not a resolution or search restriction. Actual source title is shown for alternatives; relevance and image rights are not yet independently verified.
- Public queries only; no profile credentials, private records, personal context or conversation history are forwarded. The bridge binds loopback, uses exact host and origin checks and a per-launch CSRF secret. Browser cloud connections are disabled in the local copy. No hosted account-token relay.
- PowerShell preflight validates current UI anchors and the frozen SDK patch. Backup is retained on failed restoration; `-RestoreOnly` can recover. Do not run a separate DevKit benchmark or updater while the pilot is running.

## Run on Windows

From this branch's local repository checkout, with the already tested DevKit at `$HOME\sign-in-with-chatgpt-devkit`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\sh9\ask-lena\native-local\Start-NativePilot.ps1
```

The bridge opens the actual application page at its loopback URL. Submit a public question in the ordinary search field. Ctrl+C shuts down the bridge and restores the SDK. No live request is made by the launcher.

## QA / release status

- Current application anchor counts: 9/9 exactly once; production HTML blob unchanged.
- Offline syntax checks and gallery adapter self-test run before local SDK patching.
- Windows run, plan connection, stream/media rendering, browser timing, cancellation and repeated query behavior are not yet verified end-to-end.
- Full production rollout is blocked on the remote-hosted plan-usage approval and validation. No main merge, Supabase or Vercel deployment.
- The prior production Lilli timeout is a separate unresolved issue; this pilot never invokes that serial research flow.