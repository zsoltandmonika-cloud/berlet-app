"""Signature folder tree: synthetic folder IDs, profile isolation, and local presentation only."""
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
  page=browser.new_page(viewport={"width":400,"height":867})
  page.goto(base+"/sh9/connect-one/signature-folder-tree.mjs")
  page.set_content("<html><head><meta name='viewport' content='width=device-width, initial-scale=1'><link rel='stylesheet' href='"+base+"/sh9/connect-one/preview.css'></head><body><main class='co-content' id='liveMain'></main></body></html>")
  page.evaluate("""async base=>{
   const {createSignatureFolderTree,folderPreferenceKey}=await import(base+'/sh9/connect-one/signature-folder-tree.mjs');
   window.calls=[];window.opened=[];
   const tree={root:[{folder:'id:Inbox=',name:'Beérkezett üzenetek',unread:1,children:1},{folder:'id:Bank=',name:'Bank',unread:22,children:0}],'id:Inbox=':[{folder:'id:Invoices=',name:'Számlák',unread:0,children:0},{folder:'id:Job=',name:'Állás',unread:3,children:0}]};
   window.mount=async(profile,account='outlook-fixture')=>{
    window.panel?.dispose();document.documentElement.dataset.owner=profile;
    const icon=()=>{const el=document.createElementNS('http://www.w3.org/2000/svg','svg');el.setAttribute('viewBox','0 0 24 24');return el};
    window.panel=createSignatureFolderTree({owner:'fixture-owner',profile,account,storage:localStorage,icon,
     request:async a=>{window.calls.push(a);return {rows:tree[a.parent??'root']??[],complete:true}},
     onOpen:f=>window.opened.push(f.folder),onManage:()=>{}});
    document.getElementById('liveMain').replaceChildren(panel.root);await panel.load();
   };await mount('m');
  }""",base)
  invoice=page.locator('.co-sf-row[data-folder="id:Invoices="]')
  expect(invoice).to_be_visible()
  expect(invoice.locator(".co-sf-count")).to_have_count(0)
  expect(page.locator(".co-sf-tile")).to_have_count(3)
  invoice.click()
  assert page.evaluate("window.opened")==["id:Invoices="]
  page.get_by_role("button",name="Mappanézet szerkesztése",exact=True).click()
  page.get_by_role("button",name="Szerkesztés: Számlák",exact=True).click()
  page.locator(".co-sf-form input[type=text]").fill("Számláim")
  page.locator(".co-sf-form input[type=color]").fill("#aabbcc")
  page.get_by_label("Gyorselérés",exact=True).check()
  page.get_by_label("Mappa elrejtése",exact=True).check()
  page.get_by_role("button",name="Mentés",exact=True).click()
  page.get_by_role("button",name="Mappanézet szerkesztése",exact=True).click()
  expect(invoice).to_have_count(0)
  page.evaluate("mount('m')")
  expect(invoice).to_have_count(0)
  page.get_by_role("button",name="Mappanézet szerkesztése",exact=True).click()
  expect(invoice).to_be_visible()
  expect(invoice).to_have_attribute("aria-label","Számláim")
  assert invoice.evaluate("(el)=>el.style.getPropertyValue('--co-folder-color')")=="#aabbcc"
  page.evaluate("mount('z')")
  expect(invoice).to_have_attribute("aria-label","Számlák")
  page.evaluate("mount('m','second-account')")
  expect(invoice).to_have_attribute("aria-label","Számlák")
  assert page.evaluate("window.calls.every(c=>c.action==='list')")
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
  browser.close()
  print("PASS inline folder navigation, zero counts, local preference persistence, profile/account isolation")
finally:server.shutdown()
