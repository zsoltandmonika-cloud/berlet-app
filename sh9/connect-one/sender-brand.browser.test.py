"""Local synthetic avatars only: no real email or remote logo lookup."""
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
   page=browser.new_page(viewport={"width":360,"height":800})
   requests=[]
   page.on("request",lambda req:requests.append(req.url))
   page.route("**/*",lambda route:route.continue_() if route.request.url.startswith(base+"/") else route.abort())
   page.goto(base+"/sh9/connect-one/sender-brand-v1.mjs")
   page.set_content("<html data-owner='"+profile+"'><head><link rel='stylesheet' href='"+base+"/sh9/connect-one/preview.css'></head><body><main id='fixture'></main></body></html>")
   page.evaluate("""async base=>{
    const {attachSenderBrand}=await import(base+'/sh9/connect-one/sender-brand-v1.mjs');
    const root=document.querySelector('#fixture'),row=document.createElement('div');row.className='co-signature-mail-row';root.append(row);
    for(const [id,d] of [["pack08-0","gerillaoneletrajz.hu"],["pack08-1","fittkontroll.hu"],["pack08-2","divatekszerbolt.hu"],["pack08-3","activefibershake.com"],["pack08-4","napibio.hu"],["pack08-5","ps-bpo.com"],["pack08-6","hireright.com"],["pack08-7","gevernova.com"],["pack08-8","mail.molmove.com"],["pack08-9","datakepzes.hu"],["pack08-10","formaflow.hu"],["pack08-11","ringadance.eu"],["pack08-12","kollarkata.hu"],["pack08-13","szerencsejatek.hu"],["pack08-14","simplepay.hu"],["pack08-15","simplepay.com"]]){for(const mode of ['gmail','outlook']){const avatar=document.createElement('span');avatar.id=id+'-'+mode;avatar.className='co-luxury-avatar co-signature-avatar';avatar.textContent='AA';row.append(avatar);attachSenderBrand(avatar,'Brand <news@'+d+'>',mode==='gmail'?{rawHeader:true}:{domain:d});}}
    for(const [id,d] of [["pack06-0","info.foodora.hu"],["pack06-1","email.decathlon.com"],["pack06-2","mail.deichmann.hu"],["pack06-3","retrojeans.com"],["pack06-4","gofitify.com"],["pack06-5","puregoldprotein.com"],["pack06-6","heavytools.com"],["pack06-7","hu-news.mail.sweet.tv"],["pack06-8","gls-hungary.com"]]){for(const mode of ['gmail','outlook']){const avatar=document.createElement('span');avatar.id=id+'-'+mode;avatar.className='co-luxury-avatar co-signature-avatar';avatar.textContent='AA';row.append(avatar);attachSenderBrand(avatar,'Brand <news@'+d+'>',mode==='gmail'?{rawHeader:true}:{domain:d});}}
    for(const [id,d] of [["pack05-0","dropbox.com"],["pack05-1","em-s.dropbox.com"],["pack05-2","insideapple.apple.com"],["pack05-3","mp1.tripadvisor.com"],["pack05-4","telekom.hu"],["pack05-5","supabase.com"],["pack05-6","instantink.hpsmart.com"],["pack05-7","members.netflix.com"],["pack05-8","tm.openai.com"],["pack05-9","email.openai.com"],["pack05-10","puter.com"],["pack05-11","emails.tesco.hu"],["pack05-12","email.hm.com"],["pack05-13","reply.hu.shop-canda.com"],["pack05-14","mails.microsoft.com"]]){for(const mode of ['gmail','outlook']){const avatar=document.createElement('span');avatar.id=id+'-'+mode;avatar.className='co-luxury-avatar co-signature-avatar';avatar.textContent='AA';row.append(avatar);attachSenderBrand(avatar,'Brand <news@'+d+'>',mode==='gmail'?{rawHeader:true}:{domain:d});}}
    for(const [id,domain,brandHint] of [['praxis-hint','menedzserpraxis.hu','adopraxis'],['praxis-nohint','menedzserpraxis.hu',null],['praxis-wrong','example.invalid','adopraxis']]){const avatar=document.createElement('span');avatar.id=id;avatar.className='co-luxury-avatar co-signature-avatar';avatar.textContent='AA';row.append(avatar);attachSenderBrand(avatar,null,{domain,brandHint});}
    for(const mode of ['gmail','outlook']){const avatar=document.createElement('span');avatar.id='lounge-'+mode;avatar.className='co-luxury-avatar co-signature-avatar';avatar.textContent='AA';row.append(avatar);attachSenderBrand(avatar,'Lounge <news@lounge2.zalando.com>',mode==='gmail'?{rawHeader:true}:{domain:'lounge2.zalando.com'});}
    for(const [id,d] of [['bonprix','em.bonprix.hu'],['fourhome','4home.hu']]){for(const mode of ['gmail','outlook']){const avatar=document.createElement('span');avatar.id=id+'-'+mode;avatar.className='co-luxury-avatar co-signature-avatar';avatar.textContent='AA';row.append(avatar);attachSenderBrand(avatar,'Brand <news@'+d+'>',mode==='gmail'?{rawHeader:true}:{domain:d});}}
    for(const [id,address,options] of [['tesco-gmail','Tesco <news@tesco.hu>',{rawHeader:true}],['tesco-outlook','Tesco',{domain:'tesco.com'}]]){const avatar=document.createElement('span');avatar.id=id;avatar.className='co-luxury-avatar co-signature-avatar';avatar.textContent='AA';row.append(avatar);attachSenderBrand(avatar,address,options);}
    for(const [id,address,cls] of [['known','News <news@aldi.hu>','co-luxury-avatar co-signature-avatar'],['unknown','ALDI <news@evil.example>','co-luxury-avatar co-signature-avatar'],['detail','info@ertesitesek.allegro.hu','co-mail-sender-avatar'],['outlook','Allegro','co-luxury-avatar co-signature-avatar'],['broken','news@aldi.hu','co-luxury-mail-avatar'],["spotify","news@spotify.com","co-luxury-avatar co-signature-avatar"],["revolut","news@revolut.com","co-luxury-avatar co-signature-avatar"],["rossmann","news@hirek.rossmann.hu","co-luxury-avatar co-signature-avatar"],["penny","news@akciok.penny.hu","co-luxury-avatar co-signature-avatar"],["underarmour","news@news.uaretail.hu","co-luxury-avatar co-signature-avatar"],["handm","news@hm.com","co-luxury-avatar co-signature-avatar"],["duolingo","news@duolingo.com","co-luxury-avatar co-signature-avatar"],["shein","news@shein.com","co-luxury-avatar co-signature-avatar"],["notino","news@notino.hu","co-luxury-avatar co-signature-avatar"],["canda","news@shop-c-and-a.com","co-luxury-avatar co-signature-avatar"],["eventim","news@eventim.hu","co-luxury-avatar co-signature-avatar"],["kik","info@kik.hu","co-luxury-avatar co-signature-avatar"],["sinsay","news@sinsay.com","co-luxury-avatar co-signature-avatar"],["expressone","info@expressone.hu","co-luxury-avatar co-signature-avatar"],["parkl","info@parkl.net","co-luxury-avatar co-signature-avatar"],["nutriversum","info@nutriversum.com","co-luxury-avatar co-signature-avatar"],["gomez","info@gomez.hu","co-luxury-avatar co-signature-avatar"],["wowtea","info@wowtea.eu","co-luxury-avatar co-signature-avatar"],["anybody","info@anybody.hu","co-luxury-avatar co-signature-avatar"],["ccc","info@ccc.eu","co-luxury-avatar co-signature-avatar"],["simple","info@simple.hu","co-luxury-avatar co-signature-avatar"],["lensmart","info@lensmartonline.com","co-luxury-avatar co-signature-avatar"],["laba","info@l-a-b-a.hu","co-luxury-avatar co-signature-avatar"],["naturesfinest","info@naturesfinest.hu","co-luxury-avatar co-signature-avatar"],["dorko","info@dorko.hu","co-luxury-avatar co-signature-avatar"],["adopraxis","adopraxis@menedzserpraxis.hu","co-mail-sender-avatar"],["praxisother","info@menedzserpraxis.hu","co-luxury-avatar co-signature-avatar"],["linkedin","notice@e.linkedin.com","co-luxury-avatar co-signature-avatar"],["microsoft","notice@accountprotection.microsoft.com","co-luxury-avatar co-signature-avatar"],["google","notice@accounts.google.com","co-luxury-avatar co-signature-avatar"],["consumer","user@gmail.com","co-luxury-avatar co-signature-avatar"],["alias0","Brand <news@news.eventim.hu>","co-luxury-avatar co-signature-avatar"],["aliasdomain0","Brand","co-luxury-avatar co-signature-avatar"],["alias1","Brand <news@sheinnotice.com>","co-luxury-avatar co-signature-avatar"],["aliasdomain1","Brand","co-luxury-avatar co-signature-avatar"],["alias2","Brand <news@ma.sinsay.com>","co-luxury-avatar co-signature-avatar"],["aliasdomain2","Brand","co-luxury-avatar co-signature-avatar"],["alias3","Brand <news@message.sinsay.com>","co-luxury-avatar co-signature-avatar"],["aliasdomain3","Brand","co-luxury-avatar co-signature-avatar"],["alias4","Brand <news@naturesfinest.si>","co-luxury-avatar co-signature-avatar"],["aliasdomain4","Brand","co-luxury-avatar co-signature-avatar"],["alias5","Brand <news@klubccc.eu>","co-luxury-avatar co-signature-avatar"],["aliasdomain5","Brand","co-luxury-avatar co-signature-avatar"],["alias6","Brand <news@newsletter.nutriversum.com>","co-luxury-avatar co-signature-avatar"],["aliasdomain6","Brand","co-luxury-avatar co-signature-avatar"],["alias7","Brand <news@reply.kik-textilien.eu>","co-luxury-avatar co-signature-avatar"],["aliasdomain7","Brand","co-luxury-avatar co-signature-avatar"]]){
     const avatar=document.createElement('span');avatar.id=id;avatar.className=cls;avatar.textContent='AA';row.append(avatar);
     attachSenderBrand(avatar,address,id==='outlook'?{domain:'ertesitesek.allegro.hu'}:id.startsWith('aliasdomain')?{domain:["news.eventim.hu","sheinnotice.com","ma.sinsay.com","message.sinsay.com","naturesfinest.si","klubccc.eu","newsletter.nutriversum.com","reply.kik-textilien.eu"][Number(id.slice(11))]}:{rawHeader:true});
     if(id==='broken')avatar.querySelector('img').dispatchEvent(new Event('error'));
    }
   }""",base)
   for id in ["known","detail","outlook"]:
    expect(page.locator("#"+id+" img")).to_be_visible()
    assert page.locator("#"+id+" img").evaluate("i=>i.naturalWidth>0 && i.src.startsWith('data:image/webp;base64,')")
    assert page.locator("#"+id+" img").evaluate("i=>{const a=i.parentElement.getBoundingClientRect(),b=i.getBoundingClientRect();return b.width<=a.width+1&&b.height<=a.height+1&&getComputedStyle(i).objectFit==='contain'}")
   for id in ["spotify","revolut","rossmann","penny","underarmour","handm","duolingo","shein","notino","canda","eventim","kik","sinsay","expressone","parkl","nutriversum","gomez","wowtea","anybody","ccc","simple","lensmart","laba","naturesfinest","dorko","adopraxis","linkedin","microsoft","google"]:
    expect(page.locator("#"+id+" img")).to_be_visible()
    assert page.locator("#"+id+" img").evaluate("(i,prefix)=>i.naturalWidth>0 && i.naturalHeight>0 && i.src.startsWith(prefix) && getComputedStyle(i).objectFit==='contain'", "data:image/jpeg;base64," if id=="dorko" else "data:image/png;base64," if id in ("notino","kik","nutriversum","gomez","wowtea","anybody","lensmart","laba","naturesfinest","adopraxis") else "data:image/svg+xml,")
    if id!="adopraxis":assert page.locator("#"+id).bounding_box()["width"]==page.locator("#unknown").bounding_box()["width"]
   for i in range(8):
    for id in (f"alias{i}",f"aliasdomain{i}"):
     expect(page.locator("#"+id+" img")).to_be_visible()
     assert page.locator("#"+id+" img").evaluate("i=>i.naturalWidth>0 && i.src.startsWith('data:image/') && getComputedStyle(i).objectFit==='contain'")
   for id in ("tesco-gmail","tesco-outlook"):
    expect(page.locator("#"+id+" img")).to_be_visible()
    assert page.locator("#"+id+" img").evaluate("i=>i.naturalWidth>0 && i.src.startsWith('data:image/svg+xml,') && getComputedStyle(i).objectFit==='contain'")
   for id in ("bonprix-gmail","bonprix-outlook","fourhome-gmail","fourhome-outlook"):
    expect(page.locator("#"+id+" img")).to_be_visible()
    assert page.locator("#"+id+" img").evaluate("i=>i.naturalWidth>0 && i.src.startsWith('data:image/') && getComputedStyle(i).objectFit==='contain'")
   for id in ("lounge-gmail","lounge-outlook"):
    expect(page.locator("#"+id+" img")).to_be_visible()
    assert page.locator("#"+id+" img").evaluate("i=>i.naturalWidth>0 && i.src.startsWith('data:image/png;base64,') && getComputedStyle(i).objectFit==='contain'")
   expect(page.locator("#praxis-hint img")).to_be_visible()
   assert page.locator("#praxis-hint img").evaluate("i=>i.naturalWidth>0 && i.src.startsWith('data:image/png;base64,')")
   for id in ("praxis-nohint","praxis-wrong"):
    expect(page.locator("#"+id+" img")).to_have_count(0)
   expect(page.locator("#praxisother img")).to_have_count(0)
   expect(page.locator("#consumer img")).to_have_count(0)
   expect(page.locator("#unknown")).to_have_text("AA")
   expect(page.locator("#unknown img")).to_have_count(0)
   expect(page.locator("#broken")).to_have_text("AA")
   for i in range(15):
    for mode in ("gmail","outlook"):
     img=page.locator("#pack05-"+str(i)+"-"+mode+" img")
     expect(img).to_be_visible()
     assert img.evaluate("i=>i.naturalWidth>0 && i.src.startsWith('data:image/') && getComputedStyle(i).objectFit==='contain'")
   for i in range(9):
    for mode in ("gmail","outlook"):
     img=page.locator("#pack06-"+str(i)+"-"+mode+" img")
     expect(img).to_be_visible()
     assert img.evaluate("i=>i.naturalWidth===128 && i.naturalHeight===128 && i.src.startsWith('data:image/png;base64,') && getComputedStyle(i).objectFit==='contain'")
   for i in range(16):
    for mode in ("gmail","outlook"):
     img=page.locator("#pack08-"+str(i)+"-"+mode+" img")
     expect(img).to_be_visible()
     assert img.evaluate("i=>i.naturalWidth>0 && i.src.startsWith('data:image/') && getComputedStyle(i).objectFit==='contain'")
   expect(page.locator("#broken img")).to_have_count(0)
   assert page.locator("#known").bounding_box()["width"]==page.locator("#unknown").bounding_box()["width"]
   assert all(url.startswith(base+"/") or url.startswith("data:") for url in requests),requests
   page.close()
  browser.close()
  print("PASS local sender logos, both profiles, circle fit and monogram fallback")
finally:server.shutdown()
