"""Current-main Connect One publication QA, synthetic session; no live provider calls."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import base64
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
ROOT=Path(__file__).resolve().parents[2]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
fixture_now=datetime.now(ZoneInfo("Europe/Budapest"))
calendar_day=(fixture_now.date()+timedelta(days=1)).isoformat()
calendar_start=calendar_day+"T10:00:00Z"
calendar_end=calendar_day+"T11:00:00Z"
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        def geometry():
            g=page.evaluate("""() => {
                const b=s=>document.querySelector(s).getBoundingClientRect();
                return {width:document.documentElement.scrollWidth,viewport:innerWidth,mainBottom:b('main').bottom,dockTop:b('.co-dock').top,dockBottom:b('.co-dock').bottom,height:innerHeight};
            }""")
            assert g["width"]<=g["viewport"]+1 and g["mainBottom"]<=g["dockTop"]+1 and g["dockBottom"]<=g["height"]+1,g
        # Canonical main panel tile: only the existing slot changes; no old sample sheet.
        wiring = (ROOT / "sh9/sho-preview/sho-wiring-v2.js").read_text()
        assert "'Kapcsolatok':SH9+'connect-one/live.html'" in wiring
        assert "Smart Mail · sample preview" not in wiring
        for shell in ["sh9/index.html","sh9/sho-preview/index.html"]:
            html = (ROOT / shell).read_text()
            assert html.count('data-module="Kapcsolatok" type="button"') == 1
            assert "Connect One megnyitása" in html
        # The candidate is disabled by default; route and theme work without credentials.
        for owner, lang, name, tab in [("m","hu","Mónika","Naptár"),("z","en","Zsolt","Calendar")]:
            context=browser.new_context(viewport={"width":400,"height":867},is_mobile=True,has_touch=True)
            external=[]
            def candidate_route(route):
                if route.request.url.startswith(base+"/"):
                    route.continue_()
                else:
                    external.append(route.request.url)
                    route.abort()
            def disabled_route(route):
                if route.request.url.split("?",1)[0].endswith("/connect-one/live-config.mjs"):
                    route.fulfill(content_type="text/javascript",body="export const LIVE_CONFIG={enabled:false,mailWriteEnabled:false,apiOrigin:null,callbackUrl:null}")
                else:
                    candidate_route(route)
            context.route("**/*",disabled_route)
            context.add_init_script("localStorage.setItem('hh-profile',"+repr(owner)+");localStorage.setItem('sh9-language-v1',"+repr(lang)+");")
            page=context.new_page()
            page.goto(base+"/sh9/connect-one/live.html?profile="+("z" if owner=="m" else "m"))
            expect(page.locator("#liveOwner")).to_have_text(name)
            expect(page.locator("html")).to_have_attribute("data-owner",owner)
            expect(page.locator(".co-dock")).to_have_attribute("data-ql-dock-owner",owner)
            expect(page.locator('[data-office-view="calendar"]')).to_have_text(tab)
            expect(page.locator("#liveTabs")).to_be_hidden()
            expect(page.locator("#liveNotice")).to_contain_text("NINCS AKTIVÁLVA" if lang=="hu" else "NOT ENABLED")
            assert page.locator(".co-dock > a").count()==5
            assert abs(page.locator(".co-dock").bounding_box()["height"]-46)<=1
            expect(page.locator(".co-dock")).to_have_attribute("data-sh9-golden-bottom-nav","on")
            # Ruby accent is limited to the existing masked speech bubble.
            ruby = page.evaluate("""() => {
                const nav=document.querySelector('.co-dock');
                const ask=nav.querySelector('[data-ql-dock-role="ask"]');
                const glyph=getComputedStyle(ask.querySelector('svg'));
                return {bubble:glyph.backgroundColor,mask:glyph.maskImage,caption:getComputedStyle(ask.querySelector('span')).color,others:[...nav.querySelectorAll('a:not([data-ql-dock-role="ask"]) svg')].map(n=>getComputedStyle(n).backgroundColor)};
            }""")
            assert ruby["bubble"]=="rgb(239, 89, 102)" and ruby["mask"]!="none",ruby
            assert ruby["caption"]!="rgb(239, 89, 102)" and all(c!="rgb(239, 89, 102)" for c in ruby["others"]),ruby
            geometry()
            assert not external, external
            context.close()
        print("PASS canonical Connect One route, disabled release, HU/EN navigation, active profile theme and dock geometry")
        # Synthetic authenticated UI: intercept every non-local request; no actual accounts.
        import json
        owner_id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        sid="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
        cid="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
        cid2="dddddddd-dddd-4ddd-8ddd-dddddddddddd"
        order_fixture_mode=False
        workspace_fixture_mode=False
        workspace_enabled=False
        default_fixture_mode=False
        annual_agenda_fixture=False
        calendar_create_fixture=False
        token="x."+base64.urlsafe_b64encode(json.dumps({"sub":owner_id,"session_id":sid}).encode()).decode().rstrip("=")+".x"
        fake_api="https://fixture.invalid"
        calls=[]
        mail_deleted={"value":False}
        mail_unread={"value":True}
        delete_granted={"value":True}
        reminder_granted={"value":False}
        departure_state={"state":"none","dueAt":None}
        reminder_rows={"value":[{"method":"popup","minutes":30}]}
        context=browser.new_context(viewport={"width":400,"height":867},is_mobile=True,has_touch=True)
        context.add_init_script("localStorage.setItem('hh-profile','m');localStorage.setItem('sh9-language-v1','hu');localStorage.setItem('hh-maptiler-browser-key-device-v1035','fixture-map-key-123');window.__gpsCalls=0;try{Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(){window.__gpsCalls++},watchPosition(){window.__gpsCalls++;return 1},clearWatch(){}}})}catch(_){}")
        def authenticated_route(route):
            url=route.request.url
            if url.split("?",1)[0].endswith("/connect-one/live-config.mjs"):
                route.fulfill(content_type="text/javascript",body="export const LIVE_CONFIG={enabled:true,mailWriteEnabled:true,mailDeleteEnabled:true,mailWindowSearchEnabled:"+str(workspace_fixture_mode).lower()+",calendarFullEditEnabled:"+str(calendar_create_fixture).lower()+",apiOrigin:'"+fake_api+"',callbackUrl:'"+fake_api+"/callback'}")
            elif url.split("?",1)[0].endswith("/connect-one/inline-folder-rollout.json"):
                route.fulfill(content_type="application/json",body=json.dumps({"schema":"sho.co.account-workspace/1","enabled":workspace_enabled,"profiles":["m","z"] if workspace_enabled else []}))
            elif url.endswith("/healthhub/central-vault/config.js"):
                route.fulfill(content_type="text/javascript",body="window.HH_CENTRAL_VAULT={enabled:true,supabaseUrl:'https://fixture.invalid',publishableKey:'fixture'}")
            elif url.startswith("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@"):
                route.fulfill(content_type="text/javascript",body="window.__calendarLabelRows=[];window.__calendarLabelWrites=[];window.__rpcCalls=[];window.__orders=JSON.parse(localStorage.getItem('fixture-orders')||atob('eyJtIjpbXSwieiI6W119'));window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:"+json.dumps(token)+",user:{id:"+json.dumps(owner_id)+"}}}}),getUser:async()=>({data:{user:{id:"+json.dumps(owner_id)+"}}}),onAuthStateChange:()=>{}},rpc:async(name,args)=>{window.__rpcCalls.push({name,args});if(name==='sho_connect_one_get_account_order_v1')return {data:window.__orders[args.p_profile]||[],error:null};if(name==='sho_connect_one_save_account_order_v1'){window.__orders[args.p_profile]=args.p_order;localStorage.setItem('fixture-orders',JSON.stringify(window.__orders));return {data:{ok:true,profile:args.p_profile,order:args.p_order},error:null}};if(name==='sho_connect_one_remove_connection_v1'&&args.p_profile==='m'&&args.p_provider==='gmail'&&args.p_connection_id==='cccccccc-cccc-4ccc-8ccc-cccccccccccc')return {data:{ok:true,profile:'m',provider:'gmail',preserved_other_profile:true},error:null};return {data:null,error:{message:'invalid_scope'}}},from:(table)=>{if(table==='sho_connect_one_calendar_defaults_v1'){let key=null;const q={select:()=>q,eq:(k,v)=>(key=k==='profile_key'?v:null,q),limit:()=>q,then:(resolve,reject)=>Promise.resolve({data:(window.__calendarDefaultFixture||[]).filter(x=>x.profile_key===key),error:null}).then(resolve,reject)};return q}if(table==='sho_connect_one_family_dates_v1'){const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';window.__familyDateRows??=[{id:'10000000-0000-4000-8000-000000000001',owner_user_id:owner,kind:'birthday',label:'Fixture A',month_day:'01-01'},{id:'10000000-0000-4000-8000-000000000002',owner_user_id:owner,kind:'birthday',label:'Fixture B',month_day:'01-06'},{id:'10000000-0000-4000-8000-000000000003',owner_user_id:owner,kind:'nameday',label:'Fixture C',month_day:'01-07'}];let filters={},mode='select',payload=null;const matches=x=>Object.entries(filters).every(([k,v])=>x[k]===v);const q={select:()=>q,eq:(k,v)=>(filters[k]=v,q),limit:()=>q,insert:v=>{mode='insert';payload=v;return q},update:v=>{mode='update';payload=v;return q},delete:()=>{mode='delete';return q},then:(resolve,reject)=>{if(mode==='insert'){if(payload.owner_user_id!==owner)return Promise.resolve({error:{message:'scope'}}).then(resolve,reject);window.__familyDateRows.push({id:crypto.randomUUID(),...payload})}else if(filters.owner_user_id!==owner)return Promise.resolve({error:{message:'scope'}}).then(resolve,reject);else if(mode==='update')window.__familyDateRows=window.__familyDateRows.map(x=>matches(x)?{...x,...payload}:x);else if(mode==='delete')window.__familyDateRows=window.__familyDateRows.filter(x=>!matches(x));return Promise.resolve({data:window.__familyDateRows.filter(matches),error:null}).then(resolve,reject)}};return q}if(table!=='sho_connect_one_calendar_event_labels')throw Error('unexpected_table');let filters={},mode='select';const q={select:()=>q,eq:(k,v)=>(filters[k]=v,q),limit:()=>q,upsert:async(row)=>{window.__calendarLabelWrites.push(row);const i=window.__calendarLabelRows.findIndex(x=>x.profile_key===row.profile_key&&x.provider===row.provider&&x.connection_id===row.connection_id&&x.event_id===row.event_id);if(i>=0)window.__calendarLabelRows[i]=row;else window.__calendarLabelRows.push(row);return {data:[row],error:null}},delete:()=>{mode='delete';return q},then:(resolve,reject)=>{if(mode==='delete'){window.__calendarLabelRows=window.__calendarLabelRows.filter(x=>!Object.entries(filters).every(([k,v])=>x[k]===v));return Promise.resolve({data:[],error:null}).then(resolve,reject)}return Promise.resolve({data:window.__calendarLabelRows.filter(x=>Object.entries(filters).every(([k,v])=>x[k]===v)),error:null}).then(resolve,reject)}};return q}})}")
            elif url.startswith(fake_api+"/connect-one/v1/"):
                headers={"access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"authorization,content-type,accept"}
                if route.request.method=="OPTIONS":
                    route.fulfill(status=204,headers=headers)
                    return
                b=route.request.post_data_json
                calls.append(b)
                profile_value=b["profile"]
                assert profile_value in ("m","z")
                if url.endswith("/connections"):
                    if b.get("widgetPairAction")=="pair":
                        assert b["keyHash"]=="a"*64 and b["showTitles"] is False
                        data={"profile":profile_value,"paired":True}
                    elif b.get("smartFolderAction")=="list":
                        data={"profile":"m","smartFolders":[]}
                    else:
                        if order_fixture_mode:
                            data={"connections":[
                                {"connectionId":cid,"profile":profile_value,"provider":"gmail","status":"active","preferences":{"name":"Fixture account","color":"#aabbcc","signature":""}},
                                {"connectionId":cid2,"profile":profile_value,"provider":"outlook","status":"active","preferences":{"name":"Second fixture account","color":"#aabbcc","signature":""}}
                            ]}
                        else:
                            data={"connections":[{"connectionId":cid,"profile":profile_value,"provider":"gmail","status":"active","preferences":{"name":"Fixture account","color":"#aabbcc","signature":""}}]}
                elif b["kind"]=="mail-identity":
                    key=json.dumps([profile_value,b["provider"],b["connectionId"]],separators=(",",":"))
                    data={"accountKey":key,"profile":profile_value,"kind":"mail-identity","address":"shared@example.test" if default_fixture_mode and b["provider"]=="outlook" else "fixture@example.com","capabilities":{"send":True,"markRead":True,"delete":delete_granted["value"]}}
                elif b["kind"]=="departure-action":
                    action=b["departureAction"]
                    assert action["eventId"]=="fixture"
                    if action["action"]=="enroll":
                        assert action["confirmed"] is True
                        assert action["silent"] is True
                        departure_state.update({"state":"pending","dueAt":action["departureAt"]})
                    elif action["action"]=="cancel":
                        departure_state["state"]="cancelled"
                    key=json.dumps([profile_value,b["provider"],b["connectionId"]],separators=(",",":"))
                    data={"accountKey":key,"profile":profile_value,"kind":b["kind"],"data":{"registered":True,**departure_state}}
                elif b["kind"]=="calendar-reminder-capabilities":
                    key=json.dumps([profile_value,b["provider"],b["connectionId"]],separators=(",",":"))
                    data={"accountKey":key,"profile":profile_value,"kind":b["kind"],"write":reminder_granted["value"]}
                elif b["kind"]=="calendar-reminder-action":
                    action=b["calendarReminderAction"]
                    assert reminder_granted["value"] and action["confirmed"] and action["eventId"]=="fixture"
                    reminder_rows["value"]=action["items"]
                    key=json.dumps([profile_value,b["provider"],b["connectionId"]],separators=(",",":"))
                    data={"accountKey":key,"profile":profile_value,"kind":b["kind"],"result":{"eventId":"fixture","accepted":True}}
                elif b["kind"]=="mail-action":
                    action=b["mailAction"]["action"]
                    key=json.dumps([profile_value,b["provider"],b["connectionId"]],separators=(",",":"))
                    if action=="delete":mail_deleted["value"]=True
                    if action=="mark-read":
                        assert b["mailAction"]["confirmed"] is True and b["mailAction"]["expectedSender"]=="fixture@example.com"
                        assert b["mailAction"]["messageId"]=="fixture"
                        mail_unread["value"]=not b["mailAction"]["isRead"]
                    data={"accountKey":key,"profile":profile_value,"kind":"mail-action","result":{"action":action,"accepted":True}}
                elif b["kind"] in ("gmail-label-count","gmail-labels"):
                    key=json.dumps([profile_value,"gmail",cid],separators=(",",":"))
                    data={"accountKey":key,"profile":profile_value,"kind":b["kind"]}
                    if b["kind"]=="gmail-label-count":
                        data.update({"gmailLabel":b["gmailLabel"],"data":(42 if mail_unread["value"] else 41) if b["gmailLabel"]=="INBOX" else 0})
                    else:
                        data["data"]=[{"id":"INBOX","name":"Beérkezett","unread":None},{"id":"Label_fixture","name":"Saját mappa","unread":None}]
                elif b["kind"]=="outlook-folder-tree":
                    assert workspace_fixture_mode and b["provider"]=="outlook" and b["connectionId"]==cid2
                    action=b["folderTreeAction"]
                    assert action["action"]=="list"
                    key=json.dumps([profile_value,b["provider"],b["connectionId"]],separators=(",",":"))
                    tree={None:[{"folder":"id:InboxFixture=","name":"Beérkezett üzenetek","unread":7,"children":1},{"folder":"id:BankFixture=","name":"Bank","unread":99,"children":0}],
                          "id:InboxFixture=":[{"folder":"id:InvoicesFixture=","name":"Számlák","unread":200,"children":0}]}
                    data={"accountKey":key,"profile":profile_value,"kind":"outlook-folder-tree","data":{"complete":True,"rows":tree.get(action["parent"],[])}}
                elif b["kind"]=="folder-count":
                    key=json.dumps([profile_value,b["provider"],b["connectionId"]],separators=(",",":"))
                    data={"accountKey":key,"profile":profile_value,"kind":"folder-count","folder":b["folder"],"data":7 if workspace_fixture_mode and b["folder"]=="inbox" else 0}
                elif b["kind"]=="reply-target":
                    key=json.dumps(["m","gmail",cid],separators=(",",":"))
                    data={"accountKey":key,"profile":"m","kind":"reply-target","messageId":b["messageId"],"targets":["photos@onedrive.com"]}
                elif b["kind"]=="mail-detail":
                    key=json.dumps(["m","gmail",cid],separators=(",",":"))
                    data={"accountKey":key,"profile":"m","kind":"mail-detail"}
                    data.update({
                        "kind":"mail-detail",
                        "detail":{
                            "id":"fixture","title":"Fixture mail subject",
                            "from":{"name":"OneDrive","address":"photos@onedrive.com"},
                            "to":[{"name":"Mónika","address":"monika@example.com"}],"cc":[],
                            "at":"2026-12-29T09:00:00Z","unread":mail_unread["value"],"hasAttachments":False,
                            "bodyFormat":"text","body":"A premium mail reader fixture body.",
                            "bodyTruncated":False,"recipientsTruncated":False
                        }
                    })
                elif b["kind"] in ("mail","calendar"):
                    kind=b["kind"]
                    key=json.dumps([profile_value,b["provider"],b["connectionId"]],separators=(",",":"))
                    item={"id":"fixture","accountKey":key,"profile":profile_value,"kind":kind,"title":"Fixture mail" if kind=="mail" else "Shared fixture calendar" if default_fixture_mode and b["provider"]=="outlook" else "Fixture calendar"}
                    item.update({"at":"2026-12-27T09:00:00Z","unread":mail_unread["value"],"sender":"OneDrive","preview":"Synthetic inbox preview","starred":True} if kind=="mail" else {"start":calendar_start,"end":calendar_end,"location":"Bécsi út 123., Budapest","reminders":{"source":"custom","items":reminder_rows["value"]}})
                    rows=[] if kind=="mail" and mail_deleted["value"] else [item]
                    if annual_agenda_fixture and kind=="calendar":
                        rows=[]
                        for event_id,event_day,title in [("oct","2027-10-20","October fixture"),("boundary","2027-11-14","Boundary fixture"),("nov","2027-11-20","November fixture"),("dec","2027-12-30","December fixture"),("beyond","2028-01-01","Beyond year fixture")]:
                            start=event_day+("T15:00:00Z" if event_id=="boundary" else "T10:00:00Z")
                            if b["window"]["start"]<=start<b["window"]["end"]:
                                rows.append({**item,"id":event_id,"title":title,"start":start,"end":event_day+("T16:00:00Z" if event_id=="boundary" else "T11:00:00Z")})
                    data={"accountKey":key,"kind":kind,"rows":rows,"warnings":[],"complete":True,"paginationComplete":True}
                    if kind=="mail" and b["provider"]=="gmail":data["gmailLabel"]=b.get("gmailLabel","INBOX")
                    elif kind=="mail" and "folder" in b:data["folder"]=b["folder"]
                    if kind=="mail" and b.get("mailRecent"):data["nextPageToken"]=None
                else:
                    raise AssertionError(b)
                route.fulfill(status=200,headers=headers,content_type="application/json",body=json.dumps(data))
            elif url.startswith("https://photon.komoot.io/api/"):
                route.fulfill(content_type="application/json",headers={"access-control-allow-origin":"*"},body=json.dumps({"type":"FeatureCollection","features":[{"type":"Feature","geometry":{"type":"Point","coordinates":[19.04,47.55]},"properties":{"name":"Fixture place","street":"Bécsi út","housenumber":"123","city":"Budapest","country":"Hungary"}}]}))
            elif url.startswith("https://cdn.jsdelivr.net/npm/maplibre-gl@") and url.split("?",1)[0].endswith(".js"):
                route.fulfill(content_type="text/javascript",body="""window.__mapFixture={maps:[],markers:[]};class MapMock{constructor(opts){this.opts=opts;this.layers={};this.sources={};this.listeners={};this.camera=opts;window.__mapFixture.maps.push(this);setTimeout(()=>this.listeners.load?.(),25)}on(n,f){this.listeners[n]=f;return this}addControl(){}setLight(){}getStyle(){return {layers:Object.values(this.layers)}}getSource(id){return this.sources[id]}addSource(id,x){this.sources[id]=x}addLayer(x){this.layers[x.id]=x}getLayer(id){return this.layers[id]}setPaintProperty(){}setLayoutProperty(id,k,v){this.layers[id].layout={...this.layers[id].layout,[k]:v}}easeTo(x){this.camera={...this.camera,...x}}getZoom(){return this.camera.zoom}resize(){}remove(){this.removed=true}}class MarkerMock{constructor(opts){this.el=opts?.element||document.createElement('div');window.__mapFixture.markers.push(this)}setLngLat(x){this.coords=x;return this}addTo(m){document.getElementById('guardianMap').append(this.el);return this}getElement(){return this.el}remove(){this.el.remove()}}window.maplibregl={Map:MapMock,Marker:MarkerMock,NavigationControl:class{},AttributionControl:class{}};""")
            elif url.startswith("https://api.maptiler.com/tiles/satellite-v2/tiles.json"):
                route.fulfill(content_type="application/json",headers={"access-control-allow-origin":"*"},body=json.dumps({"tiles":["https://fixture.invalid/{z}/{x}/{y}.jpg"]}))
            elif url.startswith(base+"/"):
                route.continue_()
            else:
                route.abort()
        context.route("**/*",authenticated_route)
        page=context.new_page()
        page.goto(base+"/sh9/connect-one/live.html")
        expect(page.locator(".co-premium-name")).to_have_text("Fixture account")
        expect(page.locator(".co-luxury-account-name")).to_have_text("Fixture account")
        expect(page.locator(".co-luxury-profile-copy strong")).to_have_text("Mónika")
        expect(page.locator(".co-premium-account")).to_have_count(1)
        expect(page.locator(".co-premium-all")).to_have_text("Mail")
        expect(page.locator(".co-premium-calendar")).to_have_text("Naptár")
        for selector in (".co-premium-view-button",".co-premium-refresh",".co-premium-settings",".co-luxury-account-tile",".co-inbox-preview:not([open])"):
            for control in page.locator(selector).all():
                assert abs(control.bounding_box()["height"]-38)<=1,selector
                assert control.evaluate("(el)=>getComputedStyle(el).borderTopLeftRadius")=="12px",selector
        spacing=page.locator(".co-premium-overview").evaluate("""el => {
            const boxes=Array.from(el.children).filter(x=>!x.classList.contains('co-premium-caption')&&x.getBoundingClientRect().height>0).map(x=>x.getBoundingClientRect());
            return boxes.slice(1).map((b,i)=>b.top-boxes[i].bottom);
        }""")
        assert spacing and all(abs(g-8)<=1 for g in spacing),spacing
        assert abs(page.locator(".co-luxury-hero").bounding_box()["height"]-60)<=1
        assert abs(page.locator(".co-luxury-avatar").bounding_box()["height"]-54)<=1
        new_mail=page.get_by_role("button",name="Új levél",exact=True)
        expect(new_mail).to_be_visible()
        mail_rose=new_mail.evaluate("(el)=>getComputedStyle(el).backgroundImage")
        assert mail_rose!="none"
        expect(new_mail).to_have_count(1)
        expect(page.locator(".co-luxury-hero .co-signature-compose")).to_have_count(1)
        hero_rect=page.locator(".co-luxury-hero").bounding_box()
        compose_rect=new_mail.bounding_box()
        assert compose_rect["x"]+compose_rect["width"]/2 > hero_rect["x"]+hero_rect["width"]/2
        expect(page.locator(".co-premium-overview > :first-child")).to_have_class("co-luxury-hero")
        before_compose=len([c for c in calls if c.get("kind")=="mail-action"])
        new_mail.click()
        expect(page.locator(".co-compose-screen textarea")).to_be_visible()
        send=page.get_by_role("button",name="Küldés",exact=True)
        expect(send).to_have_count(1)
        expect(send).to_be_disabled()
        expect(page.locator(".co-signature-editor-head .co-signature-send")).to_have_count(1)
        editor_head=page.locator(".co-signature-editor-head").bounding_box()
        send_rect=send.bounding_box()
        assert send_rect["x"]+send_rect["width"]/2 > editor_head["x"]+editor_head["width"]/2
        expect(page.locator(".co-compose-fields button[type=submit]")).to_have_count(0)
        page.get_by_role("button",name="Mégse",exact=True).click()
        expect(page.locator(".co-premium-overview")).to_be_visible()
        expect(page.locator(".co-header-mail")).to_be_visible()
        expect(page.locator(".co-header-calendar")).to_be_hidden()
        assert len([c for c in calls if c.get("kind")=="mail-action"])==before_compose
        expect(page.locator(".co-premium-total")).to_have_text("42")
        expect(page.locator(".co-luxury-account-count")).to_have_text("42")
        expect(page.locator(".co-premium-address")).to_have_text("fixture@example.com")
        expect(page.locator('[data-folder="Label_fixture"]')).to_be_visible()
        recent=page.locator(".co-inbox-preview")
        expect(recent.locator("summary")).to_be_visible()
        assert recent.evaluate("(el) => el.open") is False
        expect(recent.locator(".co-inbox-preview-body")).to_be_hidden()
        recent.locator("summary").click()
        expect(page.locator(".co-inbox-row")).to_contain_text("OneDrive")
        expect(page.locator(".co-inbox-row")).to_contain_text("Fixture mail")
        expect(page.locator(".co-luxury-mail-avatar")).to_be_visible()
        assert not any(c.get("kind")=="mail-action" and c.get("mailAction",{}).get("action")=="mark-read" for c in calls), "preview must not mark read"
        recent.locator("summary").click()
        expect(recent.locator(".co-inbox-preview-body")).to_be_hidden()
        assert recent.evaluate("(el) => el.open") is False
        expect(page.locator("#liveTabs")).to_be_hidden()
        geometry()
        page.locator(".co-premium-head").click()
        expect(page.locator('[data-folder="INBOX"]')).to_be_hidden()
        page.locator(".co-premium-head").click()
        expect(page.locator('[data-folder="INBOX"]')).to_be_visible()
        page.get_by_role("button",name="Connect One beállítások").click()
        expect(page.get_by_text("Csatlakoztatott fiókok",exact=True)).to_be_visible()
        expect(page.locator("#liveTabs")).to_be_visible()
        page.locator('[data-office-view="mail"]').click()
        expect(page.locator(".co-premium-account")).to_be_visible()
        page.locator('[data-folder="INBOX"]').click()
        expect(page.locator("button.co-tap-row").filter(has_text="Fixture mail")).to_be_visible()
        expect(page.locator(".co-signature-inbox-head .co-signature-compose")).to_have_count(1)
        expect(page.locator(".co-signature-mail-row .co-signature-avatar").first).to_have_text("O")
        expect(page.locator(".co-signature-mail-row .co-signature-sender")).to_have_text("OneDrive")
        expect(page.locator(".co-signature-mail-row .co-signature-preview")).to_have_text("Synthetic inbox preview")
        expect(page.locator(".co-signature-mail-row [aria-label=\"Csillagozott\"]")).to_have_count(1)
        expect(page.get_by_role("button",name="Új levél",exact=True)).to_have_count(1)
        expect(page.get_by_role("button",name="Megnyitás",exact=True)).to_have_count(0)
        swipe_row=page.locator(".co-swipe-row")
        expect(swipe_row).to_have_count(1)
        def swipe(dx,dy):
            box=swipe_row.locator("button.co-tap-row").bounding_box()
            x,y=box["x"]+box["width"]*.7,box["y"]+box["height"]*.5
            page.mouse.move(x,y)
            page.mouse.down()
            page.mouse.move(x+dx,y+dy,steps=8)
            page.mouse.up()
        swipe(-28,0)
        expect(swipe_row).to_have_attribute("data-open","true")
        assert swipe_row.locator('.co-swipe-delete').bounding_box()['width']>=116
        assert not any(c.get("kind")=="mail-action" and c.get("mailAction",{}).get("action")=="delete" for c in calls)
        page.locator(".co-swipe-delete").focus()
        page.keyboard.press("Escape")
        expect(swipe_row).to_have_attribute("data-open","false")
        page.locator("button.co-tap-row").filter(has_text="Fixture mail").focus()
        page.keyboard.press("Delete")
        expect(swipe_row).to_have_attribute("data-open","true")
        page.keyboard.press("Escape")
        expect(swipe_row).to_have_attribute("data-open","false")
        # Use actual Chromium touch input, not a mouse drag, on the mobile viewport.
        cdp=context.new_cdp_session(page)
        def touch_swipe(dx,dy):
            b=swipe_row.locator("button.co-tap-row").bounding_box()
            x,y=b["x"]+b["width"]*.7,b["y"]+b["height"]*.5
            cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x,"y":y}]})
            for step in range(1,9):
                cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":x+dx*step/8,"y":y+dy*step/8}]})
            cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
        touch_swipe(-2,70)
        expect(swipe_row).to_have_attribute("data-open","false")
        touch_swipe(-30,0)
        expect(swipe_row).to_have_attribute("data-open","true")
        page.locator(".co-swipe-delete").focus()
        page.keyboard.press("Escape")
        expect(swipe_row).to_have_attribute("data-open","false")
        assert not any(c.get("kind")=="mail-action" and c.get("mailAction",{}).get("action")=="delete" for c in calls)
        page.locator("button.co-tap-row").filter(has_text="Fixture mail").click()
        expect(page.locator(".co-mail-detail")).to_be_visible()
        expect(page.get_by_role("heading",name="Fixture mail subject")).to_be_visible()
        expect(page.locator(".co-mail-sender-avatar")).to_have_text("O")
        expect(page.locator(".co-mail-read-state")).to_have_text("Olvasott")
        mark_calls=lambda:[c for c in calls if c.get("kind")=="mail-action" and c.get("mailAction",{}).get("action")=="mark-read"]
        assert len(mark_calls())==1 and mark_calls()[0]["mailAction"]["isRead"] is True
        page.once("dialog",lambda dialog:dialog.accept())
        page.get_by_role("button",name="Olvasatlannak jelölés",exact=True).click()
        expect(page.locator(".co-mail-read-state")).to_have_text("Olvasatlan")
        assert len(mark_calls())==2 and mark_calls()[-1]["mailAction"]["isRead"] is False
        page.get_by_role("button",name="Levelek").click()
        expect(page.locator(".co-signature-unread")).to_have_count(1)
        page.locator("button.co-tap-row").filter(has_text="Fixture mail").click()
        expect(page.locator(".co-mail-read-state")).to_have_text("Olvasott")
        assert len(mark_calls())==3 and mark_calls()[-1]["mailAction"]["isRead"] is True
        expect(page.locator("#liveTabs")).to_be_hidden()
        expect(page.locator("#liveNotice")).to_be_hidden()
        expect(page.get_by_role("button",name="Válasz")).to_be_visible()
        expect(page.get_by_role("button",name="Továbbítás")).to_be_visible()
        assert page.locator(".co-mail-actions .co-mail-action").count()==4
        expect(page.get_by_role("button",name="Törlés",exact=True)).to_be_visible()
        page.get_by_role("button",name="Válasz").click()
        expect(page.locator(".co-compose-screen")).to_be_visible()
        expect(page.locator("#liveTabs")).to_be_hidden()
        expect(page.locator("#liveNotice")).to_be_hidden()
        expect(page.locator(".co-compose-screen textarea")).to_be_visible()
        geometry()
        page.get_by_role("button",name="Mégse").click()
        expect(page.locator(".co-mail-detail")).to_be_visible()
        expect(page.locator(".co-dock")).to_be_hidden()
        assert len(mark_calls())==3, "return from compose must not write read state"
        reader_geometry=page.evaluate("""() => {
            const b=document.querySelector('main').getBoundingClientRect();
            return {width:document.documentElement.scrollWidth,viewport:innerWidth,bottom:b.bottom,height:innerHeight};
        }""")
        assert reader_geometry["width"]<=reader_geometry["viewport"]+1 and abs(reader_geometry["bottom"]-reader_geometry["height"])<=1,reader_geometry
        page.get_by_role("button",name="Levelek").click()
        expect(page.locator(".co-dock")).to_be_visible()
        geometry()
        expect(page.locator("button.co-tap-row").filter(has_text="Fixture mail")).to_be_visible()
        expect(page.locator(".co-signature-unread")).to_have_count(0)
        expect(page.locator(".co-signature-mail-row")).to_have_attribute("data-unread","false")
        expect(page.locator(".co-signature-inbox-head")).to_contain_text("41 olvasatlan")
        touch_swipe(-30,0)
        expect(swipe_row).to_have_attribute("data-open","true")
        delete_dialogs=[]
        def handle_delete_dialog(dialog):
            delete_dialogs.append(dialog.message)
            dialog.accept()
        page.on("dialog",handle_delete_dialog)
        page.locator(".co-swipe-delete").tap()
        expect(page.locator(".co-signature-mail-list .co-empty")).to_have_text("Nincs megjeleníthető levél.")
        expect(page.locator(".co-signature-mail-row")).to_have_count(0)
        page.locator(".co-signature-filters summary").click()
        expect(page.get_by_text("0 betöltött levél",exact=False)).to_be_visible()
        page.remove_listener("dialog",handle_delete_dialog)
        assert len(delete_dialogs)==0,delete_dialogs
        delete_calls=[c for c in calls if c.get("kind")=="mail-action" and c.get("mailAction",{}).get("action")=="delete"]
        assert len(delete_calls)==1
        assert delete_calls[0]["mailAction"]["confirmed"] is True
        assert delete_calls[0]["mailAction"]["expectedSender"]=="fixture@example.com"
        assert delete_calls[0]["mailAction"]["messageId"]=="fixture"
        assert "folder" not in delete_calls[0]["mailAction"]
        page.locator('[data-office-view="calendar"]').click()
        expect(page.locator(".co-calendar-overview")).to_be_visible()
        expect(page.locator(".co-calendar-mode-button")).to_have_count(2)
        expect(page.locator(".co-luxury-profile-copy strong")).to_have_text("Mónika")
        expect(page.locator(".co-header #liveCalendarTitle")).to_have_text("Naptár és Agenda")
        expect(page.locator(".co-header-calendar")).to_be_visible()
        expect(page.locator(".co-header-mail")).to_be_hidden()
        expect(page.locator(".co-calendar-overview-head")).to_have_count(0)
        expect(page.locator("#liveCalendarHero > .co-luxury-hero")).to_be_visible()
        expect(page.locator(".co-luxury-hero")).to_have_count(1)
        hero_rect=page.locator("#liveCalendarHero").bounding_box()
        tabs_rect=page.locator("#liveTabs").bounding_box()
        assert hero_rect["y"]+hero_rect["height"]<=tabs_rect["y"]+1,(hero_rect,tabs_rect)
        hero_height=page.locator(".co-luxury-hero").bounding_box()["height"]
        header_height=page.locator(".co-header").bounding_box()["height"]
        assert abs(hero_height-60)<=1 and header_height<=48,(hero_height,header_height)
        assert page.locator(".co-header-calendar").bounding_box()["x"]+page.locator(".co-header-calendar").bounding_box()["width"]<=page.locator(".co-pills").bounding_box()["x"]+1
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        for selector in (".co-calendar-mode-button[aria-pressed=true]",".co-calendar-filter[aria-pressed=true]"):
            assert page.locator(selector).evaluate("(el)=>getComputedStyle(el).backgroundImage")==mail_rose,selector
        expect(page.get_by_role("button",name="Agenda",exact=True)).to_have_attribute("aria-pressed","true")
        # Fixed civil-date test, with no new provider data or live calls.
        page.clock.set_fixed_time(datetime(2026,12,30,12,tzinfo=ZoneInfo("Europe/Budapest")))
        page.get_by_role("button",name="Havi nézet",exact=True).click()
        page.get_by_role("button",name="Ma",exact=True).click()
        page.get_by_role("button",name="Következő hónap").click()
        jan1=page.locator('[data-calendar-day="2027-01-01"]')
        jan2=page.locator('[data-calendar-day="2027-01-02"]')
        expect(jan1).to_have_attribute("data-holiday-kind","holiday")
        expect(jan2).to_have_attribute("data-holiday-kind","rest")
        # Reference grid: larger full-day tiles, vector icon and no page overflow.
        assert jan1.bounding_box()["height"]>=62
        expect(jan1.locator(".co-day-number")).to_have_text("1")
        expect(jan1.locator(".co-holiday-cell-label svg")).to_have_count(1)
        assert jan1.evaluate("(el)=>getComputedStyle(el).backgroundImage")!="none"
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        assert jan1.evaluate("(el)=>getComputedStyle(el).backgroundColor")=="rgb(142, 63, 89)"
        assert jan2.evaluate("(el)=>getComputedStyle(el).backgroundColor")=="rgb(129, 95, 112)"
        expect(page.locator('[data-calendar-day="2027-01-09"]')).not_to_have_attribute("data-holiday-kind","rest")
        jan1.click()
        expect(page.locator(".co-holiday-row").filter(has_text="Újév")).to_be_visible()
        expect(page.locator(".co-holiday-row").filter(has_text="Fixture A")).to_have_attribute("data-holiday-kind","birthday")
        expect(jan1.locator(".co-family-cell-label")).to_have_attribute("data-holiday-kind","birthday")
        expect(page.locator('[data-calendar-day="2027-01-06"]')).to_have_attribute("data-holiday-kind","birthday")
        expect(page.locator('[data-calendar-day="2027-01-07"]')).to_have_attribute("data-holiday-kind","nameday")
        page.get_by_role("button",name="Agenda",exact=True).click()
        expect(page.locator('[data-agenda-day="2027-01-01"]')).to_have_attribute("data-holiday-kind","holiday")
        expect(page.locator('[data-agenda-day="2027-01-02"]')).to_have_attribute("data-holiday-kind","rest")
        expect(page.locator('[data-agenda-day="2027-01-06"]')).to_have_attribute("data-holiday-kind","birthday")
        expect(page.locator('[data-agenda-day="2027-01-07"]')).to_have_attribute("data-holiday-kind","nameday")
        # Two adjacent dates, each with three synthetic family tiles.
        page.evaluate("""() => {
            for(const day of ['01-06','01-07'])for(let i=0;i<2;i++){
                window.__familyDateRows.push({id:crypto.randomUUID(),owner_user_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',kind:i?'nameday':'birthday',label:'Grouping fixture '+day+' '+i,month_day:day});
            }
        }""")
        page.get_by_role("button",name="Agenda",exact=True).click()
        first_group=page.locator('[data-agenda-group="2027-01-06"]')
        second_group=page.locator('[data-agenda-group="2027-01-07"]')
        expect(first_group.locator(".co-agenda-day-tiles > .co-holiday-row")).to_have_count(3)
        expect(first_group.locator(".co-agenda-day-number")).to_have_text("6")
        expect(first_group.locator(".co-holiday-row svg")).to_have_count(3)
        assert first_group.evaluate("(el)=>el.querySelector('.co-agenda-date').getBoundingClientRect().right<=el.querySelector('.co-agenda-day-tiles').getBoundingClientRect().left")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        expect(second_group.locator(".co-agenda-day-tiles > .co-holiday-row")).to_have_count(3)
        gaps=page.evaluate("""() => {
            const a=document.querySelector('[data-agenda-group="2027-01-06"]');
            const b=document.querySelector('[data-agenda-group="2027-01-07"]');
            const within=g=>{const rows=[...g.querySelector('.co-agenda-day-tiles').children].map(el=>el.getBoundingClientRect());return rows.slice(1).map((r,i)=>r.top-rows[i].bottom)};
            return {within:[...within(a),...within(b)],between:b.getBoundingClientRect().top-a.getBoundingClientRect().bottom};
        }""")
        assert all(abs(g-2)<=1 for g in gaps["within"]) and gaps["between"]>=12,gaps
        page.evaluate("window.__familyDateRows=window.__familyDateRows.filter(r=>!r.label.startsWith('Grouping fixture '))")
        page.get_by_role("button",name="Agenda",exact=True).click()
        expect(first_group.locator(".co-agenda-day-tiles > .co-holiday-row")).to_have_count(1)
        panel=page.locator(".co-family-panel")
        # Family controls share the mode grid immediately above account filters.
        assert panel.evaluate("(el)=>el.parentElement.classList.contains('co-calendar-modebar') && el.parentElement.nextElementSibling.classList.contains('co-calendar-filters')")
        sync=page.locator(".co-calendar-sync-status")
        expect(sync).to_have_class(__import__("re").compile("co-calendar-sync-ok"))
        assert sync.evaluate("(el)=>getComputedStyle(el).position")=="absolute"
        assert sync.bounding_box()["height"]<=1
        panel.locator("summary").click()
        expect(panel.locator(".co-family-item")).to_have_count(3)
        panel.get_by_role("textbox",name="Név",exact=True).fill("Fixture New")
        panel.get_by_role("textbox",name="Hónap-nap (HH-NN)").fill("01-08")
        panel.get_by_role("button",name="Hozzáadás").click()
        expect(panel.get_by_role("status")).to_have_text("Mentés ellenőrizve.")
        item=panel.locator(".co-family-item").filter(has_text="Fixture New")
        expect(item).to_be_visible()
        item.get_by_role("button",name="Szerkesztés").click()
        panel.get_by_role("combobox").select_option("nameday")
        panel.get_by_role("button",name="Mentés",exact=True).click()
        expect(item).to_have_attribute("data-holiday-kind","nameday")
        expect(panel.get_by_role("status")).to_have_text("Mentés ellenőrizve.")
        page.once("dialog",lambda dialog:dialog.accept())
        item.get_by_role("button",name="Törlés").click()
        expect(item).to_have_count(0)
        expect(panel.get_by_role("status")).to_have_text("Mentés ellenőrizve.")
        page.clock.set_fixed_time(fixture_now)
        page.get_by_role("button",name="Havi nézet",exact=True).click()
        page.get_by_role("button",name="Ma",exact=True).click()
        expect(page.get_by_role("button",name="Havi nézet",exact=True)).to_have_attribute("aria-pressed","true")
        if calendar_day[:7] != fixture_now.date().isoformat()[:7]:
            page.get_by_role("button",name="Következő hónap").click()
        page.locator('[data-calendar-day="'+calendar_day+'"]').click()
        expect(page.get_by_text("Fixture calendar",exact=True)).to_be_visible()
        page.locator(".co-calendar-event").click()
        expect(page.locator(".co-calendar-detail")).to_be_visible()
        expect(page.get_by_role("heading",name="Fixture calendar")).to_be_visible()
        expect(page.get_by_text("Bécsi út 123., Budapest",exact=True)).to_be_visible()
        summary=page.locator(".co-calendar-event-summary")
        expect(summary.locator(".co-calendar-departure-compact")).to_be_visible()
        geometry=summary.evaluate("""el=>{const a=el.querySelector('header').getBoundingClientRect(),b=el.querySelector('.co-calendar-departure-compact').getBoundingClientRect();return {left:a.left,right:a.right,next:b.left,top:a.top,nextTop:b.top,aw:a.width,bw:b.width,divider:getComputedStyle(el.querySelector('.co-calendar-departure-compact')).borderLeftWidth}}""")
        assert geometry["right"]<=geometry["next"] and abs(geometry["top"]-geometry["nextTop"])<=1 and abs(geometry["aw"]-geometry["bw"])<=1 and geometry["divider"]=="1px",geometry
        expect(summary.get_by_role("button",name="Indulási értesítés állapota",exact=True)).to_be_visible()
        address=page.locator(".co-calendar-address-line")
        assert address.evaluate("(el)=>getComputedStyle(el).whiteSpace")=="nowrap"
        expect(address).to_contain_text("Helyszín:")
        # The default preview uses the existing real Family Guard controller,
        # with a synthetic MapLibre transport and no live user credentials.
        expect(page.locator("iframe.co-shared-guardian-map")).to_be_visible()
        controls=page.locator(".co-event-map-controls")
        expect(controls.locator("button")).to_have_count(3)
        assert controls.evaluate("(el)=>getComputedStyle(el).backgroundImage")==mail_rose
        boxes=controls.locator("button").evaluate_all("(els)=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width}})")
        assert all(abs(b["y"]-boxes[0]["y"])<=1 and abs(b["w"]-boxes[0]["w"])<=2 for b in boxes) and boxes[0]["x"]<boxes[1]["x"]<boxes[2]["x"],boxes
        shared=page.frame_locator("iframe.co-shared-guardian-map")
        expect(shared.locator("#guardianMap .hh-map-search-pin-v819")).to_have_attribute("aria-label",__import__("re").compile("^Ellenőrizendő"))
        frame=page.frame(url=__import__("re").compile("guardian/calendar-map-preview.html"))
        frame.wait_for_function("window.__mapFixture?.maps[0]?.getLayer('guardian-buildings-3d')")
        assert frame.evaluate("window.__mapFixture.maps[0].opts.style")=="https://tiles.openfreemap.org/styles/bright"
        assert frame.evaluate("window.__mapFixture.maps[0].opts.pitch")==58
        assert frame.evaluate("document.documentElement.dataset.guardianProfile")=="m"
        assert frame.evaluate("document.documentElement.dataset.shoThemeScope")=="familyGuard"
        expect(shared.locator("#guardianSatelliteV1033")).to_have_attribute("aria-pressed","true")
        assert frame.evaluate("window.__gpsCalls")==0 and page.evaluate("window.__gpsCalls")==0
        route=page.get_by_role("button",name="Family Guard útvonaltervező",exact=True)
        expect(route).to_be_visible()
        expect(route).to_be_disabled()
        assert page.locator(".co-event-map-canvas").evaluate("(el)=>el.getBoundingClientRect().height")==340
        expect(page.locator(".co-calendar-place a[href*='google.com/maps'],.co-calendar-place a[href*='waze.com']")).to_have_count(0)
        expect(page.locator(".co-event-map-travel button")).to_have_count(1)
        assert page.locator(".co-event-map-travel").evaluate("(el)=>Math.abs(el.getBoundingClientRect().width-el.querySelector('button').getBoundingClientRect().width)<2")
        page.locator(".co-event-map-results button").first.click()
        expect(shared.locator("#guardianMap .hh-map-search-pin-v819")).to_have_attribute("aria-label",__import__("re").compile("^Úti cél:"))
        expect(route).to_be_enabled()
        shared.locator("#guardianMapSizeToggleV864").click()
        expect(page.locator(".co-event-map-canvas")).to_have_class(__import__("re").compile("co-event-map-expanded"))
        page.get_by_role("button",name="Kicsinyítés",exact=True).click()
        page.locator(".co-event-map-preview").get_by_role("button",name="Bezárás",exact=True).click()
        expect(page.locator("iframe.co-shared-guardian-map")).to_have_count(0)
        controls.get_by_role("button",name="Térkép újranyitása",exact=True).click()
        expect(page.locator("iframe.co-shared-guardian-map")).to_be_visible()
        controls.get_by_role("button",name="Bezárás",exact=True).click()
        expect(page.locator("iframe.co-shared-guardian-map")).to_have_count(0)
        expect(page.get_by_text("Értesítés · 30 perccel előtte",exact=True)).to_be_visible()
        assert not any(c.get("kind")=="calendar-reminder-action" for c in calls)
        page.get_by_role("button",name="Emlékeztetők szerkesztése",exact=True).click()
        expect(page.get_by_text("Az írási jogosultság nem aktív. Az emlékeztető csak megtekinthető.",exact=True)).to_be_visible()
        reminder_granted["value"]=True
        page.get_by_role("button",name="Emlékeztetők szerkesztése",exact=True).click()
        page.get_by_role("button",name="+ Emlékeztető",exact=True).click()
        expect(page.get_by_role("button",name="Mentés a naptárba",exact=True)).to_be_disabled()
        page.locator(".co-reminder-form .co-calendar-field input[type=checkbox]").last.check()
        page.get_by_role("button",name="Mentés a naptárba",exact=True).click()
        expect(page.get_by_text("A szolgáltató visszaigazolta a mentést.",exact=True)).to_be_visible()
        assert len([c for c in calls if c.get("kind")=="calendar-reminder-action"])==1
        page.get_by_role("button",name="Zsolt",exact=True).click()
        page.locator(".co-calendar-label-input").fill("Munka")
        page.locator(".co-calendar-color-input").evaluate("(el)=>{el.value='#8aaacc';el.dispatchEvent(new Event('input',{bubbles:true}))}")
        page.get_by_role("button",name="Mentés",exact=True).click()
        expect(page.get_by_text("Címke mentve.",exact=True)).to_be_visible()
        assert page.evaluate("window.__calendarLabelWrites.length")==1
        assert page.evaluate("window.__calendarLabelWrites[0].assigned_to")=="zsolt"
        assert page.evaluate("window.__calendarLabelWrites[0].label")=="Munka"
        page.get_by_role("button",name="Naptár",exact=True).click()
        # Returning from detail may reset the selected month/day. Select the fixture explicitly.
        page.get_by_role("button",name="Havi nézet",exact=True).click()
        page.get_by_role("button",name="Ma",exact=True).click()
        if calendar_day[:7] != fixture_now.date().isoformat()[:7]:
            page.get_by_role("button",name="Következő hónap").click()
        page.locator('[data-calendar-day="'+calendar_day+'"]').click()
        expect(page.locator(".co-calendar-event")).to_contain_text("Munka")
        page.get_by_role("button",name="Agenda",exact=True).click()
        expect(page.locator(".co-calendar-event")).to_contain_text("Fixture calendar")
        page.get_by_role("button",name="Havi nézet",exact=True).click()
        mail_deleted["value"]=False
        page.locator('[data-office-view="smart"]').click()
        expect(page.locator("button.co-smart-open").filter(has_text="Összes olvasatlan")).to_be_visible()
        page.locator("button.co-smart-open").filter(has_text="Összes beérkezett").click()
        expect(page.get_by_role("button",name="Új levél",exact=True)).to_be_visible()
        expect(page.locator("button.co-tap-row").filter(has_text="Fixture mail")).to_be_visible()
        expect(page.get_by_role("button",name="Megnyitás",exact=True)).to_have_count(0)
        # Browser handoff: only the item metadata is carried in the fragment. The page
        # consumes it before boot, removes it from browser history, and performs a fresh
        # authenticated read in the browser's existing SHO session.
        mail_item={"profile":"m","provider":"gmail","connectionId":cid,"itemId":"fixture","kind":"mail","at":"2026-12-27T09:00:00Z"}
        mail_fragment=base64.urlsafe_b64encode(json.dumps(mail_item,separators=(",",":")).encode()).decode().rstrip("=")
        page.goto(base+"/sh9/connect-one/live.html?widgetHome=mail#sho-co-item-"+mail_fragment)
        expect(page.locator(".co-mail-detail")).to_be_visible()
        expect(page.get_by_role("heading",name="Fixture mail subject")).to_be_visible()
        assert page.evaluate("location.hash")==""
        assert "fixture" not in page.url
        calendar_item={"profile":"m","provider":"gmail","connectionId":cid,"itemId":"fixture","kind":"calendar","at":calendar_start}
        calendar_fragment=base64.urlsafe_b64encode(json.dumps(calendar_item,separators=(",",":")).encode()).decode().rstrip("=")
        page.goto(base+"/sh9/connect-one/live.html?widgetHome=calendar#sho-co-item-"+calendar_fragment)
        expect(page.locator(".co-calendar-detail")).to_be_visible()
        expect(page.get_by_role("heading",name="Fixture calendar")).to_be_visible()
        assert page.evaluate("location.hash")==""
        assert "fixture" not in page.url
        # The legacy native in-WebView event path remains profile-bound and compatible.
        page.goto(base+"/sh9/connect-one/live.html?widgetHome=calendar")
        expect(page.locator(".co-calendar-overview")).to_be_visible()
        expect(page.get_by_role("button",name="Agenda",exact=True)).to_have_attribute("aria-pressed","true")
        expect(page.locator(".co-agenda-date").first).to_be_visible()
        expect(page.locator(".co-calendar-event")).to_contain_text("Fixture calendar")
        expect(page.locator(".co-month")).to_have_count(0)
        before=len(calls)
        page.evaluate("() => {window.__shoNativeWidgetItem={profile:'z',provider:'gmail',connectionId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',itemId:'fixture',kind:'calendar',at:"+json.dumps(calendar_start)+"};window.dispatchEvent(new Event('sho-native-widget-item'))}")
        assert len(calls)==before
        page.evaluate("() => {window.__shoNativeWidgetItem={profile:'m',provider:'gmail',connectionId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',itemId:'fixture',kind:'calendar',at:"+json.dumps(calendar_start)+"};window.dispatchEvent(new Event('sho-native-widget-item'))}")
        expect(page.get_by_role("heading",name="Fixture calendar")).to_be_visible()
        assert "fixture" not in page.url
        # Smart Departure return: synthetic timetable data is consumed once and
        # only shown for the freshly fetched matching event and authenticated session.
        route_event={"profile":"m","provider":"gmail","connectionId":cid,"ownerId":owner_id,"sessionId":sid,"itemId":"fixture","at":calendar_start,"location":"Bécsi út 123., Budapest"}
        page.evaluate("""event=>{const now=Date.now(),start=Date.parse(event.at);sessionStorage.setItem('sho-connect-one-calendar-route-return-v1',JSON.stringify({event,source:'BKK_GTFS',created:now,generatedAt:now-60000,departure:start-40*60000,arrival:start-10*60000,walkEstimated:true}))}""",route_event)
        before_departure_writes=len([c for c in calls if c.get("kind")=="calendar-reminder-action"])
        page.goto(base+"/sh9/connect-one/live.html?widgetHome=calendar")
        expect(page.get_by_role("heading",name="Smart Departure · indulási terv")).to_be_visible()
        expect(page.get_by_text("Tervezett menetidő: 30 perc",exact=True)).to_be_visible()
        expect(page.get_by_text("A gyaloglási szakasz becsült.",exact=True)).to_be_visible()
        assert page.evaluate("sessionStorage.getItem('sho-connect-one-calendar-route-return-v1')") is None
        page.get_by_role("button",name="Indulási emlékeztető előkészítése",exact=True).click()
        expect(page.locator(".co-reminder-row input[type=number]").last).to_have_value("40")
        expect(page.get_by_role("button",name="Mentés a naptárba",exact=True)).to_be_disabled()
        assert len([c for c in calls if c.get("kind")=="calendar-reminder-action"])==before_departure_writes
        page.get_by_role("button",name="Mégse",exact=True).click()
        # Fixed departure activation requires explicit approval and an existing tested subscription.
        page.evaluate("""() => {Object.defineProperty(Notification,'permission',{configurable:true,value:'granted'});Object.defineProperty(navigator.serviceWorker,'getRegistration',{configurable:true,value:async()=>({pushManager:{getSubscription:async()=>({endpoint:'https://fcm.googleapis.com/fcm/send/'+ 'a'.repeat(80)})}})})}""")
        assert not any(c.get("kind")=="departure-action" for c in calls)
        expect(page.get_by_role("button",name="Ideje indulni! · aktiválás",exact=True)).to_be_disabled()
        page.get_by_text("Jóváhagyom az egyszeri indulási push értesítést ezen az eszközön.",exact=True).locator("input").check()
        sound=page.get_by_text("Hang bekapcsolva (Sound ON / OFF)",exact=True).locator("input")
        expect(sound).to_be_checked()
        sound.uncheck()
        expect(page.get_by_role("button",name="Hangminta lejátszása")).to_be_disabled()
        page.get_by_role("button",name="Ideje indulni! · aktiválás",exact=True).click()
        expect(page.get_by_text("Aktív egyszeri értesítés:",exact=False)).to_be_visible()
        assert sum(c.get("kind")=="departure-action" and c["departureAction"]["action"]=="enroll" for c in calls)==1
        page.get_by_role("button",name="Indulási értesítés lemondása",exact=True).click()
        expect(page.get_by_text("Az értesítés lemondva.",exact=False)).to_be_visible()
        # Auto pairing is a separate, authenticated opt-in; no native secret enters the web app.
        page.goto(base+"/sh9/connect-one/live.html?widgetPair=1")
        expect(page.get_by_text("Fixture account",exact=False)).to_be_visible()
        page.evaluate("""() => {window.__shoNativeWidgetPairOffer={ticket:"z".repeat(43),profile:"z",keyHash:"a".repeat(64)};window.dispatchEvent(new Event("sho-native-widget-pair-ready"))}""")
        expect(page.get_by_text("A telefonhoz rendelt profil",exact=False)).to_be_visible()
        assert not any(c.get("widgetPairAction") for c in calls)
        page.evaluate("""() => {window.__shoNativeWidgetPairOffer={ticket:"m".repeat(43),profile:"m",keyHash:"a".repeat(64)};window.dispatchEvent(new Event("sho-native-widget-pair-ready"))}""")
        expect(page.get_by_role("button",name="Csatlakoztatás",exact=True)).to_be_visible()
        assert not any(c.get("widgetPairAction") for c in calls)
        page.get_by_role("button",name="Csatlakoztatás",exact=True).click()
        expect(page.get_by_text("A szerver jóváhagyta",exact=False)).to_be_visible()
        assert sum(c.get("widgetPairAction")=="pair" for c in calls)==1
        page.evaluate("""() => window.dispatchEvent(new CustomEvent("sho-native-widget-pair-result",{detail:{ticket:"m".repeat(43),accepted:true}}))""")
        expect(page.get_by_text("Párosítás mentve.",exact=False)).to_be_visible()
        # Verify cloud-persisted account ordering in the already-authenticated Mónika browser session.
        order_fixture_mode=True
        page.locator('[data-office-view="accounts"]').click()
        expect(page.locator(".co-live-account")).to_have_count(2)
        before=page.locator(".co-live-account > strong").all_text_contents()
        assert before[0].startswith("Fixture account") and before[1].startswith("Second fixture account")
        page.get_by_role("button",name="Fiók lejjebb: Fixture account").click()
        after=page.locator(".co-live-account > strong").all_text_contents()
        assert after[0].startswith("Second fixture account") and after[1].startswith("Fixture account")
        expected_key=json.dumps(["m","outlook",cid2],separators=(",",":"))
        assert page.evaluate("window.__orders.m[0]")==expected_key
        page.reload()
        expect(page.locator("#liveTabs")).to_be_visible()
        page.locator('[data-office-view="accounts"]').click()
        expect(page.locator(".co-live-account")).to_have_count(2)
        restored=page.locator(".co-live-account > strong").all_text_contents()
        assert restored[0].startswith("Second fixture account") and restored[1].startswith("Fixture account")
        order_fixture_mode=False
        print("PASS Mónika cloud account order, up/down controls, and reload persistence")
        page.evaluate("window.dispatchEvent(new StorageEvent('storage',{key:'hh-profile'}))")
        expect(page.locator("#liveTabs")).to_be_hidden()
        expect(page.locator("#liveNotice")).to_contain_text("MUNKAMENET MEGVÁLTOZOTT")
        expect(page.get_by_text("Fixture calendar",exact=True)).to_have_count(0)
        assert any(c.get("kind")=="mail" for c in calls)
        assert any(c.get("kind")=="calendar" for c in calls)
        context.close()
        print("PASS synthetic authenticated office navigation and profile change lock")
        # Private profile defaults select a verified provider address, not the editable account name.
        order_fixture_mode=True
        default_fixture_mode=True
        for profile_code,profile_key in [("m","monika"),("z","zsolt")]:
            default_context=browser.new_context(viewport={"width":400,"height":867},is_mobile=True,has_touch=True)
            default_context.add_init_script("localStorage.setItem('hh-profile',"+json.dumps(profile_code)+");localStorage.setItem('sh9-language-v1','hu');window.__calendarDefaultFixture=[{profile_key:"+json.dumps(profile_key)+",provider:'outlook',address:'shared@example.test'}];")
            default_context.route("**/*",authenticated_route)
            dp=default_context.new_page()
            dp.goto(base+"/sh9/connect-one/live.html?officeView=calendar")
            shared=dp.get_by_role("button",name="Second fixture account",exact=True)
            all_accounts=dp.get_by_role("button",name="Összes fiók",exact=True)
            expect(shared).to_have_attribute("aria-pressed","true")
            expect(dp.locator(".co-calendar-filters > button").nth(1)).to_have_text("Second fixture account")
            expect(dp.get_by_role("button",name="Agenda",exact=True)).to_have_attribute("aria-pressed","true")
            expect(dp.get_by_text("Shared fixture calendar",exact=True)).to_be_visible()
            expect(dp.get_by_text("Fixture calendar",exact=True)).to_have_count(0)
            all_accounts.click()
            expect(dp.get_by_text("Fixture calendar",exact=True)).to_be_visible()
            dp.get_by_role("button",name="Havi nézet",exact=True).click()
            expect(all_accounts).to_have_attribute("aria-pressed","true")
            dp.get_by_role("button",name="Agenda",exact=True).click()
            expect(all_accounts).to_have_attribute("aria-pressed","true")
            # Reopen from Month: entry always resets to Agenda and the verified shared account.
            dp.get_by_role("button",name="Havi nézet",exact=True).click()
            expect(all_accounts).to_have_attribute("aria-pressed","true")
            dp.locator('[data-office-view="calendar"]').click()
            expect(dp.get_by_role("button",name="Agenda",exact=True)).to_have_attribute("aria-pressed","true")
            expect(shared).to_have_attribute("aria-pressed","true")
            expect(dp.locator(".co-calendar-filters > button").nth(1)).to_have_text("Second fixture account")
            expect(dp.get_by_text("Shared fixture calendar",exact=True)).to_be_visible()
            dp.evaluate("window.__calendarDefaultFixture[0].address='missing@example.test'")
            dp.locator('[data-office-view="calendar"]').click()
            expect(dp.get_by_text("Shared fixture calendar",exact=True)).to_be_visible()
            expect(all_accounts).to_have_attribute("aria-pressed","true")
            expect(dp.get_by_text("Fixture calendar",exact=True)).to_be_visible()
            default_context.close()
        default_fixture_mode=False
        order_fixture_mode=False
        print("PASS private calendar default for both profiles, explicit filters, navigation, reopen and unmatched fallback")
        # Inline custom folders: collapsed by default, full-width original reader.
        order_fixture_mode=True
        workspace_fixture_mode=True
        workspace_enabled=True
        mail_deleted["value"]=False
        mail_unread["value"]=True
        for profile_code in ("m","z"):
            wc=browser.new_context(viewport={"width":400,"height":867},is_mobile=True,has_touch=True)
            wc.add_init_script("localStorage.setItem('hh-profile',"+json.dumps(profile_code)+");localStorage.setItem('sh9-language-v1','hu');")
            wc.route("**/*",authenticated_route)
            wp=wc.new_page()
            begin=len(calls)
            wp.goto(base+"/sh9/connect-one/live.html?officeView=mail")
            tiles=wp.locator(".co-luxury-account-tile")
            expect(tiles).to_have_count(2)
            expect(tiles.nth(1).locator(".co-luxury-account-count")).to_have_text("7")
            group=wp.locator(".co-inline-folders")
            expect(group).to_have_count(1)
            assert not group.evaluate("(el)=>el.open")
            assert group.evaluate("(el)=>el.previousElementSibling.dataset.folder")=="archive"
            assert not any(c.get("kind")=="outlook-folder-tree" for c in calls[begin:])
            group.locator("summary").click()
            folder=wp.locator('.co-inline-hit[data-folder="id:InvoicesFixture="]')
            expect(folder).to_be_visible(timeout=20000)
            expect(folder.locator(".co-premium-count")).to_have_text("200")
            assert wp.locator('.co-inline-hit[data-folder="id:InboxFixture="]').count()==0
            assert wp.locator(".co-account-workspace,.aw-mail-pane").count()==0
            expect(tiles).to_have_count(2)
            assert folder.bounding_box()["width"]>250
            assert wp.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert group.locator(".co-inline-hit svg").first.evaluate("(el)=>getComputedStyle(el).color")!="rgb(0, 0, 0)"
            badge=wp.evaluate("(p)=>JSON.parse(sessionStorage.getItem('sho-connect-one-launcher-unread-v1:'+p))",profile_code)
            assert badge["count"]==49 and badge["profile"]==profile_code,badge
            folder.click()
            expect(wp.locator(".co-mail-paged-view h2")).to_have_text("Számlák")
            expect(wp.locator(".co-mail-paged-view .co-signature-mail-row")).to_be_visible()
            assert wp.locator(".co-mail-paged-view").bounding_box()["width"]>350
            assert wp.locator(".co-account-workspace,.aw-mail-pane").count()==0
            assert any(c.get("kind")=="mail" and c.get("folder")=="id:InvoicesFixture=" and c.get("profile")==profile_code and c.get("connectionId")==cid2 for c in calls[begin:])
            assert all(c.get("profile")==profile_code and c.get("connectionId")==cid2 for c in calls[begin:] if c.get("kind")=="outlook-folder-tree")
            assert not any(c.get("kind")=="mail-action" for c in calls[begin:])
            wp.locator(".co-signature-back").click()
            expect(folder).to_be_visible(timeout=20000)
            tiles.nth(1).click()
            expect(wp.locator(".co-mail-paged-view")).to_be_visible()
            assert wp.locator(".co-account-workspace,.aw-mail-pane").count()==0
            wc.close()
        workspace_enabled=False
        workspace_fixture_mode=False
        order_fixture_mode=False
        print("PASS inline custom folders after Archive, default collapsed, both profiles, original full-width mail and unchanged badge")
        # Annual agenda: successive bounded requests, continuous scroll, deduplicated overlap, exact end.
        annual_agenda_fixture=True
        annual_context=browser.new_context(viewport={"width":400,"height":867},is_mobile=True,has_touch=True)
        annual_context.add_init_script("localStorage.setItem('hh-profile','m');localStorage.setItem('sh9-language-v1','hu');")
        annual_context.route("**/*",authenticated_route)
        ap=annual_context.new_page()
        ap.clock.set_fixed_time(datetime(2027,10,15,12,tzinfo=ZoneInfo("Europe/Budapest")))
        annual_calls_start=len(calls)
        ap.goto(base+"/sh9/connect-one/live.html?officeView=calendar")
        expect(ap.get_by_text("October fixture",exact=True)).to_be_visible()
        # Scroll only: do not race the automatic loader by clicking a button
        # that may correctly disappear while Playwright waits for actionability.
        for _ in range(4):
            before=ap.locator(".co-agenda-pagination").get_attribute("data-loaded-through")
            if before=="2027-12-31":break
            ap.locator("#liveMain").evaluate("(el)=>{el.scrollTop=el.scrollHeight;el.dispatchEvent(new Event('scroll'))}")
            ap.wait_for_function("(previous)=>{const through=document.querySelector('.co-agenda-pagination')?.dataset.loadedThrough;return !!through&&through>previous}",arg=before,timeout=15000)
        expect(ap.locator(".co-agenda-pagination")).to_have_attribute("data-loaded-through","2027-12-31",timeout=15000)
        annual_windows=[c["window"] for c in calls[annual_calls_start:] if c.get("kind")=="calendar"]
        assert len(annual_windows)==3,annual_windows
        assert [w["start"][:10] for w in annual_windows]==["2027-10-14","2027-11-14","2027-12-15"],annual_windows
        expect(ap.get_by_text("November fixture",exact=True)).to_be_visible()
        expect(ap.get_by_text("December fixture",exact=True)).to_be_visible()
        expect(ap.get_by_text("Boundary fixture",exact=True)).to_have_count(1)
        expect(ap.get_by_text("Beyond year fixture",exact=True)).to_have_count(0)
        expect(ap.locator(".co-agenda-more")).to_be_hidden()
        annual_context.close()
        annual_agenda_fixture=False
        print("PASS annual Agenda scrolling through December, bounded windows and overlap deduplication")
        # Profile-scoped account removal: confirmation is required and the RPC receives only the current profile's connection.
        remove_context=browser.new_context(viewport={"width":400,"height":867},is_mobile=True,has_touch=True)
        remove_context.add_init_script("localStorage.setItem('hh-profile','m');localStorage.setItem('sh9-language-v1','hu');")
        remove_context.route("**/*",authenticated_route)
        remove_page=remove_context.new_page()
        remove_page.goto(base+"/sh9/connect-one/live.html")
        expect(remove_page.locator(".co-premium-name")).to_have_text("Fixture account")
        remove_page.get_by_role("button",name="Connect One beállítások").click()
        remove_page.get_by_role("button",name="Beállítások",exact=True).click()
        expect(remove_page.get_by_role("button",name="Eltávolítás ebből a profilból")).to_be_visible()
        def dismiss_remove(dialog):
            dialog.dismiss()
        remove_page.on("dialog",dismiss_remove)
        remove_page.get_by_role("button",name="Eltávolítás ebből a profilból").click()
        assert remove_page.evaluate("window.__rpcCalls.filter(x=>x.name==='sho_connect_one_remove_connection_v1').length")==0
        remove_page.remove_listener("dialog",dismiss_remove)
        remove_page.on("dialog",lambda dialog:dialog.accept())
        remove_page.get_by_role("button",name="Eltávolítás ebből a profilból").click()
        expect(remove_page.locator(".co-empty")).to_contain_text("Még nincs csatlakoztatott fiók.")
        expect(remove_page.locator("#liveNotice")).to_contain_text("A másik profil kapcsolata megmaradt.")
        remove_calls=remove_page.evaluate("window.__rpcCalls.filter(x=>x.name==='sho_connect_one_remove_connection_v1')")
        assert len(remove_calls)==1
        assert remove_calls[0]["args"]["p_profile"]=="m"
        assert remove_calls[0]["args"]["p_provider"]=="gmail"
        assert remove_calls[0]["args"]["p_connection_id"]==cid
        remove_context.close()
        print("PASS profile-scoped account removal, cancel confirmation, and other-profile preservation")
        # A mailbox missing the delete scope must show an explicit same-account reconnect action.
        mail_deleted["value"]=False
        delete_granted["value"]=False
        reconnect_context=browser.new_context(viewport={"width":400,"height":867},is_mobile=True,has_touch=True)
        reconnect_context.add_init_script("localStorage.setItem('hh-profile','m');localStorage.setItem('sh9-language-v1','hu');")
        reconnect_context.route("**/*",authenticated_route)
        reconnect_page=reconnect_context.new_page()
        reconnect_page.goto(base+"/sh9/connect-one/live.html")
        expect(reconnect_page.locator(".co-premium-name")).to_have_text("Fixture account")
        reconnect_page.get_by_role("button",name="Connect One beállítások").click()
        reconnect_page.locator('[data-office-view="mail"]').click()
        reconnect_page.locator('[data-folder="INBOX"]').click()
        reconnect_page.locator("button.co-tap-row").filter(has_text="Fixture mail").click()
        reconnect_page.get_by_role("button",name="Törlés",exact=True).click()
        expect(reconnect_page.locator(".co-mail-action-status")).to_contain_text("újra kell csatlakoztatni")
        expect(reconnect_page.get_by_role("button",name="Újracsatlakozás",exact=True)).to_be_visible()
        reconnect_context.close()
        print("PASS missing delete scope exposes explicit same-account reconnect action")
        # Calendar create shortcut reuses the existing gated account picker; no write on open/cancel.
        calendar_create_fixture=True
        order_fixture_mode=True
        for profile_code in ('m','z'):
            create_context=browser.new_context(viewport={"width":360,"height":800},is_mobile=True,has_touch=True)
            create_context.add_init_script("localStorage.setItem('hh-profile',"+json.dumps(profile_code)+");localStorage.setItem('sh9-language-v1','hu');")
            create_context.route("**/*",authenticated_route)
            cp=create_context.new_page()
            cp.goto(base+"/sh9/connect-one/live.html?officeView=calendar")
            expect(cp.locator(".co-calendar-overview")).to_be_visible()
            create=cp.locator("#liveCalendarHero .co-signature-compose")
            expect(create).to_have_attribute("aria-label","Új esemény")
            assert create.locator("svg").evaluate("(el)=>getComputedStyle(el).stroke")=="rgb(255, 48, 56)"
            expect(create).to_be_visible()
            expect(cp.locator(".co-calendar-modebar").get_by_role("button",name="+ Új esemény",exact=True)).to_have_count(0)
            expect(cp.get_by_role("button",name="További naptárak",exact=True)).to_be_visible()
            reference=cp.locator("#liveTabs button").first
            ref_height=reference.bounding_box()["height"]
            ref_radius=reference.evaluate("(el)=>getComputedStyle(el).borderTopLeftRadius")
            assert abs(ref_height-38)<=1 and ref_radius=="12px"
            for selector in (".co-calendar-modebar > button",".co-calendar-filter",".co-family-panel:not([open])"):
                for control in cp.locator(selector).all():
                    assert abs(control.bounding_box()["height"]-ref_height)<=1,selector
                    assert control.evaluate("(el)=>getComputedStyle(el).borderTopLeftRadius")==ref_radius,selector
            grid=cp.locator(".co-calendar-modebar")
            month=grid.get_by_role("button",name="Havi nézet",exact=True).bounding_box()
            agenda=grid.get_by_role("button",name="Agenda",exact=True).bounding_box()
            other=grid.get_by_role("button",name="További naptárak",exact=True).bounding_box()
            family=grid.locator(".co-family-panel")
            fam=family.bounding_box()
            tabs=cp.locator("#liveTabs").bounding_box()
            assert month["y"]>=tabs["y"]+tabs["height"]+4,(month,tabs)
            assert abs(month["y"]-agenda["y"])<=1 and abs(other["y"]-fam["y"])<=1
            assert other["y"]>=month["y"]+month["height"]+4
            assert abs(month["width"]-other["width"])<=1 and abs(agenda["width"]-fam["width"])<=1
            family.locator("summary").click()
            expect(family).to_have_attribute("open","")
            assert abs(family.bounding_box()["width"]-grid.bounding_box()["width"])<=1
            family.locator("summary").click()
            cp.locator("#liveMain").evaluate("(el)=>el.scrollTop=100")
            grid.get_by_role("button",name="Havi nézet",exact=True).evaluate("(el)=>el.click()")
            assert cp.locator("#liveMain").evaluate("(el)=>el.scrollTop")==0
            cp.get_by_role("button",name="Agenda",exact=True).click()
            rect=create.bounding_box();hero=cp.locator("#liveCalendarHero").bounding_box()
            assert rect["width"]>=44 and rect["height"]>=44 and rect["x"]+rect["width"]<=hero["x"]+hero["width"],(rect,hero)
            cp.get_by_role("button",name="Összes fiók",exact=True).click()
            before_writes=len([c for c in calls if c.get("kind") in ("calendar-action","calendar-full-action","calendar-full-write")])
            create.click()
            expect(cp.get_by_role("heading",name="Válassz naptárfiókot",exact=True)).to_be_visible()
            expect(cp.locator("#liveCalendarHero")).to_be_hidden()
            before_open=len(calls)
            cp.get_by_role("button",name="Fixture account",exact=True).click()
            expect(cp.get_by_role("heading",name="Új esemény",exact=True)).to_be_visible()
            assert not any(c.get("kind") in ("calendar-edit-capabilities","calendar-edit-action") for c in calls[before_open:])
            expect(cp.locator(".co-full-calendar-editor").get_by_role("textbox",name="Cím",exact=True)).to_be_visible()
            cp.get_by_role("button",name="Mégse",exact=True).click()
            expect(cp.locator("#liveCalendarHero .co-signature-compose")).to_be_visible()
            assert not any(c.get("kind")=="calendar-edit-action" for c in calls[before_open:])
            assert len([c for c in calls if c.get("kind") in ("calendar-action","calendar-full-action","calendar-full-write")])==before_writes
            create_context.close()
        print("PASS calendar hero create shortcut for both profiles; existing account picker and cancel preserved")
        # Native onPageFinished redispatches the same pending offer after reload.
        # Both directions: correction alone must never replace a widget lease.
        order_fixture_mode=False
        for device_profile, device_name, wrong_profile in (("z","Zsolt","m"),("m","Mónika","z")):
            pair_context=browser.new_context(viewport={"width":400,"height":867},is_mobile=True,has_touch=True)
            pair_context.add_init_script("if(!localStorage.getItem('hh-profile'))localStorage.setItem('hh-profile',"+json.dumps(wrong_profile)+");localStorage.setItem('sh9-language-v1','hu');window.__shoNativeWidgetPairOffer="+json.dumps(dict(ticket=device_profile*43,profile=device_profile,keyHash="a"*64))+";")
            pair_context.route("**/*",authenticated_route)
            pp=pair_context.new_page()
            before_pair=len([c for c in calls if c.get("widgetPairAction")])
            pp.goto(base+"/sh9/connect-one/live.html?widgetPair=1")
            expect(pp.get_by_text("A telefonhoz rendelt profil: "+device_name,exact=True)).to_be_visible()
            expect(pp.get_by_role("button",name="Csatlakoztatás",exact=True)).to_have_count(0)
            pp.get_by_role("button",name="Váltás erre: "+device_name,exact=True).click()
            expect(pp.locator("#liveOwner")).to_have_text(device_name)
            expect(pp.get_by_role("button",name="Csatlakoztatás",exact=True)).to_be_visible()
            assert len([c for c in calls if c.get("widgetPairAction")])==before_pair
            assert pp.evaluate("localStorage.getItem('hh-profile')")==device_profile
            pp.get_by_role("button",name="Csatlakoztatás",exact=True).click()
            expect(pp.get_by_text("A szerver jóváhagyta",exact=False)).to_be_visible()
            pairs=[c for c in calls if c.get("widgetPairAction")]
            assert len(pairs)==before_pair+1 and pairs[-1]["profile"]==device_profile
            pair_context.close()
        print("PASS widget profile recovery in both directions, separate explicit approval")
        browser.close()
finally:
    server.shutdown()
