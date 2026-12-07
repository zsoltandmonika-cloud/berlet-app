/* Smart Arrival configuration v1 · local drafts + explicit bounded 260 server pilot.
 * One-step activation for existing server-supported rules; unsupported rules remain explicitly inactive.
 * Existing BKK static patterns supply exact route/direction/stop identifiers. */
(function(w,d){
'use strict';
const LIMIT=10,TITLE_LIMIT=80,MESSAGE_LIMIT=240,KEY='sho-arrival-drafts-v1-',FEED='../../healthhub/guardian/bkk-network-v806.json';
const modes={bus:'Busz',tram:'Villamos',trolleybus:'Troli',trolley:'Troli',subway:'Metró',rail:'Vasút',ferry:'Hajó'};
function catalog(raw){
 if(raw?.schemaVersion!==1||!Array.isArray(raw.routes))return [];
 const map=new Map();
 for(const r of raw.routes){
  if(typeof r?.id!=='string'||typeof r.mode!=='string'||!['0','1'].includes(String(r.direction))||!Array.isArray(r.stops)||!r.id||r.id.length>20)continue;
  const key=r.mode+':'+r.id+':'+r.direction;
  const prior=map.get(key),merge260=r.mode==='bus'&&r.id==='260';
  if(prior&&!merge260)continue;
  const stops=[],seen=new Set(),counts=new Map();
  for(const s of r.stops){if(!Array.isArray(s)||typeof s[0]!=='string'||typeof s[1]!=='string'||!s[0]||!s[1]||seen.has(s[0]))continue;seen.add(s[0]);counts.set(s[1],(counts.get(s[1])||0)+1);stops.push({id:s[0],name:s[1]})}
  if(!stops.length)continue;
  if(prior){const prev=prior.stops.map(s=>({id:s.id,name:s.name}));const combined=new Map((stops.length>=prev.length?[...stops,...prev]:[...prev,...stops]).map(s=>[s.id,s]));stops.splice(0,stops.length,...combined.values());counts.clear();for(const s of stops)counts.set(s.name,(counts.get(s.name)||0)+1)}
  map.set(key,{key,routeKey:r.mode+':'+r.id,route:r.id,mode:r.mode,direction:Number(r.direction),headsign:String(r.headsign||'').slice(0,120),stops:stops.map(s=>({...s,label:counts.get(s.name)>1?s.name+' · '+s.id:s.name}))});
 }
 return [...map.values()].sort((a,b)=>a.route.localeCompare(b.route,'hu',{numeric:true})||a.direction-b.direction||a.mode.localeCompare(b.mode));
}
function plain(s,max){
 if(typeof s!=='string')return '';
 return Array.from(s.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim()).slice(0,max).join('');
}
function notificationText(x){
 const r=plain(x?.routeLabel||x?.routeKey?.split(':').pop()||'Járat',80);
 const stop=plain(x?.stopName||x?.stopId||'Kiválasztott megálló',150);
 const approach=x?.trigger==='approach';
 return {title:plain(x?.customTitle,TITLE_LIMIT)||'🚌 '+r+' · '+(approach?'Közeledik':'Megérkezett'),
 body:plain(x?.customMessage,MESSAGE_LIMIT)||(approach?r+' közeledik a megállóhoz: '+stop+'.':r+' megérkezett ide: '+stop+'.')};
}
function normalize(x){
 if(!x||typeof x.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(x.id))return null;
 const str=(s,n)=>typeof s==='string'?s.slice(0,n):'';
 return {id:x.id,routeKey:str(x.routeKey,50),direction:x.direction===1?1:0,stopId:str(x.stopId,50),routeLabel:str(x.routeLabel,80),headsign:str(x.headsign,120),stopName:str(x.stopName,150),trigger:x.trigger==='approach'?'approach':'arrival',repeat:['once','weekdays','daily'].includes(x.repeat)?x.repeat:'once',date:/^\d{4}-\d{2}-\d{2}$/.test(x.date||'')?x.date:'',start:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.start||'')?x.start:'07:00',end:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.end||'')?x.end:'08:00',sound:x.sound!==false,requested:x.requested===true,customTitle:plain(x.customTitle,TITLE_LIMIT),customMessage:plain(x.customMessage,MESSAGE_LIMIT),controlVersion:x.controlVersion===3?3:1,activationId:typeof x.activationId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x.activationId)?x.activationId:null};
}
function load(storage,profile){try{const list=JSON.parse(storage.getItem(KEY+profile)||'[]');if(!Array.isArray(list))return [];const seen=new Set();return list.map(normalize).filter(x=>x&&!seen.has(x.id)&&seen.add(x.id)).slice(0,LIMIT)}catch{return []}}
function save(storage,profile,list){try{storage.setItem(KEY+profile,JSON.stringify(list));return true}catch{return false}}
function validate(x,rows){
 const r=rows.find(y=>y.routeKey===x.routeKey&&y.direction===x.direction),stop=r?.stops.find(y=>y.id===x.stopId);
 if(!r||!stop)return 'Válassz ellenőrzött járatot, irányt és megállót.';
 if(!x.start||!x.end||x.start===x.end)return 'Adj meg eltérő kezdő és záró időpontot.';
 if(x.repeat==='once'&&!x.date)return 'Az egyszeri figyeléshez válassz dátumot.';
 if(x.repeat==='once'){const t=new Date(x.date+'T'+x.start+':00');if(!Number.isFinite(t.getTime())||t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')!==x.date)return 'Érvénytelen dátum.'}
 return '';
}
// Convert civil Budapest time to an unambiguous UTC timestamp; reject DST gaps/folds.
function budapestInstant(date,time){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))return NaN;
 const naive=Date.parse(date+'T'+time+':00Z');if(!Number.isFinite(naive))return NaN;
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const matches=[60,120].map(m=>naive-m*60000).filter(t=>{const p=Object.fromEntries(fmt.formatToParts(t).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day===date&&p.hour+':'+p.minute===time});
 return matches.length===1?matches[0]:NaN;
}
function pilotScope(x,owner){
 if(!['zsolt','monika'].includes(owner))return 'Válassz érvényes Family Guard profilt.';
 if(x.routeKey==='bus:260'){
  if(x.direction===1){
   if(!["007881","007883","007949","008412","009153","056123","056124","F00518","F00520","F00522","F00549","F00592","F00596","F00597","F00617","F00630","F00680"].includes(x.stopId))return 'Válassz validált 260-as megállót Harsánylejtő irányban.';
  }else if(x.direction===0){
   if(!["007949","009153","056124","F00519","F00521","F00550","F00558","F00570","F00618","F00631","F00669"].includes(x.stopId))return 'Válassz validált 260-as megállót Óbudai rendelőintézet irányban.';
  }else return 'Válassz támogatott 260-as irányt: Harsánylejtő vagy Óbudai rendelőintézet.';
  if(!['arrival','approach'].includes(x.trigger))return 'Válassz érkezést vagy közeledést.';
 }else if(['tram:17','tram:19'].includes(x.routeKey)){
  if(x.direction!==(x.routeKey==='tram:17'?1:0)||x.stopId!=='F00590')return 'Váradi utca, 17 Savoya Park / 19 Kelenföld irány.';
  if(x.trigger!=='arrival')return 'A villamospilot csak érkezést támogat.';
 }else return 'Támogatott pilot: 260, 17, 19.';
 if(x.repeat!=='once')return 'Az ismétlődő figyelés még helyi terv; válaszd az Egyszeri beállítást.';
 return '';
}
function pilotWindow(x,owner,now=Date.now()){
 const reason=pilotScope(x,owner);if(reason)return {error:reason};
 let date=x.date;if(x.end<x.start){const t=Date.parse(date+'T00:00:00Z');if(!Number.isFinite(t))return {error:'Érvénytelen dátum.'};date=new Date(t+86400000).toISOString().slice(0,10)}
 const a=budapestInstant(x.date,x.start),b=budapestInstant(date,x.end);
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a||b-a>7200000||a<now-7200000||a>now+900000||b<=now)return {error:'Egyszeri, legfeljebb 2 órás, most futó vagy 15 percen belül induló időablak szükséges.'};
 if(x.routeKey.startsWith('tram:')&&b>Date.parse('2026-12-05T12:00:00Z'))return {error:'A villamospilot december 5-én 13:00-kor lezárul.'};
 return {start:new Date(a).toISOString(),end:new Date(b).toISOString()};
}
// v3 schedules use the same validated 260 direction/stop scope; recurrence is server-owned.
function scheduleWindow(x,owner,now=Date.now()){
 const reason=pilotScope({...x,repeat:'once'},owner);
 if(reason||x.routeKey!=='bus:260')return {error:reason||'Ehhez a járathoz még nem érhető el háttérfigyelés.'};
 if(!['once','daily','weekdays'].includes(x.repeat)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.start||'')||!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.end||'')||x.start===x.end)return {error:'Adj meg érvényes, eltérő időpontokat.'};
 if(x.repeat==='once'){
  const a=budapestInstant(x.date,x.start);let date=x.date;
  if(x.end<x.start){const t=Date.parse(date+'T00:00:00Z');if(!Number.isFinite(t))return {error:'Érvénytelen dátum.'};date=new Date(t+86400000).toISOString().slice(0,10)}
  const b=budapestInstant(date,x.end);
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a||b<=now)return {error:'Érvénytelen vagy már lezárult időablak.'};
 }
 return {repeat:x.repeat,date:x.repeat==='once'?x.date:null,startTime:x.start,endTime:x.end};
}
const terminal=new Set(['provider-accepted','revoked','expired','failed','uncertain','cancelled']);
if(typeof module==='object'&&module.exports)module.exports={catalog,normalize,load,save,validate,notificationText,plain,pilotScope,pilotWindow,scheduleWindow,budapestInstant,LIMIT,TITLE_LIMIT,MESSAGE_LIMIT};
if(!w||!d)return;
const $=id=>d.getElementById(id);
const panel=$('ncArrivalV1'),list=$('ncArrivalListV1'),form=$('ncArrivalFormV1'),status=$('ncArrivalStatusV1'),add=$('ncArrivalAddV1');
if(!panel||!list||!form||!status||!add)return;
const fields={route:$('ncArrivalRouteV1'),direction:$('ncArrivalDirectionV1'),stop:$('ncArrivalStopV1'),trigger:$('ncArrivalTriggerV1'),repeat:$('ncArrivalRepeatV1'),date:$('ncArrivalDateV1'),start:$('ncArrivalStartV1'),end:$('ncArrivalEndV1'),sound:$('ncArrivalSoundV1'),requested:$('ncArrivalRequestedV1'),customTitle:$('ncArrivalCustomTitleV1'),customMessage:$('ncArrivalCustomMessageV1')};
const profile=()=>{try{return w.localStorage.getItem('hh-profile')==='m'?'monika':'zsolt'}catch{return 'zsolt'}};
let current=profile(),rows=[],flight=null,editing=null,busy=false;
const remoteStates=new Map(),remotePhases=new Map(),cardFeedback=new Map();
let refreshing=false,lastRefresh=0,refreshQueued=false;
function tell(s){status.textContent=s}
function node(tag,text){const n=d.createElement(tag);if(text)n.textContent=text;return n}
function options(select,items,placeholder){select.replaceChildren();if(placeholder){const o=node('option',placeholder);o.value='';select.append(o)}for(const [value,label] of items){const o=node('option',label);o.value=value;select.append(o)}}
function routes(){return [...new Map(rows.map(r=>[r.routeKey,r])).values()].map(r=>[r.routeKey,r.route+' · '+(modes[r.mode]||r.mode)])}
function directionOptions(wanted){options(fields.direction,rows.filter(r=>r.routeKey===fields.route.value).map(r=>[String(r.direction),r.headsign||'Irány '+r.direction]),'Válassz irányt');if(wanted!==undefined)fields.direction.value=String(wanted);stopOptions()}
function stopOptions(wanted){const r=rows.find(r=>r.routeKey===fields.route.value&&String(r.direction)===fields.direction.value);options(fields.stop,(r?.stops||[]).map(s=>[s.id,s.label]),'Válassz megállót');if(wanted)fields.stop.value=wanted}
function preview(){
 const r=rows.find(r=>r.routeKey===fields.route.value&&String(r.direction)===fields.direction.value);
 const s=r?.stops.find(s=>s.id===fields.stop.value);
 const info=notificationText({routeLabel:r?r.route+' · '+(modes[r.mode]||r.mode):'',stopName:s?.label,trigger:fields.trigger.value,customTitle:fields.customTitle.value,customMessage:fields.customMessage.value});
 $('ncArrivalPreviewTitleV1').textContent=info.title;
 $('ncArrivalPreviewBodyV1').textContent=info.body;
 $('ncArrivalMessageCountV1').textContent=Array.from(fields.customMessage.value).length+' / '+MESSAGE_LIMIT;
}
function remoteKey(owner,x){return owner+':'+x.activationId}
function remoteState(x){return x.activationId?(remoteStates.get(remoteKey(current,x))||'unknown'):'draft'}
function editable(x){return !locked(x)||(x.controlVersion===3&&remoteState(x)==='armed')}
function locked(x){const s=remoteState(x);return x.activationId&&!terminal.has(s)&&!(x.controlVersion===3&&s==='not_found')&&!(s==='not_found'&&Number.isFinite(budapestInstant(x.date,x.start))&&Date.now()>Date.parse(pilotEnd(x))+120000)}
function pilotEnd(x){let date=x.date;if(x.end<x.start){const t=Date.parse(date+'T00:00:00Z');if(!Number.isFinite(t))return '';date=new Date(t+86400000).toISOString().slice(0,10)}const ms=budapestInstant(date,x.end);return Number.isFinite(ms)?new Date(ms).toISOString():''}
function remoteLabel(s,x){
 if(s==='armed'&&x.controlVersion===3)return ({watching:'🟢 Figyelés aktív',scheduled:'🟠 Ütemezve',starting:'🟠 Figyelés indul',processing:'🟠 Értesítés folyamatban',device_pending:'🟠 Push-regisztráció ellenőrzése szükséges',completed:'⚪ Mai figyelés lezárva'})[remotePhases.get(remoteKey(current,x))]||'🟠 Ütemezés ellenőrzése';
 return ({armed:'🟢 Bekapcsolva',claimed:'🟠 Esemény feldolgozása','provider-accepted':'🟢 Push szolgáltató elfogadta',revoked:'⚪ Visszavonva',expired:'⚪ Lejárt',failed:'🔴 Sikertelen',uncertain:'🟠 Kézbesítés bizonytalan',cancelled:'⚪ Leállítva',not_found:'⚪ Nincs szerveroldali rekord',unknown:'🟠 Állapot betöltése',device_pending:'🟠 Push-regisztráció ellenőrzése szükséges',login_required:'🟠 Bejelentkezés szükséges',status_error:'🟠 Állapotellenőrzési hiba',unavailable:'🟠 Szerver nem elérhető'})[s]||'⚪ Nem aktív'}
const failures={tram_worker_required:'Frissítsd a SHO-t: a villamos értesítést kezelő aktív Service Worker még nem érhető el.',login:'Jelentkezz be a Family Guardba.',missing_subscription:'Ezen a böngészőn kapcsold be és teszteld az Android push értesítést.',current_device_not_subscribed:'A készülék nincs az aktuális profilhoz teszteltként regisztrálva.',outside_pilot_scope:'Nem támogatott pilot konfiguráció.',outside_pilot_window:'A szerver elutasította az időablakot.',duplicate_active:'Egy ilyen figyelés már aktív.',activation_limit:'A pilot elérte a figyelési limitet.',activation_conflict:'Az aktiválás adatai ütköznek.',profile_access_denied:'Nincs profilhozzáférés.',profile_changed:'A profil megváltozott.'};
function arrivalErrorState(e){
 const code=String(e?.message||'');
 if(['missing_subscription','current_device_not_subscribed'].includes(code))return 'device_pending';
 if(code==='login')return 'login_required';
 return failures[code]?'status_error':'unavailable';
}
function acceptState(owner,x,data){
 remoteStates.set(remoteKey(owner,x),data.state);
 if(data.phase)remotePhases.set(remoteKey(owner,x),data.phase);
}
async function refreshStates(force=false){
 if(refreshing||busy){refreshQueued=true;return}
 if(!form.hidden)return;
 if(!force&&Date.now()-lastRefresh<10000)return;
 if(!w.SHO_WEBPUSH_V3?.arrivalControl)return;
 const owner=current;refreshing=true;lastRefresh=Date.now();
 try{
  for(const x of load(w.localStorage,owner).filter(y=>y.activationId)){
   if(current!==owner||profile()!==owner||busy)break;
   try{
    const data=await w.SHO_WEBPUSH_V3.arrivalControl('status',{id:x.activationId,version:x.controlVersion,route:x.routeKey,direction:x.direction,stop:x.stopId,trigger:x.trigger});
    if(current!==owner||profile()!==owner||busy)break;
    const items=load(w.localStorage,owner),fresh=items.find(y=>y.id===x.id&&y.activationId===x.activationId);
    if(!fresh)continue;
    acceptState(owner,fresh,data);cardFeedback.delete(owner+':'+x.id);
    // Reconcile authoritative rule fields after reload or a lost edit response.
    if(x.controlVersion===3&&data.state!=='not_found'&&data.startTime&&data.endTime){
     const changed=fresh.routeKey!==data.routeKey||fresh.direction!==data.directionId||fresh.stopId!==data.stopId;
     let label={};
     if(changed){
      await getCatalog();if(current!==owner||profile()!==owner||busy)break;
      const route=rows.find(y=>y.routeKey===data.routeKey&&y.direction===data.directionId),stop=route?.stops.find(y=>y.id===data.stopId);
      label={routeLabel:route?route.route+' · '+(modes[route.mode]||route.mode):data.routeKey,headsign:route?.headsign||'',stopName:stop?.label||data.stopId};
     }
     const updated=normalize({...fresh,...label,routeKey:data.routeKey,direction:data.directionId,stopId:data.stopId,trigger:data.trigger,repeat:data.repeat,date:data.repeat==='once'?data.date:fresh.date,start:data.startTime,end:data.endTime,requested:data.state==='armed'});
     const latest=load(w.localStorage,owner);
     if(updated&&latest.some(y=>y.id===x.id&&y.activationId===x.activationId)&&JSON.stringify(updated)!==JSON.stringify(fresh))save(w.localStorage,owner,latest.map(y=>y.id===x.id?updated:y));
    }
   }catch(e){if(current===owner&&profile()===owner&&!busy){remoteStates.set(remoteKey(owner,x),arrivalErrorState(e));cardFeedback.set(owner+':'+x.id,failures[e?.message]||'A szerver válasza nem igazolható.')}}
  }
 }finally{refreshing=false;render();if(refreshQueued){refreshQueued=false;void refreshStates(true)}}
}
async function editActive(previous,x){
 if(busy||refreshing)return;
 const owner=current,win=scheduleWindow(x,owner);
 if(win.error){tell(win.error);return}
 busy=true;render();tell('Beállítás mentése…');
 try{
  const data=await w.SHO_WEBPUSH_V3.arrivalControl('edit',{id:previous.activationId,version:3,route:x.routeKey,direction:x.direction,stop:x.stopId,trigger:x.trigger,...win});
  if(data.state!=='armed')throw Error('rule_inactive');
  const items=load(w.localStorage,owner);
  const updated=normalize({...x,activationId:previous.activationId,controlVersion:3,requested:true});
  if(!save(w.localStorage,owner,items.map(y=>y.id===x.id&&y.activationId===previous.activationId?updated:y)))throw Error('storage');
  acceptState(owner,updated,data);
  if(current===owner&&profile()===owner){close();cardFeedback.delete(owner+':'+x.id);tell(data.phase==='device_pending'?'Mentve. A kézbesítés push-regisztrációra vár.':'Mentve. A figyelés bekapcsolva maradt.')}
 }catch(e){if(current===owner&&profile()===owner)tell(e?.message==='delivery_in_progress'?'Értesítés küldése folyamatban; próbáld újra rövidesen.':failures[e?.message]||'A mentés nem igazolható. A szerverállapotot automatikusan ellenőrizzük.')}
 finally{busy=false;render();void refreshStates(true)}
}
async function control(x,action){
 if(busy||refreshing)return;
 if(profile()!==current){switchProfile();tell('Profilváltás történt; ellenőrizd a kiválasztott profilt.');return}
 const owner=current,items=load(w.localStorage,owner),fresh=items.find(y=>y.id===x.id);
 if(!fresh||fresh.activationId!==x.activationId){render();tell('A konfiguráció megváltozott; ellenőrizd a kártyát.');return}
 const key=owner+':'+x.id;
 const feedback=(message)=>{cardFeedback.set(key,message);if(current===owner&&profile()===owner){tell(message);render()}};
 let record=fresh,win=null;
 if(action==='arm'){
  const version=record.activationId&&!terminal.has(remoteState(record))&&!(record.controlVersion!==3&&remoteState(record)==='not_found')?record.controlVersion:3;
  win=version===3?scheduleWindow(record,owner):pilotWindow(record,owner);if(win.error){feedback('🔴 Nem indult el: '+win.error);return}
  if(!w.SHO_WEBPUSH_V3?.arrivalControl){feedback('🔴 Frissítsd a SHO-t: az aktiválási kliens nem elérhető.');return}
  const known=remoteState(record);
  if(record.activationId&&!terminal.has(known)&&known!=='not_found'&&known!=='unknown'){feedback('A meglévő figyelést ellenőrizd vagy állítsd le.');return}
  if(!record.activationId||terminal.has(known)||known==='not_found'){
   record={...record,controlVersion:3,activationId:w.crypto.randomUUID()};
   if(!save(w.localStorage,owner,items.map(y=>y.id===record.id?record:y))){feedback('🔴 Nem menthető az aktiválási azonosító; nem indult figyelés.');return}
  }
 }
 if(!record.activationId)return;
 busy=true;feedback('🟠 Szerveroldali '+(action==='arm'?'aktiválás':action==='cancel'?'leállítás':'állapotellenőrzés')+'…');
 try{
  if(!w.SHO_WEBPUSH_V3?.arrivalControl)throw Error('arrival_gateway');
  const data=await w.SHO_WEBPUSH_V3.arrivalControl(action,{id:record.activationId,version:record.controlVersion,route:record.routeKey,direction:record.direction,stop:record.stopId,trigger:record.trigger,...(win||{})});
  acceptState(owner,record,data);
  feedback(remoteLabel(data.state,record)+(action==='arm'&&data.state!=='armed'?' · Az aktiválás nem történt meg.':data.state==='armed'&&data.phase!=='device_pending'?' · Szerveroldali ütemezés bekapcsolva.':data.state==='provider-accepted'?' · A telefonon való megjelenés külön ellenőrzendő.':''));
 }catch(e){
  remoteStates.set(remoteKey(owner,record),arrivalErrorState(e));refreshQueued=true;
  feedback('🔴 '+(failures[e?.message]||'A szerver válasza nem igazolható.')+' Az azonosító megmaradt; ellenőrizd az állapotot.');
 }finally{busy=false;render();if(refreshQueued){refreshQueued=false;void refreshStates(true)}}
}
function render(){
 const items=load(w.localStorage,current);list.replaceChildren();$('ncArrivalProfileV1').textContent=(current==='monika'?'Mónika':'Zsolt')+' · '+items.length+'/'+LIMIT+' konfiguráció';
 add.disabled=items.length>=LIMIT;
 if(!items.length){list.append(node('p','Még nincs járatfigyelés beállítva.'));return}
 for(const x of items){
  const card=node('article');card.className='nc-arrival-card';
  const head=node('div');head.className='nc-arrival-head';
  const title=node('strong',(x.routeLabel||x.routeKey||'Járat')+' · '+(x.stopName||x.stopId||'Megálló'));head.append(title);
  const pill=node('span',remoteLabel(remoteState(x),x));pill.className='nc-arrival-pill';head.append(pill);card.append(head);
  card.append(node('p',x.headsign+' · '+(x.trigger==='arrival'?'Érkezés':'Közeledés')+' · '+(x.repeat==='once'?x.date:x.repeat==='weekdays'?'Hétköznap':'Naponta')+' · '+x.start+'–'+x.end+(x.end<x.start?' (+1 nap)':'')+' · '+(x.sound?'Hang':'Néma')));
  const message=notificationText(x),sample=node('div');sample.className='nc-arrival-message-preview';
  sample.append(node('strong',message.title),node('p',message.body));card.append(sample);
  const controls=node('div');controls.className='nc-arrival-actions';
  const edit=node('button','Szerkesztés');edit.type='button';edit.addEventListener('click',()=>open(x));
  const state=remoteState(x);
  const del=node('button','Törlés');del.type='button';del.addEventListener('click',()=>{if(w.confirm('Törlöd ezt a járatfigyelési tervet?'))void deleteRule(x)});
  edit.disabled=busy||refreshing||!editable(x);del.disabled=busy||refreshing||!!(locked(x)&&x.controlVersion!==3);
  controls.append(edit,del);
  const reason=(x.activationId&&!terminal.has(state)&&state!=='not_found'&&x.controlVersion!==3?pilotWindow(x,current):scheduleWindow(x,current)).error;
  if(!reason&&(!locked(x)||state==='not_found')&&state!=='unknown'&&state!=='unavailable'){
   const arm=node('button','Bekapcsolás');arm.type='button';arm.disabled=busy||refreshing;arm.addEventListener('click',()=>control(x,'arm'));controls.append(arm);
  }else if(!locked(x)&&reason){
   const hint=node('p','Mentve · háttérfigyelés nem aktív: '+reason);card.append(hint);
  }
  if(state==='revoked'){const hint=node('p','A korábbi figyelést visszavonta a szerver. Érvényes push-regisztráció esetén a Bekapcsolás gomb új figyelést indít.');card.append(hint)}
  if(state==='device_pending'||(state==='armed'&&remotePhases.get(remoteKey(current,x))==='device_pending'))card.append(node('p','A figyelés mentve van. Az értesítés kézbesítéséhez tesztelt push-regisztráció szükséges; a szabály addig is szerkeszthető, leállítható és törölhető.'));
  if(x.activationId){
   if(['unavailable','device_pending','login_required','status_error'].includes(state)){const check=node('button','Frissítés');check.type='button';check.disabled=busy||refreshing;check.addEventListener('click',()=>refreshStates(true));controls.append(check)}
   if(!terminal.has(state)&&state!=='not_found'){const cancel=node('button','Kikapcsolás');cancel.type='button';cancel.disabled=busy||refreshing||(x.controlVersion!==3&&['unknown','unavailable','device_pending','login_required','status_error'].includes(state));cancel.addEventListener('click',()=>control(x,'cancel'));controls.append(cancel)}
  }
  card.append(controls);
  const feedback=cardFeedback.get(current+':'+x.id);if(feedback){const msg=node('p',feedback);msg.className='nc-arrival-notice';msg.setAttribute('role','status');card.append(msg)}
  list.append(card);
 }
}
async function deleteRule(x){
 if(busy||refreshing)return;
 if(profile()!==current){switchProfile();return}
 const owner=current,fresh=load(w.localStorage,owner).find(y=>y.id===x.id);
 if(!fresh||fresh.activationId!==x.activationId){render();return}
 if(!fresh.activationId||fresh.controlVersion!==3||!locked(fresh)){change(fresh.id,()=>null);return}
 // A saved recurring rule must be cancelled on the server before removing the local configuration.
 busy=true;render();tell('Figyelés leállítása és törlése…');
 try{
  const data=await w.SHO_WEBPUSH_V3.arrivalControl('cancel',{id:fresh.activationId,version:3,route:fresh.routeKey,direction:fresh.direction,stop:fresh.stopId,trigger:fresh.trigger});
  if(!['cancelled','not_found'].includes(data.state))throw Error('arrival_gateway');
  acceptState(owner,fresh,data);
  const items=load(w.localStorage,owner);
  if(!save(w.localStorage,owner,items.filter(y=>!(y.id===fresh.id&&y.activationId===fresh.activationId))))throw Error('storage');
  if(current===owner){cardFeedback.delete(owner+':'+fresh.id);tell('A figyelés leállítva és törölve.')}
 }catch(e){if(current===owner){cardFeedback.set(owner+':'+fresh.id,'A törlés nem igazolható. A konfiguráció megmaradt. '+(failures[e?.message]||''));tell('A törlés nem igazolható. A konfiguráció megmaradt.')}}
 finally{busy=false;render();void refreshStates(true)}
}
function change(id,fn){if(profile()!==current){switchProfile();return}const old=load(w.localStorage,current);if(busy||old.some(x=>x.id===id&&locked(x)))return;const items=old.map(x=>x.id===id?fn(x):x).filter(Boolean);if(save(w.localStorage,current,items)){render();tell('Helyi terv mentve. Háttérfigyelés nem indult.')}else tell('A mentés nem sikerült.')}
async function getCatalog(){
 if(rows.length)return true;
 if(flight)return flight;
 flight=(async()=>{try{const r=await w.fetch(FEED,{cache:'default'});if(!r.ok)throw Error('catalog');rows=catalog(await r.json());if(!rows.length)throw Error('catalog');return true}catch{return false}finally{flight=null}})();
 return flight;
}
function currentWindow(now=Date.now()){const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});const parts=t=>Object.fromEntries(fmt.formatToParts(t).map(x=>[x.type,x.value]));const a=parts(now),b=parts(now+3600000);return {date:a.year+'-'+a.month+'-'+a.day,start:a.hour+':'+a.minute,end:b.hour+':'+b.minute}}
function close(){editing=null;form.hidden=true}
async function open(x){
 if(busy||refreshing||(x&&!editable(x)))return;
 const target=current;add.disabled=true;tell('BKK megállólista betöltése…');const ok=await getCatalog();
 if(target!==current||profile()!==target){switchProfile();return}
 add.disabled=load(w.localStorage,current).length>=LIMIT;
 if(!ok){tell('A BKK megállólista nem elérhető. Próbáld újra.');return}
 editing=x?.id||null;options(fields.route,routes(),'Válassz járatot');fields.route.value=x?.routeKey||'bus:260';directionOptions(x?.direction??1);stopOptions(x?.stopId||'F00630');
 fields.trigger.value=x?.trigger||'arrival';fields.repeat.value=x?.repeat||'once';const defaults=currentWindow();fields.date.value=x?.date||defaults.date;fields.start.value=x?.start||defaults.start;fields.end.value=x?.end||defaults.end;fields.sound.checked=x?.sound!==false;fields.requested.checked=x?remoteState(x)==='armed'||remoteState(x)==='revoked'||x.requested:true;fields.requested.disabled=!!(x&&remoteState(x)==='armed');fields.date.disabled=fields.repeat.value!=='once';fields.customTitle.value=x?.customTitle||'';fields.customMessage.value=x?.customMessage||'';preview();form.hidden=false;tell('Mentéskor a támogatott figyelés bekapcsolható.');
}
fields.route.addEventListener('change',()=>{directionOptions();preview()});fields.direction.addEventListener('change',()=>{stopOptions();preview()});fields.stop.addEventListener('change',preview);fields.trigger.addEventListener('change',preview);
fields.customTitle.addEventListener('input',preview);fields.customMessage.addEventListener('input',preview);
fields.repeat.addEventListener('change',()=>{fields.date.disabled=fields.repeat.value!=='once'});
form.addEventListener('submit',async e=>{
 e.preventDefault();if(profile()!==current){switchProfile();return}if(busy||refreshing)return;
 const items=load(w.localStorage,current),r=rows.find(r=>r.routeKey===fields.route.value&&String(r.direction)===fields.direction.value),s=r?.stops.find(s=>s.id===fields.stop.value);
 if(!r||!s){tell('Válassz járatot, irányt és megállót.');return}
 if(!editing&&items.length>=LIMIT){tell('Legfeljebb '+LIMIT+' konfiguráció menthető.');return}
 const previous=items.find(y=>y.id===editing);if(previous&&!editable(previous)){tell('A szerverállapot ellenőrzése szükséges.');return} const id=editing||w.crypto.randomUUID();const x=normalize({id,routeKey:r.routeKey,direction:r.direction,stopId:s.id,routeLabel:r.route+' · '+(modes[r.mode]||r.mode),headsign:r.headsign,stopName:s.label,trigger:fields.trigger.value,repeat:fields.repeat.value,date:fields.date.value,start:fields.start.value,end:fields.end.value,sound:fields.sound.checked,requested:fields.requested.checked,customTitle:fields.customTitle.value,customMessage:fields.customMessage.value});
 const error=validate(x,rows);if(error){tell(error);return}
 if(previous&&previous.controlVersion===3&&remoteState(previous)==='armed'){await editActive(previous,x);return}
 const next=editing?items.map(y=>y.id===editing?x:y):[...items,x];
 if(save(w.localStorage,current,next)){cardFeedback.delete(current+':'+id);close();render();if(x.requested&&!scheduleWindow(x,current).error){void control(x,'arm')}else tell('Mentve · háttérfigyelés nem aktív.')}else tell('A mentés nem sikerült.');
});
function switchProfile(){const next=profile();if(next===current)return;current=next;close();render();tell('');void refreshStates(true)}
add.addEventListener('click',()=>open(null));$('ncArrivalCancelV1').addEventListener('click',()=>{close();void refreshStates(true)});
w.addEventListener('sh9:profilechange',switchProfile);w.addEventListener('hh-family-profile-changed',switchProfile);w.addEventListener('storage',()=>{switchProfile();render();void refreshStates()});w.addEventListener('focus',()=>{switchProfile();void refreshStates(true)});
w.addEventListener('sho:push-test-passed',()=>{switchProfile();void refreshStates(true)});
w.addEventListener('pageshow',()=>{switchProfile();void refreshStates(true)});panel.addEventListener('toggle',()=>{if(panel.open)void refreshStates()});
d.addEventListener('visibilitychange',()=>{if(!d.hidden)void refreshStates(true)});
w.setInterval(()=>{if(!d.hidden&&panel.open&&form.hidden)void refreshStates()},60000);
render();void refreshStates(true);
})(typeof window==='undefined'?null:window,typeof document==='undefined'?null:document);
