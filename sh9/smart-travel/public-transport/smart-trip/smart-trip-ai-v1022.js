/* SH9 Smart Trip AI v1022 · own-screen predictive entry and verified-results layer.
 * User initiated only; no MÁVPlusz iframe/UI/API, zero Supabase/GPS/polling.
 * Reuses existing Family Guard favorite/Photon normalization and the licensed,
 * private IndexedDB MÁV timetable core when actually present on THIS device.
 */
(function(w,d){
 'use strict';
 const $=id=>d.getElementById(id);
 const form=$('st22Form'),from=$('st22From'),to=$('st22To'),status=$('st22Status');
 if(!form||!from||!to||!status)return;
 const list=$('st22JourneyList'),source=$('st22Source'),date=$('st22Date'),time=$('st22Time'),priority=$('st22Priority');
 const results=$('st22Results'),resultRenderer=w.SH9_SMART_TRIP_RESULT_V1072;
 const multiGateway=w.SH9_SMART_TRIP_MULTIMODAL_RUNTIME_V1073;
 const multiModel=w.SH9_SMART_TRIP_MULTIMODAL_V1073;
 const autoFallback=w.SH9_SMART_TRIP_AUTO_FALLBACK_V1075;
 const chatgpt=w.SH9_SMART_TRIP_CHATGPT_V1076;
 const methodSelect=$('st22SearchMethod');
 const resultView=resultRenderer?.mount?.(w,d);
 const geo=w.HH_SMART_HUB_FIELDS_V806,rail=w.SH9_MAV_GTFS_CORE_V1;
 const API='https://photon.komoot.io/api/';
 const sessionKey='sh9-bkk-grand-planner-handoff-v1';
 const local={origin:null,destination:null};
 const fields=[{input:from,key:'origin',box:$('st22FromList')},{input:to,key:'destination',box:$('st22ToList')}];
 const timers=new Map(),pending=new Map(),items=new Map();
 let lastOnline=0,lastSmartPlaceSync=0,railData=null,railNames=[],railLoading=null,mode='now';
 let tripCounter=0,searchCounter=0;
 function profile(){try{return w.localStorage.getItem('hh-profile')==='m'?'m':'z'}catch(_){return 'z'}}
 d.documentElement.dataset.st22Profile=profile();
 function fold(x){return String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('hu-HU').replace(/\s+/g,' ').trim()}
 // v1150: A trusted PUBLIC venue address is not a static journey or timetable.
 const RAM_ART=Object.freeze({
  name:'1133 Budapest, Kárpát utca 23., Magyarország',
  displayName:'RaM-ArT Színház',
  subtitle:'Hivatalos helyszín · Kárpát utca 23.',
  type:'helyszin'
 });
 function keyOfPlace(x){return fold(x).replace(/&/g,' es ').replace(/[^a-z0-9]+/g,'')}
 function isRamArt(x){
  const k=keyOfPlace(x);
  return k==='ramart'||k==='ramartszinhaz'||k==='ramartbudapest'||k==='ramartszinhazbudapest'||
   (k.startsWith('ramart')&&k.includes('karpat'));
 }
 function isDavidAlias(x){
  return new Set(['davidesanna','davidanna','davidek','davidekotthona',
   'davidesannaotthona','davidannaotthona']).has(keyOfPlace(x));
 }
 function isDavidFavorite(item){
  const k=keyOfPlace([item?.name,item?.actualName].filter(Boolean).join(' '));
  return k.includes('david')&&(k.includes('anna')||k.includes('davidek'));
 }
 function davidFavorite(){
  return favoriteItems('Dávid').find(isDavidFavorite)||null;
 }
 function nowHU(){
  const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,hourCycle:'h23'});
  const parts={};for(const x of fmt.formatToParts(new Date()))parts[x.type]=x.value;
  return {date:parts.year+'-'+parts.month+'-'+parts.day,time:parts.hour+':'+parts.minute};
 }
 function say(s){status.textContent=s}
 function updateMode(next){
  if(!['now','depart','arrive'].includes(next))return;
  mode=next;
  d.querySelectorAll('[data-st22-mode]').forEach(b=>{
   const active=b.dataset.st22Mode===mode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
  });
  if(mode==='now'){const n=nowHU();date.value=n.date;time.value=n.time}
 }
 function abort(key){
  const t=timers.get(key);if(t)w.clearTimeout(t);timers.delete(key);
  const p=pending.get(key);if(p?.abort)p.abort();pending.delete(key);
 }
 function close(field){field.box.replaceChildren();field.box.hidden=true;field.input.setAttribute('aria-expanded','false');items.delete(field.key)}
 function clearAll(){fields.forEach(f=>{abort(f.key);close(f)})}
 function favoriteItems(q){
  try{
   const lookup=isDavidAlias(q)?'Dávid':q;
   const entries=geo?.favoriteSuggestions?.(w.localStorage,lookup,12)||[];
   return entries.filter(x=>x&&typeof x.name==='string'&&Number.isFinite(x.lat)&&Number.isFinite(x.lng))
    .map(x=>({name:String(x.displayName||x.name).slice(0,110),subtitle:[x.name,x.subtitle].filter(Boolean).join(' · ').slice(0,160),
     lat:x.lat,lng:x.lng,type:'kedvenc',actualName:x.name}));
  }catch(_){return[]}
 }
 function localStations(q){
  const txt=fold(q);
  if(txt.length<2||!railNames.length)return[];
  const exact=[],begins=[],inside=[];
  for(const name of railNames){
   const folded=fold(name);
   if(folded===txt)exact.push(name);
   else if(folded.startsWith(txt))begins.push(name);
   else if(folded.includes(txt))inside.push(name);
  }
  return exact.concat(begins,inside).slice(0,7).map(name=>({name,subtitle:'Helyi MÁV GTFS-állomás · menetrendi adat',type:'vasút'}));
 }
 function suggestions(q){
  if(searchMethod()==='bkk_gtfs')return w.SH9_BKK_SEARCH_V1107?.suggestions?.(q)||[];
  const f=favoriteItems(q),s=localStations(q),seen=new Set();
  const venues=isRamArt(q)?[RAM_ART]:[];
  return [...venues,...f,...s].filter(item=>{const key=fold(item.name)+'|'+(item.lat||'');if(seen.has(key))return false;seen.add(key);return true}).slice(0,8)
 }
 function choose(field,item){
  abort(field.key);
  field.input.value=item.name;
  local[field.key]=item;
  field.input.dataset.st22Chosen=item.type;
  close(field);
  // Do not reopen the Samsung keyboard or predictions after a one-tap choice.
 }
 function render(field,array){
  const found=array.slice(0,searchMethod()==='bkk_gtfs'?12:8);field.box.replaceChildren();items.set(field.key,found);
  found.forEach((item,i)=>{
   const b=d.createElement('button');b.type='button';b.setAttribute('role','option');b.id='st22-'+field.key+'-'+i;
   const label=d.createElement('span'),strong=d.createElement('strong'),sub=d.createElement('small'),icon=d.createElement('em');
   strong.textContent=item.displayName||item.name;sub.textContent=item.subtitle||'Hely';label.append(strong,sub);
   icon.textContent=item.type==='bkk_megallo'?'🚋 BKK':item.type==='bkk_katalogus'?'📍 BKK':item.type==='kedvenc'?'★ KEDVENC':item.type==='helyszin'?'🎭 HELYSZÍN':item.type==='vasút'?'🚆 VASÚT':'⌖ CÍM';
   b.append(label,icon);
   b.addEventListener('click',()=>choose(field,item));field.box.appendChild(b);
  });
  field.box.hidden=!found.length;field.input.setAttribute('aria-expanded',String(!!found.length));
 }
 function remoteUrl(q){
  const u=new URL(API);u.searchParams.set('q',q);u.searchParams.set('limit','6');
  u.searchParams.set('lat','47.506');u.searchParams.set('lon','19.0467');
  return u.href;
 }
 async function fetchRemote(field,query,token){
  if(!w.fetch||!geo?.normalizeResults)return;
  const remain=Math.max(0,1550-(Date.now()-lastOnline));
  if(remain){timers.set(field.key,w.setTimeout(()=>{if(field.input.value===query)void fetchRemote(field,query,token)},remain));return}
  lastOnline=Date.now();
  const ctl=w.AbortController?new w.AbortController():null;pending.set(field.key,ctl);
  try{
   const response=await w.fetch(remoteUrl(query),{mode:'cors',cache:'no-store',signal:ctl?.signal});
   if(!response.ok)throw Error('Photon search '+response.status);
   const records=geo.normalizeResults(await response.json()).map(x=>({
    name:x.name,subtitle:x.subtitle||'Magyarországi cím',lat:x.lat,lng:x.lng,type:'cím'
   }));
   if(field.input.value!==query||tripCounter!==token)return;
   const existing=suggestions(query);const seen=new Set(existing.filter(x=>Number.isFinite(x.lat)).map(x=>x.lat.toFixed(5)+':'+x.lng.toFixed(5)));
   const combined=existing.concat(records.filter(x=>{const key=x.lat.toFixed(5)+':'+x.lng.toFixed(5);if(seen.has(key))return false;seen.add(key);return true}));
   render(field,combined);
  }catch(e){
   if(e?.name!=='AbortError'&&field.input.value===query&&!suggestions(query).length){
    say('Az online címjavaslatok átmenetileg nem elérhetők. A helyi állomások és kedvencek tovább használhatók.');
   }
  }finally{if(pending.get(field.key)===ctl)pending.delete(field.key)}
 }
 function handleInput(field){
  abort(field.key);local[field.key]=null;delete field.input.dataset.st22Chosen;
  const q=field.input.value.trim();const id=++tripCounter;
  if(!q){close(field);return}
  const known=suggestions(q);
  render(field,known);
  // The existing favorite/rail station index is free and instant.
  // Contact Photon only when the local index cannot offer a useful match.
  if(searchMethod()==='bkk_gtfs'){
   if(!known.length&&q.length>=2){
    const bkk=w.SH9_BKK_SEARCH_V1107;
    if(bkk?.load)void bkk.load().then(()=>{
     if(field.input.value.trim()===q&&searchMethod()==='bkk_gtfs')render(field,suggestions(q))
    }).catch(()=>say('BKK: az ellenőrzött megállóadat most nem érhető el.'));
   }
   return; // No Photon guessing in official BKK stop-to-stop mode.
  }
  if(q.length<3||known.length)return;
  timers.set(field.key,w.setTimeout(()=>{if(field.input.value.trim()===q)void fetchRemote(field,q,id)},470));
 }
 function wire(field){
  field.input.addEventListener('input',()=>handleInput(field));
  field.input.addEventListener('focus',()=>{
   // A newly recorded SH9 Smart Place is an existing family favorite.
   // One user-triggered, max once / 2 min cloud refresh avoids a stale
   // browser cache without per-keystroke Supabase calls or polling.
   const family=w.HH_TRAVEL_FAVORITES_V972;
   if(family?.sync&&Date.now()-lastSmartPlaceSync>2*60*1000){
    lastSmartPlaceSync=Date.now();void family.sync(true).catch(()=>{});
   }
   if(field.input.value.trim())render(field,suggestions(field.input.value.trim()));
   else if(searchMethod()!=='bkk_gtfs'){const fav=favoriteItems('');if(fav.length)render(field,fav.slice(0,6))}
   if(searchMethod()==='bkk_gtfs'){
    const bkk=w.SH9_BKK_SEARCH_V1107;
    if(bkk?.load)void bkk.load().then(()=>{
     if(d.activeElement===field.input&&field.input.value.trim())
      render(field,suggestions(field.input.value.trim()))
    }).catch(()=>say('Nem sikerült letölteni a hiteles BKK-menetrendet.'));
   }else void loadRailData().then(()=>{if(d.activeElement===field.input&&field.input.value.trim())render(field,suggestions(field.input.value.trim()))});
  });
  field.input.addEventListener('keydown',e=>{
   if(e.key==='Escape'){close(field);return}
   const buttons=Array.from(field.box.querySelectorAll('button'));
   if(e.key==='ArrowDown'&&buttons.length){e.preventDefault();buttons[0].focus()}
  });
  field.box.addEventListener('keydown',e=>{
   if(e.key==='Escape'){close(field);field.input.focus();return}
   const buttons=Array.from(field.box.querySelectorAll('button')),pos=buttons.indexOf(d.activeElement);
   if(e.key==='ArrowDown'&&pos<buttons.length-1){e.preventDefault();buttons[pos+1].focus()}
   if(e.key==='ArrowUp'){e.preventDefault();if(pos>0)buttons[pos-1].focus();else field.input.focus()}
  });
 }
 function readDatabase(){
  if(!w.indexedDB)return Promise.resolve(null);
  // Avoid creating an empty private IndexedDB when this browser has none.
  const available=typeof w.indexedDB.databases==='function'?w.indexedDB.databases().then(rows=>rows.some(r=>r.name==='sh9-mav-private-gtfs-v2')).catch(()=>false):Promise.resolve(true);
  return available.then(yes=>new Promise(resolve=>{
   if(!yes){resolve(null);return}
   let done=false;const finish=x=>{if(done)return;done=true;resolve(x)};
   try{
    const req=w.indexedDB.open('sh9-mav-private-gtfs-v2',1);
    req.onerror=()=>finish(null);
    req.onsuccess=()=>{
     const db=req.result;
     if(!db.objectStoreNames.contains('datasets')){db.close();finish(null);return}
     const get=db.transaction('datasets','readonly').objectStore('datasets').get('household');
     get.onsuccess=()=>{db.close();finish(get.result||null)};
     get.onerror=()=>{db.close();finish(null)};
    };
   }catch(_){finish(null)}
  }));
 }
 function loadRailData(){
  if(railLoading)return railLoading;
  railLoading=readDatabase().then(raw=>{
   if(!rail?.validate||!raw||raw.rightsConfirmed!==false||raw.localOnly!==true||!rail.validate(raw,{allowPrivate:true}))return null;
   railData=raw;
   railNames=[...new Set(raw.stops.map(s=>s[1]))].slice(0,9000);
   return railData;
  }).catch(()=>null);
  return railLoading;
 }
 function whenInstant(query){
  const hh=Number(query.time.slice(0,2)),mm=Number(query.time.slice(3,5));
  const epoch=rail?.wallEpoch?.(query.date,hh*60+mm);
  return Number.isFinite(epoch)?new Date(epoch).toISOString():null;
 }
 function snapshot(){
  const now=nowHU();
  return {from:from.value.trim().replace(/\s+/g,' ').slice(0,120),to:to.value.trim().replace(/\s+/g,' ').slice(0,120),
   date:mode==='now'?now.date:date.value,time:mode==='now'?now.time:time.value,mode};
 }
 function waitSum(j,pivot){
  let total=0;
  if(!Array.isArray(j.legs)||!j.legs.length)return 0;
  for(let i=1;i<j.legs.length;i++){
   const t=Date.parse(j.legs[i].departure)-Date.parse(j.legs[i-1].arrival);
   if(Number.isFinite(t)&&t>0)total+=Math.round(t/60000);
  }
  if(Number.isFinite(pivot)){
   const x=j.legs[0],dep=Date.parse(x.departure),arr=Date.parse(j.arrival);
   const start=mode==='arrive'?pivot-arr:dep-pivot;
   if(Number.isFinite(start)&&start>0)total+=Math.round(start/60000);
  }
  return total;
 }
 function rank(journeys,query,when){
  const pivot=Date.parse(when),preference=priority.value;
  return [...journeys].sort((a,b)=>{
   function value(j){
    const waiting=waitSum(j,pivot),transfers=j.transfers||0,travel=j.durationMinutes||0,depart=Date.parse(j.departure);
    if(preference==='wait')return waiting+travel*.035+transfers*2;
    if(preference==='transfers')return transfers*250+travel*.5+waiting*.2;
    if(preference==='duration')return travel+transfers*8;
    if(preference==='departure')return Number.isFinite(depart)?depart/60000:Infinity;
    return travel+transfers*38+waiting*.5;
   }
   return value(a)-value(b)||a.transfers-b.transfers||Date.parse(a.arrival)-Date.parse(b.arrival);
  }).slice(0,8);
 }
 function stamp(iso){try{return new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',hour:'2-digit',minute:'2-digit'}).format(new Date(iso))}catch(_){return '—'}}
 function renderJourneys(journeys,query,when,verifiedFeed){
  // Verified local rail GTFS only. No invented door-to-door walking or BKK/Volan transfers.
  if(!verifiedFeed||!rail?.validate?.(verifiedFeed,{allowPrivate:true})){
   unavailable('A menetrendi adatforrás ellenőrzése sikertelen. Kitalált útvonalat nem mutatunk.');
   return;
  }
  const generation=Date.parse(verifiedFeed.generatedAt||'');
  if(!Number.isFinite(generation)||generation>Date.now()+60000||Date.now()-generation>90*86400000){
   unavailable('A helyi menetrendi adatállomány túl régi vagy hibás dátumú. Frissítsd az ellenőrzött menetrendet.');
   return;
  }
  const prepared=resultRenderer?.prepare?.(journeys,{
   verified:true,kind:'local-private-gtfs',coverage:'station-to-station',
   name:verifiedFeed.source||'Privát vasúti GTFS',generatedAt:verifiedFeed.generatedAt
  });
  if(!prepared?.items?.length){
   unavailable('Nincs megjeleníthető, ellenőrzött útiterv. Kitalált szakaszokat nem mutatunk.');
   return;
  }
  source.textContent=prepared.source.name+' · helyi menetrend · nem élő';
  if(resultView?.open?.(prepared)){if(results)results.hidden=true;return true}
  unavailable('A teljes képernyős eredménynézet ezen a készüléken nem érhető el.');
  return false;
 }
 function focusResults(){
  if(!results||results.hidden)return;
  (w.requestAnimationFrame||function(cb){cb()})(()=>{
   results.scrollIntoView?.({
    behavior:w.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',
    block:'nearest'
   });
  });
 }
 const METHOD_KEY='sh9-smart-trip-search-method-v1076-';
 const LIVE_DEFAULT_MIGRATION='sh9-smart-trip-live-default-v1150-';
 const LEGACY_METHOD_KEY='sh9-smart-trip-search-method-v1075-';
 const allowedMethods=new Set(['chatgpt','google','native','lena_native','bkk_gtfs','google_api_v5']);
 function searchMethod(){
  return allowedMethods.has(methodSelect?.value)?methodSelect.value:'google_api_v5';
 }
 function restoreMethod(){
  if(!methodSelect)return;
  const p=profile();
  try{
   const saved=w.localStorage.getItem(METHOD_KEY+p);
   const legacy=w.localStorage.getItem(LEGACY_METHOD_KEY+p);
   const chosen=allowedMethods.has(saved)?saved:legacy==='external'?'google':legacy==='native'?'native':'google_api_v5';
   if(!w.localStorage.getItem(LIVE_DEFAULT_MIGRATION+p)){
    // One-time upgrade from formerly static/chat handoff. Later explicit
    // provider selections remain untouched on subsequent visits.
    const upgraded=!saved||['chatgpt','native','bkk_gtfs'].includes(saved);
    methodSelect.value=upgraded?'google_api_v5':chosen;
    if(upgraded)w.localStorage.setItem(METHOD_KEY+p,'google_api_v5');
    w.localStorage.setItem(LIVE_DEFAULT_MIGRATION+p,'1');
   }else methodSelect.value=chosen;
  }catch(_){methodSelect.value='google_api_v5'}
 }
 function googleHandoff(query){
  if(autoFallback?.go?.(multiModel,query,local,w.location))return true;
  unavailable('A Google Térkép nem nyitható meg. Ellenőrizd a kiválasztott címeket.');
  return false;
 }
 function chatgptHandoff(query){
  if(chatgpt?.go?.(query,local,priority?.value,w.location,profile()))return true;
  unavailable('A ChatGPT nem nyitható meg. Ellenőrizd a kiválasztott címeket.');
  return false;
 }
 function noVerifiedRoute(message){
  unavailable(message);
 }
 function unavailable(message){
  if(results)results.hidden=false;
  list.replaceChildren();source.textContent='Adatforrás: ellenőrzés alatt';
  say(message);
  focusResults();
 }

 function bkkTime(iso){
  try{return new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',
   hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(iso))}
  catch(_){return '—'}
 }
 function bkkTag(tag,cls,value,parent){
  const node=d.createElement(tag);
  if(cls)node.className=cls;
  node.textContent=String(value??'');
  if(parent)parent.appendChild(node);
  return node;
 }
 function showBkkResults(data,query,searchId){
  if(results)results.hidden=false;
  list.replaceChildren();
  source.textContent='BKK Zrt. · CC BY 4.0 · hivatalos GTFS, nem élő';
  say('✓ BKK menetrend · közvetlen vagy 1 átszállásos út. A gyalogos kapcsolat és élő késés nincs ellenőrizve.');
  const currentProfile=profile();
  data.results.slice(0,5).forEach((item,i)=>{
   const card=bkkTag('article','st22-bkk-card','',list);
   const parts=Array.isArray(item.legs)?item.legs:[item];
   const badge=parts.map(leg=>leg.line+(leg.mode==='bus'?' 🚌':
    leg.mode==='tram'?' 🚋':leg.mode==='metro'?' 🚇':' 🚆')).join(' → ');
   bkkTag('strong','st22-bkk-title',(i===0?'★ Ajánlott · ':'')+badge,card);
   bkkTag('div','st22-bkk-time',bkkTime(item.departure)+' → '+bkkTime(item.arrival),card);
   bkkTag('div','st22-bkk-stops',item.from+' → '+item.to,card);
   if(parts.length===2){
    parts.forEach((leg,j)=>{
     bkkTag('div','st22-bkk-leg',(j+1)+'. '+leg.line+
      ' · '+bkkTime(leg.departure)+'–'+bkkTime(leg.arrival)+
      ' · '+leg.from+' → '+leg.to,card);
    });
    bkkTag('small','st22-bkk-transfer','↪ Átszállás: '+item.transfer.from+
     ' · '+item.transfer.waitMinutes+' perc menetrendi idő · '+
     item.transfer.airMeters+' m légvonalban. Gyalogos út és késés nem ellenőrzött.',card);
   }
   bkkTag('small','st22-bkk-note','BKK menetrendi indulás · '+query.date+
    ' · Nem valós idejű · Megállótól megállóig',card);
   // Show one A-plan narrative only for the independently verified BKK feed.
   // Never forward Google Maps Content to Léna or change the search ranking.
   if(i===0){
    const lena=w.SH9_SMART_TRIP_LENA_TOUCH_V1?.explainBkk?.(item,data,
     {profile:currentProfile,priority:priority?.value||'balanced',index:i});
    if(lena?.lines?.length){
     const block=bkkTag('div','st22-bkk-lena','',card);
     bkkTag('strong','',lena.title,block);
     lena.lines.forEach(line=>bkkTag('p','',line,block));
     bkkTag('small','',lena.provenance,block);
    }
   }
   const studio=bkkTag('button','st22-bkk-save','📥 Mentés Smart Match sémaként',card);
   studio.type='button';
   studio.addEventListener('click',async()=>{
    if(searchId!==searchCounter||currentProfile!==profile()){say('A keresés vagy profil megváltozott. Indíts új keresést.');return}
    studio.disabled=true;
    try{
     const {writeImportDraft}=await import('/berlet-app/healthhub/guardian/smart-match-studio/schema-import-v1.mjs?v=1');
     if(searchId!==searchCounter||currentProfile!==profile())throw Error('Profil vagy keresés megváltozott.');
     writeImportDraft(w.sessionStorage,item,currentProfile);
     const url=new URL('/berlet-app/healthhub/guardian/smart-match-studio/',w.location.href);
     url.searchParams.set('profile',currentProfile);url.searchParams.set('import','1');
     w.location.assign(url.href);
    }catch(e){say('A sémaimport nem sikerült: '+String(e.message||e));studio.disabled=false}
   });
   const save=bkkTag('button','st22-bkk-save','💾 Mentés My Tripsbe',card);
   save.type='button';
   save.addEventListener('click',async()=>{
    if(searchId!==searchCounter||currentProfile!==profile()){
     say('A keresés vagy a családi profil megváltozott. Indíts új keresést.');return;
    }
    save.disabled=true;save.textContent='🔐 Jogosultság és felhőmentés ellenőrzése…';
    let result;
    try{result=await w.SH9_BKK_SEARCH_V1107.save(item,currentProfile)}
    catch(_){result={status:'save_failed'}}
    if(searchId!==searchCounter||currentProfile!==profile()){
     say('A profil változott a mentés közben. Ellenőrizd a My Tripsben.');return;
    }
    if(result?.status==='saved'){
     save.textContent='✓ Mentve · My Trips megnyitása';
     say('✓ Hitelesített BKK TripPack mentve · My Trips megnyitása.');
     const url=new URL('../../my-trips/',w.location.href);
     url.searchParams.set('trip',result.tripId);
     url.searchParams.set('details','1');
     w.location.assign(url.href);return;
    }
    const statuses={
     login_required:'A mentéshez jelentkezz be a Family Guardba.',
     access_denied:'Nem vagy jogosult a kiválasztott családi profil mentéseire.',
     profile_changed_or_unverified:'Profilváltás vagy elavult találat. Indíts új keresést.',
     feed_expired:'A hivatalos BKK-menetrend időközben lejárt. Új keresés szükséges.',
     cloud_saved_local_pending:'A felhőmentés megtörtént, de a helyi másolat még nem frissült. My Trips → Szinkron.',
     confirmation_failed:'A felhőmentést nem sikerült visszaigazolni. Ellenőrizd a My Tripsben.',
     cloud_read_failed:'A privát felhőarchívum most nem olvasható.',
     cloud_write_failed:'Nem sikerült a felhőbe menteni.',
     save_failed:'Nem sikerült elmenteni az útvonalat.'
    };
    say('⚠️ '+(statuses[result?.status]||'A mentés nem igazolt: '+String(result?.status||'hiba')));
    save.textContent='💾 Mentés My Tripsbe';save.disabled=false;
   });
  });
  focusResults();
 }
 async function resolveKnownPlaces(searchId){
  for(const field of fields){
   const typed=field.input.value.trim();
   if(!typed)continue;
   if(isRamArt(typed)){
    choose(field,RAM_ART);continue;
   }
   if(!isDavidAlias(typed))continue;
   if(isDavidFavorite(local[field.key])&&Number.isFinite(local[field.key].lat))continue;
   let saved=davidFavorite();
   if(!saved){
    const family=w.HH_TRAVEL_FAVORITES_V972;
    if(family?.sync)try{await family.sync(true)}catch(_){}
    if(searchId!==searchCounter)return 'A keresés megváltozott. Indíts új keresést.';
    saved=davidFavorite();
   }
   if(!saved)return 'A „Dávid & Anna Otthona” mentett cím most nem elérhető. Jelentkezz be a Family Guardba, majd frissítsd a családi kedvenceket. Nem használunk kitalált címet.';
   choose(field,saved);
  }
  return null;
 }
 async function searchTrip(event){
  event.preventDefault();clearAll();resultView?.unlockSound?.();
  const searchId=++searchCounter;
  if(results)results.hidden=false;
  const placeError=await resolveKnownPlaces(searchId);
  if(searchId!==searchCounter)return;
  if(placeError){unavailable(placeError);return}
  const query=snapshot();
  if(!query.from||!query.to){unavailable('Az útvonalhoz mindkét hely szükséges. Válassz indulási helyet és célt a prediktív listából.');return}
  if(fold(query.from)===fold(query.to)){unavailable('Az indulási és érkezési hely nem lehet azonos.');return}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(query.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(query.time)){
   unavailable('Kérlek, válassz érvényes dátumot és időpontot.');return}
  const method=searchMethod();
  // V5 uses these same predictive fields and the user's actual selected GPS
  // coordinates (when available) plus Budapest-local mode/date/time.
  // Separate mode ONLY. No background/prefetch/automatic paid Google calls.
  if(method==='google_api_v5'){
   const response=w.SH9_SMART_TRIP_V5_API?.open?.({
    query,places:selectedPlaces(),profile:profile(),priority:priority.value
   });
   if(response?.status==='started'){
    // V5 is now a single-click in-page search. Keep results visible; the
    // independent Léna BKK mode and all existing providers are unchanged.
    if(results)results.hidden=false;
    return;
   }
   unavailable(response?.message||'A V5 Google API kereső nem érhető el. Frissítsd az oldalt.');
   return;
  }
  unavailable('Ellenőrzöm az elérhető, hiteles menetrendi adatokat…');
  const instant=whenInstant(query);
  if(!instant){unavailable('A választott időpont nem értelmezhető a budapesti időzónában.');return}
  if(method==='chatgpt'){chatgptHandoff(query);return}
  if(method==='google'){googleHandoff(query);return}
  if(method==='bkk_gtfs'){
   const engine=w.SH9_BKK_SEARCH_V1107;
   if(!engine?.search){unavailable('A BKK v1107 próbamotor nem töltődött be. Frissítsd az oldalt.');return}
   unavailable('🔎 Hivatalos BKK-menetrend betöltése és ellenőrzése…');
   let result;
   try{result=await engine.search(query,instant)}
   catch(_){result={status:'feed_unavailable'}}
   if(searchId!==searchCounter)return;
   if(result.status==='ok'){showBkkResults(result,query,searchId);return}
   const messages={
    unknown_stop:'A megadott hely nem pontos BKK-megálló. Válassz mindkét mezőben a BKK javaslatai közül.',
    not_covered_stop:'A megálló szerepel a teljes BKK-listában, de a négy tesztjárat (17, 19, 41, 260) még nem érinti. Válassz másik BKK-megállót.',
    outside_feed:'Az adott nap nincs az ellenőrzött BKK-menetrend érvényességi időszakában.',
    no_verified_route:'Nem található ellenőrzött közvetlen vagy egy átszállásos kapcsolat a négy próba-járat menetrendjében. A teljes BKK-hálózat még nincs bekötve.',
    feed_unavailable:'A hivatalos BKK-adat most nem elérhető, lejárt vagy sérült.',
    session_limit:'A BKK-próbakeresés napi munkameneti kerete elfogyott.',
    invalid_query:'A dátum, idő vagy indulási és érkezési megálló érvénytelen.',
    invalid_trip_pack:'A menetrendi adat nem felel meg a biztonságos SH9 TripPack-sémának.'
   };
   unavailable(messages[result.status]||'BKK menetrendi keresés: '+String(result.status));
   return;
  }
  if(method==='lena_native'){
   const pilot=w.SH9_LENA_NATIVE_V1104;
   if(!pilot?.search){unavailable('Léna Native előnézet nem töltődött be. Frissítsd az oldalt.');return}
   unavailable('🧪 Léna Native: szolgáltatói keresés ellenőrzése…');
   const result=await pilot.search(query,instant,local,profile(),priority.value);
   if(searchId!==searchCounter)return;
   if(result.status==='saved'){
    say('✓ Útiterv felhőbe mentve · Trip Flow megnyitása…');
    const url=new URL('./',w.location.href);
    url.searchParams.set('trip',result.tripId);
    url.searchParams.set('details','1');
    w.location.assign(url.href);
    return;
   }
   const messages={
    source_not_ready:'🧪 Léna Native előnézet működik, de az ellenőrzött szolgáltató és a költségkeret még nincs aktiválva. Nem történt fizetős keresés vagy mentés.',
    authentication_missing:'A privát kereséshez jelentkezz be a Family Guardba.',
    access_denied:'Ehhez a profilhoz nincs felhőjogosultság.',
    no_verified_route:'A szolgáltató erre az időpontra nem igazolt járatot. Kitalált útvonalat nem mentünk.',
    session_limit:'Tesztkorlát: 3 keresés munkamenetenként.',
    cooldown:'Próbáld újra legalább 20 másodperc múlva.',
    save_failed:'A felhőmentés nem sikerült, ezért az útiterv nem mentődött.',
    cloud_saved_local_failed:'A felhőmentés megtörtént, de a telefonos tároló nem frissült. My Trips → Frissítés.',
    service_missing:'A tesztkapcsolat beállításai hiányoznak.',
    network_unavailable:'A Léna Native próbakapcsolat most nem elérhető.'
   };
   unavailable(messages[result.status]||'🧪 Léna Native teszt: '+String(result.status||'ismeretlen állapot'));
   return;
  }
  // Only the explicitly selected SH9 experimental mode reaches the limited
  // local GTFS / gated (disabled-by-default) multimodal backend.
  // Paid native multimodal backend is OFF by default. It runs only after the
  // explicit approval flags, family authorization and endpoint are configured.
  if(multiGateway?.enabled?.()){
   const unified=await multiGateway.search({...query,when:instant,priority:priority.value},local,resultRenderer);
   if(searchId!==searchCounter)return;
   if(unified.status==='ok'&&resultView?.open?.(unified.data)){
    if(results)results.hidden=true;
    return;
   }
  }
  const available=await loadRailData();
  if(searchId!==searchCounter)return;
  if(!available){noVerifiedRoute('Ezen a készüléken nincs ellenőrzött saját útvonaladat. Próbáld a Léna (ChatGPT) keresést.');return}
  const result=rail.route(available,{from:query.from,to:query.to,mode:query.mode,when:instant},{limit:60,maxTransfers:1,localOnly:true,ranking:'recommended'});
  if(result.status!=='ok'||!result.journeys?.length){
   noVerifiedRoute(result.status==='station-not-in-feed'
    ?'A helyi MÁV-menetrend nem ismeri fel a címeket állomásként.'
    :'A kiválasztott időben nincs ellenőrzött helyi vasúti találat.');return
  }
  if(!renderJourneys(rank(result.journeys,query,instant),query,instant,available))
   noVerifiedRoute('A helyi menetrend nem adott megjeleníthető, ellenőrzött útitervet.');
 }
 function profileChanged(clearFields){
  const p=profile();
  d.documentElement.dataset.st22Profile=p;
  const button=$('st22Profile');
  if(button){
   const name=p==='m'?'Mónika':'Zsolt';
   const photo=$('st22ProfilePhoto'),avatars=w.HH_GOLDEN_AVATARS_V529||{};
   if(photo){if(avatars[p])photo.src=avatars[p];photo.alt=name+' eredeti profilképe'}
   button.setAttribute('aria-label','Aktív profil: '+name+'. Váltás '+(p==='m'?'Zsoltra':'Mónikára')+'.');
   button.title=name+' · Profilváltás';
  }
  restoreMethod();
  if(clearFields){searchCounter++;resultView?.close?.();clearAll();from.value='';to.value='';local.origin=null;local.destination=null;list.replaceChildren();if(results)results.hidden=true;say('Profilváltás kész. Válassz két új helyet a saját útvonaltervezéshez.')}
 }
 function showFamilyMap(){
  clearAll();
  const query=snapshot();
  const origin=local.origin,target=local.destination;
  function verified(x){return !!x&&Number.isFinite(x.lat)&&Number.isFinite(x.lng)&&typeof x.name==='string'}
  const both=verified(origin)&&verified(target);
  const draft={...query,created:Date.now(),source:both?'sh9-bkk-grand-v3':'sh9-public-transport-smart-trip-v1'};
  if(both)draft.verified={
   origin:{name:origin.actualName||origin.name,displayName:origin.name,subtitle:origin.subtitle||'',lat:origin.lat,lng:origin.lng},
   destination:{name:target.actualName||target.name,displayName:target.name,subtitle:target.subtitle||'',lat:target.lat,lng:target.lng}
  };
  try{w.sessionStorage.setItem(sessionKey,JSON.stringify(draft))}
  catch(_){say('A Family Guard térképre történő átadás nem sikerült.');return}
  w.location.assign('../../../../healthhub/guardian/#hhSmartHubDestinationV802');
 }
 // v1029: a real full-tile hit button opens the native input picker.
 // No nested label synthetic click and no competing input-icon activation.
 [date,time].forEach(input=>{
  if(!input)return;
  const tile=input.closest('.st22-setting');
  const hit=tile?.querySelector('.st22-picker-hit');
  if(!hit)return;
  function openPicker(){
   try{if(typeof input.showPicker==='function'){input.showPicker();return}}catch(_){}
   input.focus({preventScroll:true});
   try{input.click()}catch(_){}
  }
  hit.addEventListener('click',openPicker);
  function syncAccessible(){
   const prefix=input.type==='date'?'Dátum':'Időpont';
   hit.setAttribute('aria-label',prefix+' kiválasztása'+(input.value?' · '+input.value:''));
  }
  input.addEventListener('change',syncAccessible);
  input.addEventListener('input',syncAccessible);
  syncAccessible();
 });
 fields.forEach(wire);
 // Mobile keyboard dock is a view of these ORIGINAL fields. On dismissal,
 // cancel pending Photon requests so predictions cannot leak into the planner.
 w.addEventListener('sh9-smart-trip-predictive-close-v1088',e=>{
  const field=fields.find(f=>f.key===e.detail?.key);
  if(field){abort(field.key);close(field)}
 });
 // v1140: favorites are grey hints, never implicit input values.
 const SEARCH_PLACEHOLDERS={origin:'Indulási hely vagy megálló',destination:'Célállomás vagy cím'};
 function refreshFavoritePlaceholders(){
  const favorites=favoriteItems('');
  const first=favorites[0],second=favorites.find(x=>x.name!==first?.name);
  for(const field of fields){
   const suggestion=field.key==='origin'?first:second||first;
   field.input.placeholder=suggestion?'Pl. '+suggestion.name:SEARCH_PLACEHOLDERS[field.key];
  }
 }
 function clearImplicitInitialValues(){
  for(const field of fields){
   // Browser-restored text cannot masquerade as an explicitly chosen favorite.
   if(local[field.key]===null){
    field.input.value='';
    delete field.input.dataset.st22Chosen;
   }
  }
  refreshFavoritePlaceholders();
 }
 clearImplicitInitialValues();
 // v1140: only a user-clicked Smart Match handoff may prefill favorite fields.
 function applyFamilyHandoff(){
  let packet;
  try{
   const raw=w.sessionStorage.getItem('sh9-smart-trip-family-handoff-v1140');
   w.sessionStorage.removeItem('sh9-smart-trip-family-handoff-v1140');
   packet=JSON.parse(raw||'null');
  }catch(_){return}
  if(!packet||packet.schema!=='sh9.smart-trip.family-handoff/1'||
   packet.profile!==profile()||!Number.isFinite(packet.sentAt)||
   Date.now()-packet.sentAt<0||Date.now()-packet.sentAt>120000)return;
  const forward=packet.from==='Otthon'&&packet.to==='Dávid & Anna Otthona';
  const reverse=packet.from==='Dávid & Anna Otthona'&&packet.to==='Otthon';
  if(!forward&&!reverse)return;
  const favorites=favoriteItems('');
  for(const [field,label] of [[fields[0],packet.from],[fields[1],packet.to]]){
   const item=favorites.find(x=>fold(x.name)===fold(label)||fold(x.actualName)===fold(label));
   if(item)choose(field,item);
   else{
    field.input.value=label;
    field.input.dataset.st22Chosen='family-handoff-label';
    local[field.key]={name:label,type:'family-handoff-label'};
   }
  }
  say('🧭 Dávidék oda-vissza irány betöltve. Kiemelt útvonal: 260 → 17/19 → 4/6 (visszafelé fordítva). Válassz időpontot, majd indíts keresést.');
 }
 // v1031: refresh an open suggestion list after the shared 40 places sync.
 w.addEventListener('hh-travel-favorites-changed',()=>{
  fields.forEach(field=>{
   if(d.activeElement!==field.input)return;
   const q=field.input.value.trim();
   const fav=q?suggestions(q):favoriteItems('');
   if(fav.length)render(field,fav.slice(0,8));
  });
  refreshFavoritePlaceholders();
 });
 d.querySelectorAll('[data-st22-mode]').forEach(btn=>btn.addEventListener('click',()=>updateMode(btn.dataset.st22Mode)));
 // Explicit date/time editing always changes an implicit 'now' search to a scheduled departure.
 [date,time].forEach(field=>field?.addEventListener('change',()=>{if(mode==='now')updateMode('depart')}));
 $('st22Swap')?.addEventListener('click',()=>{
  clearAll();const v=from.value;from.value=to.value;to.value=v;
  const t=local.origin;local.origin=local.destination;local.destination=t;
 });
 d.addEventListener('pointerdown',e=>{if(!e.target.closest('.st22-place')&&!e.target.closest('#st22KeyboardDockV1088'))fields.forEach(close)});
 form.addEventListener('submit',searchTrip);
 methodSelect?.addEventListener('change',()=>{
  const choice=searchMethod();
  fields.forEach(f=>{abort(f.key);close(f)});
  if(choice==='bkk_gtfs'){
   say('🚌 BKK v1107: írj be két pontos BKK-megállót. A hivatalos GTFS csak menetrendi, nem élő.');
   const engine=w.SH9_BKK_SEARCH_V1107;
   if(engine?.load)void engine.load().then(()=>{
    const focused=fields.find(f=>f.input===d.activeElement);
    if(focused&&focused.input.value.trim())render(focused,suggestions(focused.input.value.trim()));
   }).catch(()=>say('BKK: a menetrendi adat ellenőrzése sikertelen. Próbáld újra.'));
  }
  try{w.localStorage.setItem(METHOD_KEY+profile(),choice)}
  catch(_){say('A keresési mód most használható, de a mentése sikertelen.')}
 });
 $('st22Favorites')?.addEventListener('click',()=>{
  const field=!from.value.trim()?from:!to.value.trim()?to:from;
  const dock=w.SH9_SMART_TRIP_KEYBOARD_V1088;
  if(dock?.open&&w.matchMedia?.('(max-width:640px)').matches){dock.open(field===from?'origin':'destination');return}
  field.focus();field.scrollIntoView?.({behavior:'smooth',block:'center'});
 });
 // v1032: the Map button is owned by the full-screen MapLibre overlay.
 // The former handoff to the Family Guard card remains unused here.
 $('st22Notifier')?.addEventListener('click',()=>{
  const note=$('st22Notice');
  if(note)note.hidden=!note.hidden;
 });
 $('st22Profile')?.addEventListener('click',()=>{
  try{w.localStorage.setItem('hh-profile',profile()==='m'?'z':'m')}catch(_){say('A profilváltás nem menthető a böngészőben.');return}
  profileChanged(true);
 });
 w.addEventListener('pageshow',e=>{profileChanged(false);if(!e.persisted)clearImplicitInitialValues()});
 w.addEventListener('storage',e=>{if(e.key==='hh-profile')profileChanged(true)});
 profileChanged(false);
 updateMode('now');
 applyFamilyHandoff();
 // Selected places stay local to this page; the map receives only validated
 // user-selected records, never a location inferred from free-text.
 function selectedPlaces(){
  function safe(p){return p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)
   ?{name:String(p.name||''),actualName:String(p.actualName||p.name||''),
      subtitle:String(p.subtitle||''),lat:p.lat,lng:p.lng}:null}
  return {origin:safe(local.origin),destination:safe(local.destination)};
 }
 w.SH9_SMART_TRIP_AI_V1022=Object.freeze({version:'1032',snapshot,loadRailData,rank,selectedPlaces});
})(window,document);
