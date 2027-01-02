import test from 'node:test';
import assert from 'node:assert/strict';
import {senderBrand,senderBrandForDomain,senderBrandForHint} from './sender-brand-v1.mjs';
test('exact supported domains and embedded image only',()=>{
 for(const [address,key] of [['news@aldi.hu','aldi'],['contact@KAPCSOLAT.ALDI.HU','aldi'],['news@allegro.hu','allegro'],['info@ertesitesek.allegro.hu','allegro'],['news@allegro.pl','allegro'],['news@allegro.cz','allegro'],['news@allegro.sk','allegro']]){
  const item=senderBrand(address);
  assert.equal(item?.key,key);
  assert.match(item.src,/^data:image\/webp;base64,UklGR/);
 }
});
test('single Gmail header is parsed without trusting its display name',()=>{
 assert.equal(senderBrand('"ALDI" <news@aldi.hu>',{rawHeader:true})?.key,'aldi');
 assert.equal(senderBrand('Allegro <news@allegro.hu>',{rawHeader:true})?.key,'allegro');
 assert.equal(senderBrand('ALDI <news@unknown.example>',{rawHeader:true}),null);
 assert.equal(senderBrand('ALDI'),null);
 assert.equal(senderBrand('ALDI <news@aldi.hu>'),null);
});
test('unsupported, malformed, deceptive and ambiguous inputs fail closed',()=>{
 for(const raw of ['news@aldi.hu.evil.example','news@notaldi.hu','news@allegro.hu@evil.example','info@ertesitesek.allegro.hu.evil.example','info@fake-ertesitesek.allegro.hu','news@allegro.hu; other@example.com','news@aldi.hu\nBcc: other@example.com','ALDI <news@aldi.hu>, Bad <bad@example.com>','ALDI <news@aldi.hu> extra','news@aldi.hu.','https://aldi.hu','..news@aldi.hu','news..x@aldi.hu','news@аldi.hu',null,{}]){
  assert.equal(senderBrand(raw,{rawHeader:true}),null);
 }
});

test('structured Outlook domain uses exact allowlist only',()=>{
 assert.equal(senderBrandForDomain('ERTESITESEK.ALLEGRO.HU')?.key,'allegro');
 for(const d of ['allegro','Allegro <news@allegro.hu>','ertesitesek.allegro.hu.evil.example','fake-ertesitesek.allegro.hu','allegro.hu.','news@allegro.hu',null,{}])assert.equal(senderBrandForDomain(d),null);
});

