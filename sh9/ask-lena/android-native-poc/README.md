# Léna Android Native PoC 0.1.0

Isolated application ID hu.zsoltmonika.sho.lenasiwcpoc, not an HH One update. No production navigation, PWA, backend or private data changes. No credentials in this repository. Local OAuth authorization per https://developers.openai.com/siwc/token-sharing-open-source/sign-in and https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference.

First device test:
1. Build the isolated debug APK with JDK 17, Android SDK 36 and Gradle 8.13. Install alongside SHO on the S24 Ultra, not in place of it.
2. Select Continue with ChatGPT. Authorize the real local app in the system browser; the callback is only bound to 127.0.0.1, with per-attempt state and PKCE. Identity JWT is checked against OpenAI JWKS, issuer, audience, expiry and nonce. The model picker is populated only from the actual OAuth model catalog after scope verification.
3. Check ChatGPT Usage settings: app credit use disabled. No inference before an explicit on-device confirmation and button press. One short fixed public test prompt, no paid API key or fallback. Confirm actual usage afterwards.
4. PASS only if genuine text deltas and response.completed arrive. Record HTTP error / safe request ID if blocked. Record actual first text and complete times. No model or image/search support claims based on model listing alone.

Tokens remain in RAM; stable opaque host ID, issued client ID and a hash of the verified subject are kept in Android private preferences with backup disabled. Single-account experimental flow; no persistent token refresh or production readiness claim. No automatic repeat requests. No web search, image retrieval, ChatGPT history, App Creator invocation, SHO Vault access or PWA data bridge is included at this milestone. Real device authentication, Android loopback acceptance, usage and streaming need owner-device validation. Build success alone is not proof of those things.

Preview limitations: https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations
Credit controls: https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites
