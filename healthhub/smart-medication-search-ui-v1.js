/* Shared SHO Smart Medication Search. Public catalog only, no profile data. */
(function(w,d){
 'use strict';
 if(w.SHO_MED_SEARCH_UI_V1||!w.SHO_MED_SEARCH_V1)return;
 const core=w.SHO_MED_SEARCH_V1;
 const asset=new URL('smart-medication-catalog-v1.json',d.currentScript.src).href;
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
 function resetVoice(){voice?.stop();voice=null;if(mic)mic.setAttribute('aria-pressed','false')}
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
  #shoMedSearchV1 .smBar:focus-within{outline:2px solid var(--accent)}
  #shoMedSearchV1 button,#shoMedSearchV1 a{font:650 14px/1.3 system-ui,sans-serif;color:inherit;background:#ffffff0b;border:1px solid var(--edge);border-radius:16px;padding:12px;min-height:44px;cursor:pointer;text-decoration:none}
  #shoMedSearchV1 button:focus-visible,#shoMedSearchV1 a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  #shoMedSearchV1 button:disabled{opacity:.5;cursor:default}
  #shoMedSearchV1 .smBar button{border:0;background:transparent;padding:8px;min-width:44px}
  #shoMedSearchV1 .smList{display:grid;gap:8px;margin:12px 0}
  #shoMedSearchV1 .smList button{text-align:left;display:grid;gap:4px;padding:14px}
  #shoMedSearchV1 small,#shoMedSearchV1 .smStatus{color:var(--accent)}
  #shoMedSearchV1 .smStatus{font-size:13px;margin:12px 2px}
  #shoMedSearchV1 .smPhoto{margin:0;min-height:110px;display:grid;place-items:center;gap:8px;border:1px solid var(--edge);border-radius:16px;padding:12px;background:#ffffff08} #shoMedSearchV1 .smPhoto img{max-width:100%;width:auto;height:auto;max-height:210px;object-fit:contain;background:#fff;border-radius:8px} #shoMedSearchV1 .smPhoto figcaption{font-size:12px;color:var(--accent)} #shoMedSearchV1 .smDetail{display:grid;gap:12px} #shoMedSearchV1 .smDetail[hidden],#shoMedSearchV1 .smList[hidden]{display:none}
  `;d.head.append(css);
  dialog=el('dialog');dialog.id='shoMedSearchV1';dialog.setAttribute('aria-label','Smart Medication Search');
  const shell=el('div',null,'smShell'),header=el('header'),close=button('‹',()=>dialog.close());
  close.setAttribute('aria-label',tr('Vissza','Back'));header.append(close,el('h1','✦ Smart Medication Search'));shell.append(header);
  const form=el('form',null,'smBar');input=el('input');input.type='search';input.autocomplete='off';input.maxLength=100;input.placeholder=tr('Keresés','Search');input.setAttribute('aria-label',input.placeholder);
  const clear=button('×',()=>{input.value='';draw(false);input.focus()});clear.setAttribute('aria-label',tr('Törlés','Clear'));
  mic=button('🎙',()=>{if(mic.getAttribute('aria-pressed')==='true'){voice?.stop();mic.setAttribute('aria-pressed','false');return}if(!voice)return;unlock();vibration(12);mic.setAttribute('aria-pressed','true');if(!voice.start())mic.setAttribute('aria-pressed','false')});
  mic.id='shoMedSearchMicV1';mic.setAttribute('aria-label',tr('Hangalapú keresés','Voice search'));mic.setAttribute('aria-pressed','false');
  submit=el('button','🔎');submit.type='submit';submit.setAttribute('aria-label',tr('Keresés','Search'));
  form.append(input,clear,mic,submit);shell.append(form);
  status=el('p',null,'smStatus');status.setAttribute('role','status');shell.append(status);
  list=el('div',null,'smList');detail=el('section',null,'smDetail');detail.hidden=true;shell.append(list,detail);
  input.addEventListener('input',()=>draw(false));form.addEventListener('submit',e=>{e.preventDefault();unlock();draw(true)});
  dialog.append(shell);d.body.append(dialog);
  dialog.addEventListener('close',()=>{epoch++;resetVoice();input.value='';list.replaceChildren();detail.replaceChildren();previous?.focus?.({preventScroll:true});previous=null});
  w.addEventListener('healthhub:profile-changed',()=>{if(dialog.open)dialog.close()});
 }
 function voiceSetup(){
  resetVoice();voice=core.voice(w,{language:en()?'en':'hu',onText:t=>{if(!dialog.open)return;input.value=t;draw(true)},onError:()=>{status.textContent=tr('A hangkeresés nem érhető el. Gépeléssel folytatható.','Voice search unavailable. Continue by typing.')},onEnd:()=>mic.setAttribute('aria-pressed','false')});
  mic.disabled=!voice.supported;mic.setAttribute('aria-label',tr('Hangalapú keresés','Voice search'));mic.title=tr('A beszédfelismeréshez a böngésző külső szolgáltatást használhat.','Speech recognition may use an external browser service.');
 }
 async function catalog(){
  if(find)return;if(loading)return loading;
  loading=(async()=>{const r=await fetch(asset,{credentials:'omit',cache:'default',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('catalog unavailable');const j=await r.json();if(j.source!=='NNGYK'||!Array.isArray(j.records)||j.records.length<100)throw Error('invalid public catalog');meta=j;find=core.index(j.records)})();
  try{await loading}finally{loading=null}
 }
 function draw(confirmed){
  if(!dialog?.open)return;
  detail.hidden=true;list.hidden=false;list.replaceChildren();detail.replaceChildren();
  if(!find){status.textContent=tr('A nyilvános katalógus még nem érhető el.','Public catalog not available.');return}
  if(input.value.trim().length<3){status.textContent=tr('Legalább 3 karakter · NNGYK katalógus','At least 3 characters · NNGYK catalog');return}
  const results=find(input.value,confirmed?30:8);
  status.textContent=results.length?tr('Találatok · NNGYK','Results · NNGYK')+' · '+results.length:tr('Nincs találat','No results');
  for(const item of results){const b=button(item.record.name,()=>{unlock();show(item.record);tada()});if(item.record.ingredient)b.append(el('small',item.record.ingredient));if(item.fuzzy)b.append(el('small',tr('Hasonló név – ellenőrizd!','Similar name – verify!')));list.append(b)}
  if(confirmed&&results.length)tada();
 }
 function show(record){
  list.hidden=true;detail.hidden=false;detail.replaceChildren();
  const refs=w.SHO_MED_PUBLIC_REFERENCE_V1,exact={name:record.name},links=refs?.productLinks(exact),photo=refs?.autoPhoto(exact),reference=refs?.publicReference(exact);
  detail.append(button(tr('‹ Találatok','‹ Results'),()=>draw(false)),el('h2',record.name));
  const figure=el('figure',null,'smPhoto');const label=el('figcaption',tr('Nincs ellenőrzött termékfotó.','No verified product photo.'));
  figure.append(label);
  if(photo){const img=el('img');img.alt=record.name;img.referrerPolicy='no-referrer';img.addEventListener('load',()=>{label.textContent=tr('Referenciafotó: ','Reference photo: ')+photo.source+' · '+photo.market+' · '+photo.pack+' db'});img.addEventListener('error',()=>{img.remove();label.textContent=tr('A referenciafotó nem tölthető be.','Reference photo could not load.')});figure.prepend(img);img.src=photo.url}
  detail.append(figure,el('p',tr('Hatóanyag: ','Active ingredient: ')+(record.ingredient||tr('Nem szerepel a listában','Not listed'))),el('p',tr('Nyilvántartási szám: ','Registration: ')+(record.registrations||[]).join(', ')),el('small',tr('Forrás: NNGYK nyilvános katalógus · ','Source: NNGYK public catalog · ')+String(meta.generatedAt||'').slice(0,10)));
  if(links?.official)detail.append(link(tr('NNGYK hivatalos készítményadatlap ↗','NNGYK official product details ↗'),links.official));
  else detail.append(link(tr('Pontos adatlap keresése ↗','Find exact official product ↗'),'https://www.google.com/search?q='+encodeURIComponent('site:ogyei.gov.hu/gyogyszeradatbazis "'+record.name+'"')),el('small',tr('A közvetlen adatlap-azonosító még nincs ellenőrizve.','Direct product page identifier has not yet been verified.')));
  if(reference?.leaflet)detail.append(link(tr('Hivatalos EMA betegtájékoztató ↗','Official EMA product information ↗'),reference.leaflet));
  if(reference?.purpose)detail.append(el('h3',tr('Léna magyarázata','Léna’s explanation')),el('p',reference.purpose),el('p',reference.benefit),el('small',reference.caution));
  detail.append(el('p',tr('A keresési javaslat nem személyre szabott gyógyszerelési ajánlás.','Search suggestions are not personalized treatment recommendations.')));
 }
 async function open(){
  build();if(dialog.open)return;previous=d.activeElement;unlock();input.value='';list.replaceChildren();detail.hidden=true;list.hidden=false;dialog.showModal();voiceSetup();input.focus();
  const ticket=++epoch;status.textContent=tr('Katalógus betöltése…','Loading catalog…');
  try{await catalog();if(ticket===epoch&&dialog.open)draw(false)}catch(_){if(ticket===epoch&&dialog.open)status.textContent=tr('A katalógus betöltése sikertelen. Nyisd meg újra a keresőt.','Catalog failed to load. Reopen search.')}
 }
 function trigger(e){
  if(w.healthSectionKind!=='medications')return;
  const target=e.target?.closest?.('.hhMedSearchAddRowV1 .healthSearchWrap');if(!target)return;
  if(e.type==='keydown'&&!['Enter',' '].includes(e.key))return;
  e.preventDefault();e.stopImmediatePropagation();void open();
 }
 d.addEventListener('click',trigger,true);d.addEventListener('keydown',trigger,true);
 w.SHO_MED_SEARCH_UI_V1={open};
})(window,document);