test('expanded local brand pack uses exact observed domains and inert SVG data',()=>{
 for(const [domain,key] of [["spotify.com","spotify"],["revolut.com","revolut"],["hirek.rossmann.hu","rossmann"],["akciok.penny.hu","penny"],["news.uaretail.hu","underarmour"]]){
  const brand=senderBrandForDomain(domain.toUpperCase());assert.equal(brand?.key,key);
  assert.equal(senderBrand('news@'+domain)?.key,key);
  assert.ok(brand.src.startsWith('data:image/svg+xml,'));
  const xml=decodeURIComponent(brand.src.split(',')[1]);
  assert.match(xml,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#[0-9A-F]{6}" d="[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+"\/><\/svg>$/);
  assert.equal(senderBrandForDomain(domain+'.evil.example'),null);
  assert.equal(senderBrandForDomain('fake-'+domain),null);
 }
});

 test('manual local candidates use exact published domains and inert assets',()=>{
 for(const [d,key] of [['hm.com','handm'],['duolingo.com','duolingo'],['shein.com','shein']]){
  const brand=senderBrandForDomain(d.toUpperCase());assert.equal(brand?.key,key);assert.equal(senderBrand('news@'+d)?.key,key);
  assert.ok(brand.src.startsWith('data:image/svg+xml,'));
  const xml=decodeURIComponent(brand.src.slice('data:image/svg+xml,'.length));
  if(key==='shein')assert.match(xml,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="\d+" height="\d+" viewBox="[\d.\s-]+"><image width="\d+" height="\d+" href="data:image\/webp;base64,UklGR[A-Za-z0-9+/=]+"\/><\/svg>$/);
  else assert.match(xml,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#[0-9A-F]{6}" d="[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+"\/><\/svg>$/);
  for(const other of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(other),null);
 }
 assert.equal(senderBrandForDomain('sheinnotice.com')?.key,'shein');
 });

 test('manual verified second batch preserves exact domains and safe image types',()=>{
 const n=senderBrandForDomain('notino.hu');assert.equal(n?.key,'notino');assert.match(n.src,/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/);const png=Buffer.from(n.src.split(',')[1],'base64');assert.equal(png.readUInt32BE(16),800);assert.equal(png.readUInt32BE(20),333);
 for(const [d,key,count] of [['shop-c-and-a.com','canda',1],['canda.com','canda',1],['eventim.hu','eventim',8]]){
  const brand=senderBrandForDomain(d.toUpperCase());assert.equal(brand?.key,key);assert.equal(senderBrand('info@'+d)?.key,key);
  assert.ok(brand.src.startsWith('data:image/svg+xml,'));const xml=decodeURIComponent(brand.src.slice('data:image/svg+xml,'.length));
  assert.equal((xml.match(/<path /g)||[]).length,count);
  assert.match(xml,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="[\d.]+" height="[\d.]+" viewBox="[\d.\s]+">(?:<g transform="translate\(-26\.5,-26\.6\)">)?(?:<path fill="#[0-9a-fA-F]{6}" d="[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+"\/>)+(?:<\/g>)?<\/svg>$/);
  for(const other of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(other),null);
 }
 assert.equal(senderBrandForDomain('news.eventim.hu')?.key,'eventim');assert.equal(senderBrandForDomain('news.notino.hu'),null);
 });

 test('manual third batch retains exact domains, verified KiK PNG and inert vectors',()=>{
 const k=senderBrandForDomain('KIK.HU');assert.equal(k?.key,'kik');assert.match(k.src,/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/);const png=Buffer.from(k.src.split(',')[1],'base64');assert.equal(png.readUInt32BE(16),130);assert.equal(png.readUInt32BE(20),130);
 for(const [d,key,paths] of [['sinsay.com','sinsay',5],['expressone.hu','expressone',12]]){
  const b=senderBrandForDomain(d);assert.equal(b?.key,key);assert.ok(b.src.startsWith('data:image/svg+xml,'));const xml=decodeURIComponent(b.src.slice('data:image/svg+xml,'.length));assert.equal((xml.match(/<path /g)||[]).length,paths);
  assert.doesNotMatch(xml,/<(?:script|foreignObject|image|use|style)\b|\b(?:href|on\w+)\s*=|url\(/i);
 }
 for(const [d,key] of [['kik.hu','kik'],['sinsay.com','sinsay'],['expressone.hu','expressone']]){assert.equal(senderBrand('info@'+d)?.key,key);for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null)}
 assert.equal(senderBrandForDomain('reply.kik-textilien.eu')?.key,'kik');assert.equal(senderBrandForDomain('ma.sinsay.com')?.key,'sinsay');
 });

 test('manual fourth batch uses exact official contact domains and original asset dimensions',()=>{
 for(const [d,key,w,h] of [['nutriversum.com','nutriversum',220,100],['gomez.hu','gomez',180,180],['wowtea.eu','wowtea',192,192]]){
  const b=senderBrandForDomain(d.toUpperCase());assert.equal(b?.key,key);assert.match(b.src,/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/);const p=Buffer.from(b.src.split(',')[1],'base64');assert.equal(p.readUInt32BE(16),w);assert.equal(p.readUInt32BE(20),h);
 }
 const p=senderBrandForDomain('parkl.net');assert.equal(p?.key,'parkl');assert.match(decodeURIComponent(p.src.slice('data:image/svg+xml,'.length)),/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="41\.2873" height="56" viewBox="0 0 41\.2873 56"><path fill="#17192F" d="[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+"\/><\/svg>$/);
 for(const [d,key] of [['parkl.net','parkl'],['nutriversum.com','nutriversum'],['gomez.hu','gomez'],['wowtea.eu','wowtea']]){assert.equal(senderBrand('info@'+d)?.key,key);for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null)}
 assert.equal(senderBrandForDomain('newsletter.nutriversum.com')?.key,'nutriversum');
 });

 test('manual fifth batch maps Anybody exact official contact domain',()=>{
 const b=senderBrandForDomain('ANYBODY.HU');assert.equal(b?.key,'anybody');assert.match(b.src,/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/);const p=Buffer.from(b.src.split(',')[1],'base64');assert.equal(p.readUInt32BE(16),1770);assert.equal(p.readUInt32BE(20),220);assert.equal(senderBrand('info@anybody.hu')?.key,'anybody');for(const fake of ['anybody.hu.evil.example','fake-anybody.hu','unverified.anybody.hu','anybody.hu.'])assert.equal(senderBrandForDomain(fake),null);
 });

 test('manual fifth alternative batch preserves original icons and exact contact roots',()=>{
 for(const [d,key] of [['lensmartonline.com','lensmart'],['l-a-b-a.hu','laba']]){
  const b=senderBrandForDomain(d.toUpperCase());assert.equal(b?.key,key);assert.match(b.src,/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/);const p=Buffer.from(b.src.split(',')[1],'base64');assert.equal(p.readUInt32BE(16),180);assert.equal(p.readUInt32BE(20),180);
 }
 for(const [d,key,count] of [['ccc.eu','ccc',3],['simple.hu','simple',2]]){
  const b=senderBrandForDomain(d);assert.equal(b?.key,key);assert.ok(b.src.startsWith('data:image/svg+xml,'));const xml=decodeURIComponent(b.src.slice('data:image/svg+xml,'.length));assert.equal((xml.match(/<path /g)||[]).length,count);
  assert.doesNotMatch(xml,/<(?:script|foreignObject|image|use|style)\b|\b(?:href|on\w+)\s*=/i);const refs=[...xml.matchAll(/url\(([^)]+)\)/g)].map(x=>x[1]);assert.deepEqual(refs,key==='simple'?['#radial-gradient','#radial-gradient-2']:[]);
 }
 for(const [d,key] of [['ccc.eu','ccc'],['simple.hu','simple'],['lensmartonline.com','lensmart'],['l-a-b-a.hu','laba']]){assert.equal(senderBrand('info@'+d)?.key,key);for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null)}
 assert.equal(senderBrandForDomain('klubccc.eu')?.key,'ccc');assert.equal(senderBrandForDomain('gmail.com'),null);
 });

 test('manual sixth batch uses verified original Nature’s Finest PNG and DRK JPEG',()=>{
 const n=senderBrandForDomain('NATURESFINEST.HU');assert.equal(n?.key,'naturesfinest');assert.match(n.src,/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/);const p=Buffer.from(n.src.split(',')[1],'base64');assert.equal(p.readUInt32BE(16),192);assert.equal(p.readUInt32BE(20),192);
 const drk=senderBrandForDomain('DORKO.HU');assert.equal(drk?.key,'dorko');assert.match(drk.src,/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/);const j=Buffer.from(drk.src.split(',')[1],'base64');assert.equal(j.length,6053);assert.equal(j[0],255);assert.equal(j[1],216);assert.equal(j.at(-2),255);assert.equal(j.at(-1),217);
 for(const [d,key] of [['naturesfinest.hu','naturesfinest'],['dorko.hu','dorko']]){assert.equal(senderBrand('info@'+d)?.key,key);for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null)}
 assert.equal(senderBrandForDomain('mprx.hu'),null);assert.equal(senderBrandForDomain('adopraxis.hu'),null);
 });

 test('AdóPraxis matches only its exact corporate product mailbox',()=>{
 const addr='adopraxis@menedzserpraxis.hu';const b=senderBrand(addr);assert.equal(b?.key,'adopraxis');assert.equal(b.match,'mailbox');assert.match(b.src,/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/);const p=Buffer.from(b.src.split(',')[1],'base64');assert.equal(p.readUInt32BE(16),1037);assert.equal(p.readUInt32BE(20),248);
 assert.equal(senderBrand('AdóPraxis <'+addr+'>',{rawHeader:true})?.key,'adopraxis');assert.equal(senderBrand(addr.toUpperCase())?.key,'adopraxis');
 for(const a of ['info@menedzserpraxis.hu','tanacsadas@menedzserpraxis.hu','adopraxis+news@menedzserpraxis.hu','adopraxis@menedzserpraxis.hu.evil.example','adopraxis@mprx.hu','AdóPraxis <fake@evil.example>'])assert.equal(senderBrand(a,{rawHeader:true}),null);
 for(const d of ['menedzserpraxis.hu','mprx.hu','adopraxis.hu'])assert.equal(senderBrandForDomain(d),null);
 });

