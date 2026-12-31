# Release gate: exact v50 admission and alternate entry points

2026-12-31, read-only live inspection. No production changes.

- Ask Léna 2 v50 bundle `8ffe187b12af059013da463c9d99d41770d01a4dfd18b81f8b4ba4d23c1325dc`: all observed direct Responses calls use the internal paid helper; Google image work calls Cognitive v14 separately. Keep the existing provider and accounting logic.
- The existing guard's settle operation explicitly accepts a zero amount for a known, unconsumed reservation. The staging patch now settles zero if cancellation is observed after reserve but before dispatch. It never uses zero to conceal unknown post-dispatch costs. Unknown settlement or provider terminal state retains admission rather than admitting another task.
- Cognitive MAX v14 bundle `7c9c601dbe4f5f071a55165a97f29cad67230537e6afa59523c6d8b94354bb09`: authenticated direct `ask` action has its own Responses call and older usage accounting; `image` action invokes Google Images, also used as a child of the v50 search. Locking only the v50 parent is not sufficient. A naive independent lock on the child image route would deadlock/reject valid internal work. Do not remove direct actions or change their behavior without checking all callers.
- Release gate: inventory all interactive entry points; gate independent top-level Ask Léna searches, including legacy direct routes if still used, while admitting child work only under a server-proven parent fence. Validate authorization, cancellation, terminal accounting, and rollback in staging. No global Single Task Mode claim before that proof.
- HTML parsing: current Oracle runtime package.json has only pg 8.16.3, no DOM/HTML parser. The existing browser uses an inert template and server must produce exactly the same canonical text. Do not invent a regex HTML parser. parse5 is a candidate (official parseFragment API); pin an audited release and dependency lock, run browser/server parity tests on quoted/hidden/remote-content cases before adding it to Oracle. Registry metadata unavailable from this development environment; no dependency installed and HTML remains fail-closed.
- Data-retention entitlement remains unverified. Standard API use is not proof of ZDR. The exact existing project setting must be confirmed by owner; no real mail dispatch, no extra paid call, no automatic policy relaxation.

References:
https://parse5.js.org/functions/parse5.parseFragment.html
https://developers.openai.com/api/docs/guides/your-data
