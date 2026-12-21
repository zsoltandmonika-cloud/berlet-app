"""Real PWA DOM and relative config path, mocked private data and owner session only."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json,time
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[4]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
origin=f"http://127.0.0.1:{server.server_port}"
Thread(target=server.serve_forever,daemon=True).start()
entry=origin+"/sh9/ask-lena/mission-control/index.html#theme=silver"
api="https://vhsrupphzcjkdrusonzh.supabase.co"
runtime="https://sho-gateway.example.ts.net/"
key="hh-supabase-health-session-v1"
token="synthetic-private-owner-jwt-test-only"
scope={"requestId":"MC-SEARCH-001","project":"SHO","name":"Search Bridge Optimization","objective":"Native PWA integration","repository":"zsoltandmonika-cloud/berlet-app","extraBudgetHuf":0,"milestones":[{"id":"M"+str(i),"name":"Step "+str(i),"acceptance":"Evidence "+str(i)} for i in range(1,7)]}
row={"request_id":scope["requestId"],"scope":scope,"scope_sha256":"a"*64,"revision":0,"state":"draft"}
state={"response":200,"rows":[row],"reads":0}
def route(r):
    req=r.request
    if req.url.startswith(origin+"/"):
        if "/healthhub/central-vault/config.js" in req.url:
            r.fulfill(status=200,content_type="application/javascript",body="window.HH_CENTRAL_VAULT={supabaseUrl:"+json.dumps(api)+",publishableKey:'synthetic-publishable'}")
        else:r.continue_()
        return
    if req.url.startswith(api+"/rest/v1/sho_mc_project_requests?"):
        if req.method=="OPTIONS":
            r.fulfill(status=204,headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,OPTIONS","access-control-allow-headers":"apikey,authorization"})
            return
        assert req.method=="GET"
        assert req.headers.get("authorization")=="Bearer "+token
        state["reads"]+=1
        r.fulfill(status=state["response"],content_type="application/json",headers={"access-control-allow-origin":origin},body=json.dumps(state["rows"] if state["response"]==200 else {}))
        return
    r.abort()
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        context=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
        page=context.new_page()
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        context.route("**/*",route)
        page.add_init_script("localStorage.setItem('sho-mc-personal-runtime-url',"+json.dumps(runtime)+")")
        page.goto(entry)
        card=page.locator("#mc-project-inbox")
        expect(card).to_be_visible()
        expect(card).to_have_attribute("data-state","login-required")
        assert state["reads"]==0
        # The card precedes the large dashboard, not buried under it.
        assert card.bounding_box()["y"]<page.locator(".dashboard-grid").bounding_box()["y"]
        page.evaluate("(v)=>{sessionStorage.setItem(v[0],JSON.stringify(v[1]));window.dispatchEvent(new Event('healthhub:central-auth-changed'))}",[key,{"access_token":token,"expires_at":int(time.time())+3600}])
        expect(card).to_have_attribute("data-state","ready")
        expect(card).to_contain_text("MC-SEARCH-001")
        expect(card).to_contain_text("6 mérföldkő")
        expect(card).to_contain_text("végrehajtómotorra vár")
        card.locator("summary").click()
        expect(card.locator("li")).to_have_count(6)
        assert not errors,errors
        # Explicit user denied and sign-out remove the previously visible private data.
        state["response"]=403
        card.locator("#mc-project-inbox-refresh").click()
        expect(card).to_have_attribute("data-state","access-denied")
        expect(card).not_to_contain_text("MC-SEARCH-001")
        page.evaluate("(key)=>{sessionStorage.removeItem(key);window.dispatchEvent(new Event('healthhub:central-auth-changed'))}",key)
        expect(card).to_have_attribute("data-state","login-required")
        assert not errors,errors
        browser.close()
    print("PROJECT_INBOX_DOM=PASS: top placement, actual private registry contract, owner-session missing, six milestones, denied and sign-out")
finally:
    server.shutdown()
