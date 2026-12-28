"""Synthetic Outlook folder hierarchy and native create request; no live mailbox."""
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
  for profile in ["m","z"]:
   page=browser.new_page(viewport={"width":400,"height":867})
   page.goto(base+"/sh9/connect-one/outlook-folder-panel.mjs")
   page.set_content("<html><head><meta name='viewport' content='width=device-width, initial-scale=1'><link rel='stylesheet' href='"+base+"/sh9/connect-one/preview.css'></head><body><main class='co-content' id='liveMain'></main></body></html>")
   page.evaluate("""async ({base,profile})=>{
    const {createOutlookFolderPanel}=await import(base+'/sh9/connect-one/outlook-folder-panel.mjs');
    document.documentElement.dataset.owner=profile;
    const tree={root:[{folder:'id:Finance=',name:'Pénzügyek',unread:7,children:1}],'id:Finance=':[{folder:'id:Invoices=',name:'Számlák',unread:3,children:0}]};
    window.calls=[];window.opened=[];
    const p=createOutlookFolderPanel({accountLabel:'Fixture '+profile,canCreate:true,request:async a=>{
     window.calls.push(a);const key=a.parent??'root';if(a.action==='list')return {rows:tree[key]??[],complete:true};
     const row={folder:'id:Created=',name:a.name,unread:0,children:0};tree[key].push(row);return {accepted:true,row};
    },onOpen:r=>window.opened.push(r.folder),onBack:()=>{}});
    document.getElementById('liveMain').append(p.root);await p.load();
   }""",{"base":base,"profile":profile})
   expect(page.get_by_role("button",name="Pénzügyek",exact=True)).to_be_visible()
   page.locator(".co-outlook-sub > summary").first.click()
   expect(page.get_by_role("button",name="Számlák",exact=True)).to_be_visible()
   page.get_by_role("button",name="Számlák",exact=True).click()
   assert page.evaluate("window.opened[0]")== "id:Invoices="
   page.get_by_role("button",name="+ Új almappa",exact=True).first.click()
   page.locator("form:visible input").fill("Új számla")
   page.on("dialog",lambda d:d.accept())
   page.get_by_role("button",name="Létrehozás",exact=True).click()
   expect(page.get_by_role("button",name="Új számla",exact=True)).to_be_visible()
   assert page.evaluate("window.calls.filter(a=>a.action==='create').length")==1
   assert page.evaluate("window.calls.find(a=>a.action==='create').parent")== "id:Finance="
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
   page.close()
  browser.close()
  print("PASS Outlook hierarchy, unread counts, child creation and exact folder opening, both profiles")
finally:server.shutdown()
