# Owner-local Mission Control: source candidate and live control
The existing production SHO PWA and persistent regression worker are untouched.
The new worker is a separate systemd service. Its first immutable task is a real
standalone JavaScript receipt-summary module. One explicitly approved plan turn
generates source text, then 48 independent cases (16 boundary cases + 32 randomized
cases) test it in a credential-free, network-isolated bubblewrap sandbox. The
worker persists source and QA receipts. No GitHub push, production file write,
arbitrary command or user-defined task, or automatic retry.
Requires real bubblewrap preflight to pass; do not weaken kernel/OS policy if it
fails. No automatic AI calls on install. Start only after verifying extra paid
credits and automatic spending are disabled. Cost is not independently queried.
PC owner console runs on 127.0.0.1 only, uses the user's existing authenticated
SSH connection for strictly fixed control commands, per-session random browser
authorization, same-origin checks, and compare-and-swap revisions. No remote
listener or public proxy. It is not the existing hosted PWA, and does not provide
phone control. It displays the prior pilot read-only and controls the new code task.
The worker continues when the local console is closed. Review the actual candidate
before deploying it. Hosted PWA and arbitrary general development remain gated.