test('technology brand logos use exact sender domains, no consumer mailbox provider matching',()=>{
 for(const [d,key] of [["linkedin.com","linkedin"],["cs.linkedin.com","linkedin"],["e.linkedin.com","linkedin"],["el.linkedin.com","linkedin"],["accountprotection.microsoft.com","microsoft"],["microsoft.com","microsoft"],["accounts.google.com","google"],["google.com","google"]]){const b=senderBrandForDomain(d);assert.equal(b?.key,key);assert.ok(b.src.startsWith('data:image/svg+xml,'));const xml=decodeURIComponent(b.src.slice('data:image/svg+xml,'.length));assert.equal((xml.match(/<path /g)||[]).length,key==='linkedin'?1:4);assert.doesNotMatch(xml,/<(?:script|foreignObject|image|use|style)\b|\b(?:href|on\w+)\s*=/i);assert.equal(senderBrand('notice@'+d)?.key,key);for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null)}
 for(const d of ['gmail.com','outlook.com','hotmail.com','live.com','msn.com','googlemail.com'])assert.equal(senderBrandForDomain(d),null);
});

 test('observed sender aliases reuse the same local logo; unknown domains remain excluded',()=>{
 for(const [d,key,root] of [["news.eventim.hu","eventim","eventim.hu"],["sheinnotice.com","shein","shein.com"],["ma.sinsay.com","sinsay","sinsay.com"],["message.sinsay.com","sinsay","sinsay.com"],["naturesfinest.si","naturesfinest","naturesfinest.hu"],["klubccc.eu","ccc","ccc.eu"],["newsletter.nutriversum.com","nutriversum","nutriversum.com"],["reply.kik-textilien.eu","kik","kik.hu"]]){
  const b=senderBrandForDomain(d.toUpperCase());assert.equal(b?.key,key);assert.ok(b.src.startsWith('data:image/'));assert.equal(b.src,senderBrandForDomain(root)?.src);
  assert.equal(senderBrand('news@'+d)?.key,key);assert.equal(senderBrand('Brand <news@'+d+'>',{rawHeader:true})?.key,key);
  for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null);
 }
 });

 test('Tesco reuses existing local Shopping asset for exact official contact domains',()=>{
 for(const d of ['tesco.hu','tesco.com']){
 const b=senderBrandForDomain(d);assert.equal(b?.key,'tesco');assert.equal(senderBrand('news@'+d)?.key,'tesco');assert.equal(senderBrand('Tesco <news@'+d+'>',{rawHeader:true})?.key,'tesco');
 assert.match(decodeURIComponent(b.src.slice('data:image/svg+xml,'.length)),/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="\d+" height="\d+" viewBox="[\d.\s-]+"><image width="\d+" height="\d+" href="data:image\/webp;base64,UklGR[A-Za-z0-9+/=]+"\/><\/svg>$/);
 for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null);
 }
 });

 test('Bonprix and 4home exact observed aliases use local source assets',()=>{
 for(const [d,key] of [['em.bonprix.hu','bonprix'],['4home.hu','fourhome']]){
 const b=senderBrandForDomain(d.toUpperCase());assert.equal(b?.key,key);assert.equal(senderBrand('news@'+d)?.key,key);assert.equal(senderBrand('Brand <news@'+d+'>',{rawHeader:true})?.key,key);
 if(key==='bonprix'){const xml=decodeURIComponent(b.src.slice('data:image/svg+xml,'.length));assert.equal((xml.match(/<path /g)||[]).length,8);assert.doesNotMatch(xml,/<(?:script|foreignObject|image|use|style)\b|\b(?:href|on\w+)\s*=|url\(/i)}else{assert.match(b.src,/^data:image\/png;base64,iVBORw0KGgo/);const bytes=Buffer.from(b.src.split(',')[1],'base64');assert.equal(bytes.readUInt32BE(16),80);assert.equal(bytes.readUInt32BE(20),80)}
 for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null);
 }
 });

 test('Lounge by Zalando exact observed domain uses local official app icon',()=>{
 const d='lounge2.zalando.com',b=senderBrandForDomain(d.toUpperCase());assert.equal(b?.key,'lounge');assert.equal(senderBrand('news@'+d)?.key,'lounge');assert.equal(senderBrand('Lounge by Zalando <news@'+d+'>',{rawHeader:true})?.key,'lounge');assert.match(b.src,/^data:image\/png;base64,iVBORw0KGgo/);assert.equal(Buffer.from(b.src.split(',')[1],'base64').length,10793);
 for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.','zalando.com'])assert.equal(senderBrandForDomain(fake),null);
 });

 test('AdóPraxis exact hint requires matching domain; domain alone stays generic',()=>{
 const b=senderBrandForHint('adopraxis','MENEDZSERPRAXIS.HU');assert.equal(b?.key,'adopraxis');assert.equal(b.src,senderBrand('adopraxis@menedzserpraxis.hu').src);assert.equal(senderBrandForDomain('menedzserpraxis.hu'),null);for(const [hint,domain] of [['adopraxis','example.invalid'],['other','menedzserpraxis.hu'],[null,'menedzserpraxis.hu'],['adopraxis',null]])assert.equal(senderBrandForHint(hint,domain),null);
 });


