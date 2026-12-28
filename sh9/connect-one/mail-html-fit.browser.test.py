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
Line two</pre><a href="https://example.com/">Order details</a>
<script>parent.postMessage('unsafe','*')</script><iframe src="https://example.com/"></iframe>
<p>END OF MESSAGE</p></td></tr></table></center>"""
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True)
  for width in [320,360,400,480,768,1024]:
   context=browser.new_context(viewport={"width":width,"height":867},is_mobile=width<600,has_touch=width<600)
   context.route("**/*",lambda route:route.continue_() if route.request.url.startswith(base+"/") else route.abort())
   page=context.new_page()
   page.goto(base+"/sh9/connect-one/mail-html-renderer.mjs")
   page.set_content("<html><head><meta name='viewport' content='width=device-width, initial-scale=1'><link rel='stylesheet' href='"+base+"/sh9/connect-one/preview.css'></head><body><main class='co-content' id='liveMain'></main></body></html>")
   result=page.evaluate("""async ({base,fixture,width})=>{
    const {createMailFrame}=await import(base+'/sh9/connect-one/mail-html-renderer.mjs');
    const card=document.createElement('section');card.className='co-mail-detail';
    const body=document.createElement('section');body.className='co-mail-content';
    const r=createMailFrame(fixture);
    body.append(r.frame);card.append(body);document.getElementById('liveMain').append(card);
    return {sandbox:r.frame.getAttribute('sandbox'),links:r.links.length,frameWidth:r.frame.getBoundingClientRect().width,images:r.imagesShown};
   }""",{"base":base,"fixture":fixture,"width":width})
   assert result["sandbox"]=="" and result["links"]==1 and result["images"]==1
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
   context.close()
  browser.close()
  print("PASS mail HTML fit-to-width, 6 viewport sizes, no horizontal clipping, sandbox retained")
finally:
 server.shutdown()
