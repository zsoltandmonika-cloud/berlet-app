"""Synthetic Calendar draft UI QA; no provider credentials or real mail/calendar changes."""
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[2]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for profile,en in [("m",False),("z",True)]:
            context=browser.new_context(viewport={"width":400,"height":867},is_mobile=True,has_touch=True)
            context.route("**/*",lambda route:route.continue_() if route.request.url.startswith(base+"/") else route.abort())
            page=context.new_page()
            page.goto(base+"/sh9/connect-one/calendar-full-editor.mjs")
            # Build a test document on the local origin, import the real editor.
            page.set_content("<html><head><meta name='viewport' content='width=device-width, initial-scale=1'><link rel='stylesheet' href='"+base+"/sh9/connect-one/preview.css'></head><body><main id='liveMain' class='co-content'></main></body></html>")
            page.evaluate("""async ({profile,en,base})=>{
              const {createCalendarEditor}=await import(base+'/sh9/connect-one/calendar-full-editor.mjs');
              const account={profile,provider:'gmail',connectionId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',status:'active'};
              window.historyCalls=0;window.writes=[];window.clears=0;
              const now=Date.now(),a={email:'agnes@example.com',name:'Ágnes'},b={email:'bela@example.com',name:'Béla'};
              const root=createCalendarEditor({provider:'gmail',accountLabel:'Fixture',en,selectedDate:'2026-12-29',requestId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                historyScope:{profile,ownerId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sessionId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',accounts:[account]},
                loadHistory:async()=>{window.historyCalls++;return {complete:true,rows:[{...a,lastUsedAt:now-1000,count:3},{...b,lastUsedAt:now-2000,count:2}],groups:[{members:[a,b],lastUsedAt:now-1000,count:2}]}},
                onClearHistory:()=>window.clears++,onCancel:()=>{},onSave:async a=>{window.writes.push(a);return {accepted:true}},onRemove:async()=>({accepted:true})});
              document.documentElement.dataset.owner=profile;document.getElementById('liveMain').append(root);
            }""",{"profile":profile,"en":en,"base":base})
            page.get_by_label("Title" if en else "Cím",exact=True).fill("QA fixture")
            page.get_by_role("button",name="30 min" if en else "30 perc",exact=True).click()
            page.locator(".co-editor-more summary").click()
            person=page.get_by_label("Participant name or email" if en else "Résztvevő neve vagy e-mail-címe",exact=True)
            person.fill("agnes")
            suggestion=page.locator('[data-recipient-email="agnes@example.com"]')
            expect(suggestion).to_be_visible()
            assert page.evaluate("window.writes.length")==0
            suggestion.click()
            expect(page.locator(".co-editor-person")).to_contain_text("agnes@example.com")
            page.locator(".co-recipient-group").first.click()
            expect(page.locator(".co-editor-person")).to_have_count(2)
            assert page.evaluate("window.historyCalls")==1
            page.get_by_role("button",name="Clear suggestions" if en else "Javaslatok törlése",exact=True).click()
            expect(page.locator(".co-recipient-suggestions button")).to_have_count(0)
            assert page.evaluate("window.clears")==1 and page.evaluate("window.writes.length")==0
            page.locator(".co-full-calendar-editor form > .co-compose-confirm input").check()
            save=page.get_by_role("button",name="Save" if en else "Mentés",exact=True)
            save.scroll_into_view_if_needed()
            expect(save).to_be_enabled()
            save.click()
            page.wait_for_function("window.writes.length===1")
            data=page.evaluate("window.writes[0]")
            assert data["confirmed"] and data["notifyGuests"] and len(data["fields"]["attendees"])==2
            assert data["fields"]["interval"]["startDate"]=="2026-12-29"
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
            context.close()
        browser.close()
        print("PASS Calendar editor quick duration, recipient autofill/groups, clear, confirmation, both profiles")
finally:
    server.shutdown()