test('pack 05 exact local sender domains and aliases',()=>{
 for(const [d,key] of [["dropbox.com","dropbox"],["em-s.dropbox.com","dropbox"],["insideapple.apple.com","apple"],["mp1.tripadvisor.com","tripadvisor"],["telekom.hu","telekom"],["supabase.com","supabase"],["instantink.hpsmart.com","hp"],["members.netflix.com","netflix"],["tm.openai.com","openai"],["email.openai.com","openai"],["puter.com","puter"],["emails.tesco.hu","tesco"],["email.hm.com","handm"],["reply.hu.shop-canda.com","canda"],["mails.microsoft.com","microsoft"]]){
 const b=senderBrandForDomain(d);assert.equal(b?.key,key,d);assert.equal(senderBrand('news@'+d)?.key,key);assert.equal(senderBrand('Brand <news@'+d+'>',{rawHeader:true})?.key,key);assert.match(b.src,/^data:image\//);
 for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null);
 }
});


test('pack 06 exact domain PNG logos and dimensions',()=>{
 for(const [d,key] of [["info.foodora.hu","foodora"],["email.decathlon.com","decathlon"],["mail.deichmann.hu","deichmann"],["retrojeans.com","retrojeans"],["gofitify.com","fitify"],["puregoldprotein.com","puregold"],["heavytools.com","heavytools"],["hu-news.mail.sweet.tv","sweet"],["gls-hungary.com","gls"]]){
 const b=senderBrandForDomain(d);assert.equal(b?.key,key,d);assert.equal(senderBrand('news@'+d)?.key,key);assert.equal(senderBrand('Brand <news@'+d+'>',{rawHeader:true})?.key,key);assert.match(b.src,/^data:image\/png;base64,iVBORw0KGgo/);const bytes=Buffer.from(b.src.split(',')[1],'base64');assert.equal(bytes.readUInt32BE(16),128);assert.equal(bytes.readUInt32BE(20),128);
 for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null);
 }
});


