"""Browser QA for the isolated Mission Control preview. No external requests or credentials."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT)))
origin = f"http://127.0.0.1:{server.server_port}"
Thread(target=server.serve_forever, daemon=True).start()

def status_feed(url):
    u = urlparse(url)
    prefix = "/zsoltandmonika-cloud/berlet-app/refs/heads/feature/sho-mission-control/sh9/ask-lena/mission-control/missions/"
    return u.scheme == "https" and u.netloc == "raw.githubusercontent.com" and u.path in (prefix+"status.json", prefix+"design-status.json")

def no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "horizontal overflow"

def run(browser, width, height, theme):
    context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=width<500, has_touch=width<500)
    page = context.new_page()
    errors, external = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    def route(request):
        if request.request.url.startswith(origin + "/"):
            request.continue_()
        elif status_feed(request.request.url):
            # Exercise the actual offline branch without contacting the public feed.
            request.abort()
        else:
            external.append(request.request.url)
            request.abort()
    page.route("**/*", route)
    page.goto(origin + "/index.html#theme=" + theme)
    expect(page.locator("html")).to_have_attribute("data-mc-ready", "1", timeout=15000)
    expect(page.locator("body")).to_have_attribute("data-theme", theme)
    expect(page.locator("#theme")).to_have_count(0)
    assert page.locator("body").evaluate("(el) => getComputedStyle(el).getPropertyValue('--metal-mid').trim()") == ("#e7b5a5" if theme == "rose" else "#c5cfdf")
    expect(page.locator("#home-view")).to_be_visible()
    expect(page.locator("#draft-view")).to_be_hidden()
    expect(page.locator(".entry")).to_have_count(2)
    expect(page.locator("#create-menu")).to_be_hidden()
    no_overflow(page)
    page.locator("#language").select_option("en")
    expect(page.locator("#home-title")).to_have_text("Mission control")
    no_overflow(page)
    page.locator('#open-create').click()
    expect(page.locator('#create-menu')).to_be_visible()
    page.locator('[data-view="improve"]').click()
    expect(page.locator("#project")).to_have_value("SHO")
    expect(page.locator("#engine-details")).not_to_have_attribute("open", "")
    page.locator("#name").fill("Synthetic test")
    page.locator("#objective").fill("Preserve this content")
    page.locator("#language").select_option("hu")
    expect(page.locator("#objective")).to_have_value("Preserve this content")
    expect(page.locator("#draft-kind")).to_have_text("SHO fejlesztése")
    page.locator("#review").click()
    assert page.locator("#scope-details").evaluate("(el) => el.open")
    assert page.locator("#milestone-details").evaluate("(el) => el.open")
    page.locator("#scope").fill("Isolated test")
    page.locator("#criteria").fill("Synthetic acceptance criteria")
    for item in page.locator("#milestones textarea").all():
        item.fill("Verified expected result")
    page.locator("#review").click()
    expect(page.locator("#preview")).to_be_visible()
    before = page.locator("#preview").inner_text()
    assert json.loads(before)["missionType"] == "improve"
    page.locator("#language").select_option("en")
    assert page.locator("#preview").inner_text() == before
    expect(page.locator("#draft-view button").filter(has_text="Lock scope & start")).to_be_disabled()
    no_overflow(page)
    page.locator('#draft-view [data-view="home"]').click()
    page.locator('#home-view [data-view="active"]').click()
    expect(page.locator("#active-view")).to_be_visible()
    expect(page.locator("#mc-active-note")).to_have_text("Worker report unavailable")
    expect(page.locator("#mc-status-list button")).to_have_count(0)
    no_overflow(page)
    page.locator("#return-draft").click()
    expect(page.locator("#objective")).to_have_value("Preserve this content")
    assert page.locator("#preview").inner_text() == before
    page.locator('#draft-view [data-view="home"]').click()
    page.locator('#open-create').click()
    page.locator('[data-view="create"]').click()
    expect(page.locator("#draft-kind")).to_have_text("Build an application")
    expect(page.locator("#preview")).to_be_hidden()
    expect(page.locator("#objective")).to_have_value("Preserve this content")
    page.reload()
    expect(page.locator("#language")).to_have_value("en")
    expect(page.locator("#home-view")).to_be_visible()
    expect(page.locator(".global-nav")).to_be_visible()
    expect(page.locator("#mc-personal-open")).to_be_visible()
    page.locator("#mc-personal-open").click()
    expect(page.locator("#settingsview-view")).to_be_visible()
    page.locator("#mc-personal-url").fill("https://example.com/")
    page.locator("#mc-personal-save").click()
    expect(page.locator("#mc-personal-message")).to_contain_text("Tailscale HTTPS")
    page.locator('.global-nav [data-view="home"]').click()
    expect(page.locator("#mc-lap")).to_have_text("—")
    expect(page.locator(".control-grid button:disabled")).to_have_count(4)
    page.locator('.global-nav [data-view="projects"]').click()
    expect(page.locator("#registry-save")).to_be_disabled()
    page.locator("#registry-name").fill("Synthetic A")
    page.locator("#registry-add").click()
    a = page.locator("#registry-project").input_value()
    page.locator("#registry-resource").fill("example/repo")
    page.locator("#registry-save").click()
    expect(page.locator("#registry-requests")).to_contain_text("No verified grant")
    page.locator("#registry-name").fill("Synthetic B")
    page.locator("#registry-add").click()
    expect(page.locator("#registry-requests")).to_contain_text("No access requests")
    page.locator("#registry-project").select_option(a)
    expect(page.locator("#registry-requests")).to_contain_text("example/repo")
    no_overflow(page)
    page.locator("#registry-requests button").click()
    expect(page.locator("#registry-requests")).to_contain_text("No access requests")
    page.locator(".global-nav a").click()
    expect(page).to_have_title("Ask Léna 2 · Mission Control Preview")
    expect(page.locator("#composer")).to_be_disabled()
    expect(page.locator("#language")).to_have_value("en")
    expect(page.locator("#theme")).to_have_count(0)
    expect(page.locator("body")).to_have_attribute("data-theme", theme)
    no_overflow(page)
    page.locator("a.action").click()
    expect(page.locator("#home-view")).to_be_visible()
    expect(page.locator("body")).to_have_attribute("data-theme", theme)
    expect(page.locator("#theme")).to_have_count(0)
    expect(page.locator("#language")).to_have_value("en")
    no_overflow(page)
    page.goto(origin + "/index.html#theme=invalid")
    expect(page.locator("body")).to_have_attribute("data-theme", theme)
    opposite = "silver" if theme == "rose" else "rose"
    page.goto(origin + "/index.html#theme=" + opposite)
    expect(page.locator("body")).to_have_attribute("data-theme", opposite)
    assert not errors, errors
    assert not external, external
    context.close()
    print(f"PASS browser viewport {width}x{height} theme={theme}", flush=True)

def run_connected(browser):
    context = browser.new_context(viewport={"width": 412, "height": 915}, is_mobile=True, has_touch=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    fixture = {"mode": "planning-only", "executionEnabled": False, "mission": {"name": "<b>Synthetic mission</b>", "project": "Synthetic project", "engine": "hybrid", "status": "queued", "approved": True, "observedAt": 2000, "elapsedMs": 1500, "waitingMs": 1500, "activeMs": 0, "progressPercent": 0, "milestones": [{"name": "Review", "status": "pending"}], "events": [{"kind": "approved", "at": 1000}]}}
    available = True
    def route(r):
        if r.request.url == origin + "/index.html":
            response = r.fetch()
            r.fulfill(response=response, body=response.text().replace("<head>", '<head><meta name="sho-mc-dashboard" content="enabled">', 1))
        elif r.request.url == origin + "/api/mission-control/dashboard":
            r.fulfill(status=200 if available else 401, content_type="application/json", body=json.dumps(fixture if available else {"error": "UNAUTHORIZED"}))
        elif r.request.url.startswith(origin + "/"):
            r.continue_()
        else:
            raise AssertionError("unexpected external request")
    page.route("**/*", route)
    page.goto(origin + "/index.html")
    expect(page.locator("html")).to_have_attribute("data-mc-ready", "1", timeout=15000)
    expect(page.locator("#mc-mission-name")).to_have_text("<b>Synthetic mission</b>")
    expect(page.locator("#mc-mission-name b")).to_have_count(0)
    expect(page.locator("#mc-lap")).to_have_text("00:00:01.500")
    expect(page.locator("#mc-progress")).to_have_text("0%")
    page.locator("#language").select_option("en")
    expect(page.locator("#mc-connection")).to_contain_text("execution disabled")
    expect(page.locator(".control-grid button:disabled")).to_have_count(4)
    no_overflow(page)
    page.locator('#home-view [data-view="active"]').click()
    expect(page.locator("#mc-active-time")).to_have_text("00:00:00.000")
    available = False
    page.locator("#mc-refresh").click()
    expect(page.locator("#mc-active-note")).to_contain_text("Data unavailable")
    expect(page.locator("#mc-active-elapsed")).to_have_text("—")
    page.locator('.global-nav [data-view="home"]').click()
    expect(page.locator("#mc-lap")).to_have_text("--:--:--.---")
    expect(page.locator("#mc-mission-name")).not_to_contain_text("Synthetic")
    assert not errors, errors
    context.close()
    print("PASS browser planning dashboard rendering and fail-closed disconnect (synthetic response)", flush=True)

def run_empty_registry(browser):
    context = browser.new_context(viewport={"width": 412, "height": 915}, is_mobile=True, has_touch=True)
    page = context.new_page()
    errors, unexpected = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    timestamp = "2026-12-20T12:00:00Z"
    mission = {"id":"MC-999","kind":"native-readiness","state":"queued","observedAt":timestamp,
        "milestones":["pass"]+["pending"]*7,
        "checks":dict.fromkeys(["freeze","renderer","syntax","legacy","pwa","mobile"],"pending"),
        "events":[{"at":timestamp,"code":"qa-updated"}],"blockers":["hosted-auth"],"pwaFailures":0,
        "elapsedMs":2000,"activeMs":1000,"testingMs":0,"waitingMs":1000,"developmentMs":1000,
        "evidence":"a"*40}
    removed = False
    def route(r):
        url = r.request.url
        if status_feed(url):
            rows = [] if removed or urlparse(url).path.endswith("/design-status.json") else [mission]
            r.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin":"*"}, body=json.dumps({"schema":1,"missions":rows}))
        elif url.startswith(origin + "/"):
            r.continue_()
        else:
            unexpected.append(url)
            r.abort()
    page.route("**/*",route)
    page.goto(origin+"/index.html#theme=rose")
    expect(page.locator("#mc-personal-open")).to_be_visible()
    page.locator("#language").select_option("en")
    expect(page.locator("#mc-mission-name")).to_contain_text("MC-999")
    expect(page.locator("#mc-progress")).to_have_text("12% (1/8)")
    page.locator('.global-nav [data-view="projects"]').click()
    expect(page.locator("#mc-project-list button[data-mission-id='MC-999']")).to_be_visible()
    removed = True
    page.locator('.global-nav [data-view="home"]').click()
    expect(page.locator("#mc-mission-name")).to_have_text("No missions to display", timeout=15000)
    expect(page.locator("#mc-progress")).to_have_text("—")
    expect(page.locator("#mc-lap")).to_have_text("—")
    expect(page.locator("#mc-status-blockers")).not_to_contain_text("Hosted OpenAI")
    page.locator('.global-nav [data-view="projects"]').click()
    expect(page.locator("#mc-project-list button")).to_have_count(0)
    page.locator('.global-nav [data-view="home"]').click()
    page.locator('#home-view [data-view="active"]').click()
    expect(page.locator("#mc-active-note")).to_have_text("No missions to display")
    expect(page.locator("#mc-status-list button")).to_have_count(0)
    expect(page.locator(".control-grid button:disabled")).to_have_count(4)
    no_overflow(page)
    assert not errors, errors
    assert not unexpected, unexpected
    context.close()
    print("PASS deleted mission disappears from projects, active list and telemetry (synthetic feeds)", flush=True)


def run_personal_project_status(browser):
    context = browser.new_context(viewport={"width": 412, "height": 915}, is_mobile=True, has_touch=True, service_workers="block")
    context.add_init_script("""localStorage.setItem('sho-mc-personal-runtime-url','https://fixture.example.ts.net/');""")
    page = context.new_page()
    errors, unexpected, reads = [], [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    token = "A" * 43
    fixture = {"version":1,"observedAt":1798012345678,"productionWrites":False,"releaseAuthorized":False,"projects":[
        {"requestId":"MC-002","plan":"VERIFIED","files":53,"execution":"not-started","reason":None,"pilot":None,"release":"BLOCKED","releaseAuthorized":False,"productionWrites":False},
        {"requestId":"MC-003","plan":"VERIFIED","files":11,"execution":"blocked","reason":"CODEX_PROTOCOL_LIMIT","pilot":{"batch":"W5","status":"candidate-ready","offlineQa":"PASS"},"progress":{"phase":"M4","generatedBatches":5,"totalBatches":5,"m2OfflineQa":"PASS","m3OfflineQa":"PASS","m4":"NOT_VERIFIED","releaseBlockers":["MISSING_APPROVED_REGRESSION_TEST"],"events":["M2_OFFLINE_QA_12_12_PASS","M3_HERO_QA_12_12_PASS"]},"release":"BLOCKED","releaseAuthorized":False,"productionWrites":False}]}
    cors = {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Private-Network":"true"}
    def route(r):
        u = urlparse(r.request.url)
        if r.request.url.startswith(origin + "/"):
            r.continue_()
        elif u.scheme == "https" and u.netloc == "fixture.example.ts.net":
            if r.request.method == "OPTIONS":
                r.fulfill(status=204, headers=cors)
                return
            if u.path == "/pwa-api/login" and r.request.method == "POST":
                data = {"authenticated":True,"mode":"personal-self-hosted-control","sessionToken":token}
            elif r.request.headers.get("authorization") != "Bearer "+token:
                r.fulfill(status=401, headers=cors, content_type="application/json", body='{"error":"OWNER_LOGIN_REQUIRED"}')
                return
            elif u.path == "/pwa-api/missions" and r.request.method == "GET":
                data = {"missions":[],"active":None,"mode":"personal-self-hosted","productionWrites":False}
            elif u.path == "/pwa-api/projects" and r.request.method == "GET":
                reads.append(True)
                data = fixture
            elif u.path == "/pwa-api/logout" and r.request.method == "POST":
                data = {"loggedOut":True}
            else:
                unexpected.append(u.path)
                r.abort()
                return
            r.fulfill(status=200, headers=cors, content_type="application/json", body=json.dumps(data))
        else:
            unexpected.append(r.request.url)
            r.abort()
    page.route("**/*",route)
    try:
        page.goto(origin+"/index.html#theme=silver")
        expect(page.locator("html")).to_have_attribute("data-mc-ready","1",timeout=15000)
        page.locator("#private-login button").first.click()
        card = page.locator("#mc-oracle-project-status")
        expect(card).to_contain_text("M3 · Hero QA: PASS", timeout=15000)
        expect(card).to_contain_text("MC-002")
        expect(card).to_contain_text("MC-003")
        assert reads
        page.locator("#language").select_option("en")
        expect(card).to_contain_text("Release: blocked")
        no_overflow(page)
        page.locator('.global-nav [data-view="settingsview"]').click()
        page.get_by_role("button", name="Sign out", exact=True).click()
        expect(card).not_to_contain_text("MC-003")
        assert not errors, errors
        assert not unexpected, unexpected
        assert page.evaluate("(t) => !JSON.stringify(localStorage).includes(t) && !JSON.stringify(sessionStorage).includes(t)", token)
        print("PASS private project status and sign-out clearing (synthetic transport)",flush=True)
    finally:
        context.close()

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for width, height in [(320, 740), (360, 800), (412, 915), (1280, 900)]:
            for theme in ["silver", "rose"]:
                run(browser, width, height, theme)
        run_connected(browser)
        run_empty_registry(browser)
        run_personal_project_status(browser)
        browser.close()
finally:
    server.shutdown()
    server.server_close()
