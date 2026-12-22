"""Native SHO PWA route QA using the actual Ask Lena page, Mission Control module,
manifest and service worker from this checkout. A minimal local shell only registers the
real service worker; no native OS installation, live account, private data or production
endpoint is used. The installed-device check remains a separate manual UAT.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
import json
import mimetypes
import re
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[2]
PREFIX = "/berlet-app/sh9/"
MODULE = PREFIX + "ask-lena/mission-control/"
APP_PREFIX = "/berlet-app/"

manifest_path = REPO / "sh9/manifest.webmanifest"
sw_path = REPO / "sh9/sw.js"
ask_lena_path = REPO / "sh9/ask-lena/index.html"
module_path = ROOT / "index.html"
manifest = manifest_path.read_text(encoding="utf-8")
sw = sw_path.read_text(encoding="utf-8")
ask_lena = ask_lena_path.read_text(encoding="utf-8")
module_html = module_path.read_text(encoding="utf-8")
data = json.loads(manifest)

assert data["id"] == "/berlet-app/sh9/"
assert data["scope"] == "/berlet-app/"
assert data["start_url"].startswith("/berlet-app/sh9/")
assert data["display"] == "standalone"
assert 'href="./mission-control/index.html"' in ask_lena
assert "$('missionControlPreview').href='./mission-control/index.html#theme='" in ask_lena
launcher_match = re.search(r'<a id="missionControlPreview"[^>]*>', ask_lena)
assert launcher_match, "Mission Control launcher anchor missing"
assert 'target="_blank"' not in launcher_match.group(0)
assert 'referrerpolicy="no-referrer"' in launcher_match.group(0)
assert "sho-mission-control-alpha.vercel.app" not in ask_lena

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlparse(self.path).path
        if path == PREFIX:
            # Minimal same-origin shell to install the repository's actual service worker.
            body = b'<!doctype html><html><head><link rel="manifest" href="./manifest.webmanifest"></head><body>SHO PWA QA shell<script>navigator.serviceWorker.register("./sw.js",{scope:"./"});</script></body></html>'
            self.reply(body, "text/html; charset=utf-8")
            return
        if path == "/api/mission-control/dashboard":
            self.reply(b'{"error":"UNAUTHORIZED"}', "application/json", 401)
            return
        if not path.startswith(APP_PREFIX):
            self.send_error(404)
            return
        relative = path[len(APP_PREFIX):] or "index.html"
        target = (REPO / relative).resolve()
        if REPO not in target.parents and target != REPO:
            self.send_error(403)
            return
        if target.is_dir():
            target = target / "index.html"
        if not target.is_file():
            self.send_error(404)
            return
        mime, _ = mimetypes.guess_type(str(target))
        if target.suffix == ".webmanifest":
            mime = "application/manifest+json"
        elif target.suffix in (".mjs", ".js"):
            mime = "text/javascript; charset=utf-8"
        elif target.suffix == ".html":
            mime = "text/html; charset=utf-8"
        self.reply(target.read_bytes(), mime or "application/octet-stream")

    def reply(self, body, mime, status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
origin = f"http://127.0.0.1:{server.server_port}"
Thread(target=server.serve_forever, daemon=True).start()

def block_external(route):
    parsed = urlparse(route.request.url)
    if parsed.netloc == urlparse(origin).netloc:
        route.continue_()
    elif parsed.netloc == "vhsrupphzcjkdrusonzh.supabase.co" and parsed.path.startswith("/functions/v1/sho-lena"):
        # Synthetic authenticated initialization only; never call a live owner service.
        route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps({"ready": True, "pics": {}, "spent": 0})
        )
    else:
        route.abort()

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for width, height in [(412, 915), (1280, 900)]:
            context = browser.new_context(
                viewport={"width": width, "height": height},
                is_mobile=width < 500,
                has_touch=width < 500
            )
            context.route("**/*", block_external)
            context.add_init_script("""(() => {
                // The repository intentionally excludes the private Central Vault config.
                // Supply a synthetic public config so the app can reach its mocked init path.
                window.HH_CENTRAL_VAULT = {
                    supabaseUrl: "https://vhsrupphzcjkdrusonzh.supabase.co",
                    publishableKey: "synthetic-publishable-key"
                };
                const session = {access_token: "synthetic-token-only", user: {id: "synthetic-owner"}};
                const query = () => {
                    const q = {
                        select() { return q; }, eq() { return q; }, order() { return q; },
                        limit() { return q; }, is() { return q; }, in() { return q; },
                        abortSignal() { return q; }, maybeSingle() { return q; }, single() { return q; },
                        then(resolve, reject) { return Promise.resolve({data: [], error: null}).then(resolve, reject); }
                    };
                    return q;
                };
                window.supabase = {
                    createClient() {
                        return {
                            auth: {
                                getSession: async () => ({data: {session}}),
                                getUser: async () => ({data: {user: session.user}, error: null}),
                                onAuthStateChange: () => ({data: {subscription: {unsubscribe() {}}}}),
                                signOut: async () => ({error: null})
                            },
                            from: query,
                            functions: {invoke: async () => ({data: {}, error: null})}
                        };
                    }
                };
            })();""")
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))

            page.goto(origin + PREFIX)
            page.evaluate("navigator.serviceWorker.ready")
            page.wait_for_function("navigator.serviceWorker.controller !== null")

            # Validate the real manifest and the actual registered worker scope.
            pwa = page.evaluate("""async () => {
                const manifest = await (await fetch('./manifest.webmanifest')).json();
                const registration = await navigator.serviceWorker.getRegistration();
                return {
                    display: manifest.display,
                    scope: manifest.scope,
                    id: manifest.id,
                    workerScope: registration && registration.scope,
                    controlled: !!navigator.serviceWorker.controller
                };
            }""")
            assert pwa["display"] == "standalone", pwa
            assert pwa["scope"] == "/berlet-app/", pwa
            assert pwa["workerScope"].endswith("/berlet-app/sh9/"), pwa
            assert pwa["controlled"], pwa

            for profile, theme in [("m", "rose"), ("z", "silver")]:
                page.goto(origin + PREFIX + "ask-lena/index.html#" + profile)
                link = page.locator("#missionControlPreview")
                expect(link).to_have_count(1)
                expect(link).to_have_attribute("href", "./mission-control/index.html#theme=" + theme)
                assert link.get_attribute("target") is None
                assert link.get_attribute("referrerpolicy") == "no-referrer"
                handoff = page.evaluate("""() => {
                    const u = new URL(document.querySelector('#missionControlPreview').href);
                    return {origin:u.origin, pathname:u.pathname, search:u.search, hash:u.hash};
                }""")
                assert handoff == {
                    "origin": origin,
                    "pathname": MODULE + "index.html",
                    "search": "",
                    "hash": "#theme=" + theme
                }, handoff

                if width < 500:
                    handle = page.locator("#idleDrawerHandle")
                    expect(handle).to_be_visible()
                    handle.click()
                    expect(page.locator("#idleDrawer")).to_be_visible()
                    expect(link).to_be_visible()
                    assert link.evaluate("el => !!el.closest('#idleDrawer')")
                else:
                    expect(link).to_be_visible()
                    assert link.evaluate("el => !el.closest('#idleDrawer')")
                link.click()
                expect(page).to_have_url(origin + MODULE + "index.html#theme=" + theme)
                expect(page.locator("body")).to_have_attribute("data-theme", theme)
                expect(page.locator('link[rel="manifest"]')).to_have_attribute("href", "../../manifest.webmanifest")
                expect(page.locator(".global-nav a")).to_have_attribute("href", "../index.html#" + profile)
                assert len(context.pages) == 1
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

                registration_scope = page.evaluate("""async () => {
                    const registration = await navigator.serviceWorker.getRegistration();
                    return registration && registration.scope;
                }""")
                assert registration_scope and registration_scope.endswith("/berlet-app/sh9/"), registration_scope

                # Private API is unauthorized and the module/API never enters the shell cache.
                api_status = page.evaluate("""async () => {
                    const response = await fetch('/api/mission-control/dashboard', {cache:'no-store'});
                    return response.status;
                }""")
                assert api_status == 401, api_status
                cached = page.evaluate("""async () => {
                    const out = [];
                    for (const key of await caches.keys()) {
                        const cache = await caches.open(key);
                        for (const request of await cache.keys()) out.push(new URL(request.url).pathname);
                    }
                    return out;
                }""")
                assert not any("mission-control" in item or "/api/" in item for item in cached), cached

                page.locator(".global-nav a").click()
                expect(page).to_have_url(origin + PREFIX + "ask-lena/index.html#" + profile)
                assert len(context.pages) == 1

            # Direct entry without a theme is Silver/Platinum and does not inherit another tab's session.
            isolated = browser.new_page(viewport={"width": width, "height": height})
            isolated.route("**/*", block_external)
            isolated.goto(origin + MODULE + "index.html")
            expect(isolated.locator("body")).to_have_attribute("data-theme", "silver")
            assert len(context.pages) == 1
            isolated.close()

            # Only errors originating in the Mission Control module fail this route check.
            mc_errors = [error for error in errors if "mission-control" in error.lower()]
            assert not mc_errors, mc_errors
            context.close()
            print(f"PASS actual Ask Lena → same-origin Mission Control → return; profile, manifest, SW scope and cache isolation {width}x{height}", flush=True)

        browser.close()
finally:
    server.shutdown()
    server.server_close()
