"""Synthetic Mail history and attachment UI, no live messages or accounts."""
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
  for profile in ["z","m"]:
   page=browser.new_page(viewport={"width":400,"height":867})
   page.goto(base+"/sh9/connect-one/mail-compose.mjs")
   page.set_content("<html><head><meta name='viewport' content='width=device-width, initial-scale=1'><link rel='stylesheet' href='"+base+"/sh9/connect-one/preview.css'></head><body><main id='liveMain' class='co-content'></main></body></html>")
   page.evaluate("""async ({base,profile})=>{
     // Simulate Android visual viewport shrink without changing the layout viewport.
     const viewport=new EventTarget();
     Object.assign(viewport,{width:400,height:867,offsetTop:0,scale:1});
     Object.defineProperty(window,'visualViewport',{value:viewport,configurable:true});
     window.keyboardHeight=h=>{viewport.height=h;viewport.dispatchEvent(new Event('resize'))};
     const {createMailComposer}=await import(base+'/sh9/connect-one/mail-compose.mjs');
     const now=Date.now()-1000,account={profile,provider:'gmail',connectionId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',status:'active'};
     window.calls=0;window.sent=[];window.clears=0;window.drafts=[];
     const a={email:'agnes@example.com',name:'Ágnes'},b={email:'bela@example.com',name:'Béla'};
     const root=createMailComposer({action:'send',provider:'gmail',accountLabel:'Fixture',fullCompose:true,
      historyScope:{profile,ownerId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sessionId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',accounts:[account]},
      loadHistory:async()=>{window.calls++;return {complete:true,rows:[{...a,lastUsedAt:now,count:3},{...b,lastUsedAt:now,count:2}],groups:[{members:[a,b],lastUsedAt:now,count:2}]}},
      onClearHistory:()=>window.clears++,onCancel:()=>{},onSaveDraft:async x=>{window.drafts.push(x);return {accepted:true,action:'draft-create',draftId:'r-123'}},onSubmit:async x=>{window.sent.push(x);return {accepted:true,action:'send'}}});
     document.documentElement.dataset.owner=profile;document.getElementById('liveMain').append(root);
   }""",{"base":base,"profile":profile})
   page.locator('input[name=to]').fill("a")
   expect(page.locator(".co-mail-recipient-history")).to_have_attribute("data-recipient-field","to")
   assert page.locator("label:has(input[name=to]) + .co-mail-recipient-history").count()==1
   page.locator('[data-recipient-email="agnes@example.com"]').click()
   expect(page.locator('input[name=to]')).to_have_value("agnes@example.com; ")
   page.locator('input[name=cc]').fill("b")
   expect(page.locator(".co-mail-recipient-history")).to_have_attribute("data-recipient-field","cc")
   assert page.locator("label:has(input[name=cc]) + .co-mail-recipient-history").count()==1
   expect(page.locator('[data-recipient-email="bela@example.com"]')).to_be_visible()
   page.locator('input[name=cc]').fill("")
   page.locator('input[name=bcc]').fill("bela")
   assert page.locator("label:has(input[name=bcc]) + .co-mail-recipient-history").count()==1
   page.evaluate("window.keyboardHeight(420)")
   expect(page.locator("#liveMain")).to_have_attribute("data-recipient-keyboard","true")
   expect(page.locator(".co-mail-recipient-history")).to_have_attribute("data-keyboard-visible","true")
   page.wait_for_function("""()=>{
    const input=document.querySelector('input[name=bcc]').getBoundingClientRect();
    const row=document.querySelector('[data-recipient-email="bela@example.com"]').getBoundingClientRect();
    return input.top>=0&&input.bottom<=420&&row.top>=input.bottom&&row.bottom<=420;
   }""")
   page.locator('[data-recipient-email="bela@example.com"]').click()
   page.evaluate("window.keyboardHeight(867)")
   expect(page.locator("#liveMain")).not_to_have_attribute("data-recipient-keyboard","true")
   expect(page.locator('input[name=bcc]')).to_have_value("bela@example.com; ")
   expect(page.locator('[data-recipient-email="agnes@example.com"]')).to_have_count(0)
   page.locator('input[name=subject]').focus()
   expect(page.locator(".co-mail-recipient-history")).to_be_hidden()
   expect(page.locator("#liveMain")).not_to_have_attribute("data-recipient-keyboard","true")
   page.locator('input[name=bcc]').focus()
   expect(page.locator(".co-mail-recipient-history")).to_be_visible()
   page.get_by_role("button",name="Javaslatok törlése",exact=True).click()
   assert page.evaluate("window.clears===1 && window.calls===1 && window.sent.length===0")
   page.locator('input[type=file]').set_input_files({"name":"fixture.pdf","mimeType":"application/pdf","buffer":b"abc"})
   expect(page.locator(".co-mail-attachment-row")).to_contain_text("fixture.pdf")
   page.locator('input[name=subject]').fill("Fixture")
   page.locator('textarea[name=body]').fill("Hello")
   expect(page.locator(".co-compose-confirm")).to_have_count(0)
   send=page.get_by_role("button",name="Küldés",exact=True)
   expect(send).to_be_enabled()
   page.locator("input[name=cc]").fill("invalid")
   expect(send).to_be_disabled()
   page.locator("input[name=cc]").fill("")
   expect(send).to_be_enabled()
   page.locator(".co-compose-fields").evaluate("form=>form.requestSubmit()")
   assert page.evaluate("window.sent.length===0")
   send.scroll_into_view_if_needed();send.click()
   page.wait_for_function("window.sent.length===1")
   sent=page.evaluate("window.sent[0]")
   assert sent["to"]==["agnes@example.com"] and sent["bcc"]==["bela@example.com"] and sent["attachments"][0]["contentBytes"]=="YWJj"
   page.close()
  page=browser.new_page(viewport={"width":400,"height":867})
  page.goto(base+"/sh9/connect-one/mail-compose.mjs")
  page.set_content("<main id='liveMain'></main>")
  page.evaluate("""async base=>{
   const {createMailComposer}=await import(base+'/sh9/connect-one/mail-compose.mjs');
   window.saved=[];window.sends=0;
   document.getElementById('liveMain').append(createMailComposer({action:'send',fullCompose:true,accountLabel:'Fixture',onCancel:()=>{},onSubmit:async()=>{window.sends++},onSaveDraft:async p=>{window.saved.push(p);return {accepted:true,action:'draft-create',draftId:'r-123'}}}));
  }""",base)
  page.on("dialog",lambda d:d.accept())
  page.locator('input[name=subject]').fill("Draft fixture")
  page.get_by_role("button",name="Piszkozat mentése",exact=True).click()
  page.wait_for_function("window.saved.length===1")
  assert page.evaluate("window.sends===0 && window.saved[0].action==='draft-create' && window.saved[0].to.length===0")
  expect(page.get_by_role("button",name="Piszkozat mentése",exact=True)).to_be_disabled()
  page.close()
  browser.close()
  print("PASS Mail recipient suggestion, explicit To/BCC selection, clear and binary file picker, both profiles")
finally:server.shutdown()
