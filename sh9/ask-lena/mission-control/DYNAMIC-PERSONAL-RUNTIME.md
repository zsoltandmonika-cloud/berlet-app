# Dynamic personal Mission Control — release gates

The production PWA is unchanged until the owner verifies the candidate. The same
Mission Control index.html (original styling, dashboard and navigation) is served
by the personal runtime on the owner's existing Oracle VM, on 127.0.0.1:8792 only.
One-time tickets are issued over authenticated SSH, then exchanged for a local
HttpOnly SameSite session. The Windows launcher establishes SSH forwarding and
opens the private interface without printing the ticket. No new public port,
cloud queue, or OpenAI token in the browser.

Create up to 20 persistent missions, each with 1–6 independently tested
standalone synchronous JavaScript ES modules. A task may create a new candidate
or read an explicitly approved sh9/ .mjs file from this public repository at an
immutable 40-character commit. The user defines the scope and 3–24 distinct JSON
test cases per task. The model never gets the test answers. One plan-only approval
locks the exact scope digest and allows one model request per task for 30 minutes;
no retries after uncertain calls, no paid key fallback. Stop/pause at safe
boundaries. Persist source, original if present, independent QA evidence, SHA-256,
and measured times. No automated git push, repository write, dependency install
or production deploy. Review downloaded candidates and verify full project
regression before adoption. Tests are behavioral evidence, not proof of arbitrary
code correctness. Arbitrary multi-file dependency graphs, UI, server and database
tasks remain out of scope until separate adapters/verifiers exist.

The hosted PWA candidate adds only a user-configurable private-runtime navigation
link. It does not expose a hosted inference endpoint or send scope/data to a
cloud service. The self-hosted personal runtime is not the remotely hosted app
integration. Mobile still requires owner-approved private network/HTTPS
transport, which is not configured in this release. No claim of hosted approval.

Deployment: install-dynamic-runtime.sh runs synthetic integration and real
credential-free hardened sandbox checks, then creates a separate boot-enabled
systemd service. Existing completed pilots remain unchanged. No AI request at
installation. open-personal-mission-control.ps1 opens the private UI on PC.
Verify real mission creation and live QA before merging/publishing the navigation
link; verify private mobile connection separately. The owner must disable paid
credits and approve the scope before starting.
