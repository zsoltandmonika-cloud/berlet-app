"""Existing PWA route, synthetic private HTTPS responses, actual controller and DOM.
No live account, AI call, tailnet or production network traffic in this test."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
import time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
origin=f"http://127.0.0.1:{server.server_port}"
Thread(target=server.serve_forever,daemon=True).start()
runtime="https://sho-gateway.example.ts.net/"
token="A"*43
mission_id="m-12345678-1234-1234-1234-123456789abc"
digest="b"*64
state={"missions":[],"active":None,"available":True,"expire":False,"project_mode":False,"project_state":"not-armed","project_revision":None,"clean_start":False}
calls=[]
def now():return int(time.time()*1000)
def route(r):
    req=r.request
    if req.url.startswith(origin+"/"):
        r.continue_()
        return
    if not req.url.startswith(runtime+"pwa-api/"):
        r.abort()
        return
    if not state["available"]:
        r.abort()
        return
    path=urlparse(req.url).path
    headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"authorization,content-type","access-control-allow-private-network":"true","cache-control":"no-store"}
    def send(data,status=200):
        r.fulfill(status=status,content_type="application/json",headers=headers,body=json.dumps(data))
    if req.method=="OPTIONS":
        r.fulfill(status=204,headers=headers)
        return
    calls.append((req.method,path))
    data=req.post_data_json if req.method=="POST" else None
    if path=="/pwa-api/login":
        assert data=={"tailnet":True,"personalControl":True}
        assert not req.headers.get("authorization")
        assert not req.headers.get("cookie")
        send({"authenticated":True,"sessionToken":token,"expiresAt":now()+7200000,"mode":"personal-self-hosted-control"})
        return
    assert req.headers.get("authorization")=="Bearer "+token,req.headers
    assert not req.headers.get("cookie")
    if state["expire"] and path=="/pwa-api/missions" and req.method=="GET":
        state["expire"]=False
        send({"error":"OWNER_LOGIN_REQUIRED"},401)
        return
    if path=="/pwa-api/missions" and req.method=="GET":
        if state.get("pilot_mode"):
            for m in state["missions"]:m["observedAt"]=now()
            send({"missions":state["missions"],"active":None,"mode":"personal-self-hosted","productionWrites":False,"executionReady":False,"pilotMode":True,"pilotReady":state.get("pilot_ready",False)})
            return
        if state["clean_start"]:
            send({"missions":[],"active":None,"mode":"personal-self-hosted","productionWrites":False,"executionReady":False})
            return
        for m in state["missions"]:m["observedAt"]=now()
        t=now()
        usage={"source":"codex-app-server","status":"observed","plan":"plus","observedAt":t,"windows":{
            "fiveHour":{"kind":"fiveHour","windowDurationMins":300,"usedPercent":4,"remainingPercent":96,"resetAtMs":t+300000},
            "weekly":{"kind":"weekly","windowDurationMins":10080,"usedPercent":75,"remainingPercent":25,"resetAtMs":t+604800000}
        },"credits":{"hasCredits":False,"unlimited":False,"balance":"0"}}
        send({"missions":state["missions"],"active":state["active"],"mode":"personal-self-hosted","productionWrites":False,"executionReady":True,"codexUsage":usage})
    elif path=="/pwa-api/projects" and req.method=="GET":
        if state["clean_start"]:
            send({"version":1,"observedAt":now(),"mode":"clean-start","projects":[],"autonomy":[],"productionWrites":False,"releaseAuthorized":False})
            return
        active=state["project_mode"]
        integration={"mode":"development-execution","configured":True,"activationEnabled":True,"providerBillingVerified":False,"productionWrites":False,"releaseAuthorized":False,"reason":"DEVELOPMENT_ENABLED"} if active else {"mode":"suspended-integration","configured":False,"enrolledTrustRoles":0,"requiredTrustRoles":4,"activationEnabled":False,"producerOperationVerified":False,"productionWrites":False,"reason":"TRUST_SOURCES_NOT_ENROLLED"}
        autonomy=[]
        for id in ["MC-002","MC-003"]:
            phase=state["project_state"] if id=="MC-002" else "not-armed"
            revision=state["project_revision"] if id=="MC-002" else None
            autonomy.append({"requestId":id,"state":phase,"revision":revision,"completedMilestones":0,"operationActive":False,"adaptersReady":active,"commands":[{"not-armed":"start","queued":"pause","paused":"resume"}[phase]] if active else [],"releaseStage":"not-started"})
        send({"version":1,"observedAt":now(),"releaseAuthorized":False,"productionWrites":False,"integration":integration,"observer":{"mode":"development-execution" if active else "observation-only","status":"IDLE","observedAt":now()},"autonomy":autonomy,"projects":[
            {"requestId":"MC-002","plan":"VERIFIED","files":53,"execution":"not-started","reason":None,"pilot":None,"release":"BLOCKED","releaseAuthorized":False,"productionWrites":False},
            {"requestId":"MC-003","plan":"VERIFIED","files":11,"execution":"blocked","reason":"CODEX_PROTOCOL_LIMIT","pilot":{"batch":"W5","status":"candidate-ready","offlineQa":"PASS"},"progress":{"phase":"M4","generatedBatches":5,"totalBatches":5,"m2OfflineQa":"PASS","m3OfflineQa":"PASS","m4":"NOT_VERIFIED","releaseBlockers":["MISSING_APPROVED_REGRESSION_TEST"],"events":["M2_OFFLINE_QA_12_12_PASS","M3_HERO_QA_12_12_PASS"]},"release":"BLOCKED","releaseAuthorized":False,"productionWrites":False}]})
    elif path=="/pwa-api/projects/MC-002/command" and req.method=="POST":
        assert state["project_mode"]
        expected={"not-armed":"start","queued":"pause","paused":"resume"}[state["project_state"]]
        assert data=={"action":expected,"revision":state["project_revision"]}
        state["project_state"]={"start":"queued","pause":"paused","resume":"queued"}[expected]
        state["project_revision"]=0 if state["project_revision"] is None else state["project_revision"]+1
        send({"requestId":"MC-002","state":state["project_state"],"revision":state["project_revision"]})
    elif path=="/pwa-api/missions" and req.method=="POST":
        assert data["project"]=="SHO"
        assert data["tasks"][0]["exportName"]=="solve"
        assert len(data["tasks"][0]["cases"])==3
        m={"id":mission_id,"revision":0,"scope":data,"digest":digest,"status":"queued","phase":"draft","completed":0,"total":1,"createdAt":now(),"updatedAt":now(),"observedAt":now(),"startedAt":None,"approvalExpiresAt":None,"control":None,"reason":None,"receipts":[]}
        state["missions"]=[m]
        send(m,201)
    elif path=="/pwa-api/missions/"+mission_id+"/command":
        m=state["missions"][0]
        assert data["revision"]==m["revision"]
        action=data["action"]
        if action=="start":
            assert data["approval"]=={"planOnly":True,"digest":digest}
            m.update(status="running",phase="generation",startedAt=now(),approvalExpiresAt=now()+1800000)
            state["active"]=mission_id
            if state.get("pilot_mode"):
                assert state.get("pilot_ready")
                m.update(status="completed",phase="review",completed=1,receipts=[{"step":1,"target":"sh9/qa/engine-pilot.mjs","qa":"PASS","cases":6,"generationMs":1200,"qaMs":20,"sourceSha256":"a"*64,"originalSha256":None}])
                state["active"]=None
                state["pilot_ready"]=False
        elif action=="pause":
            assert m["status"]=="running"
            m.update(status="paused",phase="verified")
            state["active"]=None
        elif action=="resume":
            assert m["status"]=="paused"
            m.update(status="completed",phase="review",completed=1,receipts=[{"step":1,"target":"sh9/browser-test.mjs","qa":"PASS","cases":3,"generationMs":1200,"qaMs":20,"sourceSha256":"a"*64,"originalSha256":None}])
            state["active"]=None
        else:raise AssertionError(action)
        m["revision"]+=1
        m["updatedAt"]=now()
        send(m)
    elif path=="/pwa-api/logout":
        send({"loggedOut":True})
    else:
        raise AssertionError(path)
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        context=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
        page=context.new_page()
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        context.route("**/*",route)
        entry=origin+"/index.html#theme=rose"
        page.goto(entry)
        expect(page.locator("#mc-personal-open")).to_be_visible()
        page.locator("#mc-personal-open").click()
        page.locator("#mc-personal-url").fill(runtime)
        page.locator("#mc-personal-save").click()
        expect(page.locator("html")).to_have_attribute("data-mc-mode","personal")
        expect(page.locator("body")).to_have_attribute("data-theme","rose")
        expect(page.locator("#private-login")).to_be_visible()
        expect(page.locator("#open-create")).to_be_disabled()
        page.locator("#private-login button.primary").click()
        expect(page.locator("#mc-connection")).to_contain_text("Oracle")
        expect(page.locator("#private-login")).to_be_hidden()
        gauge=page.locator("#mc-codex-premium-usage")
        expect(gauge).to_be_visible()
        title_link=gauge.locator(".mc-usage-title-link")
        expect(title_link).to_have_attribute("href","https://chatgpt.com/settings/usage?tab=overview")
        expect(title_link).to_have_attribute("target","_blank")
        expect(title_link).to_have_attribute("rel","noopener noreferrer")
        expect(gauge.locator(".mc-usage-number")).to_have_text(["96%","25%"])
        expect(gauge.locator(".mc-usage-window").nth(0)).to_have_attribute("data-status","healthy")
        expect(gauge.locator(".mc-usage-window").nth(1)).to_have_attribute("data-status","warning")
        page.locator("#language").select_option("en")
        expect(gauge.locator(".mc-usage-label").first).to_have_text("5-hour · remaining")
        page.locator("#language").select_option("hu")
        assert gauge.evaluate("(n)=>n.scrollWidth<=n.clientWidth+1")
        expect(page.locator("#mc-oracle-project-status")).to_contain_text("M3 · Hero QA: PASS")
        expect(page.locator("#mc-oracle-integration")).to_contain_text("aktiválás tiltva")
        expect(page.locator("#mc-oracle-integration")).to_contain_text("0/4")
        expect(page.locator("#mc-oracle-project-status")).to_contain_text("Ütemező aktív")
        expect(page.locator("#mc-oracle-project-status button")).to_have_count(0)
        page.locator("#open-create").click()
        page.locator("#name").fill("Native PWA QA")
        page.locator("#objective").fill("Standalone function")
        page.locator("#scope").fill("Pure functions")
        page.locator("#excluded").fill("Production")
        task=page.locator("#milestones .card").first
        fields=task.locator("input")
        fields.nth(0).fill("First module")
        fields.nth(1).fill("sh9/browser-test.mjs")
        fields.nth(3).fill("solve")
        task.locator("textarea").nth(0).fill("Return x+1")
        task.locator("textarea").nth(1).fill(json.dumps([{"input":1,"throws":False,"expected":2},{"input":2,"throws":False,"expected":3},{"input":3,"throws":False,"expected":4}]))
        page.locator("#review").click()
        expect(page.locator("#mc-mission-name")).to_have_text("Native PWA QA")
        expect(page.locator(".mission-card button.primary")).to_be_disabled()
        page.locator(".mission-card input[type=checkbox]").check()
        page.locator(".mission-card button.primary").click()
        expect(page.locator("#mc-mission-note")).to_contain_text("FUT")
        page.locator(".control-pause").click()
        expect(page.locator("#mc-mission-note")).to_contain_text("SZÜNETEL")
        page.locator(".control-resume").click()
        expect(page.locator("#mc-progress")).to_contain_text("1/1")
        expect(page.locator("#mc-milestones")).to_contain_text("QA PASS")
        assert len(context.pages)==1
        assert page.url==entry,page.url
        assert page.locator("main").bounding_box()["width"]<=392
        assert all(not x[1].startswith("/api/") for x in calls)
        assert not errors,errors
        # The UI must discard stale data and disable controls when the link is lost.
        state["available"]=False
        expect(page.locator("#mc-connection")).to_have_text("Kapcsolat megszakadt",timeout=15000)
        expect(page.locator("#open-create")).to_be_disabled()
        expect(page.locator("#mc-progress")).to_have_text("—")
        expect(gauge.locator(".mc-usage-number")).to_have_text(["—","—"])
        expect(page.locator("#mc-oracle-project-status")).not_to_contain_text("MC-003")
        assert len(context.pages)==1
        assert not errors,errors
        # Reconnect without a click or any replay of mutating mission commands.
        count=lambda:sum(1 for method,path in calls if method=="POST" and path.endswith("/command"))
        before=count()
        state["available"]=True
        expect(page.locator("#mc-connection")).to_contain_text("Oracle",timeout=20000)
        expect(page.locator("#mc-progress")).to_contain_text("1/1")
        expect(gauge.locator(".mc-usage-number")).to_have_text(["96%","25%"])
        expect(page.locator("#mc-oracle-project-status")).to_contain_text("MC-003",timeout=20000)
        state["expire"]=True
        expect(page.locator("#mc-connection")).to_have_text("Kapcsolat megszakadt",timeout=12000)
        expect(page.locator("#mc-connection")).to_contain_text("Oracle",timeout=20000)
        assert count()==before
        # A normal navigation/reload restores the opted-in session automatically.
        page.reload()
        expect(page.locator("#mc-connection")).to_contain_text("Oracle",timeout=20000)
        assert page.evaluate("localStorage.getItem('sho-mc-auto-reconnect-v1')")==runtime
        assert not page.evaluate("JSON.stringify(localStorage).includes('"+token+"')")
        # Actual rendered Start/Pause/Resume controls, on a synthetic owner API.
        assert not any(path.startswith("/pwa-api/projects/") and path.endswith("/command") for method,path in calls)
        state["project_mode"]=True
        expect(page.locator("#mc-oracle-integration")).to_contain_text("projektvégrehajtás aktív",timeout=20000)
        travel=page.locator("#mc-oracle-project-status article").filter(has_text="MC-002")
        page.on("dialog",lambda dialog:dialog.accept())
        travel.get_by_role("button",name="Indítás",exact=True).click()
        expect(travel.get_by_role("button",name="Szüneteltetés",exact=True)).to_be_visible(timeout=20000)
        travel.get_by_role("button",name="Szüneteltetés",exact=True).click()
        expect(travel.get_by_role("button",name="Folytatás",exact=True)).to_be_visible(timeout=20000)
        travel.get_by_role("button",name="Folytatás",exact=True).click()
        expect(travel.get_by_role("button",name="Szüneteltetés",exact=True)).to_be_visible(timeout=20000)
        assert count()==before+3
        before=count()
        state["clean_start"]=True
        expect(page.locator("#mc-oracle-project-status")).to_contain_text("Nincs aktív projekt",timeout=20000)
        expect(page.locator("#mc-oracle-project-status article")).to_have_count(0)
        expect(page.locator("#open-create")).to_be_disabled()
        # Fixed-pilot readiness does not enable generic creation/resume.
        m=state["missions"][0]
        m["scope"]["name"]="MC-ENGINE-PILOT-001"
        m.update(status="queued",phase="draft",completed=0,receipts=[],startedAt=None,approvalExpiresAt=None,control=None)
        state["pilot_mode"]=True
        state["pilot_ready"]=False
        expect(page.locator("#mc-mission-name")).to_have_text("MC-ENGINE-PILOT-001",timeout=20000)
        expect(page.locator("#open-create")).to_be_disabled()
        page.locator(".mission-card input[type=checkbox]").check()
        expect(page.locator(".mission-card button.primary")).to_be_disabled()
        state["pilot_ready"]=True
        expect(page.locator(".mission-card button.primary")).to_be_enabled(timeout=20000)
        assert count()==before
        expect(page.locator("#open-create")).to_be_disabled()
        expect(page.locator(".control-resume")).to_be_disabled()
        page.locator(".mission-card button.primary").click()
        expect(page.locator("#mc-progress")).to_contain_text("1/1",timeout=20000)
        expect(page.locator("#mc-milestones")).to_contain_text("QA PASS")
        assert count()==before+1
        before=count()
        state["pilot_mode"]=False
        page.evaluate("window.scrollTo(0,0)")
        nav=page.locator('.global-nav [data-view="settingsview"]')
        expect(nav).to_be_visible()
        nav.click()
        page.get_by_role("button",name="Kijelentkezés",exact=True).click()
        expect(page.locator("#private-login")).to_be_visible()
        page.reload()
        expect(page.locator("#private-login")).to_be_visible()
        page.wait_for_timeout(2500)
        expect(page.locator("#mc-connection")).to_have_text("Nincs kapcsolat")
        assert count()==before
        assert sum(1 for method,path in calls if method=="POST" and path.startswith("/pwa-api/projects/") and path.endswith("/command"))==3
        assert not errors,errors
        browser.close()
    print("PWA_NATIVE_CONTROL=PASS (synthetic private HTTPS, actual original UI, no second window)")
finally:
    server.shutdown()
