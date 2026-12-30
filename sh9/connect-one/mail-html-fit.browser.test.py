"""Synthetic responsive mail rendering; never load a personal email."""
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
# Synthetic fixed desktop widths, nested tables, oversized cell and padding,
# long order ID/URL, images and unsafe active content.
fixture="""<center><table width="800" style="width:800px;min-width:800px">
<tr><td style="width:800px;padding:24px;text-align:center">
<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" width="720" height="100">
<h2>Order confirmation</h2><p>Thank you for your order. Please see the details below.</p>
<table width="760" style="width:760px;min-width:760px"><tr>
<td width="380" style="width:380px;min-width:380px;white-space:nowrap;padding:50px">Billing<br>Example address with a long line</td>
<td width="380" style="width:380px">Delivery<br>Payment method</td>
</tr></table><div style="width:1200px;min-width:1200px">ORDER_ID_"""+"X"*140+"""</div>
<pre>Line one
Line two</pre><a href="https://example.com/" target="_top" onclick="parent.postMessage('unsafe-click','*')">Order details</a>
<p>Tracking: https://example.com/track?q=1&amp;x=2.</p>
<a href="javascript:alert(1)">Unsafe script</a><a href="data:text/html,unsafe">Unsafe data</a>
<a href="https://user:pass@example.com/">Unsafe credentials</a><a href="//example.com/">Unsafe relative</a>
<script>parent.postMessage('unsafe','*')</script><iframe src="https://example.com/"></iframe>
<p>END OF MESSAGE</p></td></tr></table></center>"""
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True)
  for width in [320,360,400,480,768,1024]:
   context=browser.new_context(viewport={"width":width,"height":867},is_mobile=width<600,has_touch=width<600)
   def route_fixture(route):
    if route.request.url.startswith(base+"/"):
     route.continue_()
    elif route.request.url=="https://example.com/" and route.request.is_navigation_request():
     route.fulfill(status=200,content_type="text/html",body="<html><title>Synthetic destination</title><p>Destination opened</p></html>")
    else:
     route.abort()
   context.route("**/*",route_fixture)
   page=context.new_page()
   page.goto(base+"/sh9/connect-one/mail-html-renderer.mjs")
   page.set_content("<html><head><meta name='viewport' content='width=device-width, initial-scale=1'><link rel='stylesheet' href='"+base+"/sh9/connect-one/preview.css'></head><body><main class='co-content' id='liveMain'></main></body></html>")
   result=page.evaluate("""async ({base,fixture,width})=>{
    const {createMailFrame}=await import(base+'/sh9/connect-one/mail-html-renderer.mjs');
    const {createMailReaderFocus}=await import(base+'/sh9/connect-one/mail-reader-focus.mjs');
    const card=document.createElement('article');card.className='co-mail-detail';
    const top=document.createElement('div');top.className='co-mail-detail-topbar';top.append(createMailReaderFocus(card));
    const heading=document.createElement('header');heading.className='co-mail-detail-heading';heading.textContent='Synthetic subject';
    card.append(top,heading);
    const body=document.createElement('section');body.className='co-mail-content';
    const r=createMailFrame(fixture);
    body.append(r.frame);card.append(body);document.getElementById('liveMain').append(card);
    window.fixtureMailFrame=r.frame;
    return {sandbox:r.frame.getAttribute('sandbox'),links:r.links.length,frameWidth:r.frame.getBoundingClientRect().width,images:r.imagesShown};
   }""",{"base":base,"fixture":fixture,"width":width})
   assert result["sandbox"]=="allow-popups allow-popups-to-escape-sandbox" and result["links"]==2 and result["images"]==1
   frame=page.frame_locator("iframe.co-mail-frame")
   frame.get_by_text("END OF MESSAGE",exact=True).wait_for(state="attached")
   measured=frame.locator("body").evaluate("""body=>{
     const root=body.ownerDocument.documentElement;
     const boxes=[...body.querySelectorAll('table,td,th,img,div,p,pre,h2')].map(e=>e.getBoundingClientRect());
     return {viewport:root.clientWidth,scroll:Math.max(root.scrollWidth,body.scrollWidth),maxRight:Math.max(...boxes.map(b=>b.right)),minLeft:Math.min(...boxes.map(b=>b.left)),text:body.textContent};
   }""")
   assert "END OF MESSAGE" in measured["text"] and "Billing" in measured["text"] and "Delivery" in measured["text"]
   assert "parent.postMessage" not in measured["text"]
   assert measured["scroll"]<=measured["viewport"]+2,(width,measured)
   assert measured["maxRight"]<=measured["viewport"]+2 and measured["minLeft"]>=-1,(width,measured)
   assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
   assert page.locator("iframe.co-mail-frame").evaluate("f=>f.contentDocument===null")
   link=frame.get_by_role("link",name="Order details")
   assert link.get_attribute("href")=="https://example.com/"
   assert link.get_attribute("target")=="_blank"
   assert set(link.get_attribute("rel").split())=={"noopener","noreferrer"}
   assert link.get_attribute("referrerpolicy")=="no-referrer"
   assert link.get_attribute("onclick") is None
   assert frame.locator("a[href]").count()==2
   assert frame.get_by_role("link",name="https://example.com/track?q=1&x=2").get_attribute("href")=="https://example.com/track?q=1&x=2"
   assert frame.get_by_role("link",name="Unsafe script").count()==0
   assert frame.get_by_role("link",name="Unsafe data").count()==0
   assert frame.get_by_role("link",name="Unsafe credentials").count()==0
   assert frame.get_by_role("link",name="Unsafe relative").count()==0
   if width in (320,1024):
    original_url=page.url
    with context.expect_page() as popup_info:
     link.click()
    popup=popup_info.value
    popup.wait_for_load_state("domcontentloaded")
    assert popup.url=="https://example.com/" and popup.title()=="Synthetic destination"
    assert popup.evaluate("window.opener===null && document.referrer===''")
    assert page.url==original_url
    assert page.locator("iframe.co-mail-frame").evaluate("f=>f.contentDocument===null")
    popup.close()
   toggle=page.locator(".co-mail-focus-toggle")
   assert toggle.get_attribute("aria-pressed")=="false"
   assert page.locator(".co-mail-detail-heading").is_visible()
   frame_handle=page.locator("iframe.co-mail-frame").element_handle()
   for _ in range(2):
    toggle.click()
    assert toggle.get_attribute("aria-pressed")=="true"
    assert toggle.get_attribute("aria-label")=="Normál nézet"
    assert not page.locator(".co-mail-detail-heading").is_visible()
    assert page.evaluate("document.querySelector('iframe.co-mail-frame')===window.fixtureMailFrame")
    assert frame.get_by_role("link",name="Order details").get_attribute("href")=="https://example.com/"
    assert page.locator("iframe.co-mail-frame").evaluate("f=>f.contentDocument===null")
    toggle.click()
    assert toggle.get_attribute("aria-pressed")=="false"
    assert page.locator(".co-mail-detail-heading").is_visible()
    assert page.evaluate("document.querySelector('iframe.co-mail-frame')===window.fixtureMailFrame")
   assert frame_handle.evaluate("f=>f.isConnected")
   plain_text="Hello https://example.com/a?x=1&y=2.\nUnsafe javascript:alert(1) and https://user:pass@example.com/."
   plain=page.evaluate("""async ({base,text})=>{
    const {createPlainMailBody}=await import(base+'/sh9/connect-one/mail-html-renderer.mjs');
    const pre=createPlainMailBody(text);return {text:pre.textContent,links:[...pre.querySelectorAll('a')].map(a=>({href:a.href,target:a.target,rel:a.rel}))};
   }""",{"base":base,"text":plain_text})
   assert plain["text"]==plain_text
   assert plain["links"]==[{"href":"https://example.com/a?x=1&y=2","target":"_blank","rel":"noopener noreferrer"}]
   context.close()
  browser.close()
  print("PASS mail HTML fit-to-width, 6 viewport sizes, safe clickable HTTPS links, isolated popup and plain text")
finally:
 server.shutdown()
