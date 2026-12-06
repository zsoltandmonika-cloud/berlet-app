/* Medication content-first view, using existing private reference and editor.
 * No medical database writes, dosage inference or reminder changes. Exact public image URLs only.
 * ?hhmedcontent=0 restores original action cards. */
(function(w,d){
 'use strict';
 function clean(x){return typeof x==='string'?x.trim():''}
 function list(payload,owner){var a=payload&&payload.profiles&&payload.profiles[owner]&&payload.profiles[owner].medications;return Array.isArray(a)?a:[]}
 function identity(row){if(row.dataset.hhPrivateMed==='1'&&row.dataset.hhMedId)return {id:row.dataset.hhMedId,private:true};
  var m=(row.getAttribute('onclick')||'').match(/^\s*openHrDetail\(\s*(['"])medication\1\s*,\s*(['"])([^'"]+)\2\s*\)\s*;?\s*$/);return m?{id:m[3],private:false}:null;}
 function resolve(payload,owner,key,name){
  if(!['zsolt','monika'].includes(owner)||!key)return null;
  var a=list(payload,owner);
  if(key.private){var hits=a.filter(function(x){return x&&String(x.id)===key.id&&clean(x.name)===clean(name)});return hits.length===1?hits[0]:null;}
  // v126 full-migration row; v111 may instead use an imported local-vault ID.
  // Both are read-only and restricted to the active legacy profile.
  if(owner!=='zsolt')return null;
  if(key.id==='med-zsolt-tolura'&&name==='Tolura')
   return {name:name,strength:'40 mg',dosageForm:'tabletta',legacy:true};
  var imported=a.filter(function(x){return x&&String(x.id)===key.id&&clean(x.title||x.name||x.label)===clean(name)});
  if(imported.length!==1)return null;
  var item=imported[0];
  // Use only recorded presentation fields. Never treat the prescribed dose as the strength.
  return {name:clean(item.name)||clean(name),displayName:clean(name),strength:clean(item.strength),
   dosageForm:clean(item.dosageForm||item.form),activeIngredient:clean(item.activeIngredient),
   purpose:clean(item.purpose),benefit:clean(item.benefit),caution:clean(item.caution),note:clean(item.note),
   status:clean(item.status),legacy:true};
 }
 // Public EMA product information, not a personal treatment recommendation.
 function publicReference(record){if(officialLink(record)!=='https://ogyei.gov.hu/gyogyszeradatbazis&action=show_details&item=57705')return null;
  return {activeIngredient:'telmizartán',purpose:'Felnőttek magas vérnyomásának kezelésére szolgáló készítmény.',benefit:'Az angiotenzin II hatásának gátlásával segíti az erek ellazulását és a vérnyomás csökkentését.',caution:'A személyre szabott adagolást az orvos határozza meg. A készítmény teljes alkalmazási és biztonsági információja a hivatalos betegtájékoztatóban található.',source:'https://www.ema.europa.eu/en/medicines/human/EPAR/tolura',leaflet:'https://www.ema.europa.eu/hu/documents/product-information/tolura-epar-product-information_hu.pdf'};
 }
 function productQuery(record){var name=clean(record&&record.name),strength=clean(record&&record.strength);if(!name)return '';return name+(strength&&!name.includes(strength)?' '+strength:'');}
 // Public product registry entries only, never household/profile associations.
 // Sources: official indexed product detail headings, checked 2026-12-06.
 // Match exact brand + strength; no fuzzy matching or ingredient substitution.
 var officialProducts=[
  {name:'Concor Cor',strength:'2.5 mg',form:'filmtabletta',id:'18957'},
  {name:'Forxiga',strength:'10 mg',form:'filmtabletta',id:'90054'},
  {name:'Inspra',strength:'25 mg',form:'filmtabletta',id:'24043'},
  {name:'Entresto',strength:'24 mg/26 mg',form:'filmtabletta',id:'144008'},
  {name:'Rozuva-Teva',strength:'10 mg',form:'filmtabletta',id:'130778'},
  {name:'Tolura',strength:'40 mg',form:'tabletta',id:'57705'},
  // Manufacturer-published exact official oral product links; form required.
  {name:'Noacid',strength:'20 mg',form:'gyomornedv-ellenálló tabletta',id:'27148',requireForm:true},
  {name:'Noacid',strength:'40 mg',form:'gyomornedv-ellenálló tabletta',id:'27149',requireForm:true},
  // Different forms exist at the same strength. Require explicit form.
  {name:'Aerius',strength:'5 mg',form:'filmtabletta',id:'29873',requireForm:true},
  {name:'Aerius',strength:'5 mg',form:'belsőleges liofilizátum',id:'29872',requireForm:true}
 ];
 function canon(s){return clean(s).normalize('NFKC').toLowerCase().replace(/(\d),(\d)/g,'$1.$2').replace(/\s*\/\s*/g,'/').replace(/(\d)\s*mg\b/g,'$1 mg').replace(/(\d)\/(\d+(?:\.\d+)?) mg\b/g,'$1 mg/$2 mg').replace(/\s+/g,' ').trim()}
 function officialLink(record){
  var name=canon(record&&record.name),strength=canon(record&&record.strength),form=canon(record&&(record.dosageForm||record.form));
  var hits=officialProducts.filter(function(x){
   var brand=canon(x.name),power=canon(x.strength),kind=canon(x.form);
   var base=brand+' '+power,full=base+' '+kind;
   if(strength&&strength!==power)return false;
   if(form&&form!==kind)return false;
   if(x.requireForm&&name!==full&&form!==kind)return false;
   return name===full||name===base||name===brand&&strength===power||name===brand+' '+kind&&strength===power;
  });
  return hits.length===1?'https://ogyei.gov.hu/gyogyszeradatbazis&action=show_details&item='+hits[0].id:'';
 }
 function productLinks(record){var query=productQuery(record),official=officialLink(record);return {official:official,officialSearch:!official&&query?'https://www.google.com/search?q='+encodeURIComponent('site:ogyei.gov.hu/gyogyszeradatbazis "'+query+'"'):'',images:query?'https://www.google.com/search?tbm=isch&q='+encodeURIComponent(query+' gyógyszer csomagolás'):'',info:query?'https://www.google.com/search?q='+encodeURIComponent(query+' betegtájékoztató') :''};}
 // Photos are local, explicitly selected by the user, and bound to an exact
 // product identity (not a dose/schedule). Automatic public reference packshots are separate.
 function photoIdentity(record){
  var link=officialLink(record);
  if(link)return 'registry:'+link.split('item=')[1];
  var name=canon(record&&record.name),strength=canon(record&&record.strength),form=canon(record&&(record.dosageForm||record.form));
  // A brand alone or a strength alone cannot identify a package.
  if(!name||!strength||!form)return '';
  return 'exact:'+JSON.stringify([name,strength,form]);
 }
 function photoKey(p,record){var id=photoIdentity(record);return id&&['zsolt','monika'].includes(p)?'hh-med-pack-photo-v1:'+p+':'+id:''}
 function pngBytes(bytes){if(bytes.length<33||![137,80,78,71,13,10,26,10].every(function(n,i){return bytes[i]===n})||bytes[12]!==73||bytes[13]!==72||bytes[14]!==68||bytes[15]!==82)return false;var v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),width=v.getUint32(16),height=v.getUint32(20);return width>0&&height>0&&width<=2048&&height<=2048}
 // Public reference packshots, checked 2026-12-06 against visible name,
 // strength and pharmaceutical form. Country and pack size may differ.
 // No private record or owner values are sent to image hosts.
 var packshots=[
  {id:'18957',url:'https://ixxilon.mauve.de/1000/00629985_5.jpg?ver=1765877054',source:'EUmed / Merck',market:'DE',pack:'100',page:'https://www.eumed.ro/concor-cor-2-5-mg-film-coated-tablets/00629985?language_code=en'},
  {id:'90054',url:'https://cdn.shop-apotheke.com/images/D18/053/540/D18053540-p10.jpg',source:'Shop Apotheke / AstraZeneca',market:'DE',pack:'28',page:'https://www.shop-apotheke.com/arzneimittel/18053540/forxiga-10-mg-filmtabletten.htm'},
  {id:'24043',url:'https://cdn.shop-apotheke.com/images/D07/586/799/D07586799-p10.jpg',source:'Shop Apotheke / Pfizer',market:'DE',pack:'100',page:'https://www.shop-apotheke.com/arzneimittel/7586799/inspra-25-mg.htm'},
  {id:'144008',url:'https://cdn.shop-apotheke.com/images/D11/536/092/D11536092-p10.jpg',source:'Shop Apotheke / Novartis',market:'DE',pack:'56',page:'https://www.shop-apotheke.com/arzneimittel/11536092/entresto-24-mg-26-mg.htm'},
  {id:'57705',url:'https://www.krka.si/_assets/4015SI-PACKSHOT-Tolura-28x40mg-1121-c500x500.jpg',source:'KRKA',market:'SI',pack:'28',page:'https://www.krka.si/izdelki/nasi-izdelki/zdravila-na-recept/tolura/'},
  {id:'29873',url:'https://liki.ua/content/shop/products/195394/erius-organon-tabletki-po-5-mg-30-2-blistera-h-15-tabletok-organon-big-800-800-ca0d.jpg',source:'Liki / Organon',market:'CZ/SK/HU',pack:'30',page:'https://liki.ua/shop/erius-organon-tabletki-po-5-mg-30-2-blisteri-h-15-tabletok-p195394'}
 ];
 function autoPhoto(record){
  var link=officialLink(record);if(!link)return null;
  var id=link.split('item=')[1],hit=packshots.find(function(x){return x.id===id});
  return hit?Object.assign({},hit):null;
 }
 var api={identity:identity,resolve:resolve,productLinks:productLinks,photoIdentity:photoIdentity,photoKey:photoKey,pngBytes:pngBytes,autoPhoto:autoPhoto,publicReference:publicReference};
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(!w||!d||typeof w.HTMLDialogElement==='undefined'||typeof w.HTMLDialogElement.prototype.showModal!=='function')return;
 var q=new URLSearchParams(w.location.search);
 if(['hhmedcontent','hhmeds1018','hhscrollselect','hhpremium'].some(function(k){return q.get(k)==='0'}))return;
 var previous=w.renderHealthSection;if(typeof previous!=='function')return;
 var generation=0,dialog=null,active=null,reading=false,queued=false,observer=null;
 function owner(){try{return w.localStorage.getItem('hh-profile')==='m'?'monika':'zsolt'}catch(_){return null}}
 function tr(hu,en){try{return w.localStorage.getItem('sh9-language-v1')==='en'?en:hu}catch(_){return hu}}
 function make(tag,cls,value){var x=d.createElement(tag);if(cls)x.className=cls;if(value!=null)x.textContent=value;return x}
 function read(){return new Promise(function(ok,no){
  var r=w.indexedDB.open('healthhub-healthradar-v2',1);r.onupgradeneeded=function(){r.transaction.abort()};r.onerror=function(){no(Error('unavailable'))};
  r.onsuccess=function(){var db=r.result;try{var tx=db.transaction('meta','readonly'),req=tx.objectStore('meta').get('private-reference'),data=null;req.onsuccess=function(){data=req.result&&req.result.payload||null};tx.oncomplete=function(){db.close();ok(data)};tx.onabort=tx.onerror=function(){db.close();no(Error('unavailable'))}}catch(_){db.close();no(Error('unavailable'))}};
 })}
 function page(){var p=d.getElementById('healthSection');return w.healthSectionKind==='medications'&&p&&p.classList.contains('on')}
 function rows(){
  var nodes=Array.from(d.querySelectorAll('#healthSubContent .hhMeds1018 .hhRsmTrack .hhMeds1018Card, #healthSubContent .hhMedLegacyContentV1'));
  if(owner()==='zsolt')d.querySelectorAll('#healthSubContent .hrRow[onclick*="medication"]').forEach(function(row){
   if(identity(row)&&!nodes.includes(row))nodes.push(row);
  });
  return nodes;
 }
 function legacyVault(){
  // v111/v125 already use this private, device-local source. No migration or writes.
  try{return owner()==='zsolt'?JSON.parse(w.localStorage.getItem('hh-health-vault-v1')||'null'):null}catch(_){return null}
 }
 function legacyAction(row,key,p){
  if(key.private||p!=='zsolt'||typeof w.openHrDetail!=='function')return null;
  return {click:function(){if(owner()===p&&row.isConnected&&page())w.openHrDetail('medication',key.id)}};
 }
 function close(focus){var old=active;active=null;if(dialog&&dialog.open)dialog.close();if(dialog)dialog.replaceChildren();if(focus!==false&&old&&old.row.isConnected&&owner()===old.owner)old.row.focus({preventScroll:true})}
 function modal(){if(dialog)return dialog;dialog=make('dialog','hhMedContentDialogV1');dialog.id='hhMedContentDialogV1';dialog.setAttribute('aria-labelledby','hhMedContentTitleV1');dialog.addEventListener('cancel',function(e){e.preventDefault();close()});dialog.addEventListener('close',function(){if(!dialog.open){active=null;dialog.replaceChildren()}});d.body.appendChild(dialog);return dialog}
 function section(parent,label,value,cls){if(!clean(value))return;var x=make('section',cls||'hhRcBlockV1');x.append(make('h2','',label),make('p','',value));parent.appendChild(x)}
 function mountPhoto(record,p){
  var frame=make('div','hhMedPackPhotoV1'),key=photoKey(p,record),automatic=autoPhoto(record),img=make('img','hhMedPackImgV1'),placeholder=make('span','hhMedPackPlaceholderV1','◇');
  placeholder.setAttribute('aria-hidden','true');img.alt=tr('Felhasználó által társított termékfotó','User-selected product photo');img.hidden=true;img.referrerPolicy='no-referrer';img.decoding='async';
  var caption=make('small','hhMedPackCaptionV1',tr('Termékfotó','Product photo'));
  var toggle=make('button','hhMedPackToggleV1');toggle.type='button';toggle.setAttribute('aria-label',tr('Termékfotó beállítása','Set product photo'));toggle.setAttribute('aria-expanded','false');
  toggle.append(placeholder,img,caption);frame.append(toggle);
  var panel=make('div','hhMedPackPanelV1');panel.hidden=true;frame.append(panel);
  var msg=make('p','hhMedPackMessageV1',automatic?tr('A referenciafotó automatikusan jelenik meg. Nincs szükség feltöltésre.','The reference image loads automatically. No upload required.'):tr('Ehhez a pontos készítményhez még nincs ellenőrzött referenciafotó.','No verified reference image is available for this exact product yet.'));
  panel.append(msg);
  if(automatic){
   panel.append(make('p','hhMedPackMessageV1',tr('Referenciafotó: ','Reference photo: ')+automatic.source+' · '+automatic.market+' · '+automatic.pack+' '+tr('db','units')+'. '+tr('A csomagolás eltérhet. A kép nem használható gyógyszerazonosításra.','Packaging may differ. Do not use the image to identify medication.')));
   var attribution=make('a','hhMedSourceV1',tr('Kép forrása ↗','Photo source ↗'));attribution.href=automatic.page;attribution.target='_blank';attribution.rel='noopener noreferrer';attribution.referrerPolicy='no-referrer';panel.append(attribution);
   panel.append(make('p','hhMedPackMessageV1',tr('Az automatikus kép külső képforrásról töltődik be, amely látja a kép kérését és az IP-címet. A profilnevet és az adagolást nem küldjük el.','The external image host sees the image request and IP address, not the profile or dosage.')));
  }
  var search=make('a','hhMedSourceV1',tr('Képkeresés ↗','Find product photo ↗'));
  var links=productLinks(record);var searchUrl=new URL(links.images);searchUrl.searchParams.set('tbs','ic:trans,ift:png');search.href=searchUrl.href;search.target='_blank';search.rel='noopener noreferrer';search.referrerPolicy='no-referrer';panel.append(search);
  function show(){
   var saved='';try{if(key)saved=w.localStorage.getItem(key)||''}catch(_){}
   img.removeAttribute('src');img.classList.remove('hhMedPackAutoV1');img.hidden=true;placeholder.hidden=false;
   if(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(saved)&&saved.length<=900000){img.alt=tr('Felhasználó által társított termékfotó','User-selected product photo');img.src=saved;caption.textContent=tr('Társított termékfotó','Selected photo')}
   else if(automatic){img.alt=tr('Referencia csomagolás','Reference packaging')+' · '+automatic.market+' · '+automatic.pack;img.classList.add('hhMedPackAutoV1');caption.textContent=tr('Referenciafotó','Reference photo')+' · '+automatic.market+' · '+automatic.pack+' '+tr('db','units');img.src=automatic.url}
   else caption.textContent=tr('Termékfotó','Product photo')
  }
  img.addEventListener('load',function(){img.hidden=false;placeholder.hidden=true});
  img.addEventListener('error',function(){img.hidden=true;placeholder.hidden=false;caption.textContent=tr('Fotó nem elérhető','Photo unavailable')});
  toggle.onclick=function(){panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden))};
  if(key){
   var input=make('input','hhMedPackInputV1');input.type='file';input.accept='image/png,.png';input.hidden=true;
   var add=make('button','hhMedSourceV1',tr('PNG hozzáadása','Add PNG'));add.type='button';add.onclick=function(){input.click()};
   var remove=make('button','hhMedSourceV1',tr('Kép eltávolítása','Remove image'));remove.type='button';
   remove.onclick=function(){if(owner()!==p||!frame.isConnected)return;try{w.localStorage.removeItem(key);show();msg.textContent=tr('A helyi kép eltávolítva.','Local photo removed.')}catch(_){msg.textContent=tr('A kép nem távolítható el.','Unable to remove photo.')}};
   input.onchange=async function(){
    var file=input.files&&input.files[0];input.value='';if(!file)return;
    try{
     if(file.size>2*1024*1024||!pngBytes(new Uint8Array(await file.arrayBuffer())))throw Error('png');
     var bitmap=await w.createImageBitmap(file);
     try{
      if(bitmap.width>2048||bitmap.height>2048||!bitmap.width||!bitmap.height)throw Error('size');
      var canvas=d.createElement('canvas'),scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      var ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      var rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data,transparent=false,visible=false;
      for(var i=3;i<rgba.length;i+=4){if(rgba[i]<255)transparent=true;if(rgba[i]>0)visible=true;if(transparent&&visible)break}
      if(!transparent||!visible)throw Error('alpha');
      var data=canvas.toDataURL('image/png');if(data.length>900000)throw Error('size');
      if(owner()!==p||!frame.isConnected||!active||active.owner!==p)return;
      if(!w.confirm(tr('A kép pontosan ehhez a készítményhez tartozik? '+productQuery(record),'Does the photo show this exact product? '+productQuery(record))))return;
      w.localStorage.setItem(key,data);show();panel.hidden=true;toggle.setAttribute('aria-expanded','false');
     }finally{bitmap.close()}
    }catch(_){if(frame.isConnected)msg.textContent=tr('Átlátszó hátterű PNG szükséges (legfeljebb 2 MB, 2048 px). A helyi tárhely is megtelhetett.','Use a transparent PNG (up to 2 MB, 2048 px). Local storage may also be full.')}
   };
   panel.append(add,remove,input);
  }
  show();return frame;
 }
 function render(record,row,key,p,edit){
  var m=modal();m.replaceChildren();m.dataset.owner=p;
  var reference=publicReference(record),display=reference?Object.assign({},reference,record):record;
  if(reference)['activeIngredient','purpose','benefit','caution'].forEach(function(k){if(!clean(record[k]))display[k]=reference[k]});
  var shell=make('div','hhRcShellV1'),header=make('header','hhRcHeaderV1'),back=make('button','hhRcBackV1','‹ '+tr('Gyógyszerek','Medications'));back.type='button';back.onclick=function(){close()};header.append(back,make('span','hhRcEyebrowV1',tr('EGÉSZSÉG · GYÓGYSZER','HEALTH · MEDICATION')));
  var body=make('main','hhRcBodyV1'),hero=make('section','hhRcHeroV1'),meta=make('div','hhRcMetaV1');
  meta.append(make('span','',p==='monika'?'Mónika':'Zsolt'));
  var status=clean(record.status)||clean(row.querySelector('.hrTag')?.textContent);if(status)meta.append(make('span','',status));
  var title=make('h1','',record.displayName||record.name);title.id='hhMedContentTitleV1';var identity=make('div','hhMedHeroIdentityV1');identity.append(meta,title);var top=make('div','hhMedHeroTopV1');top.append(identity,mountPhoto(record,p));hero.append(top);
  if(clean(display.activeIngredient))identity.append(make('p','hhRcFilenameV1',display.activeIngredient));
  var grid=make('div','hhMedFactsV1');
  function fact(label,value){if(!clean(value))return;var el=make('div','hhMedFactV1');el.append(make('small','',label),make('strong','',value));grid.append(el)}
  if(record.legacy){var saved=Array.from(row.querySelectorAll('small')).find(function(n){return !n.classList.contains('hhMeds1018Status')});fact(tr('Rögzített adatok','Recorded details'),saved&&saved.textContent)}
  else{fact(tr('Hatáserősség','Strength'),record.strength);fact(tr('Rögzített adagolás','Recorded dosage'),record.schedule||record.dose)}
  if(grid.children.length)hero.append(grid);body.append(hero);
  var explanation=make('section','hhRcExplanationV1');explanation.append(make('h2','hhRcLenaV1','✦ '+tr('Léna magyarázata',"Léna’s explanation")));
  if(clean(display.purpose)||clean(display.benefit)||clean(display.caution)||clean(display.note)){
   section(explanation,tr('Mire való?','What is it for?'),display.purpose,'hhRcSummaryV1 hhMedPurposeV1');
   section(explanation,tr('Hogyan segít?','How does it help?'),display.benefit);
   section(explanation,tr('Fontos tudnivalók','Important information'),display.caution);
   section(explanation,tr('Megjegyzés','Note'),record.note);
  }else {
   explanation.append(make('p','hhRcMissingV1',tr('Ehhez a gyógyszerhez nincs mentett magyarázat ezen a készüléken.','No saved explanation is available on this device.')));
   var legacyPurpose=row.querySelector('.hhMeds1018Purpose,.hhMedPurposeBtn');
   if(legacyPurpose){var old=make('button','hhRcBackV1',tr('Korábbi magyarázat / import','Previous explanation / import'));old.type='button';old.onclick=function(){if(owner()!==p){close(false);return}close(false);legacyPurpose.click()};explanation.append(old)}
  }
  explanation.append(make('p','hhRcProvenanceV1',reference?tr('Forrás: EMA hivatalos készítményinformáció; a rögzített adagolás a gyógyszerkartonból származik.','Source: EMA public product information; recorded dosage comes from the medication record.'):tr('Forrás: a rögzített gyógyszerkarton.','Source: saved medication record.')),make('p','hhRcNoteV1',tr('A rögzített adatok nem helyettesítik az aktuális orvosi utasítást. Az adagolást ne módosítsátok önállóan.','Saved information does not replace current medical instructions. Do not change the dosage independently.')));
  body.append(explanation);
  var product=make('section','hhMedProductV1');product.append(make('h2','',tr('Termékinformáció','Product information')));
  product.append(make('p','hhMedProductNameV1',productQuery(record)));
  product.append(make('p','hhRcNoteV1',tr('A csomagolás országonként és kiszerelésenként változhat. Ellenőrizd a nevet, hatáserősséget és gyógyszerformát.','Packaging can vary by market and pack size. Check the name, strength and dosage form.')));
  var links=productLinks(record),linkGrid=make('div','hhMedSourceLinksV1');
  function link(label,url){if(!url)return;var a=make('a','hhMedSourceV1',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';linkGrid.append(a);}
  if(links.official)link(tr('Hivatalos készítményadatlap ↗','Official product details ↗'),links.official);
  else {link(tr('Hivatalos adatlap keresése ↗','Find official product details ↗'),links.officialSearch);product.append(make('p','hhRcProvenanceV1',tr('Pontos adatlapazonosító még nincs ellenőrizve. A keresés nem közvetlen adatlap.','Exact product identifier is not verified yet. This is a search, not a direct product page.')));}
  if(reference)link(tr('Hivatalos EMA betegtájékoztató ↗','Official EMA patient information ↗'),reference.leaflet);else link(tr('Betegtájékoztató keresése ↗','Find patient leaflet ↗'),links.info);
  product.append(linkGrid,make('p','hhRcProvenanceV1',tr('A Google-link csak a készítmény nevét és hatáserősségét küldi el kattintáskor. A találati képek nem ellenőrzött gyógyszerazonosítók.','Google links send only the product name and strength on click. Search result photos are not verified medication identifiers.')));
  body.append(product);
  var footer=make('footer','hhRcFooterV1'),btn=make('button','hhRcPdfV1',key.private?tr('✎  Adatok szerkesztése','✎  Edit details'):tr('Rögzített adatok megnyitása','Open saved details'));btn.type='button';
  btn.onclick=function(){if(owner()!==p||!active||active.key.id!==key.id||!row.isConnected){close(false);return}close(false);edit.click()};
  footer.append(btn);shell.append(header,body,footer);m.append(shell);active={owner:p,row:row,key:key};if(!m.open)m.showModal();back.focus({preventScroll:true})
 }
 async function open(row,key,name,edit,p){
  var ticket=++generation;
  if(owner()!==p||!page())return;
  try{var data=key.private?await read():legacyVault(),record=resolve(data,p,key,name);
   if(ticket!==generation||owner()!==p||!row.isConnected||!page())return;
   if(!record){w.toast?.(tr('A gyógyszeradat most nem érhető el.','Medication record unavailable.'));return}
   render(record,row,key,p,edit);try{w.navigator.vibrate?.(12)}catch(_){}
  }catch(_){w.toast?.(tr('A gyógyszeradat most nem tölthető be.','Medication details unavailable.'))}
 }
 function decorateRow(row,data,p){
   if(!row.isConnected||row.dataset.hhMedContentV1==='on'||owner()!==p||!page())return;
   var key=identity(row),name=clean(row.querySelector('b')?.textContent),record=resolve(data,p,key,name);
   if(!record)return;
   var actions=row.querySelector('.hhRsmActions'),edit=actions&&actions.querySelector('button');
   if(!edit)edit=legacyAction(row,key,p);
   if(!edit)return;
   var info=make('div','hhMedPreviewV1'),purpose=clean(record.purpose)||clean(publicReference(record)?.purpose);
   info.append(make('span','hhMedPreviewLabelV1','✦ '+(purpose?tr('Mire való?','What is it for?'):tr('Nincs mentett magyarázat','No saved explanation'))));
   if(purpose)info.append(make('p','hhMedPreviewTextV1',purpose));
   var arrow=make('span','hhMedChevronV1','›');arrow.setAttribute('aria-hidden','true');row.append(info,arrow);
   if(actions)actions.hidden=true;
   // The v111 fallback can lack the optional vertical-list wrapper.
   if(!key.private){row.classList.add('hhMedLegacyContentV1');row.querySelectorAll('.hhMedPurposeBtn').forEach(function(b){b.hidden=true})}
   row.dataset.hhMedContentV1='on';row.dataset.hhMedOwnerV1=p;row.setAttribute('role','button');row.tabIndex=0;
   row.setAttribute('aria-label',name+' · '+tr('Gyógyszer megnyitása','Open medication'));
   row.addEventListener('click',function(e){if(e.target.closest('.hhRsmActions'))return;e.preventDefault();e.stopImmediatePropagation();void open(row,key,name,edit,p)},true);
   row.addEventListener('keydown',function(e){if(e.target!==row||!['Enter',' '].includes(e.key))return;e.preventDefault();e.stopImmediatePropagation();void open(row,key,name,edit,p)},true);
 }
 async function decorate(){
  if(!page())return;
  var p=owner(),ticket=generation,items=rows().filter(function(row){return row.dataset.hhMedContentV1!=='on'});if(!p||!items.length)return;
  // Legacy rows must not wait on private-reference IndexedDB or its renderer.
  if(p==='zsolt'){
   var legacy=legacyVault();
   items.filter(function(row){return !row.dataset.hhPrivateMed}).forEach(function(row){decorateRow(row,legacy,p)});
  }
  var privateRows=items.filter(function(row){return row.dataset.hhPrivateMed==='1'});
  if(!privateRows.length||reading)return;
  reading=true;var data=null;try{data=await read()}catch(_){return}finally{reading=false}
  if(ticket!==generation||owner()!==p||!page()){schedule();return}
  privateRows.forEach(function(row){decorateRow(row,data,p)})
 }
 function schedule(){if(queued)return;queued=true;w.requestAnimationFrame(function(){queued=false;if(active&&(!page()||owner()!==active.owner))close(false);void decorate()})}
 w.renderHealthSection=async function(){var result=await previous.apply(this,arguments);if(active&&(!page()||owner()!==active.owner))close(false);await decorate();return result};
 function changed(){generation++;close(false);rows().forEach(function(row){if(row.dataset.hhMedContentV1==='on'&&row.dataset.hhMedOwnerV1!==owner()){row.querySelector('.hhMedPreviewV1')?.remove();row.hidden=true}});schedule()}
 w.addEventListener('healthhub:profile-changed',changed);w.addEventListener('storage',function(e){if(e.key==='hh-profile')changed()});
 w.addEventListener('pagehide',function(){generation++;close(false)});
 w.addEventListener('sh9:languagechange',function(){close();schedule()});
 function boot(){var root=d.getElementById('healthSection');if(!root)return;observer=new MutationObserver(schedule);observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});schedule()}
 if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
 w.HH_MED_CONTENT_V1=Object.freeze(api);
})(typeof window==='undefined'?null:window,typeof document==='undefined'?null:document);
