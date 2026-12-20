"""Browser QA for the isolated Mission Control preview. No external requests or credentials."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT)))
origin = f"http://127.0.0.1:{server.server_port}"
Thread(target=server.serve_forever, daemon=True).start()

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
        else:
            if request.request.url.startswith("https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/refs/heads/feature/sho-mission-control/sh9/ask-lena/mission-control/missions/"):
                request.abort()
            else:
                external.append(request.request.url)
                request.abort()
    page.route("**/*", route)
    page.goto(origin + "/index.html#theme=" + theme)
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
    expect(page.locator("#mc-active-note")).to_contain_text("Worker report unavailable")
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
    expect(page.locator("#mc-lap")).to_have_text("--:--:--.---")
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
    page.locator(".global-nav [data-view='settingsview']").click()
    expect(page.locator("#mc-worker-mode")).to_have_attribute("data-mc-ready", "true")
    expect(page.locator("#mc-worker-interval")).to_be_enabled()
    expect(page.locator("#mc-worker-interval")).to_have_value("15")
    expect(page.locator("#mc-worker-mode")).to_have_value("interval")
    page.locator("#mc-worker-interval").select_option("20")
    page.locator("#mc-worker-mode").select_option("persistent")
    expect(page.locator("#mc-worker-interval")).to_be_disabled()
    expect(page.locator("#mc-persistent-note")).to_be_visible()
    page.reload()
    page.locator(".global-nav [data-view='settingsview']").click()
    expect(page.locator("#mc-worker-mode")).to_have_attribute("data-mc-ready", "true")
    expect(page.locator("#mc-worker-mode")).to_have_value("persistent")
    expect(page.locator("#mc-worker-interval")).to_have_value("20")
    page.locator("#mc-worker-mode").select_option("interval")
    expect(page.locator("#mc-worker-interval")).to_be_enabled()
    expect(page.locator("#mc-worker-interval")).to_have_value("20")
    page.locator("#language").select_option("en")
    expect(page.locator("[data-mc-cadence='note']")).to_contain_text("does not change the ChatGPT schedule")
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
        elif r.request.url.startswith("https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/refs/heads/feature/sho-mission-control/sh9/ask-lena/mission-control/missions/"):
            r.abort()
        else:
            raise AssertionError("unexpected external request")
    page.route("**/*", route)
    page.goto(origin + "/index.html")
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


def run_worker_projects(browser, width, height, theme):
    context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=width<500, has_touch=width<500)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    native = json.loads((ROOT / "missions/status.json").read_text())
    design = json.loads((ROOT / "missions/design-status.json").read_text())
    expected = [m["id"] for m in native["missions"] + design["missions"]]
    available = True
    def route(r):
        url = r.request.url
        if url.startswith(origin + "/"):
            r.continue_()
        elif url.startswith("https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/refs/heads/feature/sho-mission-control/sh9/ask-lena/mission-control/missions/"):
            is_design = "/design-status.json?" in url
            r.fulfill(status=503 if is_design and not available else 200, content_type="application/json", headers={"access-control-allow-origin":"*"}, body=json.dumps(design if is_design else native))
        else:
            r.abort()
    page.route("**/*", route)
    page.goto(origin + "/index.html#theme=" + theme)
    page.locator(".global-nav [data-view='projects']").click()
    expect(page.locator("#mc-project-list button")).to_have_count(len(expected))
    for mission in expected:
        expect(page.locator("#mc-project-list button[data-mission-id='"+mission+"']")).to_be_visible()
    no_overflow(page)
    page.locator("#mc-project-list button[data-mission-id='MC-003']").click()
    expect(page.locator("#home-view")).to_be_visible()
    expect(page.locator("#mc-mission-name")).to_contain_text("MC-003")
    expect(page.locator("#mc-milestones p[data-status='pending']")).to_have_count(8)
    # Recorded activity only, no simulated live execution.
    expect(page.locator("#mc-live-activity")).to_be_visible()
    expect(page.locator("#mc-live-source")).to_contain_text("lekérdezés")
    assert page.locator("#mc-live-activity").evaluate("(el) => !!(el.compareDocumentPosition(document.querySelector('#mc-milestones')) & Node.DOCUMENT_POSITION_FOLLOWING)")
    assert page.locator("#mc-events p").count() <= 4
    expect(page.locator("#mc-live-evidence")).to_have_attribute("href", "https://github.com/zsoltandmonika-cloud/berlet-app/commit/"+next(m["evidence"] for m in design["missions"] if m["id"]=="MC-003"))
    no_overflow(page)
    # Synthetic response transition; not a claim of an actual completed design milestone.
    target = next(m for m in design["missions"] if m["id"] == "MC-003")
    target["milestones"][0] = "pass"
    target["observedAt"] = "2099-01-01T00:00:00Z"
    page.locator("#home-view [data-view='active']").click()
    page.locator("#mc-refresh").click()
    expect(page.locator("#mc-progress")).to_contain_text("12%")
    expect(page.locator("#mc-milestones p[data-status='pass'] strong")).to_have_text("✓")
    expect(page.locator("#mc-milestones p[data-status='pass'] strong")).to_have_css("color","rgb(121, 186, 146)")
    page.locator("#active-view [data-view='lapview']").click()
    expect(page.locator("#mc-detail-mission")).to_contain_text("MC-003")
    expect(page.locator("#mc-detail-lap")).to_have_text("—")
    page.locator(".global-nav [data-view='home']").click()
    page.locator("#home-view [data-view='active']").click()
    expect(page.locator("#mc-status-list button[data-mission-id='MC-003']")).to_have_attribute("aria-pressed","true")
    page.locator(".global-nav [data-view='lenaview']").click()
    expect(page.locator("#mc-chat-open")).to_be_hidden()
    page.locator("#mc-chat-url").fill("https://chatgpt.com.evil.example/c/synthetic")
    page.locator("#mc-chat-save").click()
    expect(page.locator("#mc-chat-open")).to_be_hidden()
    page.locator("#mc-chat-url").fill("https://chatgpt.com/g/g-p-synthetic/project")
    page.locator("#mc-chat-save").click()
    expect(page.locator("#mc-chat-open")).to_have_attribute("href","https://chatgpt.com/g/g-p-synthetic/project")
    expect(page.locator("#mc-chat-open")).to_have_attribute("rel","noopener noreferrer")
    expect(page.locator("#mc-chat-open")).to_be_visible()
    no_overflow(page)
    page.reload()
    page.locator("#home-view [data-view='active']").click()
    page.locator(".global-nav [data-view='lenaview']").click()
    expect(page.locator("#mc-chat-open")).to_have_attribute("href","https://chatgpt.com/g/g-p-synthetic/project")
    page.locator("#language").select_option("en")
    expect(page.locator("#mc-chat-open")).to_have_text("Open Mission Control chat")
    page.locator("#mc-chat-clear").click()
    expect(page.locator("#mc-chat-open")).to_be_hidden()
    page.locator("#language").select_option("hu")
    page.locator(".global-nav [data-view='home']").click()
    page.locator("#home-view [data-view='active']").click()
    available = False
    page.locator("#mc-refresh").click()
    expect(page.locator("#mc-connection")).to_contain_text("Worker-riport nem érhető el")
    expect(page.locator("#mc-status-list button[data-mission-id='MC-002']")).to_be_visible()
    page.locator(".global-nav [data-view='projects']").click()
    expect(page.locator("#mc-project-list button[data-mission-id='MC-002']")).to_be_visible()
    page.locator("#language").select_option("en")
    expect(page.locator("#mc-project-list button[data-mission-id='MC-002']")).to_contain_text("Previous worker report")
    no_overflow(page)
    assert not errors, errors
    context.close()
    print(f"PASS shared project/active lists, selection, partial outage retention and HU/EN {width} {theme}", flush=True)


def run_realtime_bootstrap(browser, width, height):
    # Synthetic SDK and API routes, actual production bootstrap and renderer.
    # No live Supabase credentials, traffic or claimed latency measurement.
    context = browser.new_context(viewport={"width":width,"height":height},is_mobile=width<500,has_touch=width<500)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""sessionStorage.setItem('hh-supabase-health-session-v1',JSON.stringify({access_token:'synthetic-qa-only',expires_at:Math.floor(Date.now()/1000)+3600}));""")
    native = json.loads((ROOT / "missions/status.json").read_text())
    design = json.loads((ROOT / "missions/design-status.json").read_text())
    target = next(m for m in design["missions"] if m["id"]=="MC-002")
    owner = "00000000-0000-4000-8000-000000000001"
    snapshot = json.loads(json.dumps(target))
    snapshot["observedAt"] = "2099-01-01T00:00:00Z"
    snapshot["milestones"] = ["pass"]+["pending"]*7
    row = {"owner_id":owner,"mission_id":"MC-002","revision":1,"event_key":"00000000-0000-4000-8000-000000000011","kind":"snapshot","recorded_at":"2099-01-01T00:00:00Z","evidence_sha":snapshot["evidence"],"snapshot":snapshot}
    sdk = """window.supabase={createClient(){
      return {realtime:{async setAuth(){}},channel(){const c={on(_e,_f,cb){window.__mcPush=cb;return c},subscribe(cb){window.__mcStatus=cb;queueMicrotask(()=>cb('SUBSCRIBED'));return c}};return c},
      from(){let mission;const q={select(){return q},eq(k,v){if(k==='mission_id')mission=v;return q},order(){return q},async limit(){return {data:mission==='MC-002'?[ROW]:[],error:null}}};return q},
      removeChannel(){},removeAllChannels(){}};
    }};""".replace("ROW",json.dumps(row))
    headers={"access-control-allow-origin":"*","access-control-allow-headers":"apikey, authorization, content-type","access-control-allow-methods":"GET, OPTIONS"}
    def route(r):
        url=r.request.url
        if url==origin+"/healthhub/central-vault/config.js":
            r.fulfill(content_type="application/javascript",body="window.HH_CENTRAL_VAULT={supabaseUrl:'https://vhsrupphzcjkdrusonzh.supabase.co',publishableKey:'synthetic-publishable-key'};")
        elif url.startswith(origin+"/"):
            r.continue_()
        elif url.startswith("https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/refs/heads/feature/sho-mission-control/sh9/ask-lena/mission-control/missions/"):
            r.fulfill(content_type="application/json",headers=headers,body=json.dumps(design if "/design-status.json?" in url else native))
        elif url=="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.2/dist/umd/supabase.min.js":
            r.fulfill(content_type="application/javascript",headers=headers,body=sdk)
        elif url.startswith("https://vhsrupphzcjkdrusonzh.supabase.co/"):
            if r.request.method=="OPTIONS":
                r.fulfill(status=204,headers=headers)
            else:
                r.fulfill(content_type="application/json",headers=headers,body=json.dumps({"id":owner} if "/auth/v1/user" in url else [{"mission_id":"MC-002"}]))
        else:
            r.abort()
    page.route("**/*",route)
    page.goto(origin+"/index.html")
    page.locator(".global-nav [data-view='projects']").click()
    page.locator("#mc-project-list button[data-mission-id='MC-002']").click()
    expect(page.locator("#mc-live-source")).to_contain_text("Supabase Realtime")
    expect(page.locator("#mc-progress")).to_contain_text("12%")
    row["revision"]=2
    row["event_key"]="00000000-0000-4000-8000-000000000012"
    row["snapshot"]["observedAt"]="2099-01-01T00:00:01Z"
    row["snapshot"]["milestones"][1]="pass"
    page.evaluate("(row)=>window.__mcPush({new:row})",row)
    expect(page.locator("#mc-progress")).to_contain_text("25%")
    # Separate private chat UI test with synthetic owner, readiness and receipt adapter.
    # No live worker reply or production send is claimed.
    page.evaluate("""async ({owner})=>{
      const {connectMissionChat}=await import('./mission-chat-ui.mjs');
      let ready=false,rows=[],onPush=null,valid=true;
      const client={
        async rpc(_name,{p_mission_id}){return {data:[{accepting:ready&&p_mission_id==='MC-002',ready_until:new Date(Date.now()+60000).toISOString(),server_now:new Date().toISOString()}],error:null}},
        from(){let mission,payload,filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);if(k==='mission_id')mission=v;return q},order(){return q},async limit(){return {data:rows.filter(r=>filters.every(([k,v])=>r[k]===v)).slice().reverse(),error:null}},async maybeSingle(){return {data:rows.find(r=>filters.every(([k,v])=>r[k]===v))??null,error:null}},insert(x){payload=x;return q},async single(){const r={owner_id:owner,mission_id:payload.mission_id,message_id:payload.message_id,sender:'user',body:payload.body,reply_to:null,created_at:new Date().toISOString()};rows.push(r);return {data:r,error:null}}};return q},
        channel(){const c={on(_e,_f,cb){onPush=cb;return c},subscribe(fn){window.__chatRefresh=()=>fn('SUBSCRIBED');queueMicrotask(window.__chatRefresh);return c}};return c},
        removeChannel(){}
      };
      window.__chatTest=connectMissionChat({client,ownerId:owner,sessionValid:()=>valid});
      window.__chatOpen=()=>{ready=true;window.__chatRefresh()};
      window.__chatReply=()=>{const r={...rows[0],message_id:'00000000-0000-4000-8000-000000000022',sender:'assistant',reply_to:rows[0].message_id,body:'synthetic answer',created_at:new Date(Date.now()+1000).toISOString()};rows.push(r);onPush({new:r})};
      window.__chatLogout=()=>{valid=false;window.__chatTest.stop()};
    }""",{"owner":owner})
    expect(page.locator("#mc-message-state")).to_contain_text("még nem fogad")
    expect(page.locator("#mc-message-input")).to_be_disabled()
    page.evaluate("()=>window.__chatOpen()")
    expect(page.locator("#mc-message-input")).to_be_enabled()
    page.locator("#mc-message-input").fill("synthetic QA question")
    page.locator("#mc-message-send").click()
    expect(page.locator("#mc-message-history")).to_contain_text("Válaszra vár")
    expect(page.locator("#mc-message-history")).to_contain_text("synthetic QA question")
    page.evaluate("()=>window.__chatReply()")
    expect(page.locator("#mc-message-history")).to_contain_text("synthetic answer")
    expect(page.locator("#mc-message-history")).to_contain_text("Megválaszolva")
    page.locator(".global-nav [data-view='projects']").click()
    page.locator("#mc-project-list button[data-mission-id='MC-003']").click()
    expect(page.locator("#mc-message-state")).to_contain_text("még nem fogad")
    expect(page.locator("#mc-message-history")).not_to_contain_text("synthetic answer")
    page.evaluate("()=>window.__chatLogout()")
    expect(page.locator("#mc-message-input")).to_be_disabled()
    expect(page.locator("#mc-message-history")).to_be_empty()
    page.evaluate("()=>{sessionStorage.removeItem('hh-supabase-health-session-v1');window.dispatchEvent(new Event('healthhub:central-auth-changed'))}")
    expect(page.locator("#mc-live-source")).to_contain_text("lekérdezés")
    no_overflow(page)
    assert not errors, errors
    context.close()
    print(f"PASS activated browser bootstrap, snapshot, push and logout fallback {width} (synthetic SDK/API)",flush=True)

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for width, height in [(320, 740), (360, 800), (412, 915), (1280, 900)]:
            for theme in ["silver", "rose"]:
                run(browser, width, height, theme)
        run_connected(browser)
        run_realtime_bootstrap(browser, 412, 915)
        run_realtime_bootstrap(browser, 1280, 900)
        for width, height in [(412, 915), (1280, 900)]:
            for theme in ['silver', 'rose']:
                run_worker_projects(browser, width, height, theme)
        browser.close()
finally:
    server.shutdown()
    server.server_close()
