# Budy foreground integration (#1473)

This candidate connects existing Service Worker relay to the shared foreground avatar. The current authorized profile and live authenticated budy-mail-indicator endpoint must approve the actual event/account before display and again before tap. Connect One reuses its existing reader and handles same-document notification hash clicks. Canonical dock pages within /berlet-app/sh9/ use a lazy auth client only after a push. A page outside the worker scope, a module not using that dock, or a closed browser remains outside the foreground overlay coverage. Standard Web Push continues to own the sound, avoiding double notification.

Release gates remain false (BUDY_FOREGROUND_ENABLED, BUDY_MAIL_HANDOFF, BUDY_EVENT_RESOLVER_ENABLED and server CO_BUDY_MAIL_ENABLED).
Approved user-session asset pack Budy_PWA_Assets.zip extracts at repo root:
- sh9/assets/budy-postman.webp SHA256 4cbe045267bee28d62ebd7664809afb296fc18327175dac5eb0180febceb36d9
- sh9/assets/budy-mail-chime-loud.wav SHA256 e5ad562d46a61a0962fa33499dbaf61a024067cc8946dadaf6ba7e0f0598db3d
Binary assets are not present in the branch; missing art fails closed to ordinary notification. Do not enable until packaged, runtime candidate migrations tested/applied under explicit release approval, and coordinated QA. No native push receiver is configured; Android cross-app overlay requires a native authenticated transport and device eligibility. No custom background sound claim for browser-only push.
