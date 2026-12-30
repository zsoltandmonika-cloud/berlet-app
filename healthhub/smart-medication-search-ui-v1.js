/* Shared SHO Smart Medication Search. Public catalog only; explicitly requested audio uses authenticated central Voice IN. */
(function(w,d){
 'use strict';
 if(w.SHO_MED_SEARCH_UI_V1||!w.SHO_MED_SEARCH_V1)return;
 const core=w.SHO_MED_SEARCH_V1;
 const asset=new URL('smart-medication-catalog-v1.json',d.currentScript.src).href;
 const photoAsset=new URL('smart-medication-photo-index-v1.json?v=1',d.currentScript.src).href;
 let photoIndex;
 function loadPhotoIndex(){
  if(!photoIndex)photoIndex=w.fetch(photoAsset,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('photo index');return r.json()}).then(j=>j.source==='BENU public sitemap'&&j.photos?j.photos:{}).catch(()=>{photoIndex=null;return {}});
  return photoIndex;
 }
 function mountReferencePhoto(record,fallback){
  const figure=el('figure',null,'smPhoto');figure.hidden=true;detail.append(figure);
  const caption=el('figcaption');
  const img=el('img');img.alt=tr('Referencia csomagolás: ','Reference packaging: ')+record.name;img.referrerPolicy='no-referrer';img.decoding='async';
  figure.append(img,caption);
  function active(){return figure.isConnected&&dialog.open&&!detail.hidden}
  function setPhoto(photo,otherwise){
   if(!active())return;
   if(!photo?.url){figure.remove();return}
   img.onload=()=>{if(!active())return;caption.textContent=tr('Referenciafotó · ','Reference photo · ')+photo.source+' · '+photo.market+(photo.pack?' · '+photo.pack+' db':'');figure.hidden=false};
   img.onerror=()=>{if(!active())return;figure.hidden=true;if(otherwise&&otherwise.url!==photo.url)setPhoto(otherwise,null);else figure.remove()};
   img.src=photo.url;
  }
  loadPhotoIndex().then(index=>{
   if(!active())return;
   const photo=Object.prototype.hasOwnProperty.call(index,record.name)?index[record.name]:null;
   const safe=photo?.source==='BENU'&&/^https:\/\/(?:cdn\.shopify\.com|(?:www\.)?benu\.hu)\//.test(photo.url);
   setPhoto(safe?photo:fallback,safe?fallback:null);
  });
 }

 const el=(tag,text,cls)=>{const n=d.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 let dialog,input,list,status,mic,submit,detail,voice,controller,find,meta,loading,audio,epoch=0,previous;
 const en=()=>{try{return w.localStorage.getItem('sh9-language-v1')==='en'}catch(_){return false}};
 const tr=(hu,english)=>en()?english:hu;
 function vibration(ms){try{w.navigator.vibrate?.(ms)}catch(_){}}
 function unlock(){try{const A=w.AudioContext||w.webkitAudioContext;if(A){audio=audio||new A();if(audio.state==='suspended')void audio.resume().catch(()=>{})}}catch(_){}}
 function tada(){
  vibration(35);
  try{
   const prefs=w.SHO_SOUND_STUDIO_V1?.get?.();if(prefs?.muted||prefs?.master===0||!audio||audio.state!=='running')return;
   const level=(prefs?.master??100)/100,t=audio.currentTime;
   // Same established Smart Trip v1072 Golden Standard three-note signature.
   [659.25,830.61,1046.5].forEach((hz,i)=>{const start=t+i*.12,o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(.055*level,start+.018);g.gain.exponentialRampToValueAtTime(.0001,start+.23);o.connect(g);g.connect(audio.destination);o.start(start);o.stop(start+.24)});
  }catch(_){}
 }
 function button(text,action){const b=el('button',text);b.type='button';b.addEventListener('click',action);return b}
 function link(text,url){const a=el('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
 function resetVoice(){voice?.cancel();voice=null;if(mic)mic.setAttribute('aria-pressed','false')}
 function build(){
  if(dialog)return;
  const css=el('style');css.textContent=`
  #shoMedSearchV1{--accent:#b9d1e8;--edge:#8aa6be;box-sizing:border-box;position:fixed;inset:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;color:#f0f5ff;background:radial-gradient(ellipse at 80% 0%,#243b58,#111c2c 60%,#0b1422);font:500 15px/1.5 system-ui,sans-serif}
  html[data-hh-system-profile="m"] #shoMedSearchV1{--accent:#f1c3d7;--edge:#b88ca9;background:radial-gradient(ellipse at 80% 0%,#47304a,#201b32 60%,#151222)}
  #shoMedSearchV1 *{box-sizing:border-box} #shoMedSearchV1::backdrop{background:#0b1422}
  #shoMedSearchV1 .smShell{max-width:920px;margin:auto;padding:20px 16px max(24px,env(safe-area-inset-bottom))}
  #shoMedSearchV1 header{display:flex;align-items:center;gap:14px;margin-bottom:20px}
  #shoMedSearchV1 h1{font-size:clamp(20px,4vw,30px);margin:0;color:var(--accent)}
  #shoMedSearchV1 .smBar{display:flex;gap:8px;align-items:center;border:1px solid var(--edge);background:#ffffff08;padding:6px 10px;border-radius:999px}
  #shoMedSearchV1 input{min-width:0;flex:1;background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important;outline:none;color:inherit;padding:8px;font:inherit}
  #shoMedSearchV1[data-detail='true'] .smBar,#shoMedSearchV1[data-detail='true'] .smStatus,#shoMedSearchV1[data-detail='true'] #shoMedVoiceNoticeV1{display:none!important} #shoMedSearchV1[data-detail='true'] header{margin-bottom:12px} #shoMedSearchV1[data-detail='true'] header h1{font-size:clamp(20px,4.5vw,28px);overflow-wrap:anywhere} #shoMedSearchV1 .smBar:focus-within{outline:2px solid var(--accent)}
  #shoMedSearchV1 button,#shoMedSearchV1 a{font:650 14px/1.3 system-ui,sans-serif;color:inherit;background:#ffffff0b;border:1px solid var(--edge);border-radius:16px;padding:12px;min-height:44px;cursor:pointer;text-decoration:none}
  #shoMedSearchV1 button:focus-visible,#shoMedSearchV1 a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  #shoMedSearchV1 button:disabled{opacity:.5;cursor:default}
  #shoMedSearchV1 .smBar button{border:0;background:transparent;padding:8px;min-width:44px}
  #shoMedSearchV1 .smList{display:grid;gap:8px;margin:12px 0}
  #shoMedSearchV1 .smList button{text-align:left;display:grid;gap:2px;padding:10px 12px;line-height:1.25;overflow-wrap:anywhere} #shoMedSearchV1 .smList button small{font-size:11px;line-height:1.2} #shoMedSearchV1 .smPager{display:flex;align-items:center;justify-content:center;gap:16px;margin:6px 0} #shoMedSearchV1 .smPager[hidden]{display:none} #shoMedSearchV1 .smPager button{min-width:44px;padding:8px}
  #shoMedSearchV1 small,#shoMedSearchV1 .smStatus{color:var(--accent)}
  #shoMedSearchV1 .smStatus{font-size:13px;margin:12px 2px}
  #shoMedSearchV1 .smInfoLine{display:grid;gap:3px} #shoMedSearchV1 .smInfoLine strong{color:var(--accent);font-size:14px} #shoMedSearchV1 .smInfoLine p{margin:0;font-size:14px;line-height:1.35} #shoMedSearchV1 .smIngredient{font-size:14px} #shoMedSearchV1 .smPhoto{margin:0;min-height:110px;display:grid;place-items:center;gap:8px;border:1px solid var(--edge);border-radius:16px;padding:12px;background:#ffffff08} #shoMedSearchV1 .smPhoto[hidden]{display:none!important} #shoMedSearchV1 .smPhoto img{max-width:100%;width:auto;height:auto;max-height:210px;object-fit:contain;background:#fff;border-radius:8px} #shoMedSearchV1 .smPhoto figcaption{font-size:12px;color:var(--accent)} #shoMedSearchV1 .smDetail{display:grid;gap:12px} #shoMedSearchV1 .smDetail[hidden],#shoMedSearchV1 .smList[hidden]{display:none}
  @media(max-width:600px){#shoMedSearchV1 .smShell{padding:12px 12px max(10px,env(safe-area-inset-bottom))} #shoMedSearchV1 header{margin-bottom:10px} #shoMedSearchV1 .smBar{padding:2px 6px;gap:3px} #shoMedSearchV1 .smStatus{margin:8px 2px} #shoMedSearchV1 .smList{gap:5px;margin:6px 0} #shoMedSearchV1 .smDetail{gap:8px;font-size:14px;line-height:1.35} #shoMedSearchV1 .smDetail p,#shoMedSearchV1 .smDetail h3{margin:3px 0;overflow-wrap:anywhere} #shoMedSearchV1 .smPhoto{min-height:0;padding:8px;gap:4px} #shoMedSearchV1 .smPhoto img{max-height:min(160px,24dvh)} #shoMedSearchV1 .smDetail a{padding:10px;min-height:44px} #shoMedSearchV1 .smDetail small{font-size:11px}} 
  `;d.head.append(css);
  dialog=el('dialog');dialog.id='shoMedSearchV1';dialog.setAttribute('aria-label','Smart Medication Search');
  const shell=el('div',null,'smShell'),header=el('header'),close=button('‹',()=>{if(!detail.hidden){voiceSetup();draw(false,true);dialog.scrollTop=0;return}dialog.close()});
  close.setAttribute('aria-label',tr('Vissza','Back'));const heading=el('h1','✦ Smart Medication Search');heading.id='shoMedHeadingV1';header.append(close,heading);shell.append(header);
  const form=el('form',null,'smBar');input=el('input');input.type='search';input.autocomplete='off';input.maxLength=100;input.placeholder=tr('Keresés','Search');input.setAttribute('aria-label',input.placeholder);
  const clear=button('×',()=>{voice?.cancel();input.value='';draw(false);input.focus()});clear.setAttribute('aria-label',tr('Törlés','Clear'));
  mic=el('button','🎙');mic.type='button';
  mic.addEventListener('click',()=>{unlock();vibration(12)});
  mic.id='shoMedSearchMicV1';mic.setAttribute('aria-label',tr('Hangalapú keresés','Voice search'));mic.setAttribute('aria-pressed','false');
  submit=el('button','🔎');submit.type='submit';submit.setAttribute('aria-label',tr('Keresés','Search'));
  form.append(input,clear,mic,submit);shell.append(form);
  const notice=el('small',tr('Diktálás: a hangot az OpenAI dolgozza fel. A SHO nem ment hangfelvételt.','Dictation: audio is processed by OpenAI. SHO does not store a recording.'));notice.id='shoMedVoiceNoticeV1';shell.append(notice);mic.setAttribute('aria-describedby',notice.id);
  status=el('p',null,'smStatus');status.setAttribute('role','status');shell.append(status);
  list=el('div',null,'smList');detail=el('section',null,'smDetail');detail.hidden=true;pager=el('nav',null,'smPager');pager.hidden=true;pager.setAttribute('aria-label',tr('Találati oldalak','Result pages'));shell.append(list,pager,detail);
  input.addEventListener('input',()=>draw(false));form.addEventListener('submit',e=>{e.preventDefault();if(mic.getAttribute('aria-pressed')==='true')return;unlock();draw(true)});
  dialog.append(shell);d.body.append(dialog);
  dialog.addEventListener('close',()=>{epoch++;resetVoice();input.value='';list.replaceChildren();detail.replaceChildren();previous?.focus?.({preventScroll:true});previous=null});
  w.addEventListener('healthhub:profile-changed',()=>{if(dialog.open)dialog.close()});
 }
 function voiceSetup(){
  resetVoice();const service=w.HHCentralVoiceV1;
  voice=service?.bind({button:mic,input,valid:()=>service.activeModal(),replace:true,max:100,report:t=>{if(dialog.open&&!detail.hidden)return;status.textContent=t}});
  mic.disabled=false;
  mic.setAttribute('aria-label',tr('Hangalapú keresés','Voice search'));
  mic.title=tr('Diktálás · OpenAI beszédfelismerés','Dictation · OpenAI transcription');
  if(!voice)mic.onclick=()=>{status.textContent=tr('A központi diktálás nem érhető el. Gépeléssel folytatható.','Central dictation unavailable. Continue by typing.')};
  service?.refreshGauge();
 }
 async function catalog(){
  if(find)return;if(loading)return loading;
  loading=(async()=>{const r=await fetch(asset,{credentials:'omit',cache:'default',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('catalog unavailable');const j=await r.json();if(j.source!=='NNGYK'||!Array.isArray(j.records)||j.records.length<100)throw Error('invalid public catalog');meta=j;find=core.index(j.records)})();
  try{await loading}finally{loading=null}
 }
 let resultPage=0,resultQuery='',resultConfirmed=false,pager;
 function draw(confirmed,keepPage=false){
  if(!dialog?.open)return;
  dialog.removeAttribute('data-detail');dialog.querySelector('#shoMedHeadingV1').textContent='✦ Smart Medication Search';detail.hidden=true;list.hidden=false;list.replaceChildren();detail.replaceChildren();pager.hidden=true;pager.replaceChildren();
  const q=input.value.trim();
  if(!keepPage||q!==resultQuery){resultPage=0;resultQuery=q;resultConfirmed=confirmed}
  if(!find){status.textContent=tr('A nyilvános katalógus még nem érhető el.','Public catalog not available.');return}
  if(q.length<3){status.textContent=tr('Legalább 3 karakter · NNGYK katalógus','At least 3 characters · NNGYK catalog');return}
  const results=find(q,resultConfirmed?30:8);
  const height=dialog.clientHeight||w.innerHeight;
  const mobile=w.innerWidth<=600;
  const size=mobile?Math.max(1,Math.min(5,Math.floor((height-240)/82))):Math.max(2,Math.min(8,Math.floor((height-240)/72)));
  const pages=Math.max(1,Math.ceil(results.length/size));resultPage=Math.min(resultPage,pages-1);
  status.textContent=results.length?tr('Találatok · NNGYK','Results · NNGYK')+' · '+results.length:tr('Nincs találat','No results');
  for(const item of results.slice(resultPage*size,(resultPage+1)*size)){const b=button(item.record.name,()=>{unlock();show(item.record);tada()});if(item.record.ingredient)b.append(el('small',item.record.ingredient));if(item.fuzzy)b.append(el('small',tr('Hasonló név – ellenőrizd!','Similar name – verify!')));list.append(b)}
  if(pages>1){const prev=button('‹',()=>{resultPage--;draw(false,true)}),next=button('›',()=>{resultPage++;draw(false,true)});prev.disabled=resultPage===0;next.disabled=resultPage===pages-1;prev.setAttribute('aria-label',tr('Előző oldal','Previous page'));next.setAttribute('aria-label',tr('Következő oldal','Next page'));pager.append(prev,el('small',(resultPage+1)+' / '+pages),next);pager.hidden=false}
  if(confirmed&&results.length)tada();
 }
 // Exact official product headings and registration stems verified on OGYI pages.
 // The same registration stem may identify multiple forms: require full product name too.
 const exactRegistryRows=Object.freeze([
  ['Viagra 25 mg filmtabletta','EU/1/98/077','30681'],
  ['ALGOPYRIN 500 mg tabletta','OGYI-T-07845','18954'],
  ['ALGOPYRIN 500 mg filmtabletta','OGYI-T-24234','221373'],
  ['ALGOPYRIN 500 mg/ml belsőleges oldatos cseppek','OGYI-T-07845','232758'],
  ['ALGOPYRIN TRIO tabletta','OGYI-T-03467','16151'],
  ['PANADOL BABY 24 mg/ml belsőleges szuszpenzió','OGYI-T-01711','16186'],
  ['PANADOL RAPID 500 mg filmtabletta','OGYI-T-01711','40462'],
  ['PANADOL RAPID EXTRA 500 mg/65 mg filmtabletta','OGYI-T-01707','16214'],
  ['NUROFEN 200 mg bevont tabletta','OGYI-T-06793','15588'],
  ['NUROFEN 200 mg gyógyszeres tapasz','OGYI-T-06793','168998']
 ]);
 function registryUrl(record,known){
  const name=String(record.name||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  const hit=exactRegistryRows.find(r=>r[0].toLowerCase()===name);
  if(hit){
   const regs=Array.isArray(record.registrations)?record.registrations:[];
   if(!regs.some(r=>String(r).replace(/\s/g,'').startsWith(hit[1]+'/')))return '';
   return 'https://ogyei.gov.hu/gyogyszeradatbazis&action=show_details&item='+hit[2];
  }
  return /^https:\/\/ogyei\.gov\.hu\/gyogyszeradatbazis&action=show_details&item=\d+$/.test(known||'')?known:'';
 }
 // Reviewed public product summaries, matched only by exact registry identity.
 const reviewedInfo=[{"name":"ALGOPYRIN 500 mg tabletta","id":"18954","ingredient":"Metamizol-nátrium 500 mg","source":"https://www.patikaradar.hu/betegtajekoztatok/algopyrin-500-mg-tabletta-285e625369f6/","leaflet":"https://ogyei.gov.hu/kiseroirat/bh/bh_0000018954_20261103124634.doc","hu":[["Mire jó?","Erős, illetve más kezelésre nem enyhülő fájdalom és láz csillapítására."],["Hatás","Szájon át általában 30–60 perc alatt kezd hatni; lázcsillapító hatása legalább 4–6 órán át tarthat."],["Fontos","Láz, hidegrázás, torokfájás vagy fájdalmas nyálkahártyasebek esetén hagyja abba a szedését, és azonnal forduljon orvoshoz: súlyos fehérvérsejtszám-csökkenés jelei lehetnek."],["Mikor nem szedhető?","Például metamizol-allergia, egyes vérképzőszervi betegségek vagy a terhesség utolsó harmada esetén."]],"en":[["Uses","Relief of severe pain or fever that does not respond to other treatment."],["Effect","Oral onset is usually 30–60 minutes; fever reduction may last at least 4–6 hours."],["Important","Stop taking and seek immediate medical care if fever, chills, sore throat or painful mucosal sores develop: possible agranulocytosis."],["Contraindications","Include metamizole allergy, certain blood disorders and the last trimester of pregnancy."]]},{"name":"ALGOPYRIN 500 mg filmtabletta","id":"221373","ingredient":"Metamizol-nátrium-monohidrát 500 mg","source":"https://www.patikaradar.hu/betegtajekoztatok/algopyrin-500-mg-filmtabletta-453b4d278f23/","hu":[["Mire jó?","Erős fájdalom, például sérülés vagy műtét után, illetve más kezelésre nem reagáló magas láz csillapítására."],["Hatás","Szájon át 30–60 perc alatt várható; a lázcsillapító hatás legalább 4–6 óráig tarthat."],["Fontos","Láz, hidegrázás, torokfájás vagy fájdalmas nyálkahártyasebek esetén hagyja abba a szedését, és azonnal forduljon orvoshoz."],["Mikor nem szedhető?","Például metamizol-allergia, egyes vérképzőszervi betegségek vagy a terhesség utolsó harmada esetén."]],"en":[["Uses","Severe pain, including after injury or surgery, or high fever unresponsive to other treatment."],["Effect","Oral onset is typically 30–60 minutes; fever reduction may last at least 4–6 hours."],["Important","Stop taking and seek immediate medical attention if fever, chills, sore throat or painful mucosal sores develop."],["Contraindications","Include metamizole allergy, certain blood disorders and the last trimester of pregnancy."]]},{"name":"Viagra 25 mg filmtabletta","id":"30681","ingredient":"Szildenafil 25 mg","source":"https://www.ema.europa.eu/hu/documents/product-information/viagra-epar-product-information_hu.pdf","hu":[["Mire jó?","Felnőtt férfiak merevedési zavarának kezelésére."],["Hogyan hat?","Szexuális ingerlés mellett támogatja a pénisz véráramlását."],["Fontos","Nitrátokkal és riociguáttal tilos együtt alkalmazni: veszélyes vérnyomásesés léphet fel."],["Mellékhatások","Gyakori lehet a fejfájás, kipirulás, emésztési panasz, orrdugulás és szédülés. Négy órán túli merevedés esetén sürgős ellátás szükséges."]],"en":[["Uses","Treatment of erectile dysfunction in adult men."],["Effect","Supports penile blood flow during sexual stimulation."],["Important","Must not be combined with nitrates or riociguat: dangerous hypotension may occur."],["Side effects","Headache, flushing, indigestion, nasal congestion and dizziness may occur. An erection lasting more than four hours requires urgent care."]]}];
 function renderReviewed(record,official){
  const item=reviewedInfo.find(x=>x.name.toLowerCase()===record.name.toLowerCase()&&official?.endsWith('&item='+x.id));
  if(!item)return false;
  detail.append(el('strong',tr('Hatóanyag: ','Active ingredient: ')+(en()?record.ingredient:item.ingredient),'smIngredient'));
  for(const [heading,body] of (en()?item.en:item.hu)){const section=el('section',null,'smInfoLine');section.append(el('strong',heading),el('p',body));detail.append(section)}
  detail.append(link(tr('Teljes betegtájékoztató ↗','Full patient information ↗'),item.leaflet||item.source));
  if(item.leaflet)detail.append(link(tr('Olvasható betegtájékoztató ↗','Readable patient leaflet ↗'),item.source));
  detail.append(el('small',tr('Forrásolt összefoglaló · nem teljes ellenjavallati lista.','Source-based summary · not a full list of contraindications.')));
  return true;
 }
 function show(record){
  resetVoice();dialog.dataset.detail='true';dialog.querySelector('#shoMedHeadingV1').textContent=record.name;list.hidden=true;pager.hidden=true;detail.hidden=false;detail.replaceChildren();
  const refs=w.SHO_MED_PUBLIC_REFERENCE_V1,exact={name:record.name},links=refs?.productLinks(exact),reference=refs?.publicReference(exact);
  const official=registryUrl(record,links?.official);const photo=official?.endsWith('&item=30681')?{url:'https://cdn.shop-apotheke.com/images/D08/906/763/D08906763-p10.jpg',source:'Shop Apotheke / Pfizer',market:'DE',pack:'4'}:refs?.autoPhoto(exact);
  dialog.scrollTop=0;
  mountReferencePhoto(record,photo);
  if(renderReviewed(record,official))return;
  detail.append(el('p',tr('Hatóanyag: ','Active ingredient: ')+(record.ingredient||tr('Nem szerepel a listában','Not listed'))));
  if(reference?.purpose){detail.append(el('strong',tr('Mire jó?','Uses')),el('p',reference.purpose),el('p',reference.benefit),el('small',reference.caution));if(reference.leaflet)detail.append(link(tr('Hivatalos betegtájékoztató ↗','Official patient leaflet ↗'),reference.leaflet))}
  else detail.append(el('small',tr('Ehhez a készítményhez még nincs ellenőrzött közérthető összefoglaló.','A reviewed plain-language summary is not available for this product yet.')));
  const technical=el('details');technical.append(el('summary',tr('Nyilvántartási adatok','Registration details')),el('p',(record.registrations||[]).join(', ')));detail.append(technical);

 }
 async function open(options={}){
  build();if(dialog.open)return;dialog.removeAttribute('data-detail');dialog.querySelector('#shoMedHeadingV1').textContent='✦ Smart Medication Search';previous=d.activeElement;unlock();input.value=String(options.query||'').slice(0,100);list.replaceChildren();detail.hidden=true;list.hidden=false;dialog.showModal();resultPage=0;resultQuery=input.value.trim();resultConfirmed=Boolean(options.confirmed);pager.hidden=true;voiceSetup();
  if(options.record||options.confirmed)dialog.querySelector('header button')?.focus();else input.focus();
  const ticket=++epoch;status.textContent=tr('Katalógus betöltése…','Loading catalog…');
  try{await catalog();if(ticket!==epoch||!dialog.open)return;
   if(options.record){show(options.record);status.textContent=tr('Készítményadatlap · NNGYK','Product details · NNGYK');tada()}
   else draw(Boolean(options.confirmed));
  }catch(_){if(ticket===epoch&&dialog.open)status.textContent=tr('A katalógus betöltése sikertelen. Nyisd meg újra a keresőt.','Catalog failed to load. Reopen search.')}
 }
 // Inline entry shares the public index, voice adapter and feedback.
 // Preserve the original HealthRadar search element for all other sections.
 let inline=null,inlineSerial=0,inlineScheduled=false;
 function disposeInline(){
  inlineSerial++;if(!inline)return;inline.voice?.cancel();inline.row.classList.remove('shoMedInlineActiveV1');inline.host.remove();inline=null;
 }
 function inlineStyle(){
  if(d.getElementById('shoMedInlineStyleV1'))return;
  const css=el('style');css.id='shoMedInlineStyleV1';css.textContent=`
  #healthSection #healthSubContent .hhMedSearchAddRowV1.shoMedInlineActiveV1{grid-template-columns:minmax(0,1fr) minmax(112px,auto)!important;align-items:start!important}
  #healthSection #healthSubContent .shoMedInlineActiveV1>.healthSearchWrap{display:none!important}
  #healthSection #healthSubContent .shoMedInlineActiveV1>.hhMed657Add{align-self:start;min-height:44px!important;margin:0!important}
  .shoMedInlineV1{--sm-edge:#8aa6be;--sm-accent:#d2e3f2;min-width:0;width:100%;color:var(--sm-accent)}
  html[data-hh-system-profile="m"] .shoMedInlineV1{--sm-edge:#d6a8c8;--sm-accent:#f1c3d7}
  .shoMedInlineV1 .smInlineBar{display:flex;align-items:center;gap:4px;padding:4px 9px;border:1px solid var(--sm-edge);border-radius:999px;background:#ffffff08;min-height:44px;box-sizing:border-box}
  .shoMedInlineV1 .smInlineBar:focus-within{outline:2px solid var(--sm-accent);outline-offset:-2px}
  .shoMedInlineV1 .smInlineBar input{min-width:0!important;flex:1;width:100%!important;height:40px!important;padding:0 6px!important;margin:0!important;border:0!important;background:transparent!important;box-shadow:none!important;border-radius:0!important;outline:none!important;color:inherit;font:650 13px/1.3 system-ui,sans-serif!important;appearance:none!important}
  #healthSection #healthSubContent .shoMedInlineV1 .smInlineBar #shoMedInlineInputV1,#shoMedSearchV1 .smBar input{background:transparent!important;background-color:transparent!important;background-image:none!important;border:0!important;border-radius:0!important;box-shadow:none!important;-webkit-box-shadow:none!important;filter:none!important;outline:none!important;appearance:none!important;-webkit-appearance:none!important}
  #healthSection #healthSubContent .shoMedInlineV1 .smInlineBar button{background:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;outline-offset:-2px}
  .shoMedInlineV1 .smInlineBar input::-webkit-search-cancel-button{display:none}
  .shoMedInlineV1 .smInlineBar button{flex:0 0 44px;width:44px;min-height:44px;padding:0!important;margin:0!important;border:0!important;background:transparent!important;box-shadow:none!important;color:inherit;font:650 16px system-ui,sans-serif;cursor:pointer}
  .shoMedInlineV1 .smInlineBar button:disabled{opacity:.4}
  .shoMedInlineV1 .smInlineBar button[aria-pressed="true"]{color:#ff849c}
  .shoMedInlineV1 .smInlineResults{display:grid;gap:6px;margin:6px 0}
  .shoMedInlineV1 .smInlineResults[hidden]{display:none}
  .shoMedInlineV1 .smInlineResults button{display:grid;gap:3px;text-align:left;width:100%;padding:10px 12px;border:1px solid var(--sm-edge);border-radius:14px;background:#ffffff0b;color:inherit;min-height:44px;font:650 13px/1.35 system-ui,sans-serif}
  .shoMedInlineV1 .smInlineResults small,.shoMedInlineV1 .smInlineStatus{font-size:12px;color:var(--sm-accent)}
  .shoMedInlineV1 .smInlineStatus:empty{display:none}
  @media(max-width:600px){#healthSection #healthSubContent .hhMedSearchAddRowV1.shoMedInlineActiveV1{grid-template-columns:minmax(0,1fr) minmax(100px,32%)!important;gap:6px}.shoMedInlineV1 .smInlineBar{min-height:44px;padding:0 4px;gap:0}.shoMedInlineV1 .smInlineBar button{flex:0 0 32px;width:32px;min-height:44px}.shoMedInlineV1 .smInlineBar input{padding:0 3px!important;font-size:12px!important}}
  `;d.head.append(css);
 }
 function inlineValid(x){return inline===x&&x.host.isConnected&&w.healthSectionKind==='medications'}
 function clearInline(x){x.serial=++inlineSerial;x.input.value='';x.results.replaceChildren();x.results.hidden=true;x.status.textContent='';x.voice?.cancel();x.mic.setAttribute('aria-pressed','false')}
 async function predict(x){
  const q=x.input.value.trim(),ticket=x.serial=++inlineSerial;x.results.replaceChildren();x.results.hidden=true;
  if(q.length<3){x.status.textContent=q?tr('Legalább 3 karakter','At least 3 characters'):'';return}
  x.status.textContent=tr('Katalógus betöltése…','Loading catalog…');
  try{await catalog();if(!inlineValid(x)||x.serial!==ticket)return;
   const hits=find(q,8);x.status.textContent=hits.length?tr('NNGYK · Javaslatok','NNGYK · Suggestions'):tr('Nincs találat','No results');
   for(const hit of hits){const btn=button(hit.record.name,()=>{if(!inlineValid(x))return;unlock();void open({query:q,record:hit.record})});if(hit.record.ingredient)btn.append(el('small',hit.record.ingredient));if(hit.fuzzy)btn.append(el('small',tr('Hasonló név – ellenőrizd!','Similar name – verify!')));x.results.append(btn)}
   x.results.hidden=!hits.length;
  }catch(_){if(inlineValid(x)&&x.serial===ticket)x.status.textContent=tr('Katalógus nem elérhető. Próbáld újra.','Catalog unavailable. Try again.')}
 }
 function confirmInline(x){
  if(!inlineValid(x)||x.mic.getAttribute('aria-pressed')==='true')return;const q=x.input.value.trim();
  if(q.length<3){x.status.textContent=tr('Legalább 3 karakter','At least 3 characters');x.input.focus();return}
  unlock();x.serial=++inlineSerial;x.results.hidden=true;x.voice?.cancel();x.mic.setAttribute('aria-pressed','false');void open({query:q,confirmed:true})
 }
 function mountInline(row){
  inlineStyle();const host=el('div',null,'shoMedInlineV1'),form=el('form',null,'smInlineBar'),field=el('input');field.type='search';field.id='shoMedInlineInputV1';field.autocomplete='off';field.maxLength=100;field.placeholder=tr('Keresés','Search');field.setAttribute('aria-label',tr('Gyógyszer keresése','Search medicines'));
  const status=el('div',null,'smInlineStatus');status.setAttribute('role','status');
  const results=el('div',null,'smInlineResults');results.hidden=true;
  const x={row,host,input:field,status,results,serial:0,voice:null,mic:null};inline=x;
  const clear=button('×',()=>{clearInline(x);field.focus()});clear.setAttribute('aria-label',tr('Törlés','Clear'));
  const m=el('button','🎙');m.type='button';m.addEventListener('click',()=>{unlock();vibration(12)});
  x.mic=m;m.setAttribute('aria-label',tr('Hangalapú keresés','Voice search'));m.setAttribute('aria-pressed','false');
  m.title=tr('Diktálás · OpenAI beszédfelismerés','Dictation · OpenAI transcription');
  const service=w.HHCentralVoiceV1;
  const notice=el('small',tr('Diktálás: OpenAI beszédfelismerés; nincs SHO hangfelvétel.','Dictation: OpenAI transcription; no SHO recording.'));
  notice.id='shoMedInlineVoiceNoticeV1';m.setAttribute('aria-describedby',notice.id);
  x.voice=service?.bind({button:m,input:field,valid:()=>inlineValid(x)&&service.medication()&&!dialog?.open,replace:true,max:100,report:t=>{if(inlineValid(x))status.textContent=t}});
  if(!x.voice)m.onclick=()=>{if(inlineValid(x))status.textContent=tr('A központi diktálás nem érhető el.','Central dictation unavailable.')};
  const go=el('button','🔎');go.type='submit';go.setAttribute('aria-label',tr('Keresés','Search'));form.append(field,clear,m,go);host.append(form,notice,status,results);
  field.addEventListener('focus',()=>{void catalog().catch(()=>{})});
  field.addEventListener('input',()=>{void predict(x)});form.addEventListener('submit',e=>{e.preventDefault();confirmInline(x)});
  row.insertBefore(host,row.firstChild);row.classList.add('shoMedInlineActiveV1');service?.refreshGauge();
 }
 function reconcileInline(){
  const row=w.healthSectionKind==='medications'&&d.querySelector('#healthSection #healthSubContent .hhMedSearchAddRowV1');
  if(!row){disposeInline();return}
  if(inline?.row===row&&inline.host.isConnected)return;
  disposeInline();mountInline(row);
 }
 function scheduleInline(){if(inlineScheduled)return;inlineScheduled=true;w.requestAnimationFrame(()=>{inlineScheduled=false;reconcileInline()})}
 const inlineEnabled=new URLSearchParams(w.location.search).get('hhmedinline')!=='0';
 function trigger(e){
  if(inlineEnabled||w.healthSectionKind!=='medications')return;
  const target=e.target?.closest?.('.hhMedSearchAddRowV1 .healthSearchWrap');if(!target)return;
  if(e.type==='keydown'&&!['Enter',' '].includes(e.key))return;
  e.preventDefault();e.stopImmediatePropagation();void open();
 }
 d.addEventListener('click',trigger,true);d.addEventListener('keydown',trigger,true);
 if(inlineEnabled){
  const bootInline=()=>{const page=d.getElementById('healthSection');if(page)new MutationObserver(scheduleInline).observe(page,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});scheduleInline()};
  if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',bootInline,{once:true});else bootInline();
  w.addEventListener('healthhub:profile-changed',()=>{disposeInline();scheduleInline()});
  w.addEventListener('sh9:languagechange',()=>{disposeInline();scheduleInline()});
  w.addEventListener('pageshow',scheduleInline);
 }
 w.SHO_MED_SEARCH_UI_V1={open,refresh:scheduleInline};
})(window,document);