test('pack 07 and 08 exact domain marks and SimplePay shared logo',()=>{
 for(const [d,key] of [["gerillaoneletrajz.hu","gerilla"],["fittkontroll.hu","fittkontroll"],["divatekszerbolt.hu","divatekszerbolt"],["activefibershake.com","activefibershake"],["napibio.hu","napibio"],["ps-bpo.com","psbpo"],["hireright.com","hireright"],["gevernova.com","gevernova"],["mail.molmove.com","molmove"],["datakepzes.hu","datakepzes"],["formaflow.hu","formaflow"],["ringadance.eu","ringadance"],["kollarkata.hu","kollarkata"],["szerencsejatek.hu","szerencsejatek"],["simplepay.hu","simple"],["simplepay.com","simple"]]){
 const b=senderBrandForDomain(d);assert.equal(b?.key,key,d);assert.equal(senderBrand('news@'+d)?.key,key);assert.equal(senderBrand('Brand <news@'+d+'>',{rawHeader:true})?.key,key);if(key==='simple'){assert.equal(b.src,senderBrandForDomain('simple.hu').src)}else{assert.match(b.src,/^data:image\/png;base64,iVBORw0KGgo/);const bytes=Buffer.from(b.src.split(',')[1],'base64');assert.equal(bytes.readUInt32BE(16),128);assert.equal(bytes.readUInt32BE(20),128)};
 for(const fake of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(fake),null);
 }
});
